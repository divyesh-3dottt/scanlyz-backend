import { Request, Response } from "express";
import { sendEmail } from "../utils/mailer";
import { generateContactFormEmail } from "../utils/emailTemplates";
import { sendResponse } from "../utils/ApiResponse";
import { logger } from "../utils/logger";

export const handleContactForm = async (req: Request, res: Response) => {
  try {
    const { name, email, subject, message } = req.body;

    if (!name || !email || !subject || !message) {
      return sendResponse(res, 400, "All fields are required");
    }

    const adminEmail = process.env.ADMIN_EMAIL || "[EMAIL_ADDRESS]";
    const emailHtml = generateContactFormEmail(name, email, subject, message);

    await sendEmail(adminEmail, `New Contact Form Submission: ${subject}`, emailHtml);

    return sendResponse(res, 200, "Message sent successfully");
  } catch (error) {
    logger.error("Error in handleContactForm:", error);
    return sendResponse(res, 500, "Internal server error");
  }
};
