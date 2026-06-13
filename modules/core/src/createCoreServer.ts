import { createServer, type Server } from 'http';

import { createCoreModule, type CreateCoreModuleOptions } from './bootstrap/coreModule';
import { createCoreApp } from './http/createCoreApp';

/**
 * Standalone core service: composes bookings + catalog and serves them over HTTP. Runs in its own
 * process/container (ADR 002); the `api` gateway reaches it over the network, not by importing it.
 */
export async function createCoreServer(options: CreateCoreModuleOptions = {}): Promise<Server> {
    const coreModule = await createCoreModule(options);
    return createServer(createCoreApp(coreModule));
}
