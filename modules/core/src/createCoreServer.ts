import { createServer, type Server } from 'http';

import {
    createServiceObservability,
    RabbitMqEventSubscriber,
    registerDomainEventObserver,
    resolveRabbitMqUrl,
} from '@move/shared/infrastructure';

import { createCoreModule, type CreateCoreModuleOptions } from './bootstrap/coreModule';
import { createCoreApp } from './http/createCoreApp';

export interface CreateCoreServerOptions extends CreateCoreModuleOptions {
    /** When false, skips starting the RabbitMQ consumer (tests). Default true. */
    startCrossContainerSubscriber?: boolean;
}

/**
 * Standalone core service: composes bookings + catalog and serves them over HTTP. Runs in its own
 * process/container (ADR 002); the `api` gateway reaches it over the network, not by importing it.
 */
export async function createCoreServer(options: CreateCoreServerOptions = {}): Promise<Server> {
    const { startCrossContainerSubscriber = true, ...moduleOptions } = options;

    const observability = createServiceObservability('core');
    const rabbitMqUrl = resolveRabbitMqUrl();
    const crossContainerSubscriber =
        startCrossContainerSubscriber && rabbitMqUrl
            ? new RabbitMqEventSubscriber(rabbitMqUrl, 'move.core')
            : moduleOptions.eventSubscriber;

    const coreModule = await createCoreModule({
        ...moduleOptions,
        eventSubscriber: crossContainerSubscriber,
        observability,
    });

    if (crossContainerSubscriber) {
        registerDomainEventObserver(
            crossContainerSubscriber,
            observability.logger,
            observability.metrics
        );
    }

    if (
        crossContainerSubscriber instanceof RabbitMqEventSubscriber &&
        startCrossContainerSubscriber
    ) {
        await crossContainerSubscriber.start();
    }

    const { app } = createCoreApp(coreModule, observability);
    return createServer(app);
}
