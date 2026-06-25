import express, { type Express, type Request, type Response } from 'express';
import { createServer, type Server } from 'http';

import {
    createServiceObservability,
    resolveRabbitMqUrl,
    RabbitMqEventSubscriber,
    registerDomainEventObserver,
    setupServiceObservability,
    type ServiceObservability,
} from '@move/shared/infrastructure';

import {
    createTransfersModule,
    type CreateTransfersModuleOptions,
    type TransfersModule,
} from '../bootstrap/transfersModule';
import { errorHandler } from './middleware/errorHandler';
import { createTransfersRouter } from './transfersRouter';
import { createVehiclesRouter } from './vehiclesRouter';
import { createZonesRouter } from './zonesRouter';

const MAX_BODY_SIZE = '1mb';

/** Builds the transfers HTTP app: health probe, transfers, vehicles and zones. */
export function createTransfersApp(
    module: TransfersModule,
    existingObservability?: ServiceObservability
): Express {
    const app = express();
    setupServiceObservability(app, 'transfers', existingObservability);
    app.use(express.json({ limit: MAX_BODY_SIZE }));

    app.get('/health', (_req: Request, res: Response) => {
        res.status(200).json({ status: 'ok', service: 'transfers' });
    });

    app.use('/transfers/vehicles', createVehiclesRouter(module));
    app.use('/transfers/zones', createZonesRouter(module));
    app.use('/transfers', createTransfersRouter(module));

    app.use((_req: Request, res: Response) => {
        res.status(404).json({ error: 'Not found' });
    });
    app.use(errorHandler);

    return app;
}

export async function createTransfersServer(
    options: CreateTransfersModuleOptions = {}
): Promise<Server> {
    const observability = createServiceObservability('transfers');
    const rabbitMqUrl = resolveRabbitMqUrl();
    const rabbitSubscriber = rabbitMqUrl
        ? new RabbitMqEventSubscriber(rabbitMqUrl, 'move.transfers')
        : undefined;

    const module = createTransfersModule({
        ...options,
        eventSubscriber: rabbitSubscriber ?? options.eventSubscriber,
    });

    if (rabbitSubscriber) {
        registerDomainEventObserver(
            rabbitSubscriber,
            observability.logger,
            observability.metrics
        );
        await rabbitSubscriber.start();
    }

    return createServer(createTransfersApp(module, observability));
}
