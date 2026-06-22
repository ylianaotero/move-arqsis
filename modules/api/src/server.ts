import { createGatewayApp } from './createGatewayApp';

const DEFAULT_PORT = 8080;
const DEFAULT_CORE_URL = 'http://localhost:3000';
const DEFAULT_TRANSFERS_URL = 'http://localhost:3100';
const DEFAULT_TELEMETRY_URL = 'http://localhost:3200';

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

    const app = createGatewayApp({ core, transfers, telemetry });

    app.listen(port, () => {
        console.log(
            `MOVE api gateway listening on http://localhost:${port} (core=${core}, transfers=${transfers}, telemetry=${telemetry})`
        );
    });
}

main();
