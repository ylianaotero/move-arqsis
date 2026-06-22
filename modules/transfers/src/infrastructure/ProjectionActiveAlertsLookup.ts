import type { ActiveAlertSummary } from '../application/ports/ActiveAlertSummary';
import type { ActiveAlertsLookup } from '../application/ports/ActiveAlertsLookup';
import type { ActiveAlertsProjection } from '../application/ports/ActiveAlertsProjection';

/** Reads active alerts from the local projection. */
export class ProjectionActiveAlertsLookup implements ActiveAlertsLookup {
    constructor(private readonly projection: ActiveAlertsProjection) {}

    async listActive(): Promise<ActiveAlertSummary[]> {
        return this.projection.listActive();
    }
}
