import db from "../config/db";
import { logger } from "../utils/logger";
import { randomUUID } from "node:crypto";
import { generateFullAiReport } from "./aiService";
import { sendEmail } from "../utils/mailer";
import { generateScanCompletedEmail } from "../utils/emailTemplates";
import { OWNER_SOLUTIONS } from "../constants/ownerSolutions";


/**
 * Deterministic Rule Engine
 *  */

const MASTER_RULES = [
    // Accessibility
    { rule_id: "ACC-MISSING-ALT", category: "accessibility", title: "missing alt attributes" },
    { rule_id: "ACC-EMPTY-ALT", category: "accessibility", title: "image alt empty" },
    { rule_id: "ACC-MISSING-LABEL-TAGS", category: "accessibility", title: "missing label tags" },
    { rule_id: "ACC-HTML-LANG-MISSING", category: "accessibility", title: "missing html lang" },
    { rule_id: "ACC-HEADING-ORDER", category: "accessibility", title: "heading order issues" },
    { rule_id: "ACC-FORM-LABELS-MISSING", category: "accessibility", title: "missing form labels" },
    { rule_id: "ACC-TITLE-MISSING", category: "accessibility", title: "missing title tag" },
    { rule_id: "ACC-EMPTY-ANCHORS", category: "accessibility", title: "Links have empty anchor text" },
    { rule_id: "ACC-ARIA-MISSING", category: "accessibility", title: "ARIA attributes missing" },
    { rule_id: "ACC-SKIP-LINK-MISSING", category: "accessibility", title: "Skip link missing" },

    // Compliance
    { rule_id: "COM-PRIVACY-MISSING", category: "compliance", title: "Missing Privacy Policy" },
    { rule_id: "COM-TERMS-MISSING", category: "compliance", title: "Missing Terms of Service" },
    { rule_id: "COM-CONTACT-MISSING", category: "compliance", title: "Missing Contact Page" },
    { rule_id: "COM-IDENTITY-MISSING", category: "compliance", title: "Business Identity Missing" },
    { rule_id: "COM-COOKIE-BANNER-MISSING", category: "compliance", title: "Cookie Consent Missing" },
    { rule_id: "COM-AUTH-SEC", category: "compliance", title: "Authentication Mechanism Security" },
    { rule_id: "COM-RBAC-SEC", category: "compliance", title: "Authorization and Access Control" },
    { rule_id: "COM-DATA-PROTECTION", category: "compliance", title: "Privacy Policy and Data Protection" },
    { rule_id: "COM-PAYMENT-SEC", category: "compliance", title: "Payment Processing Security" },
    { rule_id: "COM-LOGGING-MON", category: "compliance", title: "Logging and Monitoring" },

    // Trust & Security
    { rule_id: "TRU-SSL-MISSING", category: "trust", title: "SSL Security Missing" },
    { rule_id: "TRU-META-DESC-MISSING", category: "trust", title: "Meta Description Missing" },
    { rule_id: "TRU-MIXED-CONTENT", category: "trust", title: "Mixed Content" },
    { rule_id: "TRU-SCRIPT-OVERLOAD", category: "trust", title: "Script Overload" },
    { rule_id: "TRU-META-DESC-LENGTH", category: "trust", title: "Meta description length" },
    { rule_id: "TRU-MULTIPLE-DESCRIPTIONS", category: "trust", title: "Multiple meta descriptions" },
    { rule_id: "TRU-NO-SOCIAL-LINKS", category: "trust", title: "No social media links" },
    { rule_id: "SEC-CSP-MISSING", category: "trust", title: "Content Security Policy Missing" },
    { rule_id: "SEC-HSTS-MISSING", category: "trust", title: "HSTS Missing" },
    { rule_id: "SEC-FRAME-MISSING", category: "trust", title: "X-Frame-Options Missing" },
    { rule_id: "SEC-XSS-MISSING", category: "trust", title: "X-Content-Type Missing" },
    { rule_id: "SEC-REFERRER-MISSING", category: "trust", title: "Referrer Policy Missing" },
    { rule_id: "SEC-PERMISSIONS-MISSING", category: "trust", title: "Permissions Policy Missing" },
    { rule_id: "TRU-COOKIE-SECURE", category: "trust", title: "Cookie Security Attributes" },
    { rule_id: "TRU-COOKIE-SCOPE", category: "trust", title: "Cookie Scope and Expiration" },
    { rule_id: "TRU-SSL-VERIFY", category: "trust", title: "SSL/TLS Implementation Verification" },
    { rule_id: "TRU-SSL-CHAIN", category: "trust", title: "Certificate Authority Trust Chain" },
    { rule_id: "SEC-CORS-VERIFY", category: "trust", title: "CORS Policy Verification" },
    { rule_id: "SEC-CORS-BEST-PRACTICE", category: "trust", title: "CORS Headers Best Practices" },
    { rule_id: "SEC-OGP-HTTP", category: "trust", title: "HTTP link to ogp.me" },
    { rule_id: "SEC-W3-HTTP", category: "trust", title: "HTTP link to www.w3.org" },
    { rule_id: "SEC-SCHEMA-HTTP", category: "trust", title: "HTTP link to schema.org" },
    { rule_id: "SEC-CAPTCHA", category: "trust", title: "Page requires CAPTCHA" },
    { rule_id: "SEC-HTTPS-REDIRECT", category: "trust", title: "Redirect to HTTPS missing" },

    // Structure & Indexability
    { rule_id: "STR-H1-DUPLICATE", category: "structure", title: "Multiple H1 tags" },
    { rule_id: "STR-H1-MISSING", category: "structure", title: "Missing H1 tag" },
    { rule_id: "STR-TITLE-LENGTH", category: "structure", title: "Title length issues" },
    { rule_id: "STR-IMG-DIMS-MISSING", category: "structure", title: "Missing image dimensions" },
    { rule_id: "STR-IMG-NEXTGEN", category: "structure", title: "Next-gen image formats" },
    { rule_id: "STR-H1-TAGS-INSIDE", category: "structure", title: "H1 has other tags inside" },
    { rule_id: "STR-H2-TAGS-INSIDE", category: "structure", title: "H2 has other tags inside" },
    { rule_id: "STR-CANONICAL-MISMATCH", category: "structure", title: "Canonical mismatch" },
    { rule_id: "STR-INLINE-STYLES", category: "structure", title: "Inline styles used" },
    { rule_id: "STR-GTM-MISSING", category: "structure", title: "Missing GTM" },
    { rule_id: "STR-H2-MISSING", category: "structure", title: "Missing H2 tags" },
    { rule_id: "STR-IDENTICAL-HEADINGS", category: "structure", title: "Identical headings" },
    { rule_id: "STR-IDENTICAL-ALT-TAGS", category: "structure", title: "Identical alt tags" },
    { rule_id: "STR-NO-STRONG-ELEMENTS", category: "structure", title: "No strong importance elements" },
    { rule_id: "STR-TITLE-DUPLICATE", category: "structure", title: "Duplicate Titles" },
    { rule_id: "STR-ROBOTS-MISSING", category: "structure", title: "Missing robots.txt" },
    { rule_id: "STR-BROKEN-LINKS", category: "structure", title: "Broken Links" },
    { rule_id: "STR-API-DISCOVERY", category: "structure", title: "API Endpoint Discovery" },
    { rule_id: "STR-INFO-DISCLOSURE", category: "structure", title: "Information Disclosure via Endpoints" },
    
    // SEO Surgical
    { rule_id: "SEO-KEYWORD-TITLE-H1", category: "structure", title: "Keyword Consistency (Title vs H1)" },
    { rule_id: "SEO-KEYWORD-BODY-START", category: "structure", title: "Target Keyword placement (Start of Content)" },
    { rule_id: "SEO-URL-UNDERSCORE", category: "structure", title: "URL uses underscores" },
    { rule_id: "SEO-URL-UPPERCASE", category: "structure", title: "URL contains uppercase" },
    { rule_id: "SEO-URL-DEPTH", category: "structure", title: "Excessive URL depth" },
    { rule_id: "SEO-IMG-FILENAME", category: "structure", title: "Non-descriptive image filenames" },
    { rule_id: "SEO-ANCHOR-GENERIC", category: "structure", title: "Generic anchor text used" },
    { rule_id: "SEO-OG-MISSING", category: "trust", title: "Missing Open Graph Tags" },
    { rule_id: "SEO-TWITTER-MISSING", category: "trust", title: "Missing Twitter Card Metadata" },
    { rule_id: "SEO-CONTENT-LONG-PARAGRAPHS", category: "structure", title: "Content Chunking" },

    // Indexability Surgical
    { rule_id: "IDX-MULTIPLE-NOINDEX", category: "structure", title: "Multiple noindex directives" },
    { rule_id: "IDX-META-NOINDEX", category: "structure", title: "Meta noindex pages" },
    { rule_id: "IDX-CANONICAL-NON-200", category: "structure", title: "Canonical to non-200" },
    { rule_id: "IDX-MULTIPLE-BODY", category: "structure", title: "More than one body tag" },
    { rule_id: "IDX-MISSING-BODY-END", category: "structure", title: "body tag is missing closing" },
    { rule_id: "IDX-NO-CHARSET", category: "structure", title: "No declared character encoding" },
    { rule_id: "IDX-CONTENT-BEFORE-DOCTYPE", category: "structure", title: "Content before doctype" },
    { rule_id: "IDX-FORM-GET", category: "structure", title: "Form with GET method" },

    // Content Relevance
    { rule_id: "CON-LOREM-IPSUM", category: "structure", title: "Lorem Ipsum content" },
    { rule_id: "CON-ALT-ONE-WORD", category: "accessibility", title: "Alt tags with one word" },
    { rule_id: "CON-LOW-RATIO", category: "structure", title: "Text to code ratio < 10%" },
    { rule_id: "CON-LOW-WORD-COUNT", category: "structure", title: "Low word count" },
    { rule_id: "CON-H1-LOWERCASE", category: "structure", title: "H1 starts with lowercase" },
    { rule_id: "CON-TITLE-LOWERCASE", category: "structure", title: "Title starts with lowercase" },

    // Mobile Friendly
    { rule_id: "MOB-VIEWPORT-MISSING", category: "accessibility", title: "Missing viewport tag" },
    { rule_id: "MOB-MULTIPLE-VIEWPORT", category: "accessibility", title: "Multiple viewport tags" },
    { rule_id: "MOB-VIEWPORT-PREVENT-SCALING", category: "accessibility", title: "Viewport prevents scaling" },

    // Page Speed
    { rule_id: "SPD-DOM-SIZE-MAX", category: "structure", title: "Excessive DOM size" },
    { rule_id: "SPD-DOM-DEPTH-MAX", category: "structure", title: "Excessive DOM depth" },
    { rule_id: "SPD-PAGE-SIZE-MAX", category: "structure", title: "Page size over 4MB" },

    // Link Health
    { rule_id: "LH-3XX", category: "structure", title: "Internal links to 3xx pages" },
    { rule_id: "LH-JUMP-BROKEN", category: "structure", title: "Broken jump link" },
    { rule_id: "LH-EMPTY-HASH", category: "structure", title: "Empty links '#'" },
    { rule_id: "LH-MALFORMED-HREF", category: "structure", title: "Malformed href data" },
    { rule_id: "LH-ONCLICK-URL", category: "trust", title: "URL in onclick attribute" },
    { rule_id: "LH-NO-OUTGOING", category: "structure", title: "No outgoing links found" },
    { rule_id: "LH-EXTERNAL-OVERLOAD", category: "structure", title: "Excessive external links" },
    { rule_id: "LH-SINGLE-LINK", category: "structure", title: "Only one internal link found" },
    { rule_id: "VAL-NO-DOCTYPE", category: "structure", title: "Missing doctype declaration" },
    { rule_id: "DEV-LOCALHOST-LEAK", category: "trust", title: "Localhost reference leak" },
    { rule_id: "DEV-DEPRECATED-TAGS", category: "structure", title: "Deprecated HTML tags detected" },
    { rule_id: "DEV-MISSING-FAVICON", category: "trust", title: "Missing website favicon" },
    { rule_id: "DEV-CONSOLE-LEAK", category: "trust", title: "Debug logs/Console leak" },
    { rule_id: "DEV-TODO-COMMENTS", category: "trust", title: "TODO/FIXME comments in HTML" },
    { rule_id: "DEV-INLINE-EVENT-HANDLERS", category: "trust", title: "Inline event handlers detected" }
];

const FRAMEWORK_MAP: Record<string, string[]> = {
    // Accessibility
    "ACC-MISSING-ALT": ["WCAG 2.1 AA", "SOC 2 CC6.1"],
    "ACC-EMPTY-ALT": ["WCAG 2.0"],
    "ACC-HTML-LANG-MISSING": ["WCAG 2.1", "NIST SI-12"],
    "ACC-HEADING-ORDER": ["WCAG 1.3.1"],
    "ACC-TITLE-MISSING": ["WCAG 2.4.2"],
    "ACC-FORM-LABELS-MISSING": ["WCAG 3.3.2"],
    "ACC-EMPTY-ANCHORS": ["WCAG 2.4.4"],
    "MOB-VIEWPORT-MISSING": ["WCAG 2.1", "Mobile Best Practice"],

    // Security & Trust
    "TRU-SSL-MISSING": ["OWASP A05", "PCI-DSS 4.1", "SOC 2 CC6.1"],
    "SEC-HSTS-MISSING": ["OWASP A05", "PCI-DSS 4.1"],
    "SEC-CSP-MISSING": ["OWASP A03", "PCI-DSS 6.5.7"],
    "SEC-FRAME-MISSING": ["OWASP A03"],
    "SEC-XSS-MISSING": ["OWASP A03"],
    "TRU-COOKIE-SECURE": ["OWASP A05", "PCI-DSS 4.1"],
    "SEC-CORS-VERIFY": ["OWASP A01"],
    "SEC-CAPTCHA": ["Security Best Practice"],
    "LH-ONCLICK-URL": ["OWASP A03", "Security Best Practice"],

    // Compliance
    "COM-PRIVACY-MISSING": ["GDPR", "CCPA", "SOC 2 CC6.6"],
    "COM-TERMS-MISSING": ["Legal Best Practice"],
    "COM-COOKIE-BANNER-MISSING": ["GDPR", "CCPA"],
    "COM-DATA-PROTECTION": ["GDPR", "CCPA"],

    // Structure & SEO
    "STR-BROKEN-LINKS": ["SEO Best Practice", "SOC 2 CC7.1"],
    "STR-H1-MISSING": ["SEO Best Practice"],
    "STR-TITLE-DUPLICATE": ["SEO Best Practice"],
    "SEO-KEYWORD-TITLE-H1": ["SEO Best Practice"],
    "CON-LOREM-IPSUM": ["Content Quality"],
    "SPD-DOM-SIZE-MAX": ["Performance Best Practice"],
    "IDX-MULTIPLE-NOINDEX": ["SEO Best Practice"]
};

function severityRank(severity: string): number {
    const ranks: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
    return ranks[severity] || 0;
}

interface FindingInput {
    rule_id: string;
    category: 'accessibility' | 'compliance' | 'trust' | 'structure';
    severity: 'critical' | 'high' | 'medium' | 'low';
    message: string;
    how_to_fix: string;
    owner_plan?: string; // Optional static fallback
    difficulty: 'easy' | 'medium' | 'hard';
    evidence?: any;
    frameworks?: string[];
}

export async function evaluateRules(scanId: string, websiteAuditId: string) {
    try {
        logger.info(`[SCAN:${scanId}] ⚖️ RULE ENGINE: Starting deterministic analysis...`);

        // 1. Gather all pages and site-wide metadata
        const currentScan = await db.scan.findUnique({ 
            where: { id: scanId },
            include: { website_audit: true, user: true }
        });
        const pages = await db.scanPage.findMany({
            where: { website_audit_id: websiteAuditId },
            orderBy: { depth: 'asc' }
        });

        if (pages.length === 0) {
            logger.warn(`[SCAN:${scanId}] ⚠️ Rule Engine: No pages found. Ending early.`);
            await db.scan.updateMany({
                where: { id: scanId },
                data: {
                    status: "complete", // Or failed, but complete with 0 score is safer for UI
                    score: 0,
                    executive_summary: "Our crawler was unable to access any pages on this website. Please check if the URL is accessible and try again."
                }
            });
            return;
        }

        logger.info(`[SCAN:${scanId}] ⚖️ Analyzing ${pages.length} crawled pages...`);
        const findings: FindingInput[] = [];

        // 2. Execute Rules Groups
        logger.info(`[SCAN:${scanId}] ⚖️ Running Accessibility Rules...`);
        runAccessibilityRules(pages, findings, websiteAuditId);
        logger.info(`[SCAN:${scanId}] ⚖️ Running Compliance Rules...`);
        runComplianceRules(pages, findings, websiteAuditId);
        logger.info(`[SCAN:${scanId}] ⚖️ Running Trust Rules...`);
        runTrustRules(pages, findings, websiteAuditId);
        logger.info(`[SCAN:${scanId}] ⚖️ Running Structure Rules...`);
        runStructureRules(pages, findings, websiteAuditId);

        // 🚀 NEW: Run Enhanced Audit Groups
        logger.info(`[SCAN:${scanId}] 🚀 Running Surgical SEO Rules...`);
        runSeoRules(pages, findings, websiteAuditId);
        logger.info(`[SCAN:${scanId}] 🛠️ Running Technical Developer Mistakes Rules...`);
        runDevMistakesRules(pages, findings, websiteAuditId);

        // 🛡️ MASTERPIECE ACCURACY PIVOT: Handle Security Interception mode
        const homePage = pages.find((p: any) => p.depth === 0);
        const homePageSignals = homePage?.extracted_json as any;
        const isScanRestricted = homePageSignals?.security_moat_detected === true;

        if (isScanRestricted) {
            logger.warn(`[SCAN:${scanId}] 🛡️ PIVOT: Security Restricted Scan detected. Purging content assumptions.`);
            
            // 💎 Strategy: Keep Infrastructure metrics, Silence Content metrics to avoid Lies.
            const verifiedFindings = findings.filter(f => 
                f.category === 'trust' || 
                (f.category === 'compliance' && f.rule_id.includes('SEC'))
            );

            // Add the 'Elite Stealth' Finding
            verifiedFindings.push({
                rule_id: "SEC-STEALTH-ACTIVE",
                category: "trust",
                severity: "low",
                message: "Professional-Grade Security Stealth active on target infrastructure.",
                how_to_fix: "Ensure authorized audits are whitelisted to verify deep content compliance.",
                difficulty: "easy",
                evidence: { status: "Active Interception Detected" }
            });

            // Re-assign and hard-cap score if restricted
            findings.length = 0;
            findings.push(...verifiedFindings);
        }

        // Map findings to frameworks
        findings.forEach(f => {
            f.frameworks = FRAMEWORK_MAP[f.rule_id] || [];
        });

        logger.info(`[SCAN:${scanId}] 📊 Analysis complete. Found ${findings.length} issues.`);

        // 💎 TITAN ACCURACY: Discovery Integrity Normalization
        const validHtmlPages = pages.filter(p => 
            p.status_code !== null && 
            p.status_code >= 200 && 
            p.status_code < 300 && 
            (p.content_type || "").includes("html") && 
            !p.url.includes("robots.txt")
        );
        const htmlPages = validHtmlPages.length;
        
        let discoveryFactor = 1.0;
        if (htmlPages === 0) {
            discoveryFactor = 0.5; // Adjusted penalty for restricted scans
        }

        // 3. Calculate Weighted Scores (0-100)
        const scores = calculateCategorizedScores(findings, discoveryFactor);
        let finalScore = Math.max(0, Math.min(100, Math.round(
            scores.accessibility.score * 0.3 +
            scores.compliance.score * 0.3 +
            scores.trust.score * 0.2 +
            scores.structure.score * 0.2
        )));

        // If restricted, the overall index is not representative.
        let finalReason = currentScan?.restriction_reason;
        if (isScanRestricted) {
            finalScore = Math.min(finalScore, 15); // Hard cap for restricted scans
        } else if (htmlPages <= 1) {
            finalReason = `Audit Note: This report is based on a single-page discovery. Deep link crawling may have been limited by the site structure.`;
        }

        // Transform scores object into the array format expected by the UI
        const categories = [
            {
                id: 'accessibility',
                name: 'Accessibility (WCAG)',
                score: scores.accessibility.score,
                description: 'Evaluation of screen reader compatibility, heading hierarchy, and alt text coverage.'
            },
            {
                id: 'compliance',
                name: 'Legal Compliance',
                score: scores.compliance.score,
                description: 'Presence of mandatory legal pages like Privacy Policy and Terms of Service.'
            },
            {
                id: 'trust',
                name: 'Trust & Reputation',
                score: scores.trust.score,
                description: 'Analysis of SSL certificates, meta descriptions, and mixed content risks.'
            },
            {
                id: 'structure',
                name: 'System Structure',
                score: scores.structure.score,
                description: 'Assessment of sitemap integrity, robots.txt, and link health.'
            }
        ];
        logger.info(`[SCAN:${scanId}] Calculated Score: ${finalScore}/100`);

        // 4. Save Findings to DB (With AI Details)
        const homePageHtml = (homePageSignals as any)?.cleaned_html;
        const aiReport = await generateFullAiReport(finalScore, findings, homePage?.url || "", isScanRestricted, homePageSignals, homePageHtml);

        logger.info(`[SCAN:${scanId}] Saving findings with AI explanations to database...`);
        await db.finding.deleteMany({ where: { website_audit_id: websiteAuditId } });

        if (findings.length > 0) {
            const sortedFindings = [...findings].sort((a, b) => severityRank(b.severity) - severityRank(a.severity));

            await db.finding.createMany({
                data: sortedFindings.map(f => {
                    const aiDetail = aiReport.finding_explanations.find(ai => ai.rule_id === f.rule_id);
                    return {
                        id: randomUUID(),
                        website_audit_id: websiteAuditId,
                        rule_id: f.rule_id,
                        category: f.category,
                        severity: f.severity,
                        message: f.message,
                        plain_explanation: aiDetail?.plain_explanation || null, // NEW: AI Explanation
                        why_it_matters: aiDetail?.why_it_matters || null,       // NEW: AI Risk Impact
                        how_to_fix: aiDetail?.how_to_fix || f.how_to_fix,      // AI Override or Static Fallback
                        owner_plan: OWNER_SOLUTIONS[f.rule_id] || aiDetail?.owner_plan || f.owner_plan || null, // NEW: Owner's Plan (Manual priority)
                        difficulty: aiDetail?.difficulty || f.difficulty,      // AI Override or Static Fallback
                        evidence: f.evidence,
                        frameworks: f.frameworks || []
                    };
                })
            });
        }


        // 5. Calculate Framework Statuses for UI
        const frameworks = ["OWASP Top 10", "PCI-DSS", "SOC 2", "HIPAA", "NIST 800-53"];
        const frameworkSummary = frameworks.map(fw => {
            const fwSearch = fw.split(' ')[0].toLowerCase(); // e.g. "owasp"
            const fwFindings = findings.filter(f =>
                f.frameworks?.some(ff => {
                    const ffLower = ff.toLowerCase();
                    return ffLower.includes(fwSearch) || fw.toLowerCase().includes(ffLower);
                })
            );

            let status = "pass";
            if (fwFindings.some(f => f.severity === 'critical' || f.severity === 'high')) {
                status = "fail";
            } else if (fwFindings.length > 0) {
                status = "warn";
            }
            return { name: fw, status, count: fwFindings.length };
        });

        const passedChecks = getPassedChecks(findings);
        
        // 6. Update WebsiteAudit Database with Final Result (Shared)
        await db.websiteAudit.update({
            where: { id: websiteAuditId },
            data: {
                score: finalScore,
                executive_summary: aiReport.executive_summary,
                is_restricted: isScanRestricted || (htmlPages === 0),
                restriction_reason: finalReason,
                categories: categories as any,
                passed_checks: passedChecks as any,
                findings_summary: {
                    accessibility: findings.filter(f => f.category === 'accessibility').length,
                    compliance: findings.filter(f => f.category === 'compliance').length,
                    trust: findings.filter(f => f.category === 'trust').length,
                    structure: findings.filter(f => f.category === 'structure').length,
                    frameworks: frameworkSummary,
                    priority_order: aiReport.priority_order // Store AI priority order
                } as any
            }
        });

        // 7. Finally, mark the USER'S SCAN as complete
        await db.scan.updateMany({
            where: { id: scanId },
            data: {
                status: "complete"
            }
        });

        // 🚨 SAFETY SWAP: If this scan is successful, cleanup OLD scans for the same domain for THIS user
        if (currentScan && currentScan.website_audit) {
            const domain = currentScan.website_audit.domain;
            const oldScans = await db.scan.findMany({
                where: {
                    user_id: currentScan.user_id,
                    website_audit: { domain: domain },
                    id: { not: scanId }
                }
            });
            
            for (const old of oldScans) {
                logger.info(`[SCAN:${scanId}] Cleaning up old scan history for ${domain} (ID: ${old.id})`);
                await db.scan.delete({ where: { id: old.id } });
            }
        }

        logger.info(`[SCAN:${scanId}] ✅ RULE ENGINE COMPLETE. Final Score: ${finalScore}`);
        
        // 📧 Professional Alert: Send completion email to user
        if (currentScan?.user?.email) {
            try {
                const emailHtml = generateScanCompletedEmail(
                    currentScan.website_audit?.domain || "your website",
                    finalScore,
                    scanId
                );
                await sendEmail(
                    currentScan.user.email, 
                    `Security Audit Complete: ${currentScan.website_audit?.domain}`, 
                    emailHtml
                );
                logger.info(`[SCAN:${scanId}] 📧 Completion email sent to ${currentScan.user.email}`);
            } catch (mailErr) {
                logger.error(`[SCAN:${scanId}] ❌ Failed to send completion email:`, mailErr);
                // Don't fail the whole scan if email fails
            }
        }
    } catch (error) {
        logger.error(`[SCAN:${scanId}] ❌ Rule Evaluation crashed:`, error);
        await db.scan.updateMany({
            where: { id: scanId },
            data: { status: "failed" }
        });
    }
}

// --- HELPER: Unified Finding Addition ---
function addFinding(
    findings: FindingInput[],
    ruleId: string,
    severity: string,
    websiteAuditId: string,
    pageUrl: string,
    evidenceData?: any
) {
    const rule = MASTER_RULES.find(r => r.rule_id === ruleId);
    if (!rule) return;

    findings.push({
        rule_id: ruleId,
        category: rule.category as any,
        severity: severity as any,
        message: OWNER_SOLUTIONS[ruleId]?.split('\n\n')[0] || `Audit Finding: ${ruleId}`,
        how_to_fix: "See Recommended Solution for detailed steps.",
        owner_plan: OWNER_SOLUTIONS[ruleId] || undefined,
        difficulty: severityRank(severity) > 2 ? "medium" : "easy",
        evidence: { url: pageUrl, ...evidenceData },
        frameworks: FRAMEWORK_MAP[ruleId] || []
    });
}


function runAccessibilityRules(pages: any[], findings: FindingInput[], websiteAuditId: string) {
    pages.forEach(page => {
        const data = page.extracted_json as any;
        const isHtml = (page.content_type || "").includes("text/html");
        if (!data || data.security_moat_detected || !isHtml) return;

        // Images Alt
        const images = data.images || [];
        const missingAlt = images.filter((img: any) => !img.has_alt_attr);
        if (missingAlt.length > 0) addFinding(findings, "ACC-MISSING-ALT", "medium", websiteAuditId, page.url, { count: missingAlt.length });
        
        const emptyAlt = images.filter((img: any) => img.has_alt_attr && (!img.alt || img.alt.trim() === ""));
        if (emptyAlt.length > 0) addFinding(findings, "ACC-EMPTY-ALT", "low", websiteAuditId, page.url, { count: emptyAlt.length });

        // Language
        if (!data.html_lang) addFinding(findings, "ACC-HTML-LANG-MISSING", "medium", websiteAuditId, page.url);

        // Headings Order
        if (data.headings) {
            const levels = data.headings.map((h: any) => h.level).filter((l: number) => l > 0);
            for (let i = 0; i < levels.length - 1; i++) {
                if (levels[i+1] > levels[i] + 1) {
                    addFinding(findings, "ACC-HEADING-ORDER", "low", websiteAuditId, page.url);
                    break;
                }
            }
        }

        // Form Labels
        const forms = data.forms || [];
        const missingLabels = forms.some((f: any) => f.inputs_missing_labels > 0);
        if (missingLabels) addFinding(findings, "ACC-FORM-LABELS-MISSING", "medium", websiteAuditId, page.url);

        // ARIA & Landmarks
        if (data.accessibility) {
            if (!data.accessibility.has_aria_labels && !data.accessibility.has_role_landmarks) {
                addFinding(findings, "ACC-ARIA-MISSING", "medium", websiteAuditId, page.url);
            }
            if (!data.accessibility.has_skip_link) {
                addFinding(findings, "ACC-SKIP-LINK-MISSING", "low", websiteAuditId, page.url);
            }
        }
    });
}

function runComplianceRules(pages: any[], findings: FindingInput[], websiteAuditId: string) {
    const homePage = pages.find((p: any) => p.depth === 0);
    const data = homePage?.extracted_json as any;
    if (!data) return;

    const allInternalLinks = pages.flatMap((p: any) => p.extracted_json?.links_all || []);
    const findLegalPage = (keywords: string[]) => {
        return allInternalLinks.some((l: any) =>
            keywords.some(k => (l.href || "").toLowerCase().includes(k) || (l.text || "").toLowerCase().includes(k))
        ) || pages.some(p => keywords.some(k => (p.url || "").toLowerCase().includes(k)));
    };

    if (!findLegalPage(['privacy'])) addFinding(findings, "COM-PRIVACY-MISSING", "critical", websiteAuditId, homePage.url);
    if (!findLegalPage(['terms', 'condition', 'tos'])) addFinding(findings, "COM-TERMS-MISSING", "high", websiteAuditId, homePage.url);
    if (!findLegalPage(['contact', 'support'])) addFinding(findings, "COM-CONTACT-MISSING", "medium", websiteAuditId, homePage.url);

    if (!data.compliance?.has_cookie_banner) addFinding(findings, "COM-COOKIE-BANNER-MISSING", "high", websiteAuditId, homePage.url);

    // Identity check
    const allPagesText = pages.map(p => p.extracted_json?.body_text_sample || "").join(" ");
    const hasAddress = /(?:\d{1,5}\s+[A-Z0-9][a-zA-Z0-9\s,]{5,})/.test(allPagesText);
    const hasPhone = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}/.test(allPagesText);
    if (!hasAddress && !hasPhone) addFinding(findings, "COM-IDENTITY-MISSING", "medium", websiteAuditId, homePage.url);
}

function runTrustRules(pages: any[], findings: FindingInput[], websiteAuditId: string) {
    pages.forEach(page => {
        const data = page.extracted_json as any;
        if (!data) return;
        const headers = data.security_headers || {};

        const isHtml = (page.content_type || "").includes("text/html");

        if (!data.has_ssl) addFinding(findings, "TRU-SSL-MISSING", "critical", websiteAuditId, page.url);
        if (!headers.hsts) addFinding(findings, "SEC-HSTS-MISSING", "medium", websiteAuditId, page.url);
        
        // HTML-Specific Trust Rules
        if (isHtml) {
            if (!headers.csp) addFinding(findings, "SEC-CSP-MISSING", "high", websiteAuditId, page.url);
            if (!headers.x_frame_options) addFinding(findings, "SEC-FRAME-MISSING", "medium", websiteAuditId, page.url);
            if (!headers.x_content_type) addFinding(findings, "SEC-XSS-MISSING", "low", websiteAuditId, page.url);
            if (!headers.referrer_policy) addFinding(findings, "SEC-REFERRER-MISSING", "low", websiteAuditId, page.url);
            if (!headers.permissions_policy) addFinding(findings, "SEC-PERMISSIONS-MISSING", "low", websiteAuditId, page.url);

            // Cookies
            const cookies = data.cookies || [];
            if (cookies.some((c: any) => !c.secure || !c.httpOnly)) addFinding(findings, "TRU-COOKIE-SECURE", "medium", websiteAuditId, page.url);

            // Mixed Content
            if (data.mixed_content?.scripts?.length > 0) addFinding(findings, "TRU-MIXED-CONTENT", "high", websiteAuditId, page.url);
        }
    });
}

function runStructureRules(pages: any[], findings: FindingInput[], websiteAuditId: string) {
    const titleMap = new Map<string, string[]>();

    pages.forEach(page => {
        const data = page.extracted_json as any;
        const isHtml = (page.content_type || "").includes("text/html");
        if (!data || data.security_moat_detected || !isHtml) return;

        // Page Title
        if (page.title) {
            const list = titleMap.get(page.title) || [];
            list.push(page.url);
            titleMap.set(page.title, list);

            const tLen = page.title.length;
            if (tLen < 30 || tLen > 60) {
                addFinding(findings, "STR-TITLE-LENGTH", "low", websiteAuditId, page.url, { length: tLen });
            }
        }

        // Headings
        const h1s = data.headings?.filter((h: any) => h.level === 1) || [];
        if (h1s.length === 0) addFinding(findings, "STR-H1-MISSING", "medium", websiteAuditId, page.url);
        else if (h1s.length > 1) addFinding(findings, "STR-H1-DUPLICATE", "medium", websiteAuditId, page.url);

        const h2s = data.headings?.filter((h: any) => h.level === 2) || [];
        if (h2s.length === 0) addFinding(findings, "STR-H2-MISSING", "low", websiteAuditId, page.url);

        const headingTexts = data.headings?.map((h: any) => h.text.trim().toLowerCase()) || [];
        const hasIdenticalHeadings = headingTexts.some((t: string, i: number) => headingTexts.indexOf(t) !== i && t !== "");
        if (hasIdenticalHeadings) addFinding(findings, "STR-IDENTICAL-HEADINGS", "low", websiteAuditId, page.url);

        // Images
        const images = data.images || [];
        const noDims = images.filter((img: any) => !img.width || !img.height);
        if (noDims.length > 0) addFinding(findings, "STR-IMG-DIMS-MISSING", "low", websiteAuditId, page.url, { count: noDims.length });

        const legacyImages = images.filter((img: any) => img.src && /\.(jpg|jpeg|png)$/i.test(img.src));
        if (legacyImages.length > 0) addFinding(findings, "STR-IMG-NEXTGEN", "low", websiteAuditId, page.url, { count: legacyImages.length });

        const altTexts = images.map((img: any) => (img.alt || "").trim().toLowerCase()).filter(Boolean);
        const hasIdenticalAlts = altTexts.some((t: string, i: number) => altTexts.indexOf(t) !== i);
        if (hasIdenticalAlts) addFinding(findings, "STR-IDENTICAL-ALT-TAGS", "low", websiteAuditId, page.url);

        // HTML Integrity
        if (!data.html_structure?.has_doctype) addFinding(findings, "VAL-NO-DOCTYPE", "medium", websiteAuditId, page.url);
        if (data.strong_tags_count === 0) addFinding(findings, "STR-NO-STRONG-ELEMENTS", "low", websiteAuditId, page.url);

        // Indexability
        if (!data.html_structure?.has_charset) addFinding(findings, "IDX-NO-CHARSET", "low", websiteAuditId, page.url);
        if (data.html_structure?.body_count > 1) addFinding(findings, "IDX-MULTIPLE-BODY", "low", websiteAuditId, page.url);
        
        const forms = data.forms || [];
        if (forms.some((f: any) => f.method === 'get')) addFinding(findings, "IDX-FORM-GET", "low", websiteAuditId, page.url);

        // Metadata & Scripts
        if (data.canonical && data.canonical !== page.url && normalizeUrl(data.canonical) !== normalizeUrl(page.url)) {
            addFinding(findings, "STR-CANONICAL-MISMATCH", "medium", websiteAuditId, page.url);
        }
        if (data.inline_styles?.length > 0) addFinding(findings, "STR-INLINE-STYLES", "low", websiteAuditId, page.url, { count: data.inline_styles.length });
        if (data.gtm_present === false) addFinding(findings, "STR-GTM-MISSING", "low", websiteAuditId, page.url);

        // DOM Metrics
        if (data.performance?.dom_size > 1500) addFinding(findings, "SPD-DOM-SIZE-MAX", "medium", websiteAuditId, page.url, { size: data.performance.dom_size });
        if (data.performance?.dom_depth > 32) addFinding(findings, "SPD-DOM-DEPTH-MAX", "low", websiteAuditId, page.url, { depth: data.performance.dom_depth });

        // Content Relevance
        const wordCount = (data.body_text_sample || "").split(/\s+/).length;
        const bodyText = (data.body_text_sample || "").toLowerCase();
        if (wordCount < 100) addFinding(findings, "CON-LOW-WORD-COUNT", "low", websiteAuditId, page.url, { wordCount });
        if (bodyText.includes('lorem ipsum')) addFinding(findings, "CON-LOREM-IPSUM", "low", websiteAuditId, page.url);

        // Link Health
        const links = data.links_all || [];
        const externalLinks = links.filter((l: any) => !l.is_internal);
        if (externalLinks.length > 100) addFinding(findings, "LH-EXTERNAL-OVERLOAD", "low", websiteAuditId, page.url, { count: externalLinks.length });
        if (links.length === 0) addFinding(findings, "LH-NO-OUTGOING", "medium", websiteAuditId, page.url);
        
        const internalLinks = links.filter((l: any) => l.is_internal);
        if (internalLinks.some((l: any) => l.status === 301 || l.status === 302)) {
            addFinding(findings, "LH-3XX", "low", websiteAuditId, page.url);
        }
        if (links.some((l: any) => (l.href || "").trim() === "#")) {
            addFinding(findings, "LH-EMPTY-HASH", "low", websiteAuditId, page.url);
        }
        if (links.some((l: any) => l.href && (l.href.startsWith('javascript:') || l.href.startsWith('data:')))) {
            addFinding(findings, "LH-MALFORMED-HREF", "low", websiteAuditId, page.url);
        }

        if (page.status_code >= 400) addFinding(findings, "STR-BROKEN-LINKS", "high", websiteAuditId, page.url, { status: page.status_code });
    });

    // Duplicate Titles (Cross-page)
    titleMap.forEach((urls, title) => {
        if (urls.length > 1) {
            urls.forEach(url => addFinding(findings, "STR-TITLE-DUPLICATE", "medium", websiteAuditId, url, { title }));
        }
    });

    // Robots.txt
    const hasRobots = pages.some(p => p.url.endsWith('robots.txt'));
    if (!hasRobots) addFinding(findings, "STR-ROBOTS-MISSING", "medium", websiteAuditId, pages[0]?.url);
}

function runSeoRules(pages: any[], findings: FindingInput[], websiteAuditId: string) {
    pages.forEach(page => {
        const data = page.extracted_json as any;
        const isHtml = (page.content_type || "").includes("text/html");
        if (!data || data.security_moat_detected || !isHtml) return;

        // URL Hygiene
        const url = new URL(page.url);
        if (url.pathname.includes('_')) addFinding(findings, "SEO-URL-UNDERSCORE", "low", websiteAuditId, page.url);
        if (/[A-Z]/.test(url.pathname)) addFinding(findings, "SEO-URL-UPPERCASE", "low", websiteAuditId, page.url);
        const depth = url.pathname.split('/').filter(Boolean).length;
        if (depth > 4) addFinding(findings, "SEO-URL-DEPTH", "low", websiteAuditId, page.url, { depth });

        // Meta & Social
        if (!data.og_title) addFinding(findings, "SEO-OG-MISSING", "low", websiteAuditId, page.url);
        if (!data.twitter_card) addFinding(findings, "SEO-TWITTER-MISSING", "low", websiteAuditId, page.url);

        // Content Relevance
        const h1Text = data.headings?.find((h: any) => h.level === 1)?.text.toLowerCase() || "";
        const titleText = (page.title || "").toLowerCase();
        if (h1Text && titleText) {
            const h1Words = h1Text.split(/\s+/).filter((w: any) => w.length > 4);
            const hasKeywordMatch = h1Words.some((w: any) => titleText.includes(w));
            if (!hasKeywordMatch && h1Words.length > 0) addFinding(findings, "SEO-KEYWORD-TITLE-H1", "low", websiteAuditId, page.url);
        }

        const bodyText = (data.body_text_sample || "").toLowerCase();
        if (h1Text && !bodyText.slice(0, 1000).includes(h1Text)) {
            addFinding(findings, "SEO-KEYWORD-BODY-START", "low", websiteAuditId, page.url);
        }

        // Links & Images
        const images = data.images || [];
        const badFilenames = images.filter((img: any) => {
            const name = (img.src || "").split('/').pop()?.toLowerCase() || "";
            return /^(img_|dsc_|screenshot|image|pic)/i.test(name) || name.includes('copy') || name.includes('final');
        });
        if (badFilenames.length > 0) addFinding(findings, "SEO-IMG-FILENAME", "low", websiteAuditId, page.url, { count: badFilenames.length });

        const links = data.links_all || [];
        const genericAnchors = links.filter((l: any) => {
            const t = (l.text || "").toLowerCase().trim();
            return ["click here", "read more", "learn more", "more", "here", "view"].includes(t);
        });
        if (genericAnchors.length > 0) addFinding(findings, "SEO-ANCHOR-GENERIC", "low", websiteAuditId, page.url, { count: genericAnchors.length });
    });
}

function runDevMistakesRules(pages: any[], findings: FindingInput[], websiteAuditId: string) {
    pages.forEach(page => {
        const data = page.extracted_json as any;
        const isHtml = (page.content_type || "").includes("text/html");
        if (!data || !isHtml) return;

        // Localhost leaks
        const bodyText = (data.body_text_sample || "").toLowerCase();
        if (bodyText.includes('localhost') || bodyText.includes('127.0.0.1')) {
            addFinding(findings, "DEV-LOCALHOST-LEAK", "high", websiteAuditId, page.url);
        }

        // Deprecated tags
        if (data.deprecated_tags_detected?.length > 0) {
            addFinding(findings, "DEV-DEPRECATED-TAGS", "low", websiteAuditId, page.url, { tags: data.deprecated_tags_detected });
        }

        // Favicon
        if (!data.has_favicon) {
            addFinding(findings, "DEV-MISSING-FAVICON", "low", websiteAuditId, page.url);
        }

        // Console & Debug
        if (data.has_debug_logs) {
            addFinding(findings, "DEV-CONSOLE-LEAK", "low", websiteAuditId, page.url);
        }

        // Comments
        const todos = data.html_comments || [];
        if (todos.some((c: string) => /todo|fixme|xxx/i.test(c))) {
            addFinding(findings, "DEV-TODO-COMMENTS", "low", websiteAuditId, page.url);
        }

        // Events
        if (data.inline_event_handlers_count > 0) {
            addFinding(findings, "DEV-INLINE-EVENT-HANDLERS", "low", websiteAuditId, page.url, { count: data.inline_event_handlers_count });
        }
    });
}

function normalizeUrl(urlStr: string): string {
    try {
        const u = new URL(urlStr);
        u.hash = '';
        let path = u.pathname.replace(/\/+$/, '') || '/';
        return `${u.protocol}//${u.host.toLowerCase()}${path}${u.search}`;
    } catch {
        return urlStr;
    }
}

// SCORING LOGIC
function calculateCategorizedScores(findings: FindingInput[], discoveryFactor: number = 1.0) {
    const scores = {
        accessibility: { score: 100, count: 0 },
        compliance: { score: 100, count: 0 },
        trust: { score: 100, count: 0 },
        structure: { score: 100, count: 0 }
    };

    findings.forEach(f => {
        const penalty = getPenalty(f.severity);
        scores[f.category].score -= penalty;
        scores[f.category].count++;
    });

    // Clamp and Apply Discovery Integrity Factor
    Object.keys(scores).forEach(key => {
        const k = key as keyof typeof scores;
        scores[k].score = Math.max(5, Math.round(scores[k].score * discoveryFactor));
    });

    return scores;
}

function getPenalty(severity: string) {
    switch (severity) {
        case 'critical': return 10;
        case 'high': return 6;
        case 'medium': return 3;
        case 'low': return 1;
        default: return 0;
    }
}

function getPassedChecks(findings: FindingInput[]) {
    const failedIds = new Set(findings.map(f => f.rule_id));
    return MASTER_RULES
        .filter(r => !failedIds.has(r.rule_id))
        .map(r => ({
            ...r,
            frameworks: FRAMEWORK_MAP[r.rule_id] || []
        }));
}
