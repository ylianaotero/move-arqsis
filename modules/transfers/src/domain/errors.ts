export class TransfersValidationError extends Error {
    constructor(public readonly errors: string[]) {
        super(`Invalid transfers data: ${errors.join('; ')}`);
        this.name = 'TransfersValidationError';
    }
}

export class TransfersNotFoundError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'TransfersNotFoundError';
    }
}

export class TransfersConflictError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'TransfersConflictError';
    }
}
