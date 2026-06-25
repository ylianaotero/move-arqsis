import type {
    AssignableDriver,
    AssignableDriverLookup,
} from '../application/ports/AssignableDriverLookup';

export class InMemoryAssignableDriverLookup implements AssignableDriverLookup {
    private readonly drivers = new Map<string, AssignableDriver>();

    constructor(seed: AssignableDriver[] = []) {
        for (const driver of seed) {
            this.drivers.set(driver.id, driver);
        }
    }

    async findById(driverId: string): Promise<AssignableDriver | null> {
        return this.drivers.get(driverId) ?? null;
    }
}
