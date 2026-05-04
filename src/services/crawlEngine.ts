import { chromium, Browser, BrowserContext, Page } from "playwright";
import { randomUUID } from "node:crypto";
import robotsParser from "robots-parser";
import axios from "axios";
import db from "../config/db";
import { logger } from "../utils/logger";
import { assertSafeUrl } from "../utils/ssrfGuard";

interface PageSignal {
    url: string;
    depth: number;
    title: string;
    meta: any;
    status_code: number;
    content_type: string;
    extracted_json: {
        headings: { level: number; text: string; innerHTML: string; selector: string; snippet: string }[];
        links_internal: { href: string; text: string; html: string; selector: string; snippet: string; rel?: string; is_nofollow?: boolean }[];
        links_external: { href: string; text: string; html: string; selector: string; snippet: string; rel?: string; is_nofollow?: boolean }[];
        images: { src: string; alt: string | null; has_alt_attr: boolean; width: string | null; height: string | null; selector: string; snippet: string }[];
        forms: { id: string | null; labels_count: number; orphan_inputs_count: number; method: string; selector: string; snippet: string }[];
        inline_styles: { selector: string; snippet: string }[];
        has_favicon: boolean;
        html_lang: string | null;
        total_scripts: number;
        has_ssl: boolean;
        body_text_sample?: string;
        canonical: string | null;
        og_title: string | null;
        og_image: string | null;
        twitter_card: string | null;
        gtm_present: boolean;
        descriptions: string[];
        strong_tags_count: number;
        social_links: string[];
        word_count: number;
        text_to_code_ratio: number;
        lorem_ipsum_detected: boolean;
        html_structure: {
            html_count: number;
            body_count: number;
            head_count: number;
            missing_html_end: boolean;
            missing_body_end: boolean;
            missing_head_end: boolean;
            content_after_html: boolean;
            content_before_doctype: boolean;
            has_doctype: boolean;
        };
        viewport: { content: string; count: number; has_width: boolean; has_initial_scale: boolean; prevents_scaling: boolean };
        charset: string | null;
        id_attributes: string[];
        table_details: { has_caption: boolean; has_th: boolean }[];
        onclick_urls: string[];
        protocol_links: { protocol: string; href: string }[];
        malformed_hrefs: string[];
        links_before_h1: number;
        base_urls: string[];
        // Integrated from Agent
        security_headers: {
            csp: boolean;
            x_frame_options: boolean;
            hsts: boolean;
            x_content_type: boolean;
            referrer_policy: boolean;
            permissions_policy?: boolean;
            server: string | null;
            powered_by?: string | null;
            cors?: any;
        };
        compliance: {
            has_cookie_banner: boolean;
            cookie_signals_found: string[];
        };
        accessibility: {
            has_aria_labels: boolean;
            has_skip_link: boolean;
            has_role_attributes: boolean;
            has_role_landmarks?: boolean;
        };
        performance: {
            has_lazy_load: boolean;
            render_blocking_scripts: number;
            dom_size: number;
            dom_depth: number;
            dom_width: number;
        };
    };
}

// TITAN-GRADE CRAWL LIMITS
const MAX_PAGES = 20;
const MAX_DEPTH = 2;
const PAGE_TIMEOUT = 20000;
const GLOBAL_TIMEOUT = 120000; // 120 seconds

const IGNORE_EXTENSIONS = [
    '.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp', '.pdf', '.zip', '.exe', '.docx', '.xlsx', '.mp4', '.mp3'
];
const IGNORE_PATHS = ['/login', '/wp-admin', '/admin', '/api/', '/graphql', '/auth'];

// 🎯 COMPLIANCE CATEGORY DEFINITIONS (Universal & Multilingual)
const CATEGORY_MAP: Record<string, { patterns: RegExp[], score: number, label: string }> = {
    PRIVACY: {
        label: 'Privacy Policy',
        score: 150,
        patterns: [/privacy-policy/i, /privacy-and-policy/i, /privacy-notice/i, /privacy-statement/i, /data-policy/i, /privacypolicy/i, /privacy/i, /privacidad/i, /datenschutz/i, /politique-confidentialite/i]
    },
    TERMS: {
        label: 'Terms & Conditions',
        score: 140,
        patterns: [/terms-and-conditions/i, /terms-of-service/i, /terms-of-use/i, /terms/i, /conditions/i, /tos/i, /t&c/i, /agreement/i, /user-agreement/i, /legal-terms/i, /usage-terms/i]
    },
    COOKIE: {
        label: 'Cookie Policy',
        score: 130,
        patterns: [/cookie-policy/i, /cookie-notice/i, /cookie-consent/i, /cookie-settings/i, /cookies/i, /cookie-usage/i]
    },
    REFUND: {
        label: 'Refund Policy',
        score: 125,
        patterns: [/refund-policy/i, /return-policy/i, /cancellation-policy/i, /returns-and-refunds/i, /refunds/i, /cancellation/i]
    },
    SUPPORT_POLICY: {
        label: 'Support Policy',
        score: 120,
        patterns: [/support-policy/i, /customer-service-policy/i, /service-level-agreement/i, /sla/i, /help-policy/i]
    },
    LEGAL: {
        label: 'Legal/Imprint',
        score: 110,
        patterns: [/legal-notice/i, /legal/i, /imprint/i, /impressum/i, /disclaimer/i, /regulatory/i, /compliance/i, /gdpr/i, /ccpa/i]
    },
    ACCESSIBILITY: {
        label: 'Accessibility',
        score: 105,
        patterns: [/accessibility-statement/i, /accessibility/i, /a11y/i]
    },
    CONTACT: {
        label: 'Contact Us',
        score: 90,
        patterns: [/contact-us/i, /contact/i, /get-in-touch/i, /reach-us/i, /support/i, /help-center/i, /customer-care/i]
    },
    ABOUT: {
        label: 'About Us',
        score: 80,
        patterns: [/about-us/i, /about/i, /who-we-are/i, /our-story/i, /company/i, /team/i, /culture/i]
    },
    CAREERS: {
        label: 'Careers',
        score: 70,
        patterns: [/careers/i, /career/i, /jobs/i, /vacancies/i, /hiring/i, /join-us/i]
    },
    SERVICES: {
        label: 'Services',
        score: 60,
        patterns: [/services/i, /solutions/i, /what-we-do/i, /expertise/i, /capabilities/i]
    },
    PORTFOLIO: {
        label: 'Portfolio',
        score: 50,
        patterns: [/portfolio/i, /case-studies/i, /our-work/i, /clients/i, /success-stories/i, /projects/i]
    },
    PRICING: {
        label: 'Pricing',
        score: 45,
        patterns: [/pricing/i, /plans/i, /subscription/i, /costs/i]
    },
    BLOG: {
        label: 'Blog/Insights',
        score: 20,
        patterns: [/blog/i, /news/i, /insights/i, /articles/i, /posts/i, /press/i]
    }
};

function getPriorityScore(url: string, text: string): number {
    const normUrl = url.toLowerCase();
    const normText = text.toLowerCase();
    
    let urlPath = '';
    try {
        urlPath = new URL(url).pathname.toLowerCase().replace(/\/$/, ""); 
    } catch(e) { urlPath = normUrl; }

    // 🛡️ BLOG PROTECTOR: Cap blog/article content to Score 20 regardless of titles
    const isBlogContext = urlPath.includes('/blog/') || 
                          urlPath.includes('/posts/') || 
                          urlPath.includes('/article/') || 
                          urlPath.includes('/insights/');
    
    // Iterate through Category Map from highest to lowest score
    const categories = Object.values(CATEGORY_MAP).sort((a, b) => b.score - a.score);

    for (const cat of categories) {
        // If it's a blog context, only allow BLOG category or lower
        if (isBlogContext && cat.score > 20) continue;

        const urlMatch = cat.patterns.some(p => p.test(urlPath));
        const textMatch = cat.patterns.some(p => p.test(normText));

        if (urlMatch) return cat.score;
        if (textMatch) return cat.score - 5; // Slight penalty for matching text but not URL path
    }

    // Default Score
    return 10;
}

/**
 * RECURSIVE SITEMAP HARVESTER
 * Fetches all URLs from a sitemap, handling sitemap indexes recursively.
 */
async function fetchSitemapUrls(sitemapUrl: string, websiteAuditId: string, visitedXml = new Set<string>()): Promise<string[]> {
    if (visitedXml.has(sitemapUrl)) return [];
    visitedXml.add(sitemapUrl);

    try {
        logger.info(`[AUDIT:${websiteAuditId}] 🗺️ Harvesting Sitemap: ${sitemapUrl}`);
        const res = await axios.get(sitemapUrl, { timeout: 15000 });
        if (!res.data || typeof res.data !== 'string') return [];

        const urls: string[] = [];

        // 1. Check for nested sitemaps (Sitemap Index)
        const sitemapMatches = res.data.match(/<sitemap>[\s\S]*?<loc>(.*?)<\/loc>[\s\S]*?<\/sitemap>/g);
        if (sitemapMatches) {
            for (const sm of sitemapMatches) {
                const loc = sm.match(/<loc>(.*?)<\/loc>/)?.[1];
                if (loc) {
                    const subUrls = await fetchSitemapUrls(loc, websiteAuditId, visitedXml);
                    urls.push(...subUrls);
                }
            }
        }

        // 2. Extract direct URLs
        const urlMatches = res.data.match(/<loc>(.*?)<\/loc>/g);
        if (urlMatches) {
            for (const loc of urlMatches) {
                const url = loc.replace('<loc>', '').replace('</loc>', '').trim();
                if (!url.includes('.xml')) { // Avoid re-adding xml as a scan page
                    urls.push(url);
                }
            }
        }

        return [...new Set(urls)]; // Deduplicate
    } catch (e) {
        logger.warn(`[AUDIT:${websiteAuditId}] ⚠️ Sitemap failed: ${sitemapUrl}`);
        return [];
    }
}

/**
 * Main entry point for the crawl process.
 */
export async function startCrawl(scanId: string, websiteAuditId: string, startUrl: string) {
    const startTime = Date.now();
    let browser: Browser | null = null;
    let queue: { url: string; depth: number; score: number }[] = [];
    const visited = new Set<string>();
    let origin: string = "";
    let robots: any = null;

    try {
        const normalizedUrl = normalizeUrl(startUrl);
        const urlObj = new URL(normalizedUrl);
        origin = urlObj.origin;

        logger.info(`[SCAN:${scanId}] 🚀 STARTING CRAWL | Target: ${normalizedUrl} | Origin: ${origin}`);

        // 2. Initial SSRF Protection
        logger.info(`[SCAN:${scanId}] 🛡️ Validating SSRF Safety...`);
        await assertSafeUrl(normalizedUrl);
        logger.info(`[SCAN:${scanId}] ✅ Target URL is safe.`);

        // 2.5. CLEAR OLD DATA for a Fresh Audit
        // Since we are reusing the WebsiteAudit ID for Rescans, we must clear old findings and pages
        logger.info(`[SCAN:${scanId}] 🧹 Clearing old audit data for Audit: ${websiteAuditId}...`);
        await db.$transaction([
            db.finding.deleteMany({ where: { website_audit_id: websiteAuditId } }),
            db.scanPage.deleteMany({ where: { website_audit_id: websiteAuditId } })
        ]);
        logger.info(`[SCAN:${scanId}] ✨ Old data cleared.`);

        // 3. Status Update
        await db.scan.updateMany({
            where: { id: scanId },
            data: { status: "crawling" }
        });

        // 4. Fetch robots.txt
        logger.info(`[SCAN:${scanId}] 🤖 Checking robots.txt...`);
        const robotsUrl = `${origin}/robots.txt`;
        const robotsRes = await axios.get(robotsUrl, { timeout: 5000 }).catch(() => null);
        if (robotsRes) {
            robots = robotsParser(robotsUrl, robotsRes.data);
            logger.info(`[SCAN:${scanId}] 🤖 Found robots.txt. Rules applied.`);
        } else {
            logger.info(`[SCAN:${scanId}] 🤖 No robots.txt found. Continuing with default rules.`);
        }

        // Save robots.txt status for rules engine
        await db.scanPage.create({
            data: {
                id: randomUUID(),
                website_audit_id: websiteAuditId,
                url: robotsUrl,
                depth: 1,
                status_code: robotsRes ? robotsRes.status : 404,
                content_type: "text/plain",
                title: "Robots.txt",
                meta: {},
                extracted_json: {}
            }
        });

        // 5. Launch Browser
        logger.info(`[SCAN:${scanId}] 🌐 Launching Playwright Browser...`);
        browser = await chromium.launch({
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu'
            ]
        });
        logger.info(`[SCAN:${scanId}] ✅ Browser launched successfully.`);

        const context = await browser.newContext({
            userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 ScanlyzBot/1.0',
            viewport: { width: 1280, height: 720 },
            ignoreHTTPSErrors: true
        });

        // 💎 INTEGRATED DISCOVERY & PRIORITIZATION FLOW 💎
        logger.info(`[SCAN:${scanId}] 🛰️ STARTING UNIFIED DISCOVERY PHASE...`);
        
        const candidateUrls = new Set<string>();

        // STEP 1: Sitemap Discovery
        logger.info(`[SCAN:${scanId}] 🗺️ Discovery: Harvesting Sitemaps...`);
        const initialSitemaps = robots?.getSitemaps() || [`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`];
        for (const sUrl of initialSitemaps) {
            const discovered = await fetchSitemapUrls(sUrl, websiteAuditId);
            discovered.forEach(u => candidateUrls.add(normalizeUrl(u)));
        }

        // STEP 2: Home Page (Page 1) Discovery
        // We visit the home page first to get Header & Footer links as per desired flow
        // logger.info(`[SCAN:${scanId}] 🏠 Discovery: Harvesting Home Page navigation (Page 1/20)...`);
        const homeResult = await processPage(normalizedUrl, 0, scanId, websiteAuditId, context, {
            visited,
            queue: [], // Temporary empty queue for initial crawl
            origin,
            robots
        });
        
        // Update origin if home page redirected
        if (homeResult?.actualOrigin) origin = homeResult.actualOrigin;

        // Extract links discovered on home page from DB
        const homePageRecord = await db.scanPage.findFirst({
            where: { website_audit_id: websiteAuditId, url: normalizedUrl },
            select: { extracted_json: true }
        });
        
        if (homePageRecord && (homePageRecord.extracted_json as any)?.links_all) {
            (homePageRecord.extracted_json as any).links_all.forEach((l: any) => {
                const norm = normalizeUrl(l.href);
                if (isUrlAllowed(norm, origin, robots, scanId)) {
                    candidateUrls.add(norm);
                }
            });
        }

        // STEP 3: Intelligent Deduplication & Category Prioritization
        // logger.info(`[SCAN:${scanId}] ⚖️ Discovery Complete. Total unique verified routes found: ${candidateUrls.size}`);
        // console.log(`\x1b[36m[DISCOVERY] Total unique routes collected for ${origin}: ${candidateUrls.size}\x1b[0m`);

        const classifiedQueue: { url: string; depth: number; score: number; category?: string }[] = [];
        
        candidateUrls.forEach(url => {
            if (visited.has(url)) return;
            
            let categoryKey: string | undefined = undefined;
            const normUrl = url.toLowerCase();
            
            // Auto-detect category using the universal map
            for (const [key, config] of Object.entries(CATEGORY_MAP)) {
                if (config.patterns.some(p => p.test(normUrl))) {
                    categoryKey = key;
                    break;
                }
            }

            classifiedQueue.push({ 
                url, 
                depth: 1, 
                score: getPriorityScore(url, ''), 
                category: categoryKey 
            });
        });

        // STEP 4: "Top Choice" Winner Selection for EACH Compliance Category
        const categoryWinners = new Map<string, string>();
        
        Object.entries(CATEGORY_MAP).forEach(([key, config]) => {
            if (config.score < 100) return; // Only pick winners for high-priority compliance tiers

            const candidates = classifiedQueue.filter(q => q.category === key);
            if (candidates.length > 0) {
                const winner = candidates.sort((a, b) => {
                    // Winner logic: prefer matches that include the exact label-slug or shortest path
                    const slug = config.label.toLowerCase().replace(/\s+/g, '-');
                    const aIsExact = a.url.includes(slug);
                    const bIsExact = b.url.includes(slug);
                    if (aIsExact && !bIsExact) return -1;
                    if (!aIsExact && bIsExact) return 1;
                    return a.url.length - b.url.length;
                })[0];
                categoryWinners.set(key, winner.url);
            }
        });

        // Assign Final Scores
        queue = classifiedQueue.map(item => {
            if (item.category && categoryWinners.has(item.category)) {
                const winnerUrl = categoryWinners.get(item.category);
                if (item.url === winnerUrl) {
                    const score = CATEGORY_MAP[item.category].score;
                    // console.log(`\x1b[32m[DISCOVERY] Top-tier ${CATEGORY_MAP[item.category].label} found: ${item.url}\x1b[0m`);
                    return { ...item, score }; 
                } else {
                    // Demote duplicates within the same category
                    // console.log(`\x1b[33m[DISCOVERY] Demoting secondary ${CATEGORY_MAP[item.category].label}: ${item.url}\x1b[0m`);
                    return { ...item, score: 1 };
                }
            }
            return item;
        });

        // Sort the queue initially for the logging summary
        queue.sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            return a.depth - b.depth;
        });

        // FULL TRANSPARENCY: Console Log the Final Prioritized Queue
        // console.log(`\x1b[35m[DISCOVERY] Final Prioritized Scan Queue (${queue.length} routes):\x1b[0m`);
        queue.forEach((item, index) => {
            let color = '\x1b[0m'; // Default
            if (item.score >= 140) color = '\x1b[32m'; // Green for high priority
            else if (item.score === 1) color = '\x1b[90m'; // Gray for demoted duplicates
            
            // console.log(`  ${index + 1}. [Score: ${item.score}] ${color}${item.url}\x1b[0m`);
        });

        // 6. MAIN SCAN LOOP
        while (queue.length > 0 && visited.size < MAX_PAGES) {
            if (Date.now() - startTime > GLOBAL_TIMEOUT) {
                logger.warn(`[SCAN:${scanId}] ⚠️ Global timeout reached.`);
                break;
            }

            queue.sort((a, b) => {
                if (b.score !== a.score) return b.score - a.score;
                return a.depth - b.depth;
            });

            const seenInQueue = new Set();
            queue = queue.filter(item => {
                if (seenInQueue.has(item.url)) return false;
                seenInQueue.add(item.url);
                return true;
            });

            const current = queue.shift();
            if (!current) break;
            if (visited.has(current.url)) continue;

            logger.info(`[SCAN:${scanId}] 🔍 NEXT [${visited.size}/${MAX_PAGES}] (Score: ${current.score}): ${current.url}`);

            try {
                await processPage(current.url, current.depth, scanId, websiteAuditId, context, {
                    visited,
                    queue,
                    origin,
                    robots
                });
            } catch (pError) {
                logger.error(`[SCAN:${scanId}] ❌ Fatal page error: ${current.url}`, pError);
            }
        }


        logger.info(`[SCAN:${scanId}] 🏁 CRAWL STAGE COMPLETE | Visited: ${visited.size} | Queue Left: ${queue.length}`);

        // 6. Transition to Rules Evaluation (Handled in controller after startCrawl but also here for safety)
        logger.info(`[SCAN:${scanId}] ⚖️ Transitioning to Rules Engine...`);
        await db.scan.updateMany({
            where: { id: scanId },
            data: { status: "rules_evaluation" }
        });

    } catch (error) {
        logger.error(`[SCAN:${scanId}] 💀 CRAWL ENGINE FATAL ERROR:`, error);
        await db.scan.updateMany({
            where: { id: scanId },
            data: { status: "failed" }
        });
    } finally {
        if (browser) {
            logger.info(`[SCAN:${scanId}] 🔌 Closing browser.`);
            await browser.close();
        }
    }
}

/**
 * Normalize URLs to avoid duplicates (e.g., https://site.com/ vs https://site.com)
 */
function normalizeUrl(urlStr: string): string {
    try {
        const u = new URL(urlStr);
        u.hash = '';
        // Remove trailing slash except for root origin
        let path = u.pathname.replace(/\/+$/, '') || '/';
        return `${u.protocol}//${u.host.toLowerCase()}${path}${u.search}`;
    } catch {
        return urlStr;
    }
}

async function initRobots(origin: string) {
    try {
        const res = await axios.get(`${origin}/robots.txt`, { timeout: 5000 });
        return robotsParser(`${origin}/robots.txt`, res.data);
    } catch (e) {
        return null;
    }
}

function isUrlAllowed(url: string, origin: string, robots: any, scanId: string): boolean {
    try {
        const u = new URL(url);

        // Internal links only
        const baseOrigin = origin.replace(/^https?:\/\/(www\.)?/, '').toLowerCase();
        const linkOrigin = u.origin.replace(/^https?:\/\/(www\.)?/, '').toLowerCase();

        if (baseOrigin !== linkOrigin) return false;

        // Robots.txt check - In "Audit Mode", we record disallows but don't necessarily stop 
        // unless it's an obviously dangerous or private path.
        if (robots && !robots.isAllowed(url, 'ScanlyzBot')) {
            logger.info(`[SCAN:${scanId}] 🤖 Robots.txt DISALLOW detected for ${url}. Proceeding with audit-only signal.`);
            // We return true here because we want to AUDIT it for compliance, 
            // even if the site owner wants to hide it from search engines.
        }

        // Ignore list (Standard system paths)
        if (IGNORE_PATHS.some(p => u.pathname.toLowerCase().includes(p.toLowerCase()))) return false;

        // Ignore query param heavy dynamic pages (Prevents infinite crawling of filters/search)
        if (u.searchParams.size > 5) return false;

        return true;
    } catch {
        return false;
    }
}

async function processPage(
    url: string,
    depth: number,
    scanId: string,
    websiteAuditId: string,
    context: BrowserContext,
    state: { visited: Set<string>; queue: { url: string; depth: number; score: number }[]; origin: string; robots: any }
): Promise<{ actualOrigin: string } | void> {
    const normUrl = normalizeUrl(url);
    if (state.visited.has(normUrl)) {
        logger.info(`[SCAN:${scanId}] ⏩ Skipping already visited: ${normUrl}`);
        return;
    }
    state.visited.add(normUrl);

    logger.info(`[SCAN:${scanId}] 📑 Processing Page: ${normUrl}`);
    const page: Page = await context.newPage();

    // PERFORMANCE: Intercept and block unnecessary resources
    await page.route('**/*', route => {
        const type = route.request().resourceType();
        if (['image', 'media', 'font'].includes(type) && !route.request().url().includes('favicon')) {
            return route.abort();
        }
        return route.continue();
    });

    try {
        logger.info(`[SCAN:${scanId}] 🌍 Navigating to ${normUrl}...`);
        const response = await page.goto(normUrl, {
            waitUntil: 'load',
            timeout: PAGE_TIMEOUT
        });

        // 🛡️ MASTERPIECE STEALTH DETECTION (Identify Captcha/WAF/Interception)
        const pageContent = await page.content();
        const pageTitle = await page.title();
        
        let isBlocked = response?.status() === 403 || 
                          response?.status() === 429 || 
                          pageContent.includes('cf-challenge') || 
                          pageContent.toLowerCase().includes('captcha');

        if (isBlocked) {
            logger.warn(`[SCAN:${scanId}] 🛡️ STEALTH DETECTION: Security Intercept active at ${normUrl}. Switching to Infrastructure Mode.`);
            await db.scan.updateMany({
                where: { id: scanId },
                data: { 
                    is_restricted: true,
                    restriction_reason: "Professional-grade bot protection or firewall detected on the target infrastructure."
                }
            });
        }

        // Deep Discovery: Scroll to trigger lazy-loaded links (Footer links)
        logger.info(`[SCAN:${scanId}] 🖱️ Performing Discovery Scroll...`);
        await page.evaluate(async () => {
            window.scrollTo(0, document.body.scrollHeight);
            await new Promise(r => setTimeout(r, 1000));
            window.scrollTo(0, 0);
        });

        // ⏱️ Wait for client-side hydration
        await page.waitForTimeout(2500);

        // Secondary Stealth Check (After Hydration)
        const textContentAfter = await page.evaluate(() => document.body.innerText || "");
        const titleAfter = await page.title();
        if (!isBlocked && (titleAfter.length < 2 && textContentAfter.length < 30)) {
            logger.warn(`[SCAN:${scanId}] 🛡️ STEALTH DETECTION: Minimal content discovered after hydration. Flagging as restricted.`);
            isBlocked = true;
        }

        if (!response) {
            logger.warn(`[SCAN:${scanId}] ⚠️ No response for ${normUrl}. Skipping.`);
            return;
        }

        const actualOrigin = new URL(page.url()).origin;
        const status = response.status();
        logger.info(`[SCAN:${scanId}] 📥 HTTP ${status} received for ${normUrl} (Actual: ${page.url()}).`);

        if (isBlocked) {
            logger.warn(`[SCAN:${scanId}] 🛡️ Security Intercept active at ${normUrl}. Switching to Infrastructure Mode.`);
            await db.scan.updateMany({
                where: { id: scanId },
                data: { 
                    is_restricted: true,
                }
            });
        }

        // Extract Advanced Signals via Injected Script
        logger.info(`[SCAN:${scanId}] 🧬 Extracting DOM signals...`);
        const signals = await page.evaluate(`(function() {
            if (!document.body) return null;

            const getSnippet = (el) => {
                if (!el) return "";
                return (el.outerHTML || "").slice(0, 500);
            };

            const isLabeled = (el) => {
                const id = el.getAttribute('id');
                const hasFor = id ? document.querySelector('label[for="' + id + '"]') : false;
                const hasWrap = el.closest('label');
                const hasAria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title');
                return !!(hasFor || hasWrap || hasAria);
            };

            const getSelector = (el) => {
                const path = [];
                let current = el;
                while (current && current.nodeType === 1) {
                    let selector = current.nodeName.toLowerCase();
                    if (current.id) {
                        selector += '#' + current.id;
                        path.unshift(selector);
                        break;
                    } else {
                        let sibling = current;
                        let nth = 1;
                        while (sibling.previousElementSibling) {
                            sibling = sibling.previousElementSibling;
                            if (sibling.nodeName.toLowerCase() === selector) nth++;
                        }
                        if (nth > 1) selector += ':nth-of-type(' + nth + ')';
                    }
                    path.unshift(selector);
                    current = current.parentElement;
                }
                return path.join(' > ');
            };

            const queryAllDeep = (selector, root = document) => {
                const results = [];
                const stack = [root];
                while (stack.length > 0) {
                    const node = stack.pop();
                    if (!node) continue;
                    if (node.querySelectorAll) {
                        try {
                            const found = node.querySelectorAll(selector);
                            for (let i = 0; i < found.length; i++) results.push(found[i]);
                            const allElements = node.querySelectorAll('*');
                            for (let i = 0; i < allElements.length; i++) {
                                if (allElements[i].shadowRoot) stack.push(allElements[i].shadowRoot);
                            }
                        } catch(e) {}
                    }
                }
                return [...new Set(results)];
            };

            const getDeepText = (root = document.body) => {
                let text = "";
                const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
                let node;
                while (node = walker.nextNode()) text += node.textContent + " ";
                const allElements = root.querySelectorAll ? Array.from(root.querySelectorAll('*')) : [];
                allElements.forEach(el => {
                    if (el.shadowRoot) text += getDeepText(el.shadowRoot);
                });
                return text;
            };

            const inputSelector = 'input:not([type="hidden"]), select, textarea, [role="textbox"], [role="searchbox"], [role="combobox"]';
            const deepText = getDeepText();
            const rawHtml = document.documentElement.outerHTML;
            
            const firstH1 = document.querySelector('h1');
            let linksBeforeH1 = 0;
            if (firstH1) {
                const allLinks = document.querySelectorAll('a');
                for (const link of allLinks) {
                    if (link.compareDocumentPosition(firstH1) & Node.DOCUMENT_POSITION_FOLLOWING) {
                        linksBeforeH1++;
                    } else {
                        break;
                    }
                }
            }

            return {
                headings: queryAllDeep('h1, h2, h3, h4, h5, h6').map(h => ({
                    level: parseInt(h.tagName[1]),
                    text: h.innerText.trim(),
                    innerHTML: h.innerHTML,
                    selector: getSelector(h),
                    snippet: getSnippet(h)
                })),
                images: queryAllDeep('img').map(img => ({
                    src: img.src,
                    alt: img.getAttribute('alt'),
                    has_alt_attr: img.hasAttribute('alt'),
                    width: img.getAttribute('width'),
                    height: img.getAttribute('height'),
                    selector: getSelector(img),
                    snippet: getSnippet(img)
                })),
                forms: queryAllDeep('form').map(f => {
                    const inputs = Array.from(f.querySelectorAll(inputSelector));
                    const orphanInputs = inputs.filter(i => !isLabeled(i));
                    return {
                        id: f.id || null,
                        labels_count: f.querySelectorAll('label').length,
                        orphan_inputs: orphanInputs.map(i => ({ selector: getSelector(i), snippet: getSnippet(i) })),
                        orphan_inputs_count: orphanInputs.length,
                        method: (f.getAttribute('method') || 'GET').toUpperCase(),
                        selector: getSelector(f),
                        snippet: getSnippet(f)
                    };
                }),
                links_all: queryAllDeep('a').map(a => ({
                    href: a.href,
                    text: (a.innerText || "").trim(),
                    html: a.innerHTML,
                    rel: a.getAttribute('rel'),
                    is_nofollow: (a.getAttribute('rel') || '').toLowerCase().includes('nofollow'),
                    aria_label: a.getAttribute('aria-label'),
                    title: a.getAttribute('title'),
                    selector: getSelector(a),
                    snippet: getSnippet(a)
                })).filter(l => l.href),
                scripts: queryAllDeep('script').map(s => s.src).filter(Boolean),
                inline_styles: queryAllDeep('[style]').map(el => ({
                    selector: getSelector(el),
                    snippet: getSnippet(el)
                })),
                has_favicon: !!document.querySelector('link[rel*="icon"]'),
                html_lang: document.documentElement.getAttribute('lang'),
                total_scripts: document.querySelectorAll('script').length,
                has_ssl: window.location.protocol === 'https:',
                body_text_sample: deepText.slice(0, 20000),
                word_count: deepText.split(/\s+/).filter(w => w.length > 0).length,
                text_to_code_ratio: (deepText.length / rawHtml.length) * 100,
                lorem_ipsum_detected: /lorem ipsum|dolor sit amet/i.test(deepText),
                canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || null,
                og_title: document.querySelector('meta[property="og:title"]')?.getAttribute('content') || null,
                og_image: document.querySelector('meta[property="og:image"]')?.getAttribute('content') || null,
                twitter_card: document.querySelector('meta[name="twitter:card"]')?.getAttribute('content') || null,
                gtm_present: !!document.querySelector('script[src*="googletagmanager.com"]') || rawHtml.includes('GTM-'),
                descriptions: queryAllDeep('meta[name="description"]').map(m => m.getAttribute('content') || ''),
                strong_tags_count: queryAllDeep('strong, b').length,
                social_links: queryAllDeep('a').filter(a => a.href && a.href.match(/facebook\.com|twitter\.com|linkedin\.com|instagram\.com|youtube\.com|x\.com/i)).map(a => a.href),
                deprecated_tags_detected: queryAllDeep('center, font, big, strike, tt, frame, frameset').map(t => t.tagName.toLowerCase()),
                inline_event_handlers_count: queryAllDeep('*').filter(el => Array.from(el.attributes).some(attr => attr.name.startsWith('on'))).length,
                onclick_urls: queryAllDeep('*').filter(el => el.getAttribute('onclick')?.includes('http')).map(el => el.getAttribute('onclick')),
                protocol_links: queryAllDeep('a').filter(a => a.href && !a.href.startsWith('http') && !a.href.startsWith('#') && !a.href.startsWith('/')).map(a => ({ protocol: a.href.split(':')[0], href: a.href })),
                malformed_hrefs: queryAllDeep('a').filter(a => !a.getAttribute('href') || a.getAttribute('href') === '').map(a => getSnippet(a)),
                links_before_h1: (function() {
                    const firstH1 = document.querySelector('h1');
                    if (!firstH1) return document.querySelectorAll('a').length;
                    let count = 0;
                    const allLinks = document.querySelectorAll('a');
                    for (const a of allLinks) {
                        if (a.compareDocumentPosition(firstH1) & Node.DOCUMENT_POSITION_FOLLOWING) count++;
                        else break;
                    }
                    return count;
                })(),
                id_attributes: Array.from(document.querySelectorAll('[id]')).map(el => el.id),
                table_details: Array.from(document.querySelectorAll('table')).map(table => ({
                    has_caption: !!table.querySelector('caption'),
                    has_th: !!table.querySelector('th')
                })),
                base_urls: queryAllDeep('base').map(b => b.getAttribute('href')).filter(Boolean),
                html_structure: {
                    html_count: document.querySelectorAll('html').length,
                    body_count: document.querySelectorAll('body').length,
                    head_count: document.querySelectorAll('head').length,
                    missing_html_end: !rawHtml.toLowerCase().includes('</html>'),
                    missing_body_end: !rawHtml.toLowerCase().includes('</body>'),
                    missing_head_end: !rawHtml.toLowerCase().includes('</head>'),
                    content_after_html: rawHtml.toLowerCase().indexOf('</html>') !== -1 && rawHtml.toLowerCase().indexOf('</html>') < rawHtml.length - 20,
                    content_before_doctype: rawHtml.toLowerCase().indexOf('<!doctype') > 0,
                    has_doctype: rawHtml.toLowerCase().includes('<!doctype html>')
                },
                viewport: (function() {
                    const v = document.querySelector('meta[name="viewport"]');
                    const content = v?.getAttribute('content') || "";
                    return {
                        content,
                        count: document.querySelectorAll('meta[name="viewport"]').length,
                        has_width: content.includes('width='),
                        has_initial_scale: content.includes('initial-scale='),
                        prevents_scaling: content.includes('user-scalable=no') || content.includes('maximum-scale=1')
                    };
                })(),
                charset: document.characterSet || document.querySelector('meta[charset]')?.getAttribute('charset') || null,
                base_urls: queryAllDeep('base').map(b => b.getAttribute('href')).filter(Boolean),
                
                compliance: {
                    has_cookie_banner: (function() {
                        const html = document.body.innerHTML.toLowerCase();
                        const text = deepText.toLowerCase();
                        if (['cookieconsent', 'onetrust', 'cookiebot'].some(sig => html.includes(sig))) return true;
                        const hasCookieText = ['uses cookies', 'use cookies', 'cookie policy'].some(k => text.includes(k));
                        const hasActionBtn = ['accept', 'agree', 'allow', 'consent'].some(k => text.includes(k));
                        return hasCookieText && hasActionBtn;
                    })(),
                    cookie_signals_found: ['cookieconsent', 'onetrust', 'cookiebot'].filter(sig => document.body.innerHTML.toLowerCase().includes(sig))
                },
                accessibility: {
                    has_aria_labels: queryAllDeep('[aria-label], [aria-labelledby]').length > 0,
                    has_role_landmarks: queryAllDeep('[role]').length > 0,
                    has_skip_link: !!queryAllDeep('a[href^="#"]').find(a => (a.innerText || "").toLowerCase().includes('skip')),
                    has_role_attributes: rawHtml.includes('role=')
                },
                performance: {
                    has_lazy_load: rawHtml.includes('loading="lazy"'),
                    render_blocking_scripts: document.querySelectorAll('script:not([defer]):not([async])[src]').length,
                    dom_size: document.querySelectorAll('*').length,
                    dom_depth: (function() {
                        let maxDepth = 0;
                        const traverse = (el, depth) => {
                            maxDepth = Math.max(maxDepth, depth);
                            for (const child of el.children) traverse(child, depth + 1);
                        };
                        traverse(document.documentElement, 1);
                        return maxDepth;
                    })(),
                    dom_width: (function() {
                        let maxWidth = 0;
                        const traverse = (el) => {
                            maxWidth = Math.max(maxWidth, el.children.length);
                            for (const child of el.children) traverse(child);
                        };
                        traverse(document.documentElement);
                        return maxWidth;
                    })()
                },
                security_moat_detected: ${isBlocked}
            };
        })()`) as any;

        if (!signals) {
            logger.warn(`[SCAN:${scanId}] ⚠️ DOM evaluation returned null for ${normUrl}.`);
            return { actualOrigin };
        }

        // --- PROCESSING LINKS ---
        const linkData = (signals as any).links_all || [];
        const currentHost = new URL(page.url()).hostname.replace(/^www\./, "").toLowerCase();
        
        const internalLinks = linkData.filter((l: any) => {
            try {
                const u = new URL(l.href);
                return u.hostname.replace(/^www\./, "").toLowerCase() === currentHost;
            } catch(e) { return false; }
        });

        logger.info(`[SCAN:${scanId}] 📊 Extracted: ${(signals as any).headings?.length || 0} headings, ${internalLinks.length} internal links, ${(signals as any).images?.length || 0} images.`);

        const raw_html = await page.content();
        // Extract Security Headers from Response Object
        const headers = response.headers();
        (signals as any).security_headers = {
            csp: !!(headers['content-security-policy']),
            x_frame_options: !!(headers['x-frame-options']),
            hsts: !!(headers['strict-transport-security']),
            x_content_type: !!(headers['x-content-type-options']),
            referrer_policy: !!(headers['referrer-policy']),
            permissions_policy: !!(headers['permissions-policy']),
            xss_protection: !!(headers['x-xss-protection']),
            server: headers['server'] || null,
            powered_by: headers['x-powered-by'] || null,
            // BUG #2 FIX: CORS headers extraction (was completely missing)
            cors: {
                allow_origin: headers['access-control-allow-origin'] || null,
                allow_credentials: headers['access-control-allow-credentials'] || null,
                allow_methods: headers['access-control-allow-methods'] || null,
                allow_headers: headers['access-control-allow-headers'] || null,
                expose_headers: headers['access-control-expose-headers'] || null,
            }
        };

        // BUG #1 FIX: Extract cookies via Playwright context (DOM cannot access HttpOnly cookies)
        try {
            const pageCookies = await context.cookies(page.url());
            (signals as any).cookies = pageCookies.map(c => ({
                name: c.name,
                value: c.value,
                secure: c.secure,
                httpOnly: c.httpOnly,
                sameSite: c.sameSite, // 'Strict' | 'Lax' | 'None'
                domain: c.domain,
                path: c.path,
                expires: c.expires
            }));
        } catch (cookieErr) {
            logger.warn(`[SCAN:${scanId}] ⚠️ Could not extract cookies for ${normUrl}.`);
            (signals as any).cookies = [];
        }

        // BUG #3 FIX: Mixed content detection — HTTP resources loaded on HTTPS page
        const pageUrlForMixed = page.url();
        if (pageUrlForMixed.startsWith('https://')) {
            const allScriptSrcs: string[] = ((signals as any).scripts || []);
            const allImageSrcs: string[] = ((signals as any).images || []).map((img: any) => img.src).filter(Boolean);
            (signals as any).mixed_content = {
                scripts: allScriptSrcs.filter((src: string) => typeof src === 'string' && src.startsWith('http://')),
                images: allImageSrcs.filter((src: string) => src.startsWith('http://')),
                is_https_page: true
            };
        } else {
            (signals as any).mixed_content = { scripts: [], images: [], is_https_page: false };
        }

        const title = await page.title();
        const metaDescription = await page.evaluate(() => {
            const m = document.querySelector('meta[name="description"]');
            return m ? m.getAttribute('content') : null;
        });

        // Store Signal to DB
        logger.info(`[SCAN:${scanId}] 💾 Attempting to save ${normUrl} to database (Signals: ${JSON.stringify(signals).length} bytes)...`);
        
        // Strategy: If root page has ZERO internal links, mark as restricted/failed
        if (depth === 0 && internalLinks.length === 0) {
            logger.warn(`[SCAN:${scanId}] ⚠️ CRITICAL: Root page discovery failed (0 links). Flagging as restricted.`);
            await db.scan.updateMany({
                where: { id: scanId },
                data: { 
                    is_restricted: true,
                    restriction_reason: "Zero internal links discovered on the entry page. This usually happens when content is entirely hidden behind scripts or logins."
                }
            });
        }

        await db.scanPage.create({
            data: {
                id: randomUUID(),
                website_audit_id: websiteAuditId,
                url: normUrl,
                depth: depth,
                status_code: status,
                content_type: response.headers()['content-type'] || 'text/html',
                title: title,
                meta: {
                    description: metaDescription,
                    headers: response.headers()
                },
                extracted_json: signals as any,
                raw_html: raw_html
            }
        });

        // Discovery: Queue new links if depth < MAX_DEPTH
        if (depth < MAX_DEPTH) {
            let addedCount = 0;

            // 🎯 TITAN ACCURACY: Hybrid Prioritization (Path + Text signal)
            const scoredLinks = internalLinks.map((l: any) => ({
                url: normalizeUrl(l.href),
                score: getPriorityScore(l.href, l.text || '')
            }));

            for (const link of scoredLinks) {
                if (!state.visited.has(link.url) && !state.queue.find(q => q.url === link.url) && isUrlAllowed(link.url, state.origin, state.robots, scanId)) {
                    state.queue.push({ url: link.url, depth: depth + 1, score: link.score });
                    addedCount++;
                }
                if (state.queue.length > 200) break; // Increased gathering limit to ensure footer links are caught
            }
            if (addedCount > 0) logger.info(`[SCAN:${scanId}] 🛰️ Discovery: Dispatched ${addedCount} prioritized links to candidate list.`);
        }

        return { actualOrigin };

    } catch (err) {
        logger.error(`[SCAN:${scanId}] ❌ Error processing ${normUrl}:`, err);
    } finally {
        await page.close();
    }
}
