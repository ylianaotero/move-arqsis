export const rankingCacheKeys = {
    topFrequent: 'move:ranking:top-frequent',
    weeklyCount: (customerId: string) => `move:ranking:weekly:${customerId}`,
} as const;
