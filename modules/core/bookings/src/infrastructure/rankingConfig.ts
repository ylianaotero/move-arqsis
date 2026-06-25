export const DEFAULT_TOP_FREQUENT_CUSTOMERS_LIMIT = 20;
export const DEFAULT_RANKING_WINDOW_DAYS = 7;
export const DEFAULT_RANKING_REFRESH_INTERVAL_MS = 300_000;
export const DEFAULT_RANKING_REFRESH_DEBOUNCE_MS = 5_000;

export const TOP_FREQUENT_CUSTOMERS_LIMIT_ENV = 'MOVE_TOP_FREQUENT_CUSTOMERS_LIMIT';
export const RANKING_WINDOW_DAYS_ENV = 'MOVE_RANKING_WINDOW_DAYS';
export const RANKING_REFRESH_INTERVAL_MS_ENV = 'MOVE_RANKING_REFRESH_INTERVAL_MS';

export interface RankingConfig {
    limit: number;
    windowDays: number;
    refreshIntervalMs: number;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
    if (raw === undefined || raw.trim() === '') {
        return fallback;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isInteger(parsed) || parsed < 1) {
        return fallback;
    }
    return parsed;
}

export function resolveRankingConfig(env: NodeJS.ProcessEnv = process.env): RankingConfig {
    return {
        limit: parsePositiveInt(
            env[TOP_FREQUENT_CUSTOMERS_LIMIT_ENV],
            DEFAULT_TOP_FREQUENT_CUSTOMERS_LIMIT
        ),
        windowDays: parsePositiveInt(env[RANKING_WINDOW_DAYS_ENV], DEFAULT_RANKING_WINDOW_DAYS),
        refreshIntervalMs: parsePositiveInt(
            env[RANKING_REFRESH_INTERVAL_MS_ENV],
            DEFAULT_RANKING_REFRESH_INTERVAL_MS
        ),
    };
}
