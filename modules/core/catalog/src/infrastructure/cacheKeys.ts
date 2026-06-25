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
    userList: (userId: string) => `${CACHE_PREFIX}:prereg:user:${userId}:list`,
    good: (userId: string, goodId: string) =>
        `${CACHE_PREFIX}:prereg:good:${userId}:${goodId}`,
};
