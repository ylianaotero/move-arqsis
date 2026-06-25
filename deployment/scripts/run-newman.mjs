#!/usr/bin/env node
/**
 * Ejecuta la colección Postman completa con Newman.
 *
 * Requisitos:
 *   - Stack Docker en :8080 (`docker compose -f deployment/docker-compose.yml up`)
 *   - Auth0 en `modules/api/.env` (AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_CLIENT_SECRET, AUTH0_AUDIENCE)
 *   - Contraseña Auth0 de usuarios seed exportada como MOVE_AUTH_PASSWORD
 *
 * Uso:
 *   MOVE_AUTH_PASSWORD='***' npm run test:postman
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function loadDotEnv(filePath) {
    if (!fs.existsSync(filePath)) return {};
    const values = {};
    for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const idx = trimmed.indexOf('=');
        if (idx <= 0) continue;
        const key = trimmed.slice(0, idx).trim();
        let value = trimmed.slice(idx + 1).trim();
        if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
        ) {
            value = value.slice(1, -1);
        }
        values[key] = value;
    }
    return values;
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const apiEnv = loadDotEnv(path.join(root, 'modules/api/.env'));
const collection = path.join(root, 'docs/postman/MOVE API.postman_collection.json');
const environment = path.join(root, 'docs/postman/MOVE API.docker.postman_environment.json');
const report = path.join(root, 'deployment/newman-report.json');
const authPassword =
    process.env.MOVE_AUTH_PASSWORD ||
    process.env.authPassword ||
    apiEnv.MOVE_AUTH_PASSWORD ||
    apiEnv.AUTH_TEST_PASSWORD ||
    '';

if (!authPassword) {
    console.error('Falta contraseña Auth0 de usuarios seed.');
    console.error('Agregá MOVE_AUTH_PASSWORD en modules/api/.env o exportala:');
    console.error('  MOVE_AUTH_PASSWORD="..." npm run test:postman');
    process.exit(1);
}

const newmanArgs = [
    'run',
    collection,
    '-e',
    environment,
    '--env-var',
    `authPassword=${authPassword}`,
    '--timeout-request',
    '60000',
    '--delay-request',
    '50',
    '--color',
    'off',
    '--reporters',
    'cli,json',
    '--reporter-json-export',
    report,
];

const localNewman = path.join(root, 'node_modules/.bin/newman');
async function waitForReady(url, label, attempts = 60, delayMs = 2000, okStatuses = [200]) {
    for (let i = 1; i <= attempts; i += 1) {
        try {
            const response = await fetch(url);
            if (okStatuses.includes(response.status)) {
                console.log(`${label} listo (${url}, HTTP ${response.status})`);
                return;
            }
        } catch {
            // retry
        }
        if (i < attempts) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
    }
    console.error(`${label} no respondió a tiempo: ${url}`);
    process.exit(1);
}

await waitForReady('http://localhost:8080/health', 'Gateway');
await waitForReady('http://localhost:8080/catalog/categories', 'Core (catalog)', 60, 2000, [200, 401]);

async function loginSeedUser(email) {
    const response = await fetch('http://localhost:8080/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: authPassword }),
    });
    if (!response.ok) {
        console.error(`Login ${email} falló (HTTP ${response.status}). Revisá Auth0 en modules/api/.env.`);
        process.exit(1);
    }
    const body = await response.json();
    if (!body.access_token) {
        console.error(`Login ${email} sin access_token.`);
        process.exit(1);
    }
    return body.access_token;
}

async function assertStackMatchesCollection() {
    const companyToken = await loginSeedUser('company@move.com');
    const f3Probe = await fetch('http://localhost:8080/catalog/users/5/goods', {
        headers: { Authorization: `Bearer ${companyToken}` },
    });
    if (f3Probe.status === 404) {
        console.error('El core en Docker no expone GET /catalog/users/:userId/goods (HTTP 404).');
        console.error('La colección Postman ya usa rutas F3 por userId; el contenedor core está desactualizado.');
        console.error('Rebuild + migraciones:');
        console.error('  docker compose -f deployment/docker-compose.yml up --build -d');
        process.exit(1);
    }

    const operatorToken = await loginSeedUser('operator@move.com');
    const bookingsProbe = await fetch('http://localhost:8080/bookings?pageSize=1', {
        headers: { Authorization: `Bearer ${operatorToken}` },
    });
    const bookingsDetail = (await bookingsProbe.text()).slice(0, 400);
    if (bookingsProbe.status === 504) {
        console.error(`Bookings responde HTTP 504 (gateway no alcanza core).`);
        console.error('Esperá a que core/transfers/telemetry estén healthy o revisá:');
        console.error('  docker compose -f deployment/docker-compose.yml ps');
        console.error('  docker compose -f deployment/docker-compose.yml up -d');
        console.error('  docker logs deployment-core-1');
        if (bookingsDetail) console.error(bookingsDetail);
        process.exit(1);
    }
    if (bookingsProbe.status >= 500) {
        console.error(`Bookings responde HTTP ${bookingsProbe.status} (esperado 200).`);
        console.error('Posible desincronización core/BD (migración 019_user_owned_preregistration.sql).');
        console.error('  docker compose -f deployment/docker-compose.yml up --build -d');
        console.error('  docker logs deployment-core-1');
        if (bookingsDetail) console.error(bookingsDetail);
        process.exit(1);
    }
    console.log('Stack compatible con la colección (F3 users/goods + bookings OK)');
}

await assertStackMatchesCollection();

const result = fs.existsSync(localNewman)
    ? spawnSync(localNewman, newmanArgs, { stdio: 'inherit', cwd: root })
    : spawnSync('npx', ['--yes', 'newman@6.2.1', ...newmanArgs], { stdio: 'inherit', cwd: root });

process.exit(result.status ?? 1);
