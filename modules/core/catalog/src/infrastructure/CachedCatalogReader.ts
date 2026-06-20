import type { CacheStore } from '@move/shared/application';
import type { CategoryRule, MoveCategory } from '@move/shared/domain';
import { DEFAULT_REDIS_CACHE_TTL_SECONDS } from '@move/shared/infrastructure';

import type { CategoryRepository } from '../application/contracts/CategoryRepository';
import type { CategoryRuleRepository } from '../application/contracts/CategoryRuleRepository';
import type { CompanyPreRegistrationRepository } from '../application/contracts/CompanyPreRegistrationRepository';
import type {
    CompanyPreRegistration,
    PreRegisteredGood,
} from '../domain/CompanyPreRegistration';
import {
    categoryCacheKeys,
    categoryRuleCacheKeys,
    preRegistrationCacheKeys,
} from './cacheKeys';

export interface CachedCatalogReaderDeps {
    categories: CategoryRepository;
    categoryRules: CategoryRuleRepository;
    preRegistration: CompanyPreRegistrationRepository;
    cache?: CacheStore;
    ttlSeconds?: number;
}

/**
 * Lecturas de catálogo con cache-aside opcional (Redis).
 *
 * Cada método público intenta Redis primero; en miss consulta el repositorio
 * inyectado (Postgres) y repuebla la caché. Sin `REDIS_URL` va directo a la BD.
 *
 * Tras escribir en BD, los use cases llaman `invalidate*` para no servir datos viejos.
 */
export class CachedCatalogReader {
    private readonly ttlSeconds: number;

    constructor(private readonly deps: CachedCatalogReaderDeps) {
        this.ttlSeconds = deps.ttlSeconds ?? DEFAULT_REDIS_CACHE_TTL_SECONDS;
    }

    get cacheEnabled(): boolean {
        return this.deps.cache !== undefined;
    }

    async listCategories(): Promise<MoveCategory[]> {
        const key = categoryCacheKeys.list;

        const cached = await this.loadCached<MoveCategory[]>(key);
        if (cached !== undefined) {
            return cached;
        }

        const fromDatabase = await this.deps.categories.list();
        await this.saveCached(key, fromDatabase);
        return fromDatabase;
    }

    async findCategoryById(id: string): Promise<MoveCategory | null> {
        const key = categoryCacheKeys.byId(id);

        const cached = await this.loadCached<MoveCategory>(key);
        if (cached !== undefined) {
            return cached;
        }

        const fromDatabase = await this.deps.categories.findById(id);
        if (fromDatabase !== null) {
            await this.saveCached(key, fromDatabase);
        }
        return fromDatabase;
    }

    async categoryExists(id: string): Promise<boolean> {
        return (await this.findCategoryById(id)) !== null;
    }

    async listCategoryRules(): Promise<CategoryRule[]> {
        const key = categoryRuleCacheKeys.list;

        const cached = await this.loadCached<CategoryRule[]>(key, (value) =>
            reviveCategoryRules(value as SerializedCategoryRule[])
        );
        if (cached !== undefined) {
            return cached;
        }

        const fromDatabase = await this.deps.categoryRules.list();
        await this.saveCached(key, fromDatabase, serializeCategoryRules);
        return fromDatabase;
    }

    async findCategoryRule(categoryId: string): Promise<CategoryRule | null> {
        const key = categoryRuleCacheKeys.byCategoryId(categoryId);

        const cached = await this.loadCached<CategoryRule>(key, (value) =>
            reviveCategoryRule(value as SerializedCategoryRule)
        );
        if (cached !== undefined) {
            return cached;
        }

        const fromDatabase = await this.deps.categoryRules.findByCategoryId(categoryId);
        if (fromDatabase !== null) {
            await this.saveCached(key, fromDatabase, serializeCategoryRule);
        }
        return fromDatabase;
    }

    async listPreRegistration(companyId: string): Promise<CompanyPreRegistration> {
        const key = preRegistrationCacheKeys.companyList(companyId);

        const cached = await this.loadCached<CompanyPreRegistration>(key, (value) =>
            reviveCompanyPreRegistration(value as SerializedCompanyPreRegistration)
        );
        if (cached !== undefined) {
            return cached;
        }

        const fromDatabase = await this.deps.preRegistration.list(companyId);
        await this.saveCached(key, fromDatabase, serializeCompanyPreRegistration);
        return fromDatabase;
    }

    async findPreRegisteredGood(
        companyId: string,
        goodId: string
    ): Promise<PreRegisteredGood | null> {
        const key = preRegistrationCacheKeys.good(companyId, goodId);

        const cached = await this.loadCached<PreRegisteredGood>(key, (value) =>
            revivePreRegisteredGood(value as SerializedPreRegisteredGood)
        );
        if (cached !== undefined) {
            return cached;
        }

        const fromDatabase = await this.deps.preRegistration.findGood(companyId, goodId);
        if (fromDatabase !== null) {
            await this.saveCached(key, fromDatabase, serializePreRegisteredGood);
        }
        return fromDatabase;
    }

    async invalidateCategories(categoryId: string): Promise<void> {
        await this.deleteKeys([categoryCacheKeys.list, categoryCacheKeys.byId(categoryId)]);
    }

    async invalidateCategoryRules(categoryId: string): Promise<void> {
        await this.deleteKeys([
            categoryRuleCacheKeys.list,
            categoryRuleCacheKeys.byCategoryId(categoryId),
        ]);
    }

    async invalidatePreRegistration(companyId: string, goodId: string): Promise<void> {
        await this.deleteKeys([
            preRegistrationCacheKeys.companyList(companyId),
            preRegistrationCacheKeys.good(companyId, goodId),
        ]);
    }

    /** `undefined` = miss o caché deshabilitada; cualquier otro valor = hit en Redis. */
    private async loadCached<T>(
        key: string,
        revive: (value: unknown) => T = (value) => value as T
    ): Promise<T | undefined> {
        const cache = this.deps.cache;
        if (!cache) {
            return undefined;
        }

        const raw = await cache.get(key);
        if (!raw) {
            return undefined;
        }

        return revive(JSON.parse(raw));
    }

    /** No guarda `null` ni `undefined` (p. ej. categoría inexistente). */
    private async saveCached<T>(
        key: string,
        value: T,
        serialize: (value: T) => unknown = (value) => value
    ): Promise<void> {
        const cache = this.deps.cache;
        if (!cache || value === null || value === undefined) {
            return;
        }

        await cache.set(key, JSON.stringify(serialize(value)), this.ttlSeconds);
    }

    private async deleteKeys(keys: string[]): Promise<void> {
        if (this.deps.cache) {
            await this.deps.cache.deleteMany(keys);
        }
    }
}

type SerializedCategoryRule = Omit<CategoryRule, 'createdAt' | 'updatedAt'> & {
    createdAt: string;
    updatedAt: string;
};

type SerializedPreRegisteredGood = Omit<PreRegisteredGood, 'createdAt' | 'updatedAt'> & {
    createdAt: string;
    updatedAt: string;
};

type SerializedCompanyPreRegistration = {
    companyId: string;
    goods: SerializedPreRegisteredGood[];
};

function serializeCategoryRule(rule: CategoryRule): SerializedCategoryRule {
    return {
        ...rule,
        createdAt: rule.createdAt.toISOString(),
        updatedAt: rule.updatedAt.toISOString(),
    };
}

function reviveCategoryRule(rule: SerializedCategoryRule): CategoryRule {
    return {
        ...rule,
        createdAt: new Date(rule.createdAt),
        updatedAt: new Date(rule.updatedAt),
    };
}

function serializeCategoryRules(rules: CategoryRule[]): SerializedCategoryRule[] {
    return rules.map(serializeCategoryRule);
}

function reviveCategoryRules(rules: SerializedCategoryRule[]): CategoryRule[] {
    return rules.map(reviveCategoryRule);
}

function serializePreRegisteredGood(good: PreRegisteredGood): SerializedPreRegisteredGood {
    return {
        ...good,
        createdAt: good.createdAt.toISOString(),
        updatedAt: good.updatedAt.toISOString(),
    };
}

function revivePreRegisteredGood(good: SerializedPreRegisteredGood): PreRegisteredGood {
    return {
        ...good,
        createdAt: new Date(good.createdAt),
        updatedAt: new Date(good.updatedAt),
    };
}

function serializeCompanyPreRegistration(
    registration: CompanyPreRegistration
): SerializedCompanyPreRegistration {
    return {
        companyId: registration.companyId,
        goods: registration.goods.map(serializePreRegisteredGood),
    };
}

function reviveCompanyPreRegistration(
    registration: SerializedCompanyPreRegistration
): CompanyPreRegistration {
    return {
        companyId: registration.companyId,
        goods: registration.goods.map(revivePreRegisteredGood),
    };
}
