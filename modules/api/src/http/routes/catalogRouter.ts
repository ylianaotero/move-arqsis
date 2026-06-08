import { CatalogValidationError, type PreRegisteredGood } from '@move/catalog';
import type { CategoryRule, MoveCategory } from '@move/shared/domain';
import { Router, type Request, type Response } from 'express';

import type { CatalogModule } from '../../bootstrap/catalogModule';
import { asyncHandler } from '../asyncHandler';
import { methodNotAllowed } from '../methodNotAllowed';

interface GoodRequestBody {
    description?: unknown;
    categoryId?: unknown;
    value?: unknown;
    size?: unknown;
    origin?: unknown;
    destination?: unknown;
}

interface CategoryRequestBody {
    nameEs?: unknown;
    nameEn?: unknown;
    description?: unknown;
}

interface CategoryRuleRequestBody {
    requiresMonitoring?: unknown;
    generatesAlerts?: unknown;
    costSurchargePercent?: unknown;
}

/**
 * Routes owned by the catalog module: categories/rules (F8) and company pre-registered goods (F3).
 */
export function createCatalogRouter(catalog: CatalogModule): Router {
    const router = Router();

    const loadCategoryNames = async (): Promise<Map<string, string>> => {
        const categories = await catalog.categoryRepository.list();
        return new Map(categories.map((category) => [category.id, category.nameEs]));
    };

    router
        .route('/categories')
        .get(
            asyncHandler(async (_req: Request, res: Response) => {
                const categories = await catalog.categoryRepository.list();
                res.status(200).json(categories.map(serializeCategory));
            })
        )
        .post(
            asyncHandler(async (req: Request, res: Response) => {
                const category = await catalog.manageCategories.create(parseCategoryBody(req.body));
                res.status(201).json(serializeCategory(category));
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET', 'POST']);
        });

    router
        .route('/categories/:categoryId')
        .put(
            asyncHandler(async (req: Request, res: Response) => {
                const category = await catalog.manageCategories.update({
                    categoryId: req.params.categoryId,
                    ...parseCategoryBody(req.body),
                });
                res.status(200).json(serializeCategory(category));
            })
        )
        .delete(
            asyncHandler(async (req: Request, res: Response) => {
                await catalog.manageCategories.delete(req.params.categoryId);
                res.status(204).send();
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['PUT', 'DELETE']);
        });

    router
        .route('/category-rules')
        .get(
            asyncHandler(async (_req: Request, res: Response) => {
                const rules = await catalog.manageCategoryRules.list();
                res.status(200).json(rules.map(serializeCategoryRule));
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET']);
        });

    router
        .route('/categories/:categoryId/rule')
        .get(
            asyncHandler(async (req: Request, res: Response) => {
                const rule = await catalog.manageCategoryRules.get(req.params.categoryId);
                res.status(200).json(serializeCategoryRule(rule));
            })
        )
        .put(
            asyncHandler(async (req: Request, res: Response) => {
                const rule = await catalog.manageCategoryRules.upsert({
                    categoryId: req.params.categoryId,
                    ...parseCategoryRuleBody(req.body),
                });
                res.status(200).json(serializeCategoryRule(rule));
            })
        )
        .delete(
            asyncHandler(async (req: Request, res: Response) => {
                await catalog.manageCategoryRules.delete(req.params.categoryId);
                res.status(204).send();
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
        });

    router
        .route('/companies/:companyId/goods')
        .get(
            asyncHandler(async (req: Request, res: Response) => {
                const data = await catalog.manageCompanyPreRegistration.list(req.params.companyId);
                const categoryNameById = await loadCategoryNames();
                res.status(200).json(data.goods.map((good) => serializeGood(good, categoryNameById)));
            })
        )
        .post(
            asyncHandler(async (req: Request, res: Response) => {
                const good = await catalog.manageCompanyPreRegistration.registerGood({
                    companyId: req.params.companyId,
                    ...parseGoodBody(req.body),
                });
                res.status(201).json(serializeGood(good, await loadCategoryNames()));
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET', 'POST']);
        });

    router
        .route('/companies/:companyId/goods/:goodId')
        .get(
            asyncHandler(async (req: Request, res: Response) => {
                const good = await catalog.manageCompanyPreRegistration.getGood(
                    req.params.companyId,
                    req.params.goodId
                );
                res.status(200).json(serializeGood(good, await loadCategoryNames()));
            })
        )
        .put(
            asyncHandler(async (req: Request, res: Response) => {
                const good = await catalog.manageCompanyPreRegistration.updateGood({
                    companyId: req.params.companyId,
                    goodId: req.params.goodId,
                    ...parseGoodBody(req.body),
                });
                res.status(200).json(serializeGood(good, await loadCategoryNames()));
            })
        )
        .delete(
            asyncHandler(async (req: Request, res: Response) => {
                await catalog.manageCompanyPreRegistration.deleteGood(
                    req.params.companyId,
                    req.params.goodId
                );
                res.status(204).send();
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
        });

    return router;
}

function parseGoodBody(rawBody: unknown): {
    description: string;
    categoryId: string;
    value?: number;
    size?: number;
    origin?: string;
    destination?: string;
} {
    const body = (rawBody ?? {}) as GoodRequestBody;
    return {
        description: requireString(body.description, 'description'),
        categoryId: requireString(body.categoryId, 'categoryId'),
        value: optionalNumber(body.value, 'value'),
        size: optionalNumber(body.size, 'size'),
        origin: optionalString(body.origin, 'origin'),
        destination: optionalString(body.destination, 'destination'),
    };
}

function parseCategoryBody(rawBody: unknown): {
    nameEs: string;
    nameEn: string;
    description?: string;
} {
    const body = (rawBody ?? {}) as CategoryRequestBody;
    return {
        nameEs: requireString(body.nameEs, 'nameEs'),
        nameEn: requireString(body.nameEn, 'nameEn'),
        description: optionalString(body.description, 'description'),
    };
}

function parseCategoryRuleBody(rawBody: unknown): {
    requiresMonitoring: boolean;
    generatesAlerts: boolean;
    costSurchargePercent: number;
} {
    const body = (rawBody ?? {}) as CategoryRuleRequestBody;
    return {
        requiresMonitoring: requireBoolean(body.requiresMonitoring, 'requiresMonitoring'),
        generatesAlerts: requireBoolean(body.generatesAlerts, 'generatesAlerts'),
        costSurchargePercent: requireNumber(body.costSurchargePercent, 'costSurchargePercent'),
    };
}

function requireString(value: unknown, fieldName: string): string {
    if (typeof value !== 'string') {
        throw new CatalogValidationError([`${fieldName} must be a string.`]);
    }
    return value;
}

function requireBoolean(value: unknown, fieldName: string): boolean {
    if (typeof value !== 'boolean') {
        throw new CatalogValidationError([`${fieldName} must be a boolean.`]);
    }
    return value;
}

function requireNumber(value: unknown, fieldName: string): number {
    if (typeof value !== 'number' || Number.isNaN(value)) {
        throw new CatalogValidationError([`${fieldName} must be a number.`]);
    }
    return value;
}

function optionalString(value: unknown, fieldName: string): string | undefined {
    if (value === undefined || value === null) {
        return undefined;
    }
    if (typeof value !== 'string') {
        throw new CatalogValidationError([`${fieldName} must be a string.`]);
    }
    return value;
}

function optionalNumber(value: unknown, fieldName: string): number | undefined {
    if (value === undefined || value === null) {
        return undefined;
    }
    if (typeof value !== 'number' || Number.isNaN(value)) {
        throw new CatalogValidationError([`${fieldName} must be a number.`]);
    }
    return value;
}

function serializeGood(good: PreRegisteredGood, categoryNameById: Map<string, string>): object {
    return {
        id: good.id,
        companyId: good.companyId,
        description: good.description,
        categoryId: good.categoryId,
        categoryName: categoryNameById.get(good.categoryId) ?? null,
        value: good.value,
        size: good.size,
        origin: good.origin,
        destination: good.destination,
        createdAt: good.createdAt.toISOString(),
        updatedAt: good.updatedAt.toISOString(),
    };
}

function serializeCategory(category: MoveCategory): object {
    const description = category.description.trim();
    return {
        id: category.id,
        nameEs: category.nameEs,
        nameEn: category.nameEn,
        description: description.length > 0 ? description : null,
        source: category.source ?? 'csv',
    };
}

function serializeCategoryRule(rule: CategoryRule): object {
    return {
        categoryId: rule.categoryId,
        requiresMonitoring: rule.requiresMonitoring,
        generatesAlerts: rule.generatesAlerts,
        costSurchargePercent: rule.costSurchargePercent,
        createdAt: rule.createdAt.toISOString(),
        updatedAt: rule.updatedAt.toISOString(),
    };
}
