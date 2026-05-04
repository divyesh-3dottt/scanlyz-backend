
import { Request, Response } from 'express';
import prisma from '../config/db';
import { logger } from '../utils/logger';

export const getBillingHistory = async (req: Request, res: Response) => {
    const userId = (req as any).user?.userId;

    if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
    }

    try {
        const payments = await prisma.payment.findMany({
            where: { user_id: userId, status: 'captured' },
            orderBy: { created_at: 'desc' }
        });

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                total_credits: true,
                used_credits: true,
                current_plan: true,
                plan_activated_at: true
            }
        });

        res.status(200).json({
            success: true,
            data: {
                payments,
                user: {
                    ...user,
                    remaining_credits: (user?.total_credits || 0) - (user?.used_credits || 0)
                }
            }
        });

    } catch (error) {
        logger.error('Error fetching billing history:', error);
        res.status(500).json({ error: 'Failed to fetch billing history' });
    }
};
