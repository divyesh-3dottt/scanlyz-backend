
import { Router } from 'express';
import { getBillingHistory } from '../controllers/billing.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();

// Secure all billing routes
router.use(requireAuth);

// Get current plan and payment history
router.get('/history', getBillingHistory);

export default router;
