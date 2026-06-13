export class CatalogValidationError extends Error {
    constructor(public readonly errors: string[]) {
        super(`Invalid catalog data: ${errors.join('; ')}`);
        this.name = 'CatalogValidationError';
    }
}

export class CatalogNotFoundError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'CatalogNotFoundError';
    }
}

export class CatalogConflictError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'CatalogConflictError';
    }
}
