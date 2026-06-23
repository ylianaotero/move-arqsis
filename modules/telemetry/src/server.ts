import { createTelemetryServer } from './http/createTelemetryServer';

const DEFAULT_PORT = 3200;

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

async function main(): Promise<void> {
    const port = resolvePort();
    const server = await createTelemetryServer();

    server.listen(port, () => {
        console.log(`MOVE telemetry service listening on http://localhost:${port}`);
    });
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
