import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import db from "../config/db";
import { logger } from "../utils/logger";
import { OAuth2Client } from "google-auth-library";
import { sendEmail } from "../utils/mailer";
import { generateOtpEmail } from "../utils/emailTemplates";
import { createApiError } from "../utils/ApiError";
import { sendResponse } from "../utils/ApiResponse";
import { RequestVerifySchema, VerifyOtpSchema, IRequestVerifyInput, IVerifyOtpInput } from "../models";

const JWT_SECRET = process.env.JWT_SECRET || "access_secret_risk_2026";
const ACCESS_TOKEN_EXPIRY = "1h";
const REFRESH_TOKEN_EXPIRY = "7d";

// 🛠️ Helper to generate both tokens
const generateTokens = async (userId: string, email: string) => {
    const accessToken = jwt.sign({ userId, email }, JWT_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRY });
    const refreshToken = jwt.sign({ userId, email }, JWT_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRY });

    // Store refresh token in DB
    await db.user.update({
        where: { id: userId },
        data: { refresh_token: refreshToken }
    });

    return { accessToken, refreshToken };
};

export const requestVerify = async (req: Request, res: Response): Promise<void> => {
    try {
        const validatedData = RequestVerifySchema.safeParse(req.body);

        if (!validatedData.success) {
            throw createApiError(400, (validatedData.error as any).errors[0].message);
        }

        const { email, captchaToken }: IRequestVerifyInput = validatedData.data;

        if (!captchaToken && process.env.NODE_ENV !== "development") {
            throw createApiError(400, "Captcha verification is required");
        }

        // Verify Captcha with Google
        if (captchaToken) {
            const secretKey = process.env.RECAPTCHA_SECRET_KEY;
            const verifyUrl = `https://www.google.com/recaptcha/api/siteverify?secret=${secretKey}&response=${captchaToken}`;

            const recaptchaRes = await fetch(verifyUrl, { method: "POST" });
            const recaptchaData = await recaptchaRes.json();

            if (!recaptchaData.success) {
                throw createApiError(400, "Invalid Captcha. Please try again.");
            }
        }

        // Generate a random 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        console.log("OTP:", otp);
        // Set expiry to 5 minutes from now
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        // Check if user exists
        const user = await db.user.findUnique({
            where: { email },
            select: { id: true },
        });

        if (!user) {
            // New user, create them
            await db.user.create({
                data: {
                    email,
                    verify_token: otp,
                    verify_token_expires_at: expiresAt,
                    total_credits: 1, // Grant 1 credit on signup
                },
            });
            logger.info(`New user created for email: ${email}`);
        } else {
            // Existing user, update their OTP
            await db.user.update({
                where: { email },
                data: {
                    verify_token: otp,
                    verify_token_expires_at: expiresAt,
                },
            });
        }

        // Send the real email using Nodemailer
        const emailHtml = generateOtpEmail(otp);
        await sendEmail(email, "Your Scanlyz Verification Code", emailHtml);

        sendResponse(res, 200, "Verification code sent to email.");
    } catch (error) {
        throw error;
    }
};

export const verifyOtp = async (req: Request, res: Response): Promise<void> => {
    try {
        const validatedData = VerifyOtpSchema.safeParse(req.body);

        if (!validatedData.success) {
            throw createApiError(400, (validatedData.error as any).errors[0].message);
        }

        const { email, otp }: IVerifyOtpInput = validatedData.data;

        const user = await db.user.findUnique({
            where: { email },
            select: { id: true, verify_token: true, verify_token_expires_at: true },
        });

        if (!user) {
            throw createApiError(404, "User not found");
        }

        // Check if token matches
        if (user.verify_token !== otp) {
            throw createApiError(401, "Invalid verification code");
        }

        // Check expiry
        if (!user.verify_token_expires_at || new Date() > new Date(user.verify_token_expires_at)) {
            throw createApiError(401, "Verification code has expired");
        }

        // Token is valid, mark verified and nullify the token
        await db.user.update({
            where: { email },
            data: {
                is_verified: true,
                verify_token: null,
                verify_token_expires_at: null,
            },
        });

        // Generate Dual Tokens (Access + Refresh)
        const { accessToken, refreshToken } = await generateTokens(user.id, email);

        sendResponse(res, 200, "Authentication successful", {
            token: accessToken, // Frontend currently expects 'token'
            refreshToken,
            user: { id: user.id, email, is_verified: true },
        });
    } catch (error) {
        throw error;
    }
};

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

export const googleLogin = async (req: Request, res: Response): Promise<void> => {
    try {
        const { idToken, accessToken: googleAccessToken } = req.body;
        if (!idToken && !googleAccessToken) throw createApiError(400, "Google token is required");

        let email: string;

        if (idToken) {
            const ticket = await client.verifyIdToken({
                idToken,
                audience: process.env.GOOGLE_CLIENT_ID,
            });
            const payload = ticket.getPayload();
            if (!payload || !payload.email) {
                throw createApiError(401, "Invalid Google token payload.");
            }
            email = payload.email;
        } else {
            const userInfoRes = await fetch(`https://www.googleapis.com/oauth2/v3/userinfo?access_token=${googleAccessToken}`);
            if (!userInfoRes.ok) throw createApiError(401, "Failed to verify Google access token.");
            const payload = await userInfoRes.json() as any;
            if (!payload || !payload.email) throw createApiError(401, "Invalid Google user info response.");
            email = payload.email;
        }

        let user = await db.user.findUnique({
            where: { email },
            select: { id: true, email: true }
        });

        if (!user) {
            user = await db.user.create({
                data: { 
                    email, 
                    is_verified: true,
                    total_credits: 1, // Grant 1 credit on signup
                },
                select: { id: true, email: true }
            });
            logger.info(`New user created via Google login: ${email}`);
        }

        const { accessToken, refreshToken } = await generateTokens(user.id, email);

        sendResponse(res, 200, "Google authentication successful", {
            token: accessToken,
            refreshToken,
            user: { id: user.id, email, is_verified: true },
        });
    } catch (error: any) {
        logger.error("Google verify token failed", error);
        throw createApiError(401, "Google verification failed.");
    }
};

/**
 * 🔄 Refresh Access Token
 */
export const refreshToken = async (req: Request, res: Response): Promise<void> => {
    try {
        const { refreshToken } = req.body;
        if (!refreshToken) throw createApiError(401, "Refresh token is required");

        // Verify the refresh token
        let payload: any;
        try {
            payload = jwt.verify(refreshToken, JWT_SECRET);
        } catch (e) {
            throw createApiError(403, "Invalid or expired refresh token");
        }

        // Check if token exists in DB for this user
        const user = await db.user.findUnique({
            where: { id: payload.userId },
            select: { id: true, email: true, refresh_token: true }
        });

        if (!user || user.refresh_token !== refreshToken) {
            throw createApiError(403, "Token revocation check failed. Relogin required.");
        }

        // Generate new access token
        const { accessToken, refreshToken: newRefreshToken } = await generateTokens(user.id, user.email);

        sendResponse(res, 200, "Tokens refreshed successfully", {
            token: accessToken,
            refreshToken: newRefreshToken
        });
    } catch (error) {
        throw error;
    }
};

/**
 * Gets the current authenticated user profile and credits.
 */
export const getMe = async (req: any, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        const user = await db.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, total_credits: true, used_credits: true, is_verified: true }
        });

        if (!user) throw createApiError(404, "User not found");

        const availableCredits = (user.total_credits || 0) - (user.used_credits || 0);

        sendResponse(res, 200, "User profile retrieved", {
            ...user,
            availableCredits
        });
    } catch (error) {
        throw error;
    }
};
