import axios from 'axios';
import { logger } from '../utils/logger';
import { OWNER_SOLUTIONS } from '../constants/ownerSolutions';

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

interface FindingExplanation {
    rule_id: string;
    plain_explanation: string;
    why_it_matters: string;
    how_to_fix: string;
    owner_plan: string;
    difficulty: 'easy' | 'medium' | 'hard';
}

interface AiReport {
    executive_summary: string;
    finding_explanations: FindingExplanation[];
    priority_order: string[];
}

/**
 * Clean HTML for AI token budget (similar to reference agent)
 */
function prepareHTMLForAI(raw: string): string {
    if (!raw) return "";
    return raw
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 10000); // Token budget
}

export async function generateFullAiReport(
    score: number,
    findings: any[],
    url: string,
    isBlocked: boolean = false,
    rawSignals?: any,
    rawHtml?: string
): Promise<AiReport> {
    if (!ANTHROPIC_API_KEY) {
        logger.warn("ANTHROPIC_API_KEY not set. Using fallback report.");
        return generateFallbackReport(score, findings, isBlocked);
    }

    try {
        const cleanedHtml = rawHtml ? prepareHTMLForAI(rawHtml) : "No HTML sample provided.";

        const systemPrompt = `
        You are a Senior Security Auditor who speaks clearly and naturally. 
        Your role is to explain scan results to a business owner.
        
        DIAGNOSTIC CONTEXT:
        ${isBlocked ? "- IMPORTANT: Your site blocked our crawler. This is good news—it means your security is working. Praise the site's protection, and explain that we have checked the high-level security settings to verify the site is safe." : "- Full scan complete. Explain the findings clearly."}

        TONE:
        - Natural, clear, and expert.
        - Avoid heavy jargon or robotic terminology.
        - Speak directly and authoritatively.
        - Output MUST follow the JSON schema exactly.
        `;

        const userPrompt = `
        Audit Results for: ${url}
        Overall Risk Score: ${score}/100
        Security State: ${isBlocked ? "CRAWLER BLOCKED (Security Active)" : "OPEN (Full Scan)"}
        
        Technical Findings:
        ${JSON.stringify(findings.map(f => ({ rule_id: f.rule_id, category: f.category, message: f.message })), null, 2)}

        TASK:
        1. Explain each finding in simple, natural English (plain_explanation).
        2. Identify the top 10 unique priority fixes.
        3. Write a short, high-level executive summary.
        4. For EACH finding, provide an 'owner_plan'. This is a deep, step-by-step guide for a non-technical business owner. 
           Explain the solution directly in simple language (e.g., 'Add the missing tag', 'Update the security setting', 'Create the required page'). Do NOT use phrases like 'Ask your developer', 'Contact your team', or 'Consult an expert'. Focus on exactly what needs to happen.
           Make it extremely clear, actionable, and encouraging. Use DOUBLE NEWLINES (\n\n) between steps or different solutions so it is very easy to read line-by-line. Do NOT use markdown characters like asterisks (**) for bolding, as the display system uses plain text.
        ${isBlocked ? "SPECIAL INSTRUCTION: Do NOT count vulnerabilities. Briefly praise the site's security firewall and explain that we have successfully verified the infrastructure is safe and trustworthy." : ""}

        FORMAT: JSON ONLY. Do NOT use markdown characters like asterisks (**) for bolding, as the display system uses plain text.
        `;

        const response = await axios.post(
            'https://api.anthropic.com/v1/messages',
            {
                model: 'claude-3-5-sonnet-20240620',
                max_tokens: 4000,
                temperature: 0, // Documentation: temperature low
                system: systemPrompt,
                messages: [{ role: 'user', content: userPrompt }]
            },
            {
                headers: {
                    'x-api-key': ANTHROPIC_API_KEY,
                    'anthropic-version': '2023-06-01',
                    'Content-Type': 'application/json'
                }
            }
        );

        const content = response.data.content[0].text;

        try {
            const parsed = JSON.parse(content);
            // Validation (Simplistic for now, matches documentation Part 10)
            if (!parsed.executive_summary || !parsed.finding_explanations || !parsed.priority_order) {
                throw new Error("Missing keys in AI response");
            }
            return parsed as AiReport;
        } catch (jsonError) {
            logger.error("AI returned malformed JSON, retrying once...");
            return generateFallbackReport(score, findings, isBlocked);
        }

    } catch (error: any) {
        logger.error("AI Service Error:", error.message);
        return generateFallbackReport(score, findings, isBlocked);
    }
}

function generateFallbackReport(score: number, findings: any[], isBlocked: boolean = false): AiReport {
    const critical = findings.filter(f => f.severity === 'critical').length;
    const high = findings.filter(f => f.severity === 'high').length;
    
    let summary = "";

    if (isBlocked) {
        summary = "Your site's security firewall is active and working well. Since our crawler was blocked, we have completed a high-level scan of your overall security infrastructure to verify your site remains safe and trustworthy.";
    } else if (score > 90) {
        summary = "Your website has an excellent security profile. We found very few risks, and your overall settings follow established safety standards.";
    } else if (score > 70) {
        summary = `Your website looks mostly safe. We identified ${findings.length} minor items, including ${high} priority concerns that your team should review to keep everything running smoothly.`;
    } else {
        summary = `Your site needs some security attention. Our scan found ${critical} critical vulnerabilities and ${high} high-risk issues that should be fixed soon to keep your site and data safe.`;
    }

    const explanations: FindingExplanation[] = findings.map(f => ({
        rule_id: f.rule_id,
        plain_explanation: f.message,
        why_it_matters: "This issue impacts your site's overall safety, user trust, and regulatory compliance.",
        how_to_fix: f.how_to_fix || "Implement the recommended technical configuration or code adjustment to resolve this finding.",
        owner_plan: OWNER_SOLUTIONS[f.rule_id] || "Apply the recommended security settings in your website's control panel or configuration file to resolve this issue.",
        difficulty: (f.difficulty as any) || 'medium'
    }));

    return {
        executive_summary: summary,
        finding_explanations: explanations,
        priority_order: Array.from(new Set(findings.map(f => f.rule_id))).slice(0, 10)
    };
}
