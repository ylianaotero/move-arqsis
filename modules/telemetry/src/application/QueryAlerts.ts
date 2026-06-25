import { AlertStatus, type Alert } from '../domain/Alert';
import type { AlertRepository } from './ports/AlertRepository';

export interface QueryAlertsDeps {
    alertRepository: AlertRepository;
}

export interface AlertQueryFilters {
    transferId?: string;
    status?: AlertStatus;
}

export class QueryAlerts {
    constructor(private readonly deps: QueryAlertsDeps) {}

    list(filters: AlertQueryFilters = {}): Promise<Alert[]> {
        return this.deps.alertRepository.list(filters);
    }

    findActiveTransferIds(): Promise<string[]> {
        return this.deps.alertRepository
            .list({ status: AlertStatus.Active })
            .then((alerts) => [...new Set(alerts.map((alert) => alert.transferId))]);
    }
}
