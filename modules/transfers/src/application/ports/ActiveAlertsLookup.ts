import type { ActiveAlertSummary } from './ActiveAlertSummary';

/** Reads active alerts from telemetry for operator monitoring (F18 v2). */
export interface ActiveAlertsLookup {
    listActive(): Promise<ActiveAlertSummary[]>;
}
