import pg from 'pg';
import { Payment, PaymentStatus } from '../../domain/Payment';
import { PaymentRepository } from '../../domain/PaymentRepository';

export class PostgresPaymentRepository implements PaymentRepository {
    constructor(private readonly pool: pg.Pool) {}

    async save(payment: Payment): Promise<void> {
        const query = `
            INSERT INTO public.payments (
                id, created_at, updated_at, amount, currency, 
                payment_method_id, status, authorization_code, 
                custom_id, external_id, operation_message
            ) VALUES (
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
            )
        `;
        const values = [
            payment.id,
            payment.createdAt,
            payment.updatedAt,
            payment.amount,
            payment.currency,
            payment.paymentMethodId || null,
            payment.status,
            payment.authorizationCode || null,
            payment.customId,
            payment.externalId || null,
            payment.operationMessage || null,
        ];
        await this.pool.query(query, values);
    }

    async findById(id: string): Promise<Payment | null> {
        const query = `SELECT * FROM public.payments WHERE id = $1`;
        const result = await this.pool.query(query, [id]);
        if (result.rows.length === 0) return null;
        return this.mapRowToPayment(result.rows[0]);
    }

    async findByExternalId(externalId: string): Promise<Payment | null> {
        const query = `SELECT * FROM public.payments WHERE external_id = $1`;
        const result = await this.pool.query(query, [externalId]);
        if (result.rows.length === 0) return null;
        return this.mapRowToPayment(result.rows[0]);
    }

    async update(payment: Payment): Promise<void> {
        const query = `
            UPDATE public.payments SET 
                updated_at = $1, 
                status = $2, 
                authorization_code = $3, 
                external_id = $4, 
                operation_message = $5
            WHERE id = $6
        `;
        const values = [
            payment.updatedAt,
            payment.status,
            payment.authorizationCode || null,
            payment.externalId || null,
            payment.operationMessage || null,
            payment.id,
        ];
        await this.pool.query(query, values);
    }

    private mapRowToPayment(row: any): Payment {
        return Payment.reconstitute({
            id: row.id,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            amount: parseFloat(row.amount),
            currency: row.currency,
            paymentMethodId: row.payment_method_id || undefined,
            status: row.status as PaymentStatus,
            authorizationCode: row.authorization_code || undefined,
            customId: row.custom_id,
            externalId: row.external_id || undefined,
            operationMessage: row.operation_message || undefined,
        });
    }
}
