import { createGatewayApp } from './createGatewayApp';
import { createPgPool } from '@move/shared/infrastructure';
import { PostgresUserRepository } from './infrastructure/db/PostgresUserRepository';

const DEFAULT_PORT = 8080;
const DEFAULT_CORE_URL = 'http://localhost:3000';
const DEFAULT_TRANSFERS_URL = 'http://localhost:3100';
const DEFAULT_TELEMETRY_URL = 'http://localhost:3200';
const DEFAULT_PAYMENTS_URL = 'http://localhost:3300';

function resolvePort(): number {
    const rawPort = process.env.PORT;
    if (!rawPort) {
        return DEFAULT_PORT;
    }

    const port = Number(rawPort);
    if (!Number.isInteger(port) || port <= 0) {
        throw new Error(`Invalid PORT value: "${rawPort}"`);
    }
    return port;
}

function main(): void {
    const port = resolvePort();
    const core = process.env.CORE_URL ?? DEFAULT_CORE_URL;
    const transfers = process.env.TRANSFERS_URL ?? DEFAULT_TRANSFERS_URL;
    const telemetry = process.env.TELEMETRY_URL ?? DEFAULT_TELEMETRY_URL;
    const payments = process.env.PAYMENTS_URL ?? DEFAULT_PAYMENTS_URL;

    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
        console.error("FATAL: DATABASE_URL environment variable is required to start the API gateway.");
        process.exit(1);
    }
    
    const pool = createPgPool(databaseUrl, "api");
    const userRepository = new PostgresUserRepository(pool);

    const app = createGatewayApp({ core, transfers, telemetry, payments }, userRepository).app;

    app.listen(port, () => {
        console.log(
            `MOVE api gateway listening on http://localhost:${port} (core=${core}, transfers=${transfers}, telemetry=${telemetry}, payments=${payments})`
        );
    });
}

main();
