import type { ActiveAlertSummary } from '../application/ports/ActiveAlertSummary';
import type { ActiveAlertsProjection } from '../application/ports/ActiveAlertsProjection';

export class InMemoryActiveAlertsProjection implements ActiveAlertsProjection {
    private readonly alerts = new Map<string, ActiveAlertSummary>();

    async upsertActiveAlert(alert: ActiveAlertSummary): Promise<void> {
        this.alerts.set(alert.id, alert);
    }

    async removeActiveAlert(alertId: string): Promise<void> {
        this.alerts.delete(alertId);
    }

    async clearAlertsForTransfer(transferId: string): Promise<void> {
        for (const [id, alert] of this.alerts) {
            if (alert.transferId === transferId) {
                this.alerts.delete(id);
            }
        }
    }

    async listActive(): Promise<ActiveAlertSummary[]> {
        return [...this.alerts.values()];
    }
}
