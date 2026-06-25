import type { GpsPosition } from '../../domain/GpsPosition';
import type { ActiveTransferSummary } from './ActiveTransferLookup';

export interface GpsSituationDetectorInput {
    position: GpsPosition;
    transfer: ActiveTransferSummary;
}

/** Detect and persist alert situations for an active transfer. */
export interface GpsSituationDetector {
    execute(input: GpsSituationDetectorInput): Promise<void>;
}
