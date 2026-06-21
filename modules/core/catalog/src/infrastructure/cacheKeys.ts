export const CACHE_PREFIX = 'move:catalog';

export const categoryCacheKeys = {
    list: `${CACHE_PREFIX}:categories:list`,
    byId: (id: string) => `${CACHE_PREFIX}:categories:id:${id}`,
};

export const categoryRuleCacheKeys = {
    list: `${CACHE_PREFIX}:category-rules:list`,
    byCategoryId: (categoryId: string) => `${CACHE_PREFIX}:category-rules:id:${categoryId}`,
};

export const preRegistrationCacheKeys = {
    companyList: (companyId: string) => `${CACHE_PREFIX}:prereg:company:${companyId}:list`,
    good: (companyId: string, goodId: string) =>
        `${CACHE_PREFIX}:prereg:good:${companyId}:${goodId}`,
};
