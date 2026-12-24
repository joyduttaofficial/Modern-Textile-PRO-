import type { CurrencyCode, Lang, UnitOfMeasure } from './math.ts';

export type CountryCode =
  | 'BD'
  | 'IN'
  | 'PK'
  | 'NP'
  | 'LK'
  | 'AE'
  | 'SA'
  | 'MY'
  | 'GB'
  | 'US'
  | 'OTHER';

export type InvoiceTemplateId =
  | 'bd_vat'
  | 'in_gst'
  | 'pk_sales'
  | 'np_vat'
  | 'lk_vat'
  | 'ae_vat'
  | 'sa_vat'
  | 'international';

export type PaymentMethodId =
  | 'cash'
  | 'bkash'
  | 'nagad'
  | 'upi'
  | 'razorpay'
  | 'cashfree'
  | 'jazzcash'
  | 'easypaisa'
  | 'card'
  | 'bank'
  | 'stripe'
  | 'paypal'
  | 'other';

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  symbol: string;
  symbolPosition: 'prefix' | 'suffix';
  decimals: number;
  locale: string;
  referenceRateToUsd: number; // Manual reference rate (1 USD = X currency) — clearly labeled non-live
}

export const CURRENCY_META: Record<CurrencyCode, CurrencyMeta> = {
  BDT: {
    code: 'BDT',
    name: 'Bangladeshi Taka',
    symbol: '৳',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'en-IN',
    referenceRateToUsd: 120,
  },
  INR: {
    code: 'INR',
    name: 'Indian Rupee',
    symbol: '₹',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'en-IN',
    referenceRateToUsd: 84,
  },
  PKR: {
    code: 'PKR',
    name: 'Pakistani Rupee',
    symbol: '₨',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'en-PK',
    referenceRateToUsd: 278,
  },
  NPR: {
    code: 'NPR',
    name: 'Nepalese Rupee',
    symbol: 'रू',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'en-IN',
    referenceRateToUsd: 134,
  },
  LKR: {
    code: 'LKR',
    name: 'Sri Lankan Rupee',
    symbol: 'Rs',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'en-LK',
    referenceRateToUsd: 295,
  },
  AED: {
    code: 'AED',
    name: 'UAE Dirham',
    symbol: 'AED ',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'en-AE',
    referenceRateToUsd: 3.67,
  },
  SAR: {
    code: 'SAR',
    name: 'Saudi Riyal',
    symbol: 'SAR ',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'en-SA',
    referenceRateToUsd: 3.75,
  },
  MYR: {
    code: 'MYR',
    name: 'Malaysian Ringgit',
    symbol: 'RM',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'en-MY',
    referenceRateToUsd: 4.45,
  },
  USD: {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'en-US',
    referenceRateToUsd: 1,
  },
  GBP: {
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'en-GB',
    referenceRateToUsd: 0.79,
  },
  EUR: {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    symbolPosition: 'prefix',
    decimals: 2,
    locale: 'de-DE',
    referenceRateToUsd: 0.92,
  },
};

export const ALL_CURRENCY_CODES: CurrencyCode[] = Object.keys(CURRENCY_META) as CurrencyCode[];

export interface CountryTaxDefault {
  regimeLabel: string;
  taxIdLabel: string;
  taxIdPlaceholder: string;
  defaultRatePercent: number;
  supportsComponents: boolean;
  components: Array<{ id: string; label: string; sharePercent: number }>;
  hsnOrCodeLabel?: string;
  supportsInterState?: boolean;
  requiresComplianceNotice: string;
}

export interface CountryConfig {
  code: CountryCode;
  name: string;
  nativeName: string;
  tier: 'priority_1' | 'priority_2' | 'global';
  defaultEnabled: boolean;
  dialCode: string;
  defaultCurrency: CurrencyCode;
  defaultLang: Lang;
  availableLangs: Lang[];
  timezone: string;
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  numberFormat: 'en-IN' | 'en-US' | 'en-GB';
  defaultUnit: UnitOfMeasure;
  recommendedUnits: UnitOfMeasure[];
  invoiceTemplate: InvoiceTemplateId;
  paymentMethods: PaymentMethodId[];
  fiscalYearStartMonth: number; // 1 = Jan, 4 = Apr, 7 = Jul
  sampleAddressPlaceholder: string;
  tax: CountryTaxDefault;
  saasPricingMonthly: {
    currency: CurrencyCode;
    starter: number;
    professional: number;
    business: number;
    enterprise: number;
  };
}

export const COUNTRY_CONFIGS: Record<CountryCode, CountryConfig> = {
  BD: {
    code: 'BD',
    name: 'Bangladesh',
    nativeName: 'বাংলাদেশ',
    tier: 'priority_1',
    defaultEnabled: true,
    dialCode: '+880',
    defaultCurrency: 'BDT',
    defaultLang: 'en',
    availableLangs: ['en', 'bn'],
    timezone: 'Asia/Dhaka',
    dateFormat: 'DD/MM/YYYY',
    numberFormat: 'en-IN',
    defaultUnit: 'meter',
    recommendedUnits: ['meter', 'yard', 'feet', 'inch', 'thaan', 'roll', 'piece'],
    invoiceTemplate: 'bd_vat',
    paymentMethods: ['cash', 'bkash', 'nagad', 'bank', 'card'],
    fiscalYearStartMonth: 7,
    sampleAddressPlaceholder: 'Islampur Road, Dhaka',
    tax: {
      regimeLabel: 'Bangladesh VAT (Mushak-ready layout)',
      taxIdLabel: 'BIN (VAT Reg No)',
      taxIdPlaceholder: 'e.g., 001234567-0101',
      defaultRatePercent: 0,
      supportsComponents: false,
      components: [{ id: 'vat', label: 'VAT', sharePercent: 100 }],
      requiresComplianceNotice:
        'Configure statutory Mushak/BIN tax rates with your local VAT advisor before filing.',
    },
    saasPricingMonthly: {
      currency: 'BDT',
      starter: 499,
      professional: 999,
      business: 1999,
      enterprise: 0,
    },
  },
  IN: {
    code: 'IN',
    name: 'India',
    nativeName: 'भारत',
    tier: 'priority_1',
    defaultEnabled: true,
    dialCode: '+91',
    defaultCurrency: 'INR',
    defaultLang: 'en',
    availableLangs: ['en', 'hi', 'bn'],
    timezone: 'Asia/Kolkata',
    dateFormat: 'DD/MM/YYYY',
    numberFormat: 'en-IN',
    defaultUnit: 'meter',
    recommendedUnits: ['meter', 'cm', 'yard', 'inch', 'roll', 'thaan', 'piece'],
    invoiceTemplate: 'in_gst',
    paymentMethods: ['cash', 'upi', 'razorpay', 'cashfree', 'bank', 'card'],
    fiscalYearStartMonth: 4,
    sampleAddressPlaceholder: 'Ring Road Textile Market, Surat, Gujarat',
    tax: {
      regimeLabel: 'India GST (CGST/SGST or IGST)',
      taxIdLabel: 'GSTIN',
      taxIdPlaceholder: 'e.g., 24ABCDE1234F1Z5',
      defaultRatePercent: 5,
      supportsComponents: true,
      components: [
        { id: 'cgst', label: 'CGST', sharePercent: 50 },
        { id: 'sgst', label: 'SGST', sharePercent: 50 },
      ],
      hsnOrCodeLabel: 'HSN / SAC',
      supportsInterState: true,
      requiresComplianceNotice:
        'Verify applicable textile HSN codes, GST slabs, and e-invoicing rules with a Chartered Accountant.',
    },
    saasPricingMonthly: {
      currency: 'INR',
      starter: 499,
      professional: 999,
      business: 1999,
      enterprise: 0,
    },
  },
  PK: {
    code: 'PK',
    name: 'Pakistan',
    nativeName: 'پاکستان',
    tier: 'priority_1',
    defaultEnabled: true,
    dialCode: '+92',
    defaultCurrency: 'PKR',
    defaultLang: 'en',
    availableLangs: ['en', 'ur'],
    timezone: 'Asia/Karachi',
    dateFormat: 'DD/MM/YYYY',
    numberFormat: 'en-IN',
    defaultUnit: 'meter',
    recommendedUnits: ['meter', 'yard', 'feet', 'inch', 'thaan', 'roll', 'piece'],
    invoiceTemplate: 'pk_sales',
    paymentMethods: ['cash', 'jazzcash', 'easypaisa', 'bank', 'card'],
    fiscalYearStartMonth: 7,
    sampleAddressPlaceholder: 'Azam Cloth Market, Lahore',
    tax: {
      regimeLabel: 'Pakistan Sales Tax (Federal / Provincial)',
      taxIdLabel: 'NTN / STRN',
      taxIdPlaceholder: 'e.g., 1234567-8',
      defaultRatePercent: 0,
      supportsComponents: true,
      components: [{ id: 'sales_tax', label: 'Sales Tax', sharePercent: 100 }],
      requiresComplianceNotice:
        'Confirm FBR/provincial sales tax registration and invoice requirements with your tax consultant.',
    },
    saasPricingMonthly: {
      currency: 'PKR',
      starter: 1499,
      professional: 2999,
      business: 5999,
      enterprise: 0,
    },
  },
  NP: {
    code: 'NP',
    name: 'Nepal',
    nativeName: 'नेपाल',
    tier: 'priority_2',
    defaultEnabled: true,
    dialCode: '+977',
    defaultCurrency: 'NPR',
    defaultLang: 'en',
    availableLangs: ['en', 'ne', 'hi'],
    timezone: 'Asia/Kathmandu',
    dateFormat: 'YYYY-MM-DD',
    numberFormat: 'en-IN',
    defaultUnit: 'meter',
    recommendedUnits: ['meter', 'yard', 'cm', 'thaan', 'roll', 'piece'],
    invoiceTemplate: 'np_vat',
    paymentMethods: ['cash', 'bank', 'card', 'other'],
    fiscalYearStartMonth: 7,
    sampleAddressPlaceholder: 'New Road, Kathmandu',
    tax: {
      regimeLabel: 'Nepal VAT (PAN / VAT)',
      taxIdLabel: 'PAN / VAT No',
      taxIdPlaceholder: 'e.g., 301234567',
      defaultRatePercent: 13,
      supportsComponents: false,
      components: [{ id: 'vat', label: 'VAT', sharePercent: 100 }],
      requiresComplianceNotice:
        'Confirm IRD VAT billing and fiscal year settings with a local Nepalese auditor.',
    },
    saasPricingMonthly: {
      currency: 'USD',
      starter: 7,
      professional: 15,
      business: 29,
      enterprise: 0,
    },
  },
  LK: {
    code: 'LK',
    name: 'Sri Lanka',
    nativeName: 'ශ්‍රී ලංකාව',
    tier: 'priority_2',
    defaultEnabled: true,
    dialCode: '+94',
    defaultCurrency: 'LKR',
    defaultLang: 'en',
    availableLangs: ['en', 'si'],
    timezone: 'Asia/Colombo',
    dateFormat: 'DD/MM/YYYY',
    numberFormat: 'en-US',
    defaultUnit: 'meter',
    recommendedUnits: ['meter', 'yard', 'cm', 'roll', 'piece'],
    invoiceTemplate: 'lk_vat',
    paymentMethods: ['cash', 'bank', 'card', 'stripe', 'other'],
    fiscalYearStartMonth: 4,
    sampleAddressPlaceholder: 'Pettah Main Street, Colombo',
    tax: {
      regimeLabel: 'Sri Lanka VAT',
      taxIdLabel: 'TIN / VAT No',
      taxIdPlaceholder: 'e.g., 123456789-7000',
      defaultRatePercent: 18,
      supportsComponents: false,
      components: [{ id: 'vat', label: 'VAT', sharePercent: 100 }],
      requiresComplianceNotice:
        'Review current IRD Sri Lanka VAT rates and exemptions with your accountant.',
    },
    saasPricingMonthly: {
      currency: 'USD',
      starter: 7,
      professional: 15,
      business: 29,
      enterprise: 0,
    },
  },
  AE: {
    code: 'AE',
    name: 'United Arab Emirates',
    nativeName: 'الإمارات العربية المتحدة',
    tier: 'priority_2',
    defaultEnabled: true,
    dialCode: '+971',
    defaultCurrency: 'AED',
    defaultLang: 'en',
    availableLangs: ['en', 'ar', 'hi', 'ur'],
    timezone: 'Asia/Dubai',
    dateFormat: 'DD/MM/YYYY',
    numberFormat: 'en-US',
    defaultUnit: 'meter',
    recommendedUnits: ['meter', 'yard', 'cm', 'roll', 'piece'],
    invoiceTemplate: 'ae_vat',
    paymentMethods: ['cash', 'card', 'bank', 'stripe', 'paypal'],
    fiscalYearStartMonth: 1,
    sampleAddressPlaceholder: 'Al Fahidi Textile Souq, Bur Dubai',
    tax: {
      regimeLabel: 'UAE Tax Invoice (VAT / TRN)',
      taxIdLabel: 'TRN (Tax Reg No)',
      taxIdPlaceholder: 'e.g., 100123456789003',
      defaultRatePercent: 5,
      supportsComponents: false,
      components: [{ id: 'vat', label: 'VAT', sharePercent: 100 }],
      requiresComplianceNotice:
        'Verify FTA Tax Invoice formatting, bilingual labels, and TRN details with a registered tax agent.',
    },
    saasPricingMonthly: {
      currency: 'AED',
      starter: 39,
      professional: 79,
      business: 149,
      enterprise: 0,
    },
  },
  SA: {
    code: 'SA',
    name: 'Saudi Arabia',
    nativeName: 'المملكة العربية السعودية',
    tier: 'priority_2',
    defaultEnabled: true,
    dialCode: '+966',
    defaultCurrency: 'SAR',
    defaultLang: 'en',
    availableLangs: ['en', 'ar', 'ur'],
    timezone: 'Asia/Riyadh',
    dateFormat: 'DD/MM/YYYY',
    numberFormat: 'en-US',
    defaultUnit: 'meter',
    recommendedUnits: ['meter', 'yard', 'cm', 'roll', 'piece'],
    invoiceTemplate: 'sa_vat',
    paymentMethods: ['cash', 'card', 'bank', 'stripe'],
    fiscalYearStartMonth: 1,
    sampleAddressPlaceholder: 'Al-Balad Commercial District, Jeddah',
    tax: {
      regimeLabel: 'Saudi Arabia VAT (Reference layout)',
      taxIdLabel: 'VAT Number',
      taxIdPlaceholder: 'e.g., 300123456700003',
      defaultRatePercent: 15,
      supportsComponents: false,
      components: [{ id: 'vat', label: 'VAT', sharePercent: 100 }],
      requiresComplianceNotice:
        'ZATCA Phase 2 e-invoicing integration requires certified middleware; review with a local advisor.',
    },
    saasPricingMonthly: {
      currency: 'SAR',
      starter: 39,
      professional: 79,
      business: 149,
      enterprise: 0,
    },
  },
  MY: {
    code: 'MY',
    name: 'Malaysia',
    nativeName: 'Malaysia',
    tier: 'priority_2',
    defaultEnabled: true,
    dialCode: '+60',
    defaultCurrency: 'MYR',
    defaultLang: 'en',
    availableLangs: ['en', 'ar'],
    timezone: 'Asia/Kuala_Lumpur',
    dateFormat: 'DD/MM/YYYY',
    numberFormat: 'en-US',
    defaultUnit: 'meter',
    recommendedUnits: ['meter', 'yard', 'cm', 'roll', 'piece'],
    invoiceTemplate: 'international',
    paymentMethods: ['cash', 'card', 'bank', 'stripe', 'paypal'],
    fiscalYearStartMonth: 1,
    sampleAddressPlaceholder: 'Jalan Tuanku Abdul Rahman, Kuala Lumpur',
    tax: {
      regimeLabel: 'Malaysia SST / Custom Tax',
      taxIdLabel: 'SST / TIN',
      taxIdPlaceholder: 'e.g., W10-1808-12345678',
      defaultRatePercent: 0,
      supportsComponents: false,
      components: [{ id: 'sst', label: 'SST', sharePercent: 100 }],
      requiresComplianceNotice:
        'Verify applicable SST thresholds and e-Invoice requirements with a Malaysian tax practitioner.',
    },
    saasPricingMonthly: {
      currency: 'MYR',
      starter: 39,
      professional: 79,
      business: 149,
      enterprise: 0,
    },
  },
  GB: {
    code: 'GB',
    name: 'United Kingdom',
    nativeName: 'United Kingdom',
    tier: 'global',
    defaultEnabled: true,
    dialCode: '+44',
    defaultCurrency: 'GBP',
    defaultLang: 'en',
    availableLangs: ['en'],
    timezone: 'Europe/London',
    dateFormat: 'DD/MM/YYYY',
    numberFormat: 'en-GB',
    defaultUnit: 'meter',
    recommendedUnits: ['meter', 'yard', 'cm', 'inch', 'roll', 'piece'],
    invoiceTemplate: 'international',
    paymentMethods: ['cash', 'card', 'stripe', 'paypal', 'bank'],
    fiscalYearStartMonth: 4,
    sampleAddressPlaceholder: 'Goldhawk Road, London W12',
    tax: {
      regimeLabel: 'UK VAT',
      taxIdLabel: 'VAT Registration No',
      taxIdPlaceholder: 'e.g., GB123456789',
      defaultRatePercent: 20,
      supportsComponents: false,
      components: [{ id: 'vat', label: 'VAT', sharePercent: 100 }],
      requiresComplianceNotice:
        'Confirm HMRC VAT registration thresholds and Making Tax Digital filing with your accountant.',
    },
    saasPricingMonthly: {
      currency: 'GBP',
      starter: 12,
      professional: 24,
      business: 49,
      enterprise: 0,
    },
  },
  US: {
    code: 'US',
    name: 'United States',
    nativeName: 'United States',
    tier: 'global',
    defaultEnabled: true,
    dialCode: '+1',
    defaultCurrency: 'USD',
    defaultLang: 'en',
    availableLangs: ['en'],
    timezone: 'America/New_York',
    dateFormat: 'MM/DD/YYYY',
    numberFormat: 'en-US',
    defaultUnit: 'yard',
    recommendedUnits: ['yard', 'meter', 'inch', 'feet', 'roll', 'piece'],
    invoiceTemplate: 'international',
    paymentMethods: ['cash', 'card', 'stripe', 'paypal', 'bank'],
    fiscalYearStartMonth: 1,
    sampleAddressPlaceholder: 'Garment District, New York, NY',
    tax: {
      regimeLabel: 'US Sales Tax (State / Local)',
      taxIdLabel: 'EIN / Resale Cert No',
      taxIdPlaceholder: 'e.g., 12-3456789',
      defaultRatePercent: 0,
      supportsComponents: false,
      components: [{ id: 'sales_tax', label: 'Sales Tax', sharePercent: 100 }],
      requiresComplianceNotice:
        'US sales tax varies by state, county, and wholesale exemption certificate. Verify with your CPA.',
    },
    saasPricingMonthly: {
      currency: 'USD',
      starter: 15,
      professional: 29,
      business: 59,
      enterprise: 0,
    },
  },
  OTHER: {
    code: 'OTHER',
    name: 'Other Country (Global)',
    nativeName: 'International',
    tier: 'global',
    defaultEnabled: true,
    dialCode: '+',
    defaultCurrency: 'USD',
    defaultLang: 'en',
    availableLangs: ['en', 'bn', 'hi', 'ur', 'ar', 'ne', 'si'],
    timezone: 'UTC',
    dateFormat: 'YYYY-MM-DD',
    numberFormat: 'en-US',
    defaultUnit: 'meter',
    recommendedUnits: ['meter', 'cm', 'mm', 'yard', 'feet', 'inch', 'roll', 'thaan', 'piece'],
    invoiceTemplate: 'international',
    paymentMethods: ['cash', 'card', 'bank', 'stripe', 'paypal', 'other'],
    fiscalYearStartMonth: 1,
    sampleAddressPlaceholder: 'Business Street, City, Country',
    tax: {
      regimeLabel: 'Custom Configurable Tax',
      taxIdLabel: 'Tax / VAT ID',
      taxIdPlaceholder: 'Optional business tax number',
      defaultRatePercent: 0,
      supportsComponents: true,
      components: [{ id: 'tax', label: 'Tax', sharePercent: 100 }],
      requiresComplianceNotice:
        'Configure tax rates and invoice notices according to your jurisdiction with a qualified advisor.',
    },
    saasPricingMonthly: {
      currency: 'USD',
      starter: 12,
      professional: 24,
      business: 49,
      enterprise: 0,
    },
  },
};

export const ALL_COUNTRY_CODES: CountryCode[] = Object.keys(COUNTRY_CONFIGS) as CountryCode[];

export function getCountryConfig(code?: string): CountryConfig {
  if (code && code in COUNTRY_CONFIGS) {
    return COUNTRY_CONFIGS[code as CountryCode];
  }
  return COUNTRY_CONFIGS.BD;
}

/**
 * Safely resolves an existing or new tenant's country config.
 * Legacy tenants created before the international upgrade default cleanly to BD (or inferred currency).
 */
export function resolveTenantCountry(tenant?: { countryCode?: string; currency?: CurrencyCode } | null): CountryConfig {
  if (tenant?.countryCode && tenant.countryCode in COUNTRY_CONFIGS) {
    return COUNTRY_CONFIGS[tenant.countryCode as CountryCode];
  }
  if (tenant?.currency === 'INR') return COUNTRY_CONFIGS.IN;
  if (tenant?.currency === 'PKR') return COUNTRY_CONFIGS.PK;
  if (tenant?.currency === 'NPR') return COUNTRY_CONFIGS.NP;
  if (tenant?.currency === 'LKR') return COUNTRY_CONFIGS.LK;
  if (tenant?.currency === 'AED') return COUNTRY_CONFIGS.AE;
  if (tenant?.currency === 'SAR') return COUNTRY_CONFIGS.SA;
  if (tenant?.currency === 'MYR') return COUNTRY_CONFIGS.MY;
  if (tenant?.currency === 'GBP') return COUNTRY_CONFIGS.GB;
  if (tenant?.currency === 'USD') return COUNTRY_CONFIGS.US;
  return COUNTRY_CONFIGS.BD;
}

/**
 * Computes a manual reference exchange rate between two ISO currencies (1 from = X to).
 * Always labeled as a reference rate unless overridden by the tenant or admin.
 */
export function getReferenceExchangeRate(from: CurrencyCode, to: CurrencyCode): number {
  if (from === to) return 1;
  const fromMeta = CURRENCY_META[from] || CURRENCY_META.USD;
  const toMeta = CURRENCY_META[to] || CURRENCY_META.USD;
  const rate = toMeta.referenceRateToUsd / fromMeta.referenceRateToUsd;
  return Number(rate.toFixed(6));
}

export function getCurrencyMeta(code?: CurrencyCode): CurrencyMeta {
  return (code && CURRENCY_META[code]) || CURRENCY_META.BDT;
}
