import type { CountryCode, PaymentMethodId } from './countries.ts';

export type ProviderScope = 'customer_checkout' | 'saas_billing' | 'both';
export type ProviderIntegrationMode = 'offline_manual' | 'manual_fallback' | 'live_api';

export interface PaymentProviderAdapter {
  id: PaymentMethodId;
  name: string;
  shortLabel: string;
  category: 'cash' | 'mobile_wallet' | 'instant_bank' | 'card' | 'gateway' | 'bank';
  countries: Array<CountryCode | 'GLOBAL'>;
  scope: ProviderScope;
  integrationMode: ProviderIntegrationMode;
  requiresRefInput: boolean;
  refPlaceholder: string;
  notes: string;
}

/**
 * Modular international payment provider registry.
 * Strictly separates customer invoice settlement methods from SaaS platform subscription billing.
 * Live API gateways remain in 'manual_fallback' until merchant/platform API keys are verified server-side.
 */
export const PAYMENT_PROVIDER_ADAPTERS: Record<PaymentMethodId, PaymentProviderAdapter> = {
  cash: {
    id: 'cash',
    name: 'Cash Drawer',
    shortLabel: 'Cash',
    category: 'cash',
    countries: ['GLOBAL'],
    scope: 'customer_checkout',
    integrationMode: 'offline_manual',
    requiresRefInput: false,
    refPlaceholder: '',
    notes: 'Physical counter cash with change calculation.',
  },
  bkash: {
    id: 'bkash',
    name: 'bKash Merchant',
    shortLabel: 'bKash',
    category: 'mobile_wallet',
    countries: ['BD'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'bKash TrxID (optional)',
    notes: 'Manual TrxID verification active; Tokenized PGW API requires live merchant credentials.',
  },
  nagad: {
    id: 'nagad',
    name: 'Nagad Merchant',
    shortLabel: 'Nagad',
    category: 'mobile_wallet',
    countries: ['BD'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'Nagad TrxID (optional)',
    notes: 'Manual TrxID verification active; Merchant API requires live credentials.',
  },
  upi: {
    id: 'upi',
    name: 'UPI Instant Transfer',
    shortLabel: 'UPI',
    category: 'instant_bank',
    countries: ['IN'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'UPI UTR / Ref No',
    notes: 'Manual UTR tracking active; automated reconciliation requires PSP webhook setup.',
  },
  razorpay: {
    id: 'razorpay',
    name: 'Razorpay',
    shortLabel: 'Razorpay',
    category: 'gateway',
    countries: ['IN'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'Razorpay Payment ID',
    notes: 'Adapter ready; live checkout requires server-side RAZORPAY_KEY_ID & secret.',
  },
  cashfree: {
    id: 'cashfree',
    name: 'Cashfree Payments',
    shortLabel: 'Cashfree',
    category: 'gateway',
    countries: ['IN'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'Cashfree Order / Ref ID',
    notes: 'Adapter ready; live checkout requires Cashfree merchant credentials.',
  },
  jazzcash: {
    id: 'jazzcash',
    name: 'JazzCash',
    shortLabel: 'JazzCash',
    category: 'mobile_wallet',
    countries: ['PK'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'JazzCash TID',
    notes: 'Manual TID tracking active; automated gateway requires JazzCash API keys.',
  },
  easypaisa: {
    id: 'easypaisa',
    name: 'Easypaisa',
    shortLabel: 'Easypaisa',
    category: 'mobile_wallet',
    countries: ['PK'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'Easypaisa Transaction ID',
    notes: 'Manual TID tracking active; live gateway requires Easypaisa merchant credentials.',
  },
  card: {
    id: 'card',
    name: 'Debit / Credit Card (POS)',
    shortLabel: 'Card',
    category: 'card',
    countries: ['GLOBAL'],
    scope: 'customer_checkout',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'Approval / Slip Code',
    notes: 'Records countertop card terminal authorization slip manually.',
  },
  bank: {
    id: 'bank',
    name: 'Bank Transfer / Wire',
    shortLabel: 'Bank',
    category: 'bank',
    countries: ['GLOBAL'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'Bank Ref / Cheque No',
    notes: 'Works in every country for NEFT/RTGS/IBFT/SWIFT/local transfers.',
  },
  stripe: {
    id: 'stripe',
    name: 'Stripe',
    shortLabel: 'Stripe',
    category: 'gateway',
    countries: ['AE', 'SA', 'MY', 'GB', 'US', 'LK', 'GLOBAL'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'Stripe Charge / PI ID',
    notes: 'Adapter ready; live charges require server-side STRIPE_SECRET_KEY.',
  },
  paypal: {
    id: 'paypal',
    name: 'PayPal',
    shortLabel: 'PayPal',
    category: 'gateway',
    countries: ['AE', 'MY', 'GB', 'US', 'GLOBAL'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'PayPal Transaction ID',
    notes: 'Adapter ready; live charges require PayPal client credentials.',
  },
  other: {
    id: 'other',
    name: 'Other Method',
    shortLabel: 'Other',
    category: 'bank',
    countries: ['GLOBAL'],
    scope: 'both',
    integrationMode: 'manual_fallback',
    requiresRefInput: true,
    refPlaceholder: 'Reference / Receipt No',
    notes: 'Fallback method for local payment options.',
  },
};

export function getPaymentMethodsForCountry(
  countryCode: CountryCode,
  scope: 'customer_checkout' | 'saas_billing'
): PaymentProviderAdapter[] {
  return (Object.values(PAYMENT_PROVIDER_ADAPTERS) as PaymentProviderAdapter[]).filter((adapter) => {
    const scopeOk = adapter.scope === 'both' || adapter.scope === scope;
    const countryOk = adapter.countries.includes('GLOBAL') || adapter.countries.includes(countryCode);
    return scopeOk && countryOk;
  });
}

export function getPaymentMethodLabel(method: string): string {
  const adapter = PAYMENT_PROVIDER_ADAPTERS[method as PaymentMethodId];
  if (adapter) return adapter.shortLabel;
  if (method === 'mixed') return 'Split';
  if (method === 'due') return 'Due';
  return method.charAt(0).toUpperCase() + method.slice(1);
}
