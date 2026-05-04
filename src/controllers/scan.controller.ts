import { Response } from "express";
import { AuthenticatedRequest } from "../middleware/auth";
import db from "../config/db";
import { Prisma } from "@prisma/client";
import { assertSafeUrl } from "../utils/ssrfGuard";
import { sendResponse } from "../utils/ApiResponse";
import { createApiError } from "../utils/ApiError";
import { logger } from "../utils/logger";
import { startCrawl } from "../services/crawlEngine";
import { evaluateRules } from "../services/ruleEngine";
import { StartScanSchema, IStartScanInput, ScanIdParamSchema, IScanIdParam } from "../models";
import { checkSSL } from "../utils/sslCheck";

import { normalizeDomain } from "../utils/urlUtils";

/**
 * Starts a new scan.
 */
export const startScan = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        const validatedData = StartScanSchema.safeParse(req.body);

        if (!validatedData.success) {
            const message = validatedData.error.issues?.[0]?.message || "Validation failed";
            throw createApiError(400, message);
        }

        const { url }: IStartScanInput = validatedData.data;
        const userId = req.user?.userId;
        if (!userId) throw createApiError(401, "User identification failed");

        // 1. Extract and Normalize Domain
        const domain = normalizeDomain(url);

        // 2. Validate hostname (SSRF Guard)
        await assertSafeUrl(domain);

        const activeScan = await db.scan.findFirst({
            where: {
                user_id: userId,
                status: {
                    notIn: ["complete", "failed"]
                }
            }
        });

        if (activeScan) {
            throw createApiError(400, "A security audit is already in progress. Please wait for it to complete before starting a new one.", [{ scanId: activeScan.id }]);
        }

        // 3. Resolve Best Starting URL & Verify SSL
        logger.info(`Checking SSL for domain: ${domain}`);
        const sslInfo = await checkSSL(domain);

        const baseProtocol = sslInfo.valid ? "https" : "http";

        let pathAndSearch = "/";
        try {
            const tempUrl = url.includes("://") ? url : `http://${url}`;
            const u = new URL(tempUrl);
            pathAndSearch = u.pathname + u.search;
        } catch (e) { }

        const resolvedUrl = `${baseProtocol}://${domain}${pathAndSearch === "/" ? "" : pathAndSearch}`;
        logger.info(`Resolved start URL: ${resolvedUrl} (SSL: ${sslInfo.valid})`);

        // 4. Global Uniqueness Check (Skip if paying upfront)
        const { forceReScan, shouldDeductCredit }: IStartScanInput = validatedData.data;

        // 5. Global Uniqueness Check (Fast Track: Mirror an existing WebsiteAudit)
        if (!forceReScan) {
            const existingAudit = await db.websiteAudit.findFirst({
                where: { domain: domain },
                orderBy: { created_at: 'desc' }
            });

            if (existingAudit) {
                // Deduct credit and create a record pointing to the existing audit results
                const mirrorScan = await db.$transaction(async (tx) => {
                    const user = await tx.user.findUnique({
                        where: { id: userId },
                        select: { total_credits: true, used_credits: true }
                    });
                    const available = (user?.total_credits || 0) - (user?.used_credits || 0);
                    if (available < 1) {
                        throw createApiError(402, "Insufficient credits to access this report.");
                    }

                    // Deduct 1 credit
                    await tx.user.update({
                        where: { id: userId },
                        data: { used_credits: { increment: 1 } }
                    });

                    return await tx.scan.create({
                        data: {
                            url: resolvedUrl,
                            user_id: userId,
                            status: "complete",
                            is_paid: true,
                            website_audit_id: existingAudit.id // POINT TO SHARED AUDIT
                        }
                    });
                });

                logger.info(`Mirror scan created: ${mirrorScan.id} sharing audit: ${existingAudit.id}`);

                // Fetch pages for simulation
                const pages = await db.scanPage.findMany({
                    where: { website_audit_id: existingAudit.id },
                    select: { url: true, status_code: true }
                });

                sendResponse(res, 201, "Scan results retrieved (Fast Track)", {
                    scanId: mirrorScan.id,
                    isFastTrack: true,
                    pages: pages
                });
                return;
            }
        }

        // 6. Fresh Scan: Upsert WebsiteAudit + Create Scan row
        const { scan, websiteAudit } = await db.$transaction(async (tx) => {
            const user = await tx.user.findUnique({
                where: { id: userId },
                select: { total_credits: true, used_credits: true }
            });
            const available = (user?.total_credits || 0) - (user?.used_credits || 0);

            if (available < 1) {
                throw createApiError(402, "Insufficient credits to start a new scan. Please top up.");
            }

            // Deduct 1 credit upfront
            await tx.user.update({
                where: { id: userId },
                data: { used_credits: { increment: 1 } }
            });

            // UPSERT the central Audit record (The "Website Table")
            // This avoids unique constraint errors on 'domain' during Rescan
            const audit = await tx.websiteAudit.upsert({
                where: { domain: domain },
                update: {
                    url: resolvedUrl,
                    ssl_info: sslInfo as any,
                    score: null, // Reset score until new scan finishes
                    executive_summary: null,
                    categories: Prisma.JsonNull,
                    findings_summary: Prisma.JsonNull,
                    passed_checks: Prisma.JsonNull,
                    updated_at: new Date()
                },
                create: {
                    domain: domain,
                    url: resolvedUrl,
                    ssl_info: sslInfo as any,
                }
            });

            const newScan = await tx.scan.create({
                data: {
                    url: resolvedUrl,
                    user_id: userId,
                    status: "queued",
                    is_paid: true,
                    website_audit_id: audit.id
                }
            });

            return { scan: newScan, websiteAudit: audit };
        });

        logger.info(`Scan created: ${scan.id} with new Audit: ${websiteAudit.id}`);

        // 7. Trigger Sequential Scan System (Crawl -> Rules)
        const orchestrateScan = async () => {
            try {
                // Phase 1: Crawl (Pass both IDs)
                await startCrawl(scan.id, websiteAudit.id, resolvedUrl);

                // Phase 2: Rules Evaluation
                await evaluateRules(scan.id, websiteAudit.id);

                logger.info(`Scan system orchestration complete for audit ${websiteAudit.id}`);
            } catch (err) {
                logger.error(`Scan orchestration failed for ${scan.id}:`, err);
                await db.scan.updateMany({ where: { id: scan.id }, data: { status: "failed" } });
            }
        };

        orchestrateScan(); // Run in background

        sendResponse(res, 201, "Scan initiated successfully", { scanId: scan.id });
    } catch (error) {
        throw error;
    }
};

/**
 * Gets all scans for the authenticated user
 */
export const getUserScans = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        if (!userId) throw createApiError(401, "User identification failed");

        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 5;
        const skip = (page - 1) * limit;

        const [scans, total, globalStats] = await Promise.all([
            db.scan.findMany({
                where: { user_id: userId },
                orderBy: { created_at: 'desc' },
                skip,
                take: limit,
                include: {
                    website_audit: {
                        select: {
                            domain: true,
                            score: true,
                            ssl_info: true,
                            _count: { select: { findings: true } }
                        }
                    }
                }
            }),
            db.scan.count({ where: { user_id: userId } }),
            db.scan.findMany({
                where: { user_id: userId },
                select: {
                    website_audit: {
                        select: {
                            id: true,
                            score: true
                        }
                    }
                },
                distinct: ['website_audit_id']
            })
        ]);

        const monitoredSitesCount = globalStats.length;
        const atRiskSitesCount = globalStats.filter(s => s.website_audit && s.website_audit.score !== null && s.website_audit.score < 50).length;

        const formattedScans = scans.map(s => ({
            id: s.id,
            url: s.url,
            domain: s.website_audit?.domain, // Resolve from audit
            status: s.status,
            score: s.website_audit?.score,
            ssl_info: s.website_audit?.ssl_info,
            created_at: s.created_at,
            findingsCount: s.website_audit?._count.findings || 0
        }));

        sendResponse(res, 200, "User scans retrieved", {
            scans: formattedScans,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            },
            stats: {
                totalScans: total,
                monitoredSites: monitoredSitesCount,
                atRiskSites: atRiskSitesCount
            }
        });
    } catch (error) {
        throw error;
    }
};

/**
 * Gets the status of a specific scan
 */
export const getScanStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        const validatedParams = ScanIdParamSchema.safeParse(req.params);
        if (!validatedParams.success) {
            throw createApiError(400, (validatedParams.error as any).errors[0].message);
        }

        const { id }: IScanIdParam = validatedParams.data;

        // Fetch scan along with centralized audit data
        const scan = await db.scan.findUnique({
            where: { id },
            include: {
                website_audit: true
            }
        });

        if (!scan) throw createApiError(404, "Scan not found");

        const auditId = scan.website_audit_id;

        const pages = auditId ? await db.scanPage.findMany({
            where: { website_audit_id: auditId },
            select: { url: true, status_code: true }
        }) : [];

        // 🌉 Merge data from centralized audit for the status response
        const resolvedResponse = {
            ...scan,
            domain: scan.website_audit?.domain, // Map here
            score: scan.website_audit?.score,
            ssl_info: scan.website_audit?.ssl_info,
            executive_summary: scan.website_audit?.executive_summary,
            categories: scan.website_audit?.categories,
            passed_checks: scan.website_audit?.passed_checks,
            findings_summary: scan.website_audit?.findings_summary,
            scan_pages: pages
        };

        sendResponse(res, 200, "Scan status retrieved", resolvedResponse);
    } catch (error) {
        throw error;
    }
};

/**
 * Gets the scan results (Findings) - SECURE FUNNEL VERSION.
 */
export const getScanPreview = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        const validatedParams = ScanIdParamSchema.safeParse(req.params);

        if (!validatedParams.success) {
            throw createApiError(400, (validatedParams.error as any).errors[0].message);
        }

        const { id }: IScanIdParam = validatedParams.data;

        const scan = await db.scan.findUnique({
            where: { id },
            include: {
                website_audit: {
                    include: {
                        findings: { orderBy: { severity: 'desc' } },
                        pages: true
                    }
                }
            }
        });

        if (!scan) throw createApiError(404, "Scan not found");

        const audit = scan.website_audit;

        // 🌉 BRIDGE: If we have an audit, use its findings and pages
        const results = {
            ...scan,
            domain: audit?.domain, // Map here
            findings: audit?.findings || [],
            scan_pages: audit?.pages || [],
            score: audit?.score,
            ssl_info: audit?.ssl_info,
            executive_summary: audit?.executive_summary,
            categories: audit?.categories,
            passed_checks: audit?.passed_checks,
            findings_summary: audit?.findings_summary
        };

        if (scan.status !== "preview_ready" && scan.status !== "complete") {
            throw createApiError(400, "Scan results are not ready yet");
        }

        sendResponse(res, 200, "Scan results retrieved", results);
    } catch (error) {
        throw error;
    }
};


