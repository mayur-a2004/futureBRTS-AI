import Razorpay from 'razorpay';
import Stripe from 'stripe';
import PaymentGateway from './payment-gateway.model';
import { readSecret } from './paymentSecrets';

export class PaymentService {
    private static async getGatewayConfig(provider: 'razorpay' | 'stripe' | 'phonepe') {
        const gateway = await PaymentGateway.findOne({ provider, isActive: true });
        if (!gateway) throw new Error(`${provider} gateway is not active or configured.`);
        return gateway.config;
    }

    // 💳 Razorpay Core
    static async createRazorpayOrder(amount: number, currency: string = 'INR') {
        const config = await this.getGatewayConfig('razorpay');
        // the keys are sealed in the database; they are opened here and never leave the server
        const keyId = readSecret(config.apiKey || '');
        const keySecret = readSecret(config.apiSecret || '');
        if (!keyId || !keySecret) {
            throw new Error('Razorpay is switched on but its key id or key secret is not saved.');
        }
        const instance = new Razorpay({
            key_id: keyId,
            key_secret: keySecret,
        });

        const options = {
            amount: Math.round(amount * 100), // convert to paisa
            currency,
            receipt: `receipt_${Date.now()}`,
        };

        return await instance.orders.create(options);
    }

    // 🌍 Stripe Core
    static async createStripeSession(amount: number, planTitle: string, userEmail: string, successUrl: string, cancelUrl: string) {
        const config = await this.getGatewayConfig('stripe');
        const secret = readSecret(config.apiSecret || '');
        if (!secret) throw new Error('Stripe is switched on but its key secret is not saved.');
        const stripe = new Stripe(secret, { apiVersion: '2025-01-27' as any });

        return await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            line_items: [{
                price_data: {
                    currency: 'usd',
                    product_data: { name: planTitle },
                    unit_amount: Math.round(amount * 100),
                },
                quantity: 1,
            }],
            mode: 'payment',
            customer_email: userEmail,
            success_url: successUrl,
            cancel_url: cancelUrl,
        });
    }

    // 📲 UPI Dynamic Generator
    static async generateUPILink(amount: number, reference: string) {
        const config = await this.getGatewayConfig('phonepe'); // Using phonepe provider for general UPI
        const upiId = config.upiId;
        if (!upiId) throw new Error('The UPI id is not saved.');
        const merchantName = "Future BRTS";

        // formats for BharatPe/PhonePe/GPay deep links
        const upiString = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(merchantName)}&am=${amount}&cu=INR&tn=${encodeURIComponent(reference)}`;
        return {
            upiId,
            upiUrl: upiString,
            amount,
            reference
        };
    }
}
