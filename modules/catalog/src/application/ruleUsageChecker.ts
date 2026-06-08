import type { CategoryUsage } from './contracts/CategoryUsage';
import type { RuleUsageChecker } from './contracts/RuleUsageChecker';

/** Builds F8's integrity guard on top of catalog's category usage read model. */
export function createRuleUsageChecker(categoryUsage: CategoryUsage): RuleUsageChecker {
    return {
        isCategoryUsedInBookings(categoryId: string): Promise<boolean> {
            return categoryUsage.isUsed(categoryId);
        },
    };
}
