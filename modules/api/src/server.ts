// Entrypoint of the core service (bookings + catalog), deployed as one container (ADR 002).
import { createApiServer } from './http/createApiServer';

const DEFAULT_PORT = 3000;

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
    const server = await createApiServer();

    server.listen(port, () => {
        console.log(`MOVE core service (bookings + catalog) listening on http://localhost:${port}`);
    });
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
