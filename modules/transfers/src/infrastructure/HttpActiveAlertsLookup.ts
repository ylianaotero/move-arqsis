import type { ActiveAlertSummary } from '../application/ports/ActiveAlertSummary';
import type { ActiveAlertsLookup } from '../application/ports/ActiveAlertsLookup';

interface TelemetryAlertsResponse {
    alerts: Array<{
        id: string;
        transferId: string;
        type: string;
        description: string;
        triggeredAt: string;
    }>;
}

/** F18 v2: HTTP client to telemetry `GET /telemetry/alerts?status=active`. */
export class HttpActiveAlertsLookup implements ActiveAlertsLookup {
    constructor(private readonly telemetryBaseUrl: string) {}

    async listActive(): Promise<ActiveAlertSummary[]> {
        const base = this.telemetryBaseUrl.replace(/\/$/, '');
        const url = `${base}/telemetry/alerts?status=active`;

        try {
            const response = await fetch(url);
            if (!response.ok) {
                console.warn(
                    `[transfers] Failed to load active alerts from telemetry (${response.status}).`
                );
                return [];
            }

            const body = (await response.json()) as TelemetryAlertsResponse;
            return (body.alerts ?? []).map((alert) => ({
                id: alert.id,
                transferId: alert.transferId,
                type: alert.type,
                description: alert.description,
                triggeredAt: new Date(alert.triggeredAt),
            }));
        } catch (error) {
            console.warn('[transfers] Telemetry alerts lookup failed:', error);
            return [];
        }
    }
}
