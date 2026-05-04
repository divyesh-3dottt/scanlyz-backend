import { URL } from "url";

/**
 * Robust URL/Domain normalization.
 * Ensures "swiggy.com", "www.swiggy.com", "https://swiggy.com"
 * are all treated as the same unique domain entity.
 */
export const normalizeDomain = (inputUrl: string): string => {
    try {
        let cleanUrl = inputUrl.trim();
        
        // Ensure protocol for URL parser
        if (!/^https?:\/\//i.test(cleanUrl)) {
            cleanUrl = `https://${cleanUrl}`;
        }

        const url = new URL(cleanUrl);
        let hostname = url.hostname.toLowerCase();

        // 🛡️ Remove 'www.' prefix to unify subdomains
        if (hostname.startsWith("www.")) {
            hostname = hostname.substring(4);
        }

        return hostname;
    } catch (e) {
        // Fallback for messy inputs
        return inputUrl
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//, "")
            .replace(/^www\./, "")
            .replace(/\/$/, "");
    }
};
