import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import PaymentGateway from '../modules/economy/payment-gateway.model';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const updateKeys = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/future_db');
        console.log("Connected to MongoDB...");

        // The key comes from the .env of the owner. It never sits in the code and is never printed.
        const apiKey = String(process.env.RAZORPAY_KEY || '').trim();
        const apiSecret = String(process.env.RAZORPAY_SECRET || '').trim();
        if (!apiKey || !apiSecret) {
            console.error('❌ RAZORPAY_KEY and RAZORPAY_SECRET must be in the .env of the owner. Nothing was changed.');
            process.exit(1);
        }
        const razorpayKeys = { apiKey, apiSecret };

        const result = await PaymentGateway.findOneAndUpdate(
            { provider: 'razorpay' },
            {
                config: razorpayKeys,
                isActive: true,
                name: 'Razorpay',
                metadata: {
                    label: 'Razorpay / Cards / UPI',
                    description: 'Secure Payment Gateway',
                    icon: 'CreditCard'
                }
            },
            { upsert: true, new: true }
        );

        console.log("✅ Razorpay Keys Updated Successfully in Database!");
        console.log("Provider:", result.provider);
        console.log("API Key Set:", String(result.config.apiKey || '').slice(0, 4) + '…' + String(result.config.apiKey || '').slice(-4));

        process.exit(0);
    } catch (err) {
        console.error("❌ Error updating keys:", err);
        process.exit(1);
    }
};

updateKeys();
