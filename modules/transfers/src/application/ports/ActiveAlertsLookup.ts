import type { ActiveAlertSummary } from './ActiveAlertSummary';

/** Reads active alerts from the local projection (telemetry events). */
export interface ActiveAlertsLookup {
    listActive(): Promise<ActiveAlertSummary[]>;
}
