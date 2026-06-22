import type { Pool } from 'pg';

import type { ActiveAlertSummary } from '../application/ports/ActiveAlertSummary';
import type { ActiveAlertsProjection } from '../application/ports/ActiveAlertsProjection';

interface ProjectedAlertRow {
    alert_id: string;
    transfer_id: string;
    alert_type: string;
    description: string;
    triggered_at: Date;
}

export class PostgresActiveAlertsProjection implements ActiveAlertsProjection {
    constructor(private readonly pool: Pool) {}

    async upsertActiveAlert(alert: ActiveAlertSummary): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO projected_active_alerts (
                alert_id, transfer_id, alert_type, description, triggered_at
            ) VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (alert_id) DO UPDATE SET
                transfer_id = EXCLUDED.transfer_id,
                alert_type = EXCLUDED.alert_type,
                description = EXCLUDED.description,
                triggered_at = EXCLUDED.triggered_at
            `,
            [
                alert.id,
                alert.transferId,
                alert.type,
                alert.description,
                alert.triggeredAt,
            ]
        );
    }

    async removeActiveAlert(alertId: string): Promise<void> {
        await this.pool.query(`DELETE FROM projected_active_alerts WHERE alert_id = $1`, [alertId]);
    }

    async clearAlertsForTransfer(transferId: string): Promise<void> {
        await this.pool.query(`DELETE FROM projected_active_alerts WHERE transfer_id = $1`, [
            transferId,
        ]);
    }

    async listActive(): Promise<ActiveAlertSummary[]> {
        const result = await this.pool.query<ProjectedAlertRow>(
            `
            SELECT alert_id, transfer_id, alert_type, description, triggered_at
            FROM projected_active_alerts
            ORDER BY triggered_at DESC, alert_id DESC
            `
        );

        return result.rows.map(mapRow);
    }
}

function mapRow(row: ProjectedAlertRow): ActiveAlertSummary {
    return {
        id: row.alert_id,
        transferId: row.transfer_id,
        type: row.alert_type,
        description: row.description,
        triggeredAt: row.triggered_at,
    };
}
