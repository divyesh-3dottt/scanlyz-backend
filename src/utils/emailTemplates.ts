const BRAND_PRIMARY = "#0D9488"; // Teal
const BRAND_SECONDARY = "#F59E0B"; // Amber
const BG_COLOR = "#F8FAFC";
const TEXT_DARK = "#0F172A";
const TEXT_MUTED = "#475569";

/**
 * Premium email wrapper with dual-color branding and high-end typography.
 */
const emailWrapper = (content: string, previewText: string) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Scanlyz Security</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap');
        body { font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, system-ui, sans-serif; margin: 0; padding: 0; background-color: ${BG_COLOR}; color: ${TEXT_DARK}; line-height: 1.6; }
        .wrapper { background-color: ${BG_COLOR}; padding: 40px 20px; }
        .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.05), 0 10px 10px -5px rgba(0, 0, 0, 0.02); border: 1px solid #eef2f6; }
        .header { background: #ffffff; padding: 40px 48px; text-align: left; border-bottom: 1px solid #f1f5f9; }
        .logo { font-size: 28px; font-weight: 800; letter-spacing: 0.05em; text-decoration: none; }
        .logo-scan { color: ${BRAND_PRIMARY}; }
        .logo-lyz { color: ${BRAND_SECONDARY}; }
        .logo-sub { display: block; font-size: 9px; font-weight: 700; color: ${BRAND_PRIMARY}; text-transform: uppercase; letter-spacing: 0.4em; margin-top: 4px; opacity: 0.6; }
        .content { padding: 48px; }
        .footer { padding: 40px 48px; background: #f8fafc; text-align: center; border-top: 1px solid #f1f5f9; }
        .footer-text { font-size: 13px; color: ${TEXT_MUTED}; margin-bottom: 8px; }
        .footer-links { margin-top: 24px; }
        .footer-links a { color: ${TEXT_MUTED}; margin: 0 12px; text-decoration: none; font-size: 12px; font-weight: 600; }
        .button { display: inline-block; padding: 14px 28px; background-color: ${BRAND_PRIMARY}; color: #ffffff !important; text-decoration: none; border-radius: 12px; font-weight: 700; font-size: 15px; box-shadow: 0 4px 6px -1px ${BRAND_PRIMARY}33; }
        .otp-display { margin: 40px 0; padding: 32px; background: #f0fdfa; border-radius: 16px; border: 2px solid ${BRAND_PRIMARY}1a; text-align: center; }
        .otp-code { font-size: 42px; font-weight: 800; color: ${BRAND_PRIMARY}; letter-spacing: 12px; margin-left: 12px; }
        .accent-card { background: #f8fafc; border-radius: 16px; padding: 24px; border: 1px solid #e2e8f0; margin-top: 32px; }
        .preview-text { display: none; color: transparent; height: 0; width: 0; }
        @media only screen and (max-width: 600px) {
            .wrapper { padding: 0; }
            .container { border-radius: 0; border: none; }
            .header, .content, .footer { padding: 32px 24px; }
        }
    </style>
</head>
<body>
    <div class="wrapper">
        <div class="preview-text">${previewText}</div>
        <div class="container">
            <div class="header">
                <a href="https://scanlyz.com" class="logo">
                    <span class="logo-scan">SCAN</span><span class="logo-lyz">LYZ</span>
                </a>
                <span class="logo-sub">Security Scanner</span>
            </div>
            <div class="content">
                ${content}
            </div>
            <div class="footer">
                <p class="footer-text" style="line-height: 1.5; margin-bottom: 12px;">This notification is sent to you as a part of your Scanlyz account. <a href="#" style="color: #3b82f6; text-decoration: underline;">Unsubscribe</a> from all project notifications or <a href="https://scanlyz.com/login" style="color: #3b82f6; text-decoration: underline;">sign in to account</a> to manage your email preferences.</p>
                <p class="footer-text" style="margin-top: 20px; font-weight: 500; opacity: 0.8;">© ${new Date().getFullYear()} Scanlyz. All rights reserved.</p>
            </div>
        </div>
    </div>
</body>
</html>
`;

export const generateOtpEmail = (otp: string): string => {
  const content = `
    <h1 style="font-size: 26px; font-weight: 800; color: ${TEXT_DARK}; margin: 0 0 16px 0; letter-spacing: -0.02em;">Verify your access</h1>
    <p style="font-size: 16px; color: ${TEXT_MUTED}; margin: 0 0 32px 0;">To continue to your secure dashboard, please use the 6-digit authorization code below. This code expires in <strong style="color: ${TEXT_DARK}">5 minutes</strong>.</p>
    
    <div class="otp-display">
        <div class="otp-code">${otp}</div>
    </div>
    
    <div style="background: #fff9f0; border-left: 4px solid ${BRAND_SECONDARY}; padding: 16px; border-radius: 8px;">
        <p style="font-size: 14px; color: #92400e; margin: 0;"><strong>Security Note:</strong> If you did not request this code, your account might be under a password-guess attempt. Please ensure your login email is secure.</p>
    </div>

    <p style="font-size: 14px; color: ${TEXT_MUTED}; margin-top: 32px;">Stay secure,<br><strong style="color: ${BRAND_PRIMARY}">Scanlyz Team</strong></p>
  `;
  return emailWrapper(content, `Verification Code: ${otp}`);
};

export const generateScanCompletedEmail = (domain: string, score: number, scanId: string): string => {
  const scoreColor = score >= 85 ? "#10b981" : score >= 60 ? BRAND_SECONDARY : "#ef4444";
  const scoreBackground = score >= 85 ? "#f0fdf4" : score >= 60 ? "#fffbeb" : "#fef2f2";
  
  const content = `
    <h1 style="font-size: 26px; font-weight: 800; color: ${TEXT_DARK}; margin: 0 0 8px 0; letter-spacing: -0.02em;">Audit for ${domain} Complete</h1>
    <p style="font-size: 16px; color: ${TEXT_MUTED}; margin: 0 0 40px 0;">Our scanners have finished analyzing your target infrastructure. The findings are now available for review.</p>
    
    <div style="text-align: center; background: ${scoreBackground}; padding: 48px; border-radius: 20px; border: 1px solid ${scoreColor}22; margin-bottom: 40px;">
        <p style="font-size: 13px; font-weight: 700; color: ${scoreColor}; text-transform: uppercase; letter-spacing: 0.15em; margin-bottom: 12px;">Security Trust Index</p>
        <div style="font-size: 80px; font-weight: 800; color: ${scoreColor}; margin: 0; line-height: 1; letter-spacing: -0.05em;">${score}<span style="font-size: 28px; color: ${scoreColor}88; font-weight: 600;">/100</span></div>
    </div>

    <div style="margin-bottom: 40px;">
        <h3 style="font-size: 16px; font-weight: 700; color: ${TEXT_DARK}; margin-bottom: 12px;">Report Summary</h3>
        <p style="font-size: 15px; color: ${TEXT_MUTED}; line-height: 1.6;">The audit evaluated your site for <strong>WCAG Accessibility</strong>, <strong>Legal Compliance</strong>, <strong>Trust Factors</strong>, and <strong>Structural Integrity</strong>. Critical vulnerabilities may require immediate remediation to maintain security standards.</p>
    </div>

    <div style="text-align: center;">
        <a href="https://scanlyz.com/report/${scanId}" class="button" style="background-color: ${TEXT_DARK};">Access Detailed Findings</a>
    </div>

    <div class="accent-card">
        <p style="font-size: 13px; color: ${TEXT_MUTED}; margin: 0; text-align: center;">Our security team is standing by if you need assistance with remediation steps.</p>
    </div>
  `;
  return emailWrapper(content, `Scan Complete: ${domain} scored ${score}/100`);
};

export const generateContactFormEmail = (name: string, email: string, subject: string, message: string): string => {
  const content = `
    <h1 style="font-size: 26px; font-weight: 800; color: ${TEXT_DARK}; margin: 0 0 8px 0;">New Support Request</h1>
    <p style="font-size: 16px; color: ${TEXT_MUTED}; margin: 0 0 32px 0;">A new inquiry has been submitted via the Scanlyz platform.</p>
    
    <div class="accent-card">
        <div style="margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px;">
            <label style="display: block; font-size: 11px; font-weight: 700; color: ${BRAND_PRIMARY}; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 4px;">Submitter Identity</label>
            <p style="font-size: 17px; font-weight: 700; color: ${TEXT_DARK}; margin: 0;">${name}</p>
            <p style="font-size: 14px; color: ${TEXT_MUTED}; margin: 2px 0 0 0;">${email}</p>
        </div>
        
        <div style="margin-bottom: 20px;">
            <label style="display: block; font-size: 11px; font-weight: 700; color: ${BRAND_PRIMARY}; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 4px;">Subject</label>
            <p style="font-size: 16px; font-weight: 600; color: ${TEXT_DARK}; margin: 0;">${subject}</p>
        </div>
        
        <div>
            <label style="display: block; font-size: 11px; font-weight: 700; color: ${BRAND_PRIMARY}; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 4px;">Message Payload</label>
            <div style="font-size: 15px; color: ${TEXT_DARK}; line-height: 1.7; white-space: pre-wrap; margin: 0; padding: 12px 16px; background: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0;">${message}</div>
        </div>
    </div>

    <div style="margin-top: 32px; text-align: center;">
        <a href="mailto:${email}?subject=Re: ${subject}" class="button">Initiate Response</a>
    </div>
  `;
  return emailWrapper(content, `Support Required: ${subject} from ${name}`);
};
