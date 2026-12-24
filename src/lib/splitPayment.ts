import type { PaymentBreakdown } from './types.ts';
import { getPaymentMethodLabel } from './paymentAdapters.ts';

export type SplitMethod =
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

export interface SplitLineInput {
  id: string;
  method: SplitMethod;
  amount: string;
  reference?: string;
}

export interface SplitCalculation {
  rawByMethod: Partial<Record<SplitMethod, number>>;
  netByMethod: PaymentBreakdown;
  rawTenderedPaisa: number;
  recordedPaidPaisa: number;
  remainingDuePaisa: number;
  changeReturnPaisa: number;
  coveragePercent: number;
  referenceNotes: string[];
}

/**
 * Computes exact minor-unit split payment totals across any global payment methods,
 * remaining due, cash change return, and net recorded payment breakdown so ledger
 * entries always sum identically to sale.paidPaisa.
 */
export function calculateSplitPayment(
  totalPaisa: number,
  lines: Array<{ method: SplitMethod; amountPaisa: number; reference?: string }>
): SplitCalculation {
  const safeTotal = Math.max(0, Math.round(totalPaisa));
  const rawByMethod: Partial<Record<SplitMethod, number>> = {
    cash: 0,
    bkash: 0,
    nagad: 0,
    bank: 0,
  };
  const referenceNotes: string[] = [];

  for (const line of lines) {
    const amt = Math.max(0, Math.round(line.amountPaisa || 0));
    rawByMethod[line.method] = (rawByMethod[line.method] || 0) + amt;
    if (line.reference?.trim() && amt > 0) {
      referenceNotes.push(`${getPaymentMethodLabel(line.method)} Ref: ${line.reference.trim()}`);
    }
  }

  const rawTenderedPaisa = Object.values(rawByMethod).reduce((s, v) => s + (v || 0), 0);
  const recordedPaidPaisa = Math.min(safeTotal, rawTenderedPaisa);
  const remainingDuePaisa = Math.max(0, safeTotal - rawTenderedPaisa);
  const changeReturnPaisa = Math.max(0, rawTenderedPaisa - safeTotal);

  const netByMethod: PaymentBreakdown = { ...rawByMethod };

  // Deduct change return from cash first (physical drawer change), then remaining methods
  let excess = changeReturnPaisa;
  const deductOrder: SplitMethod[] = [
    'cash',
    'bkash',
    'nagad',
    'upi',
    'jazzcash',
    'easypaisa',
    'razorpay',
    'cashfree',
    'card',
    'bank',
    'stripe',
    'paypal',
    'other',
  ];
  for (const m of deductOrder) {
    if (excess <= 0) break;
    const avail = netByMethod[m] || 0;
    if (avail <= 0) continue;
    const take = Math.min(avail, excess);
    netByMethod[m] = avail - take;
    excess -= take;
  }

  const coveragePercent =
    safeTotal <= 0 ? 100 : Math.min(100, Math.round((recordedPaidPaisa / safeTotal) * 100));

  return {
    rawByMethod,
    netByMethod,
    rawTenderedPaisa,
    recordedPaidPaisa,
    remainingDuePaisa,
    changeReturnPaisa,
    coveragePercent,
    referenceNotes,
  };
}

/**
 * Splits a minor-unit total evenly across N parts, placing any odd remainder on the first part.
 */
export function splitEvenlyPaisa(totalPaisa: number, count: number): number[] {
  const safeTotal = Math.max(0, Math.round(totalPaisa));
  if (count <= 0) return [];
  const base = Math.floor(safeTotal / count);
  const rem = safeTotal - base * count;
  return Array.from({ length: count }, (_, idx) => (idx === 0 ? base + rem : base));
}
