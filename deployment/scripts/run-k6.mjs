#!/usr/bin/env node
/**
 * Runs k6 load tests with MOVE_AUTH_PASSWORD from modules/api/.env when not set.
 *
 * Usage:
 *   npm run bench:k6:r2
 *   PROFILE=r1 DURATION=30s npm run bench:k6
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
const authPassword =
    process.env.MOVE_AUTH_PASSWORD ||
    process.env.authPassword ||
    apiEnv.MOVE_AUTH_PASSWORD ||
    apiEnv.AUTH_TEST_PASSWORD ||
    '';

if (!authPassword) {
    console.error('Falta contraseña Auth0 de usuarios seed.');
    console.error('Agregá MOVE_AUTH_PASSWORD en modules/api/.env o exportala:');
    console.error('  MOVE_AUTH_PASSWORD="..." npm run bench:k6');
    process.exit(1);
}

const scriptPath = path.join(root, 'deployment/k6/loadtest.js');
const env = {
    ...process.env,
    MOVE_AUTH_PASSWORD: authPassword,
};

const result = spawnSync('k6', ['run', scriptPath], {
    stdio: 'inherit',
    env,
});

process.exit(result.status ?? 1);
