
import { Request, Response } from 'express';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import prisma from '../config/db';
import { getPricingByCountry, getAmountForPlan, PlanType } from '../utils/pricing';
import { logger } from '../utils/logger';

import { sendResponse } from '../utils/ApiResponse';

const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID || '',
    key_secret: process.env.RAZORPAY_KEY_SECRET || '',
});

export const createOrder = async (req: Request, res: Response): Promise<void> => {
    try {
        const { plan, countryCode } = req.body;
        const userId = (req as any).user?.userId;
        if (!userId) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }

        const pricing = getPricingByCountry(countryCode);
        const amount = getAmountForPlan(plan as PlanType, pricing);

        if (amount === 0) {
            res.status(400).json({ error: 'Invalid plan' });
            return;
        }

        const options = {
            amount: amount, // in smallest unit
            currency: pricing.currency,
            receipt: `receipt_${Date.now()}_${userId.slice(0, 8)}`,
            notes: {
                userId,
                plan,
            }
        };

        const rzpOrder = await razorpay.orders.create(options);

        // Store the pending payment in our DB
        await prisma.payment.create({
            data: {
                user_id: userId,
                order_id: rzpOrder.id,
                amount: amount,
                currency: pricing.currency,
                plan_type: plan,
                status: 'pending'
            }
        });

        sendResponse(res, 201, "Order created successfully", {
            orderId: rzpOrder.id,
            amount,
            currency: pricing.currency,
            keyId: process.env.RAZORPAY_KEY_ID
        });

    } catch (error) {
        logger.error('Error creating Razorpay order:', error);
        res.status(500).json({ error: 'Failed to create payment order' });
    }
};

export const verifyPayment = async (req: Request, res: Response): Promise<void> => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
        const userId = (req as any).user?.userId;

        if (!userId) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }

        // 🛡️ Verify Signature
        const sign = razorpay_order_id + "|" + razorpay_payment_id;
        const expectedSign = crypto
            .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET || "")
            .update(sign.toString())
            .digest("hex");

        if (razorpay_signature !== expectedSign) {
            res.status(400).json({ error: 'Invalid payment signature' });
            return;
        }

        // 💎 Payment is legitimate. Fulfill the order.
        const payment = await prisma.payment.findUnique({
            where: { order_id: razorpay_order_id }
        });

        if (!payment) {
            res.status(404).json({ error: 'Payment record not found' });
            return;
        }

        await prisma.$transaction(async (tx) => {
            // 1. Update Payment Record
            await tx.payment.update({
                where: { id: payment.id },
                data: {
                    payment_id: razorpay_payment_id,
                    status: 'captured'
                }
            });

            // 2. Fulfill based on plan (Grant Credits)
            let creditsToGrant = 0;
            if (payment.plan_type === 'single_report') {
                creditsToGrant = 1;
            } else if (payment.plan_type === 'agency_starter') {
                creditsToGrant = 10;
            } else if (payment.plan_type === 'agency_growth') {
                creditsToGrant = 50;
            }

            if (creditsToGrant > 0) {
                await tx.user.update({
                    where: { id: userId },
                    data: {
                        total_credits: { increment: creditsToGrant },
                        current_plan: payment.plan_type,
                        plan_activated_at: new Date()
                    }
                });
            }
        });

        sendResponse(res, 200, "Payment verified successfully", { success: true });

    } catch (error) {
        logger.error('Error verifying Razorpay payment:', error);
        res.status(500).json({ error: 'Payment verification failed' });
    }
};
