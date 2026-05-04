
import { Router } from 'express';
import { createOrder, verifyPayment } from '../controllers/payment.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();

// Secure all payment routes
router.use(requireAuth);

// Create a new Razorpay order
router.post('/create-order', createOrder);

// Verify the payment signature and fulfill order
router.post('/verify', verifyPayment);

export default router;
