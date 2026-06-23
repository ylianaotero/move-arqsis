import type { AlertRepository, AlertListFilters } from '../application/ports/AlertRepository';
import { AlertStatus, type Alert } from '../domain/Alert';

export class InMemoryAlertRepository implements AlertRepository {
    private readonly alertsById = new Map<string, Alert>();

    constructor(seed: Alert[] = []) {
        for (const alert of seed) {
            this.save(alert);
        }
    }

    async save(alert: Alert): Promise<void> {
        this.alertsById.set(alert.id, { ...alert });
    }

    async list(filters: AlertListFilters): Promise<Alert[]> {
        return Array.from(this.alertsById.values())
            .filter((alert) => matchesFilters(alert, filters))
            .sort((left, right) => right.triggeredAt.getTime() - left.triggeredAt.getTime());
    }

    async findActiveByTransferAndType(
        transferId: string,
        type: Alert['type']
    ): Promise<Alert | null> {
        return (
            Array.from(this.alertsById.values()).find(
                (alert) =>
                    alert.transferId === transferId &&
                    alert.type === type &&
                    alert.status === AlertStatus.Active
            ) ?? null
        );
    }
}

function matchesFilters(alert: Alert, filters: AlertListFilters): boolean {
    if (filters.transferId && alert.transferId !== filters.transferId) {
        return false;
    }
    if (filters.status && alert.status !== filters.status) {
        return false;
    }
    return true;
}
