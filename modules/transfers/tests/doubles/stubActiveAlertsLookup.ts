import type { ActiveAlertSummary } from '../../src/application/ports/ActiveAlertSummary';
import type { ActiveAlertsLookup } from '../../src/application/ports/ActiveAlertsLookup';

export class StubActiveAlertsLookup implements ActiveAlertsLookup {
    constructor(private alerts: ActiveAlertSummary[] = []) {}

    setAlerts(alerts: ActiveAlertSummary[]): void {
        this.alerts = alerts;
    }

    async listActive(): Promise<ActiveAlertSummary[]> {
        return this.alerts;
    }
}
