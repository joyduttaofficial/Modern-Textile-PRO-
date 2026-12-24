import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Plus,
  ShieldAlert,
  Smartphone,
  Split,
  Trash2,
  X,
} from 'lucide-react';
import { formatLength, formatMoney, generateSafeId, toPaisa, type CurrencyCode, type Lang } from '../lib/math.ts';
import {
  calculateSplitPayment,
  splitEvenlyPaisa,
  type SplitLineInput,
  type SplitMethod,
} from '../lib/splitPayment.ts';
import {
  PAYMENT_PROVIDER_ADAPTERS,
  getPaymentMethodLabel,
} from '../lib/paymentAdapters.ts';
import type { PaymentMethodId } from '../lib/countries.ts';
import type { TaxBreakdownComponent } from '../lib/taxEngine.ts';
import type { CheckoutPaymentMethod, Customer, PaymentBreakdown, SaleLineItem } from '../lib/types.ts';

type CheckoutMethod = CheckoutPaymentMethod;

interface POSCheckoutModalProps {
  lang: Lang;
  currency: CurrencyCode;
  saleType: 'retail' | 'wholesale';
  customer: Customer | null;
  items: SaleLineItem[];
  subtotalPaisa: number;
  discountPaisa: number;
  vatPaisa: number;
  taxLabel?: string;
  taxComponents?: TaxBreakdownComponent[];
  availableMethods?: PaymentMethodId[];
  deliveryPaisa: number;
  totalPaisa: number;
  initialMethod: CheckoutMethod;
  initialNotes: string;
  canOverrideLimits: boolean;
  isOnline: boolean;
  submitting: boolean;
  onConfirm: (payload: {
    paymentMethod: CheckoutMethod;
    paidPaisa: number;
    paymentBreakdown?: PaymentBreakdown;
    notes: string;
  }) => Promise<void>;
  onClose: () => void;
}

function iconForMethod(m: PaymentMethodId): React.ComponentType<{ className?: string }> {
  if (m === 'cash') return Banknote;
  if (m === 'bank' || m === 'other') return Building2;
  if (m === 'card' || m === 'stripe' || m === 'paypal') return CreditCard;
  return Smartphone;
}

export const POSCheckoutModal: React.FC<POSCheckoutModalProps> = ({
  lang,
  currency,
  saleType,
  customer,
  items,
  subtotalPaisa,
  discountPaisa,
  vatPaisa,
  taxLabel = 'VAT / Tax',
  taxComponents = [],
  availableMethods = ['cash', 'bkash', 'nagad', 'bank'],
  deliveryPaisa,
  totalPaisa,
  initialMethod,
  initialNotes,
  canOverrideLimits,
  isOnline,
  submitting,
  onConfirm,
  onClose,
}) => {
  const safeMethods: PaymentMethodId[] = availableMethods.length ? availableMethods : ['cash', 'bank'];
  const defaultSecondMethod: SplitMethod = safeMethods.find((m) => m !== 'cash') || 'bank';
  const [method, setMethod] = useState<CheckoutMethod>(
    initialMethod === 'mixed' || initialMethod === 'due' || safeMethods.includes(initialMethod)
      ? initialMethod
      : safeMethods[0]
  );
  const [singlePaidInput, setSinglePaidInput] = useState((totalPaisa / 100).toFixed(2));
  const [singleRef, setSingleRef] = useState('');
  const [splitLines, setSplitLines] = useState<SplitLineInput[]>(() => [
    { id: generateSafeId('sp'), method: safeMethods[0], amount: '', reference: '' },
    { id: generateSafeId('sp'), method: defaultSecondMethod, amount: '', reference: '' },
  ]);
  const [notes, setNotes] = useState(initialNotes);
  const [allowCreditOverride, setAllowCreditOverride] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, submitting]);

  const splitCalc = useMemo(
    () =>
      calculateSplitPayment(
        totalPaisa,
        splitLines.map((l) => ({
          method: l.method,
          amountPaisa: toPaisa(l.amount),
          reference: l.reference,
        }))
      ),
    [totalPaisa, splitLines]
  );

  const singleAmountPaisa =
    method === 'due' ? 0 : singlePaidInput === '' ? totalPaisa : toPaisa(singlePaidInput);
  const recordedPaidPaisa =
    method === 'due'
      ? 0
      : method === 'mixed'
        ? splitCalc.recordedPaidPaisa
        : Math.min(totalPaisa, singleAmountPaisa);
  const remainingDuePaisa =
    method === 'due'
      ? totalPaisa
      : method === 'mixed'
        ? splitCalc.remainingDuePaisa
        : Math.max(0, totalPaisa - singleAmountPaisa);
  const changeReturnPaisa =
    method === 'due'
      ? 0
      : method === 'mixed'
        ? splitCalc.changeReturnPaisa
        : Math.max(0, singleAmountPaisa - totalPaisa);
  const coveragePct =
    method === 'due'
      ? 0
      : method === 'mixed'
        ? splitCalc.coveragePercent
        : totalPaisa <= 0
          ? 100
          : Math.min(100, Math.round((recordedPaidPaisa / totalPaisa) * 100));

  const projectedCustomerDuePaisa = (customer?.dueBalancePaisa || 0) + remainingDuePaisa;
  const isOverCreditLimit =
    Boolean(customer) &&
    remainingDuePaisa > 0 &&
    (customer?.creditLimitPaisa || 0) > 0 &&
    projectedCustomerDuePaisa > (customer?.creditLimitPaisa || 0);

  const handleAddSplitLine = () => {
    const used = new Set(splitLines.map((l) => l.method));
    const nextMethod: SplitMethod =
      safeMethods.find((m) => !used.has(m)) || safeMethods[0];
    setSplitLines((prev) => [
      ...prev,
      { id: generateSafeId('sp'), method: nextMethod, amount: '', reference: '' },
    ]);
  };

  const handleUpdateLine = (id: string, patch: Partial<SplitLineInput>) => {
    setSplitLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const handleRemoveLine = (id: string) => {
    setSplitLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  };

  const handleFillRemaining = (id: string) => {
    const otherSum = splitLines
      .filter((l) => l.id !== id)
      .reduce((s, l) => s + toPaisa(l.amount), 0);
    const rem = Math.max(0, totalPaisa - otherSum);
    handleUpdateLine(id, { amount: (rem / 100).toFixed(2) });
  };

  const handleSplitEvenly = () => {
    const count = Math.min(2, splitLines.length);
    const parts = splitEvenlyPaisa(totalPaisa, count);
    setSplitLines((prev) =>
      prev.map((l, idx) => ({
        ...l,
        amount: idx < count ? (parts[idx] / 100).toFixed(2) : '',
      }))
    );
  };

  const handleSubmit = async () => {
    if (method === 'mixed' && splitCalc.rawTenderedPaisa <= 0 && totalPaisa > 0) {
      return;
    }
    if (isOverCreditLimit && !(canOverrideLimits && allowCreditOverride)) {
      return;
    }

    const refBits =
      method === 'mixed'
        ? splitCalc.referenceNotes
        : singleRef.trim()
          ? [`${getPaymentMethodLabel(method)} Ref: ${singleRef.trim()}`]
          : [];
    const mergedNotes = [notes.trim(), ...refBits].filter(Boolean).join(' · ').slice(0, 400);

    await onConfirm({
      paymentMethod: method,
      paidPaisa: recordedPaidPaisa,
      paymentBreakdown: method === 'mixed' ? splitCalc.netByMethod : undefined,
      notes: mergedNotes,
    });
  };

  const canSubmit =
    !submitting &&
    !(method === 'mixed' && totalPaisa > 0 && splitCalc.rawTenderedPaisa <= 0) &&
    !(isOverCreditLimit && !(canOverrideLimits && allowCreditOverride));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="POS Checkout Payment"
    >
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xl my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Checkout & Payment Settlement
            </h2>
            <p className="text-[11px] text-slate-500">
              {customer ? `${customer.name} (${customer.type})` : 'Walk-in Customer'} ·{' '}
              <span className="capitalize">{saleType}</span> · {items.length} cut(s)
              {!isOnline ? ' · Offline Queue' : ''}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close checkout"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 max-h-[76vh] overflow-y-auto">
          {/* Left: Invoice Summary */}
          <div className="md:col-span-5 p-5 bg-slate-50/70 dark:bg-slate-950/50 space-y-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500 mb-2">Invoice Summary</div>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800 max-h-48 overflow-y-auto pr-1">
                {items.map((it, i) => (
                  <div key={i} className="py-2 flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-white truncate">{it.productName}</div>
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {it.rollCode} · {formatLength(it.lengthScaled, 'meter', lang)}
                      </div>
                    </div>
                    <span className="font-mono font-medium tabular-nums shrink-0 text-slate-900 dark:text-white">
                      {formatMoney(it.lineTotalPaisa, currency, lang)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{formatMoney(subtotalPaisa, currency, lang)}</span>
              </div>
              {discountPaisa > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Discount</span>
                  <span>-{formatMoney(discountPaisa, currency, lang)}</span>
                </div>
              )}
              {taxComponents.length > 0
                ? taxComponents.map((tc) => (
                    <div key={tc.id} className="flex justify-between text-slate-500">
                      <span>{tc.label} ({tc.ratePercent}%)</span>
                      <span>{formatMoney(tc.amountPaisa, currency, lang)}</span>
                    </div>
                  ))
                : vatPaisa > 0 && (
                    <div className="flex justify-between text-slate-500">
                      <span>{taxLabel}</span>
                      <span>{formatMoney(vatPaisa, currency, lang)}</span>
                    </div>
                  )}
              {deliveryPaisa > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Delivery</span>
                  <span>{formatMoney(deliveryPaisa, currency, lang)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline text-base font-bold text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
                <span>Grand Total</span>
                <span className="text-lg">{formatMoney(totalPaisa, currency, lang)}</span>
              </div>
            </div>

            {/* Coverage Bar */}
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                <span>Payment Coverage</span>
                <span>{coveragePct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    remainingDuePaisa === 0 ? 'bg-teal-600' : recordedPaidPaisa > 0 ? 'bg-[#1D4ED8]' : 'bg-amber-500'
                  }`}
                  style={{ width: `${coveragePct}%` }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs font-mono tabular-nums">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 font-sans">Recorded Paid</div>
                  <div className="font-semibold text-teal-700 dark:text-teal-400">
                    {formatMoney(recordedPaidPaisa, currency, lang)}
                  </div>
                </div>
                <div
                  className={`p-2 rounded-lg border ${
                    changeReturnPaisa > 0
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800'
                      : remainingDuePaisa > 0
                        ? 'bg-red-50/70 dark:bg-red-950/40 border-red-200 dark:border-red-800'
                        : 'bg-teal-50/70 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800'
                  }`}
                >
                  <div className="text-[10px] text-slate-500 font-sans">
                    {changeReturnPaisa > 0 ? 'Change Return' : 'Remaining Due'}
                  </div>
                  <div
                    className={`font-semibold ${
                      changeReturnPaisa > 0
                        ? 'text-blue-700 dark:text-blue-300'
                        : remainingDuePaisa > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    {changeReturnPaisa > 0
                      ? formatMoney(changeReturnPaisa, currency, lang)
                      : formatMoney(remainingDuePaisa, currency, lang)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Payment Controls */}
          <div className="md:col-span-7 p-5 space-y-4">
            {/* Mode Selector */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {[
                ...safeMethods.slice(0, 4).map((m) => ({
                  id: m as CheckoutMethod,
                  label: getPaymentMethodLabel(m),
                  icon: iconForMethod(m),
                })),
                { id: 'mixed' as CheckoutMethod, label: 'Split', icon: Split },
                { id: 'due' as CheckoutMethod, label: 'Due', icon: CreditCard },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = method === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setMethod(opt.id);
                      setAllowCreditOverride(false);
                    }}
                    className={`flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-[#1D4ED8] bg-blue-50 dark:bg-blue-950/50 text-[#1D4ED8] dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="truncate max-w-full">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Single Method Input */}
            {method !== 'mixed' && method !== 'due' && (
              <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-700 dark:text-slate-300">
                    Amount Received ({getPaymentMethodLabel(method)})
                  </label>
                  <button
                    type="button"
                    onClick={() => setSinglePaidInput((totalPaisa / 100).toFixed(2))}
                    className="text-[11px] text-[#1D4ED8] font-medium hover:underline"
                  >
                    Exact Total
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={singlePaidInput}
                  onChange={(e) => setSinglePaidInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-base font-mono font-semibold tabular-nums"
                />
                {method !== 'cash' && (
                  <input
                    value={singleRef}
                    onChange={(e) => setSingleRef(e.target.value)}
                    placeholder={
                      PAYMENT_PROVIDER_ADAPTERS[method as PaymentMethodId]?.refPlaceholder ||
                      `${getPaymentMethodLabel(method)} Ref / TrxID (optional)`
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
                  />
                )}
              </div>
            )}

            {/* Split Payment Builder */}
            {method === 'mixed' && (
              <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-white dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <Split className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    Split Payment Lines
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={handleSplitEvenly}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      50 / 50
                    </button>
                    <button
                      type="button"
                      onClick={() => setSplitLines((prev) => prev.map((l) => ({ ...l, amount: '', reference: '' })))}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {splitLines.map((line) => (
                    <div
                      key={line.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 space-y-2"
                    >
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <div className="col-span-5">
                          <select
                            value={line.method}
                            onChange={(e) => handleUpdateLine(line.id, { method: e.target.value as SplitMethod })}
                            className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                          >
                            {safeMethods.map((m) => (
                              <option key={m} value={m}>
                                {PAYMENT_PROVIDER_ADAPTERS[m]?.name || getPaymentMethodLabel(m)}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-5">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="0.00"
                            value={line.amount}
                            onChange={(e) => handleUpdateLine(line.id, { amount: e.target.value })}
                            className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold tabular-nums"
                          />
                        </div>
                        <div className="col-span-2 flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleFillRemaining(line.id)}
                            title="Fill remaining balance"
                            className="px-1.5 py-1 rounded text-[10px] font-medium text-[#1D4ED8] hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap"
                          >
                            Fill
                          </button>
                          {splitLines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(line.id)}
                              aria-label="Remove payment line"
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {line.method !== 'cash' && (
                        <input
                          value={line.reference || ''}
                          onChange={(e) => handleUpdateLine(line.id, { reference: e.target.value })}
                          placeholder={
                            PAYMENT_PROVIDER_ADAPTERS[line.method]?.refPlaceholder ||
                            `${getPaymentMethodLabel(line.method)} Ref / TrxID`
                          }
                          className="w-full px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono"
                        />
                      )}
                    </div>
                  ))}
                </div>

                {splitLines.length < 4 && (
                  <button
                    type="button"
                    onClick={handleAddSplitLine}
                    className="w-full py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8] hover:text-[#1D4ED8] inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Payment Method
                  </button>
                )}

                {remainingDuePaisa === 0 && changeReturnPaisa === 0 && totalPaisa > 0 && (
                  <div className="flex items-center gap-1.5 text-[11px] text-teal-700 dark:text-teal-400 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Exact split matched — zero balance remaining.
                  </div>
                )}
                {changeReturnPaisa > 0 && (
                  <div className="text-[11px] text-blue-700 dark:text-blue-300 font-mono tabular-nums">
                    Total tendered: {formatMoney(splitCalc.rawTenderedPaisa, currency, lang)} · Return{' '}
                    <strong>{formatMoney(changeReturnPaisa, currency, lang)}</strong> change (ledger records exact{' '}
                    {formatMoney(recordedPaidPaisa, currency, lang)}).
                  </div>
                )}
              </div>
            )}

            {/* Full Due notice */}
            {method === 'due' && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                Full amount of <strong className="font-mono">{formatMoney(totalPaisa, currency, lang)}</strong> will be
                posted as receivable due on {customer ? customer.name : 'a walk-in invoice (select a customer for ledger tracking)'}.
              </div>
            )}

            {/* Notes */}
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Invoice Notes (Optional)</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery instructions, tailor note, or remarks..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>

            {remainingDuePaisa > 0 && !customer && (
              <div className="flex items-start gap-2 text-[11px] text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                Walk-in invoice has an unpaid due of {formatMoney(remainingDuePaisa, currency, lang)}. Close and select a customer to track it in their ledger.
              </div>
            )}

            {isOverCreditLimit && customer && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-[11px] text-red-800 dark:text-red-300 space-y-1.5">
                <div className="flex items-start gap-1.5 font-medium">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Exceeds credit limit ({formatMoney(customer.creditLimitPaisa, currency, lang)}). Projected due:{' '}
                    <strong className="font-mono">{formatMoney(projectedCustomerDuePaisa, currency, lang)}</strong>
                  </span>
                </div>
                {canOverrideLimits && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={allowCreditOverride}
                      onChange={(e) => setAllowCreditOverride(e.target.checked)}
                    />
                    Manager override credit limit
                  </label>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Back to Cart (Esc)
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
            className="px-5 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors disabled:opacity-50"
          >
            {submitting
              ? 'Processing atomic roll cut...'
              : `Confirm Sale · ${formatMoney(totalPaisa, currency, lang)}`}
          </button>
        </div>
      </div>
    </div>
  );
};
