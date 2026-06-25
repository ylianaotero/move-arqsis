import type { Transfer } from './Transfer';

function compareDescNullsLast(left: Date | null, right: Date | null): number {
    if (left === null && right === null) {
        return 0;
    }
    if (left === null) {
        return 1;
    }
    if (right === null) {
        return -1;
    }
    return right.getTime() - left.getTime();
}

/** F18 monitor list: in-progress first, then assigned, then newest. */
export function compareActiveTransferMonitorOrder(left: Transfer, right: Transfer): number {
    const byStarted = compareDescNullsLast(left.startedAt, right.startedAt);
    if (byStarted !== 0) {
        return byStarted;
    }

    const byAssigned = compareDescNullsLast(left.assignedAt, right.assignedAt);
    if (byAssigned !== 0) {
        return byAssigned;
    }

    const byCreated = right.createdAt.getTime() - left.createdAt.getTime();
    if (byCreated !== 0) {
        return byCreated;
    }

    return right.id.localeCompare(left.id);
}
