import { Request, Response } from 'express';
import { ProcessPaymentUseCase } from '../../application/ProcessPaymentUseCase';

export class PaymentController {
    constructor(private readonly processPaymentUseCase: ProcessPaymentUseCase) {}

    async process(req: Request, res: Response): Promise<void> {
        try {
            const { amount, currency, customId, paymentMethodId } = req.body;

            if (typeof amount !== 'number' || !currency || !customId) {
                res.status(400).json({ error: 'Missing required fields: amount, currency, customId' });
                return;
            }

            const result = await this.processPaymentUseCase.execute({
                amount,
                currency,
                customId,
                paymentMethodId
            });

            res.status(200).json(result);
        } catch (error: any) {
            console.error('Error processing payment:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
}
