/**
 * Structured logging port. Implementations live in infrastructure.
 */
export interface Logger {
    info(fields: Record<string, unknown>, message?: string): void;
    warn(fields: Record<string, unknown>, message?: string): void;
    error(fields: Record<string, unknown>, message?: string): void;
    debug(fields: Record<string, unknown>, message?: string): void;
    child(bindings: Record<string, unknown>): Logger;
}
