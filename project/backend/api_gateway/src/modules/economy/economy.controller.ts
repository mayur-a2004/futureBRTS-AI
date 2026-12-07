import { sendError } from '../../shared/utils/sendError';
import { Request, Response } from 'express';
import User from '../auth/user.model';
import SystemSettings from '../admin/settings.model';
import EconomyTransaction from './transaction.model';
import PaymentGateway from './payment-gateway.model';
import PricingPlan from './pricing-plan.model';
import { Invoice } from './invoice.model';
import PaymentOrder from './payment-order.model';
import { PaymentService } from './payment.service';
import { readSecret } from './paymentSecrets';
import { dailyRefreshAllowance } from '../../shared/middleware/token.middleware';
import Stripe from 'stripe';

export const getWalletStatus = async (req: any, res: Response) => {
    try {
        const user = await User.findById(req.user.id).select('firstName lastName email tokenBalance isPremium subscriptionTier adConsumptionCount subscriptionExpiresAt');

        // 🛡️ Auto-Seed Logic for Gateways and Plans
        const gatewayCount = await PaymentGateway.countDocuments();
        if (gatewayCount === 0) {
            // The rows are created, but WITHOUT any key and WITHOUT an invented UPI id: the owner
            // types the real ones in the admin screen. A gateway without a key stays inactive, so
            // no payment is ever pretended to work.
            await PaymentGateway.create([
                { provider: 'razorpay', name: 'Razorpay', isActive: false, metadata: { label: 'Razorpay / Cards / UPI', description: 'Secure Payment Gateway', icon: 'CreditCard' }, config: { apiKey: '', apiSecret: '' } },
                { provider: 'stripe', name: 'Stripe', isActive: false, metadata: { label: 'Stripe Global', description: 'Stripe Global Payments', icon: 'Globe' }, config: { apiKey: '', apiSecret: '' } },
                { provider: 'phonepe', name: 'PhonePe', isActive: false, metadata: { label: 'UPI / GPay / PhonePe', description: 'Direct Scan & Pay', icon: 'Smartphone' }, config: { upiId: '' } },
            ]);
        }

        const planCount = await PricingPlan.countDocuments();
        if (planCount === 0) {
            await PricingPlan.create([
                { tier: 'day', name: "24h Ultra", duration: "1 Day", price: 49, tokens: 2000, features: ['24h Unlimited Access', 'Pro Roadmap Sync'], isPopular: false, order: 1 },
                { tier: 'week', name: "Sprint Pro", duration: "1 Week", price: 249, tokens: 15000, features: ['7 Days Access', 'Priority Processing'], isPopular: false, order: 2 },
                { tier: 'monthly', name: "Master Builder", duration: "1 Month", price: 999, tokens: 75000, features: ['30 Days Premium', 'Deep Tech Access'], isPopular: true, order: 3 },
                { tier: '3_month', name: "Strategic Plan", duration: "3 Months", price: 2699, tokens: 250000, features: ['90 Days Power', 'Bulk Token Saving'], isPopular: false, order: 4 },
                { tier: 'yearly', name: "Architect Elite", duration: "1 Year", price: 8999, tokens: 1500000, features: ['365 Days Access', 'Developer API Early Access'], isPopular: false, order: 5 },
            ]);
        }

        const activeGateways = await PaymentGateway.find({ isActive: true }).select('provider metadata.label metadata.description metadata.icon config.upiId');
        const activePlans = await PricingPlan.find({ isActive: true }).sort({ order: 1 });
        const transactions = await EconomyTransaction.find({ userId: req.user.id }).sort({ timestamp: -1 }).limit(10);
        const invoices = await Invoice.find({ userId: req.user.id }).sort({ issuedAt: -1 }).limit(10);

        res.json({
            success: true,
            wallet: user,
            dailyRefreshAllowance: dailyRefreshAllowance(Boolean(user.isPremium)),
            activeGateways,
            activePlans,
            history: transactions,
            invoices
        });
    } catch (err: any) {
        sendError(res, err, 'economy');
    }
};

// The plans and the switched-on gateways, for a visitor who has not logged in (no wallet, no history).
export const getPublicPlans = async (_req: Request, res: Response) => {
    try {
        const activeGateways = await PaymentGateway.find({ isActive: true }).select('provider metadata.label metadata.description metadata.icon');
        const activePlans = await PricingPlan.find({ isActive: true }).sort({ order: 1 });
        res.json({ success: true, activeGateways, activePlans });
    } catch (err: any) {
        sendError(res, err, 'economy');
    }
};

export const createCheckout = async (req: any, res: Response) => {
    try {
        const { tier, gatewayProvider } = req.body;
        const user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ success: false, error: 'User not found' });

        const gateway = await PaymentGateway.findOne({ provider: gatewayProvider, isActive: true });
        if (!gateway) return res.status(400).json({ success: false, error: 'Payment gateway not available or inactive.' });

        // DYNAMISM: Fetch price from DB
        const plan = await PricingPlan.findOne({ tier, isActive: true });
        if (!plan) return res.status(400).json({ success: false, error: 'Plan not found or inactive.' });

        const amount = plan.price;
        const planTitle = `Future BRTS - ${plan.name}`;

        let providerResponse: any = {};

        if (gatewayProvider === 'razorpay') {
            // the key id is public (the checkout page of Razorpay shows it); the secret is not sent
            const keyId = readSecret(gateway.config?.apiKey || '');
            if (!keyId) return res.status(501).json({ success: false, error: 'The Razorpay key id is not saved.' });
            const order = await PaymentService.createRazorpayOrder(amount);
            await PaymentOrder.create({ userId: user._id, provider: 'razorpay', orderRef: String(order.id), tier: plan.tier, amount });
            providerResponse = {
                orderId: order.id,
                key: keyId,
                amount: order.amount,
                currency: order.currency,
                name: "Future BRTS",
                description: planTitle,
                prefill: {
                    name: `${user.firstName} ${user.lastName}`,
                    email: user.email
                }
            };
        }
        else if (gatewayProvider === 'stripe') {
            const successUrl = `${process.env.FRONTEND_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`;
            const cancelUrl = `${process.env.FRONTEND_URL}/pricing`;
            const session = await PaymentService.createStripeSession(amount, planTitle, user.email, successUrl, cancelUrl);
            await PaymentOrder.create({ userId: user._id, provider: 'stripe', orderRef: String(session.id), tier: plan.tier, amount });
            providerResponse = {
                url: session.url,
                sessionId: session.id
            };
        }
        else if (gatewayProvider === 'phonepe' || gatewayProvider === 'gpay') {
            // A UPI payment counts only when the payee checks the UTR (or the bank statement);
            // that check is not built here, so UPI is not offered.
            return res.status(501).json({ success: false, code: 'NOT_CONFIGURED', error: 'NOT_CONFIGURED', message: 'UPI payment is not connected yet: it needs the payee to confirm each payment.' });
        }

        res.json({ success: true, provider: gatewayProvider, tier, ...providerResponse });
    } catch (err: any) {
        console.error("Checkout Error:", err);
        sendError(res, err, 'economy');
    }
};

export const verifyPayment = async (req: any, res: Response) => {
    try {
        const { provider, paymentId, orderId, signature, sessionId } = req.body || {};
        const user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ error: "User not found" });

        if (provider === 'phonepe' || provider === 'gpay') {
            // the payer's browser cannot confirm its own payment (this used to accept any "fb_txn_…" text)
            return res.status(501).json({ success: false, code: 'NOT_CONFIGURED', error: 'NOT_CONFIGURED', message: 'UPI payment is not connected yet: it needs the payee to confirm each payment.' });
        }
        if (provider !== 'razorpay' && provider !== 'stripe') return res.status(400).json({ success: false, error: 'Unknown payment provider.' });

        const gateway = await PaymentGateway.findOne({ provider, isActive: true });
        if (!gateway) return res.status(400).json({ error: "Gateway inactive" });

        // the order made at checkout fixes the plan; the tier in the request is not used
        const orderRef = String(provider === 'razorpay' ? orderId || '' : sessionId || '');
        if (!orderRef) return res.status(400).json({ success: false, error: 'The order of this payment is missing.' });
        const order = await PaymentOrder.findOne({ provider, orderRef, userId: user._id });
        if (!order) return res.status(404).json({ success: false, error: 'No checkout of yours has this order.' });
        if (order.status === 'PAID') return res.status(409).json({ success: false, error: 'This payment was already counted.' });
        const tier = order.tier;

        const plan = await PricingPlan.findOne({ tier });
        if (!plan) return res.status(400).json({ error: "Plan not found" });

        let verified = false;

        if (provider === 'razorpay') {
            const crypto = require('crypto');
            const secret = readSecret(gateway.config?.apiSecret || '');
            if (!secret) return res.status(501).json({ success: false, error: 'The Razorpay key secret is not saved.' });
            const hmac = crypto.createHmac('sha256', secret);
            hmac.update(orderRef + "|" + String(paymentId || ''));
            const expected = Buffer.from(hmac.digest('hex'));
            const given = Buffer.from(String(signature || ''));
            verified = !!paymentId && given.length === expected.length && crypto.timingSafeEqual(given, expected);
        }
        else if (provider === 'stripe') {
            const secret = readSecret(gateway.config?.apiSecret || '');
            if (!secret) return res.status(501).json({ success: false, error: 'The Stripe key secret is not saved.' });
            const stripe = new Stripe(secret, { apiVersion: '2025-01-27' as any });
            const session = await stripe.checkout.sessions.retrieve(orderRef);
            verified = session.payment_status === 'paid' && Number(session.amount_total || 0) >= Math.round(order.amount * 100);
        }

        if (!verified) {
            return res.status(400).json({ success: false, error: "Payment verification failed" });
        }

        // one payment is counted once: PENDING → PAID in one step, before anything is given
        const paidRef = String(provider === 'razorpay' ? paymentId : orderRef);
        const claimed = await PaymentOrder.findOneAndUpdate(
            { _id: order._id, status: 'PENDING' },
            { $set: { status: 'PAID', paymentId: paidRef, paidAt: new Date() } },
            { new: true }
        ).catch(() => null);
        if (!claimed) return res.status(409).json({ success: false, error: 'This payment was already counted.' });

        // --- SUCCESS LOGIC (DYNAMISM: Use Tokens from Plan) ---
        const bonusTokens = plan.tokens;

        const expiry = new Date();
        if (tier === 'day') expiry.setDate(expiry.getDate() + 1);
        else if (tier === 'week') expiry.setDate(expiry.getDate() + 7);
        else if (tier === 'monthly') expiry.setMonth(expiry.getMonth() + 1);
        else if (tier === '3_month') expiry.setMonth(expiry.getMonth() + 3);
        else if (tier === '6_month') expiry.setMonth(expiry.getMonth() + 6);
        else if (tier === 'yearly') expiry.setFullYear(expiry.getFullYear() + 1);

        user.isPremium = true;
        user.subscriptionTier = tier as any;
        user.subscriptionExpiresAt = expiry;
        user.tokenBalance += bonusTokens;
        await user.save();

        // 1. Log Transaction
        await EconomyTransaction.create({
            userId: user._id,
            type: 'PURCHASE',
            amount: bonusTokens,
            description: `Pro Upgrade (${plan.name}) via ${provider}`,
            metadata: { planTier: tier, transactionId: paidRef, gatewayProvider: provider }
        });

        // 2. Generate Digital Invoice
        const cryptoLib = require('crypto');
        const invoiceNum = `INV-${Date.now()}-${cryptoLib.randomBytes(4).toString('hex').toUpperCase()}`;

        const newInvoice = await Invoice.create({
            invoiceNumber: invoiceNum,
            userId: user._id,
            transactionId: paidRef,
            planTier: tier,
            amount: plan.price,
            gateway: provider,
            expiresAt: expiry,
            billingDetails: {
                name: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
                email: user.email
            }
        });

        res.json({
            success: true,
            message: `Upgrade successful!`,
            newBalance: user.tokenBalance,
            expiresAt: expiry,
            invoice: newInvoice
        });

    } catch (err: any) {
        console.error("Verification Error:", err);
        sendError(res, err, 'economy');
    }
};

export const getTransactionHistory = async (req: any, res: Response) => {
    try {
        const invoices = await Invoice.find({ userId: req.user.id }).sort({ issuedAt: -1 });
        res.json({ success: true, invoices });
    } catch (err: any) {
        sendError(res, err, 'economy');
    }
};

export const rewardAdTokens = async (_req: any, res: Response) => {
    // No ad network is connected, so no ad is shown and nothing proves one was watched.
    // (This used to add 50 tokens on every call.)
    return res.status(501).json({ success: false, code: 'NOT_CONFIGURED', error: 'NOT_CONFIGURED', message: 'Sponsor videos are not connected, so no tokens are given for them.' });
};

export const economyController = {
    getPublicPlans,
    getWalletStatus,
    createCheckout,
    verifyPayment,
    getTransactionHistory,
    rewardAdTokens
};
