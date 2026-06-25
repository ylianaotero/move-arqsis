/** Read model for F7: resources assigned to a booking (projected from transfers.assigned). */
export interface AssignedResources {
    transferId: string;
    vehicleId: string;
    driverId: string;
    assignedAt: Date;
}

export interface AssignedResourcesStore {
    set(bookingId: string, resources: AssignedResources): Promise<void>;
    get(bookingId: string): Promise<AssignedResources | null>;
}
