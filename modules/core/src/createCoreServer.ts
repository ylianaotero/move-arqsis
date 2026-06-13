import { createServer, type Server } from 'http';

import { createApiApp } from '@move/api';

import { createCoreModule, type CreateCoreModuleOptions } from './bootstrap/coreModule';

export async function createCoreServer(options: CreateCoreModuleOptions = {}): Promise<Server> {
    const coreModule = await createCoreModule(options);
    return createServer(createApiApp(coreModule));
}
