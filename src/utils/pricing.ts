
export interface PricingInfo {
    currency: string;
    symbol: string;
    singleReport: number;      // Smallest unit (e.g. paisa for INR, cents for USD)
    agencyStarter: number;
    // agencyGrowth: number;
}

export type PlanType = 'single_report' | 'agency_starter' | 'agency_growth';

export const PRICING_MAPPING: Record<string, PricingInfo> = {
    'IN': {
        currency: 'INR',
        symbol: '₹',
        singleReport: 9900,        // ₹99.00 (in paisa)
        agencyStarter: 69900,     // ₹699.00
        // agencyGrowth: 259900      // ₹2,599.00
    },

    'GB': {
        currency: 'GBP',
        symbol: '£',
        singleReport: 99,          // £0.99 (in pence)
        agencyStarter: 699,        // £6.99
        // agencyGrowth: 2599         // £25.99
    },

    'EU': {
        currency: 'EUR',
        symbol: '€',
        singleReport: 99,          // €0.99 (in cents)
        agencyStarter: 699,        // €6.99
        // agencyGrowth: 2599         // €25.99
    },

    'DEFAULT': {
        currency: 'USD',
        symbol: '$',
        singleReport: 199,         // $1.99 (in cents)
        agencyStarter: 999,        // $9.99
        // agencyGrowth: 2999         // $29.99
    }
};

export const getPricingByCountry = (countryCode: string | undefined): PricingInfo => {
    const code = countryCode?.toUpperCase() || 'DEFAULT';
    return PRICING_MAPPING[code] || PRICING_MAPPING['DEFAULT'];
};

export const getAmountForPlan = (plan: PlanType, pricing: PricingInfo): number => {
    switch (plan) {
        case 'single_report': return pricing.singleReport;
        case 'agency_starter': return pricing.agencyStarter;
        // case 'agency_growth': return pricing.agencyGrowth;
        default: return 0;
    }
};
