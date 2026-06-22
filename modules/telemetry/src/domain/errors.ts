export class TelemetryValidationError extends Error {
    constructor(public readonly errors: string[]) {
        super(`Invalid telemetry data: ${errors.join('; ')}`);
        this.name = 'TelemetryValidationError';
    }
}

export class TelemetryNotFoundError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'TelemetryNotFoundError';
    }
}

export class TelemetryRejectedError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'TelemetryRejectedError';
    }
}
