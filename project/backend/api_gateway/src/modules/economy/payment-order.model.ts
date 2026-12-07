import mongoose, { Schema, Document } from 'mongoose';

// One checkout = one order. The plan, the amount and the person are fixed here when the checkout
// starts, so the payment answer from the browser can never choose another (dearer) plan, and one
// payment can be used only once (status PENDING → PAID in one atomic step).
export interface IPaymentOrder extends Document {
    userId: mongoose.Types.ObjectId;
    provider: 'razorpay' | 'stripe';
    orderRef: string;        // Razorpay order id / Stripe checkout session id
    tier: string;
    amount: number;          // in rupees, from the plan at checkout time
    status: 'PENDING' | 'PAID';
    paymentId?: string;
    paidAt?: Date | null;
}

const PaymentOrderSchema = new Schema<IPaymentOrder>({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: String, enum: ['razorpay', 'stripe'], required: true },
    orderRef: { type: String, required: true, unique: true },
    tier: { type: String, required: true },
    amount: { type: Number, required: true },
    status: { type: String, enum: ['PENDING', 'PAID'], default: 'PENDING', index: true },
    paymentId: { type: String },
    paidAt: { type: Date, default: null },
}, { timestamps: true, collection: 'payment_orders' });

PaymentOrderSchema.index({ provider: 1, paymentId: 1 }, { unique: true, partialFilterExpression: { paymentId: { $type: 'string' } } });

export default (mongoose.models.PaymentOrder as mongoose.Model<IPaymentOrder>) || mongoose.model<IPaymentOrder>('PaymentOrder', PaymentOrderSchema);
