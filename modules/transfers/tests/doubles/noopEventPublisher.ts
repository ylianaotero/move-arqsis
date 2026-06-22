import type { EventPublisher } from '@move/shared/application';

export const noopEventPublisher: EventPublisher = {
    publish: async () => {},
};
