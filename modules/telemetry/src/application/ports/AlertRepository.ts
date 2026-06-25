import type { Alert, AlertType } from '../../domain/Alert';
import type { AlertStatus } from '../../domain/Alert';

export interface AlertListFilters {
    transferId?: string;
    status?: AlertStatus;
}

export interface AlertRepository {
    save(alert: Alert): Promise<void>;
    list(filters: AlertListFilters): Promise<Alert[]>;
    findActiveByTransferAndType(transferId: string, type: AlertType): Promise<Alert | null>;
}
