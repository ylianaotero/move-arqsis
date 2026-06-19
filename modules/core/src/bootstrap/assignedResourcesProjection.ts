export interface AssignedResources {
    vehicleId: string;
    driverId: string;
    assignedAt: string;
}

/** Read model for F7: resources assigned to a booking (projected from transfers.assigned). */
export class AssignedResourcesProjection {
    private readonly byBookingId = new Map<string, AssignedResources>();

    set(bookingId: string, resources: AssignedResources): void {
        this.byBookingId.set(bookingId, resources);
    }

    get(bookingId: string): AssignedResources | null {
        return this.byBookingId.get(bookingId) ?? null;
    }
}
