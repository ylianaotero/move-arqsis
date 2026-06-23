/** Active alert row from telemetry (F18 v2 enrichment). */
export interface ActiveAlertSummary {
    id: string;
    transferId: string;
    type: string;
    description: string;
    triggeredAt: Date;
}
