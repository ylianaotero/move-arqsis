export const MOVE_EVENTS_EXCHANGE =
    process.env.MOVE_EVENTS_EXCHANGE ?? 'move.domain.events';

export function resolveRabbitMqUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
    const url = env.RABBITMQ_URL?.trim();
    return url && url.length > 0 ? url : undefined;
}
