export enum PaymentStatus {
    CREATED = 'CREATED',
    PENDING = 'PENDING',
    APPROVED = 'APPROVED',
    REJECTED = 'REJECTED',
    ERROR = 'ERROR'
}

export interface PaymentProps {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    amount: number; // Decimal exacto, ej. 150.50
    currency: string; // ISO 4217, ej. USD
    paymentMethodId?: string;
    status: PaymentStatus;
    authorizationCode?: string;
    customId: string; // ID del dominio que llama (ej. bookingId)
    externalId?: string; // ID de Stripe (ej. pi_12345)
    operationMessage?: string;
}

export class Payment {
    private props: PaymentProps;

    private constructor(props: PaymentProps) {
        this.props = props;
    }

    public static create(props: Omit<PaymentProps, 'id' | 'createdAt' | 'updatedAt' | 'status'> & { id: string }): Payment {
        const now = new Date();
        return new Payment({
            ...props,
            createdAt: now,
            updatedAt: now,
            status: PaymentStatus.CREATED,
        });
    }

    public static reconstitute(props: PaymentProps): Payment {
        return new Payment(props);
    }

    public get id(): string { return this.props.id; }
    public get createdAt(): Date { return this.props.createdAt; }
    public get updatedAt(): Date { return this.props.updatedAt; }
    public get amount(): number { return this.props.amount; }
    public get currency(): string { return this.props.currency; }
    public get paymentMethodId(): string | undefined { return this.props.paymentMethodId; }
    public get status(): PaymentStatus { return this.props.status; }
    public get authorizationCode(): string | undefined { return this.props.authorizationCode; }
    public get customId(): string { return this.props.customId; }
    public get externalId(): string | undefined { return this.props.externalId; }
    public get operationMessage(): string | undefined { return this.props.operationMessage; }

    public markAsPending(externalId: string): void {
        this.props.status = PaymentStatus.PENDING;
        this.props.externalId = externalId;
        this.props.updatedAt = new Date();
    }

    public markAsApproved(externalId: string, authorizationCode?: string): void {
        this.props.status = PaymentStatus.APPROVED;
        this.props.externalId = externalId;
        this.props.authorizationCode = authorizationCode;
        this.props.operationMessage = 'Payment approved';
        this.props.updatedAt = new Date();
    }

    public markAsRejected(operationMessage: string, externalId?: string): void {
        this.props.status = PaymentStatus.REJECTED;
        if (externalId) this.props.externalId = externalId;
        this.props.operationMessage = operationMessage;
        this.props.updatedAt = new Date();
    }

    public markAsError(operationMessage: string): void {
        this.props.status = PaymentStatus.ERROR;
        this.props.operationMessage = operationMessage;
        this.props.updatedAt = new Date();
    }
}
