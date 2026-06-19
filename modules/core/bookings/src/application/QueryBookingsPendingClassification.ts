import { BookingStatus, type Booking } from '../domain/Booking';

import type { BookingRepository } from './ports/BookingRepository';

export interface QueryBookingsPendingClassificationDeps {
    repository: BookingRepository;
}

/** F19 — reservas que esperan clasificación manual por el operador (cola durable en DB). */
export class QueryBookingsPendingClassification {
    constructor(private readonly deps: QueryBookingsPendingClassificationDeps) {}

    list(): Promise<Booking[]> {
        return this.deps.repository.findByStatus(BookingStatus.RequiresManualClassification);
    }
}
