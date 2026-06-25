import { Role } from '@move/shared/domain';

import type { AssignableDriver } from '../../src/application/ports/AssignableDriverLookup';
import { InMemoryAssignableDriverLookup } from '../../src/infrastructure/InMemoryAssignableDriverLookup';

const DEFAULT_TEST_DRIVERS: AssignableDriver[] = [
    { id: 'driver-laura', name: 'Laura Silva', role: Role.Driver, isActive: true },
    { id: 'driver-1', name: 'Driver One', role: Role.Driver, isActive: true },
    { id: 'driver-2', name: 'Driver Two', role: Role.Driver, isActive: true },
    { id: 'driver-other', name: 'Other Driver', role: Role.Driver, isActive: true },
    { id: 'driver-shared', name: 'Shared Driver', role: Role.Driver, isActive: true },
    { id: 'driver-clean', name: 'Clean Driver', role: Role.Driver, isActive: true },
    { id: 'driver-f12-e2e', name: 'F12 E2E Driver', role: Role.Driver, isActive: true },
    { id: 'driver-f12-ref', name: 'F12 Ref Driver', role: Role.Driver, isActive: true },
    { id: 'driver-query', name: 'Query Driver', role: Role.Driver, isActive: true },
];

export function createTestAssignableDriverLookup(
    extra: AssignableDriver[] = []
): InMemoryAssignableDriverLookup {
    return new InMemoryAssignableDriverLookup([...DEFAULT_TEST_DRIVERS, ...extra]);
}
