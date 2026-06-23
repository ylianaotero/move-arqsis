/**
 * Integration tests with an ephemeral Postgres container:
 *   up → migrate → vitest → down
 */
import { spawnSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const COMPOSE_FILE = join(ROOT, 'deployment', 'docker-compose.integration.yml');
const COMPOSE_PROJECT = 'move-integration-test';
const DATABASE_URL =
    process.env.TEST_DATABASE_URL ?? 'postgres://move:move@localhost:5434/move_test';

const workspaces = ['@move/bookings', '@move/catalog', '@move/transfers'];

function compose(...args) {
    const result = spawnSync(
        'docker',
        ['compose', '-f', COMPOSE_FILE, '-p', COMPOSE_PROJECT, ...args],
        { stdio: 'inherit', cwd: ROOT }
    );
    return result.status ?? 1;
}

let tornDown = false;

function tearDown() {
    if (tornDown) {
        return;
    }
    tornDown = true;
    console.log('\nStopping integration test Postgres...');
    compose('down', '-v');
}

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
        tearDown();
        process.exit(signal === 'SIGINT' ? 130 : 143);
    });
}

let exitCode = 1;

try {
    console.log('Starting integration test Postgres...');
    if (compose('up', '-d', '--wait', 'postgres-test') !== 0) {
        throw new Error('Failed to start Postgres test container (is Docker running?)');
    }

    const migrate = spawnSync('node', ['deployment/dist/migrate.js'], {
        stdio: 'inherit',
        cwd: ROOT,
        env: { ...process.env, DATABASE_URL },
    });
    if (migrate.status !== 0) {
        throw new Error('Migrations failed');
    }

    for (const workspace of workspaces) {
        const result = spawnSync('npm', ['run', 'test:integration', '-w', workspace], {
            stdio: 'inherit',
            cwd: ROOT,
            env: { ...process.env, DATABASE_URL },
        });
        if (result.status !== 0) {
            throw new Error(`Integration tests failed in ${workspace}`);
        }
    }

    exitCode = 0;
} catch (error) {
    console.error(error.message ?? error);
} finally {
    tearDown();
}

process.exit(exitCode);
