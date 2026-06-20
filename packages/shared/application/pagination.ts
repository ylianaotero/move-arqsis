export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

export interface QueryPage<T> {
    items: T[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

export interface CreatedAtSortable {
    createdAt: Date;
    id: string;
}

export function pageOffset(page: number, pageSize: number): number {
    return (page - 1) * pageSize;
}

export function buildQueryPage<T>(
    items: T[],
    page: number,
    pageSize: number,
    totalItems: number
): QueryPage<T> {
    return {
        items,
        page,
        pageSize,
        totalItems,
        totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize),
    };
}

export function slicePage<T>(items: T[], page: number, pageSize: number): T[] {
    const offset = pageOffset(page, pageSize);
    return items.slice(offset, offset + pageSize);
}

export function compareByCreatedAtDesc(
    left: CreatedAtSortable,
    right: CreatedAtSortable
): number {
    const byCreatedAt = right.createdAt.getTime() - left.createdAt.getTime();
    if (byCreatedAt !== 0) {
        return byCreatedAt;
    }

    return right.id.localeCompare(left.id);
}

export function compareByCreatedAtAsc(left: CreatedAtSortable, right: CreatedAtSortable): number {
    return -compareByCreatedAtDesc(left, right);
}

export function collectPageValidationErrors(
    page: number,
    pageSize: number,
    maxPageSize: number = MAX_PAGE_SIZE
): string[] {
    const errors: string[] = [];

    if (!Number.isInteger(page) || page < 1) {
        errors.push('page must be an integer greater than or equal to 1.');
    }

    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > maxPageSize) {
        errors.push(`pageSize must be an integer between 1 and ${maxPageSize}.`);
    }

    return errors;
}
