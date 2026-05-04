import { Router } from "express";
import { requestVerify, verifyOtp, googleLogin, getMe, refreshToken } from "../controllers/auth.controller";
import { requireAuth } from "../middleware/auth";

const authRouter = Router();

// Endpoint to request an OTP / Magic Link
authRouter.post("/request-verify", requestVerify);

// Endpoint to verify the OTP and get a JWT
authRouter.post("/verify", verifyOtp);

// Mock Google Login / SSO Endpoint
authRouter.post("/google-login", googleLogin);

// Refresh access token using refresh token
authRouter.post("/refresh-tokens", refreshToken);

// Get current user profile and credits
authRouter.get("/me", requireAuth, getMe);

export default authRouter;
