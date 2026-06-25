import pino, { type Logger as PinoLogger } from 'pino';

import type { Logger } from '../../application/Logger';

function wrapPino(instance: PinoLogger): Logger {
    return {
        info(fields, message) {
            instance.info(fields, message);
        },
        warn(fields, message) {
            instance.warn(fields, message);
        },
        error(fields, message) {
            instance.error(fields, message);
        },
        debug(fields, message) {
            instance.debug(fields, message);
        },
        child(bindings) {
            return wrapPino(instance.child(bindings));
        },
    };
}

/** Creates a JSON logger tagged with the deploying service name. */
export function createLogger(serviceName: string): Logger {
    const instance = pino({
        level: process.env.LOG_LEVEL ?? 'info',
        base: { service: serviceName },
        timestamp: pino.stdTimeFunctions.isoTime,
    });
    return wrapPino(instance);
}
