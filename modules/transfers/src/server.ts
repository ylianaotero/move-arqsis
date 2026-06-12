import { createTransfersServer } from './http/createTransfersServer';

const DEFAULT_PORT = 3100;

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
    const server = createTransfersServer();

    server.listen(port, () => {
        console.log(`MOVE transfers service listening on http://localhost:${port}`);
    });
}

main();
