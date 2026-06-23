import type { ActiveAlertSummary } from './ActiveAlertSummary';

/**
 * Local read-side projection of telemetry active alerts.
 * Updated via RabbitMQ events from telemetry; cleared on transfer completion.
 */
export interface ActiveAlertsProjection {
    upsertActiveAlert(alert: ActiveAlertSummary): Promise<void>;
    removeActiveAlert(alertId: string): Promise<void>;
    clearAlertsForTransfer(transferId: string): Promise<void>;
    listActive(): Promise<ActiveAlertSummary[]>;
}
