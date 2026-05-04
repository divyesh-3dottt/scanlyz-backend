import { BrevoClient } from "@getbrevo/brevo";
import nodemailer from "nodemailer";
import { logger } from "./logger";

// Brevo SMTP Transporter (Fallback/Legacy for SMTP keys)
const brevoTransporter = nodemailer.createTransport({
  host: "smtp-relay.brevo.com",
  port: 587,
  auth: {
    user: process.env.BREVO_USER,
    pass: process.env.BREVO_API_KEY,
  },
});

// Brevo API Client (Recommended for modern API keys)
const brevoClient = new BrevoClient({
  apiKey: process.env.BREVO_API_KEY || "",
});

export const sendEmail = async (to: string, subject: string, html: string) => {
  const fromAddress = process.env.ADMIN_EMAIL || "no-reply@scanlyz.com";
  const fromName = "Scanlyz";
  const apiKey = process.env.BREVO_API_KEY || "";

  try {
    // If it's a v3 API key (starts with xkeysib), use the API for 100% reliability in production
    if (apiKey.startsWith("xkeysib")) {
      const result = await brevoClient.transactionalEmails.sendTransacEmail({
        subject: subject,
        htmlContent: html,
        sender: { name: fromName, email: fromAddress },
        to: [{ email: to }],
      });
      logger.info(`Email sent via Brevo API to ${to}: ${result.messageId}`);
      return result;
    } else {
      // Use SMTP for keys starting with xsmtpsib (like your testing credentials)
      const mailOptions = {
        from: `"${fromName}" <${fromAddress}>`,
        to,
        subject,
        html,
      };

      const info = await brevoTransporter.sendMail(mailOptions);
      logger.info(`Email sent via Brevo SMTP to ${to}: ${info.messageId}`);
      return info;
    }
  } catch (error) {
    logger.error(`Fatal error sending email to ${to}:`, error);
    throw error;
  }
};
