import type {
    AssignedResources,
    AssignedResourcesStore,
} from '../application/ports/AssignedResourcesStore';

export class InMemoryAssignedResourcesStore implements AssignedResourcesStore {
    private readonly byBookingId = new Map<string, AssignedResources>();

    async set(bookingId: string, resources: AssignedResources): Promise<void> {
        this.byBookingId.set(bookingId, resources);
    }

    async get(bookingId: string): Promise<AssignedResources | null> {
        return this.byBookingId.get(bookingId) ?? null;
    }
}
