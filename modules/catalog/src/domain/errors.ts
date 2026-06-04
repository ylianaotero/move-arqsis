export class CatalogValidationError extends Error {
    constructor(public readonly errors: string[]) {
        super(`Invalid catalog data: ${errors.join('; ')}`);
        this.name = 'CatalogValidationError';
    }
}
