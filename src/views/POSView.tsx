import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Plus, Scissors, Search, ShoppingCart, Trash2, WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { completeSaleTransaction } from '../lib/db.ts';
import { enqueueOfflineSale } from '../lib/offlineQueue.ts';
import { tr } from '../lib/i18n.ts';
import {
  computeLineTotalPaisa,
  computeVatPaisa,
  formatLength,
  formatMoney,
  generateSafeId,
  METER_SCALE,
  toPaisa,
  unitToScaledMeters,
  type UnitOfMeasure,
} from '../lib/math.ts';
import type { FabricRoll, Sale, SaleLineItem } from '../lib/types.ts';
import { PrintInvoiceModal } from '../components/PrintInvoiceModal.tsx';

export const POSView: React.FC = () => {
  const {
    activeTenant,
    data,
    lang,
    isOnline,
    offlineQueue,
    refreshWorkspace,
    refreshOfflineQueue,
    dismissOfflineItem,
    notify,
  } = useApp();

  const currency = activeTenant?.currency || 'BDT';
  const searchRef = useRef<HTMLInputElement>(null);

  const [saleType, setSaleType] = useState<'retail' | 'wholesale'>('retail');
  const [rollStrategy, setRollStrategy] = useState<'manual' | 'fifo'>(
    activeTenant?.defaultRollStrategy || 'manual'
  );
  const [search, setSearch] = useState('');
  const [selectedRoll, setSelectedRoll] = useState<FabricRoll | null>(null);
  const [cutQty, setCutQty] = useState('2.5');
  const [cutUnit, setCutUnit] = useState<UnitOfMeasure>(activeTenant?.defaultUnit || 'meter');
  const [customRate, setCustomRate] = useState('');

  const [cart, setCart] = useState<SaleLineItem[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const [deliveryInput, setDeliveryInput] = useState('0');
  const [vatRate, setVatRate] = useState(String(activeTenant?.vatRatePercent ?? 0));
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bkash' | 'nagad' | 'bank' | 'mixed' | 'due'>('cash');
  const [paidInput, setPaidInput] = useState('');
  const [notes, setNotes] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  // Keyboard shortcuts for fast billing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'F9') {
        e.preventDefault();
        document.getElementById('pos-checkout-btn')?.click();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeRolls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.rolls
      .filter((r) => r.remainingLengthScaled > 0)
      .filter((r) => {
        if (!q) return true;
        return (
          r.rollCode.toLowerCase().includes(q) ||
          r.productName.toLowerCase().includes(q) ||
          (r.color || '').toLowerCase().includes(q) ||
          (r.barcode || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (rollStrategy === 'fifo' ? a.rollCode.localeCompare(b.rollCode) : b.remainingLengthScaled - a.remainingLengthScaled));
  }, [data.rolls, search, rollStrategy]);

  const activeRateForRoll = (r: FabricRoll) => {
    if (customRate && Number(customRate) >= 0) return toPaisa(customRate);
    return saleType === 'wholesale' ? (r.wholesalePricePerMPaisa || r.retailPricePerMPaisa) : r.retailPricePerMPaisa;
  };

  const cutScaledPreview = useMemo(() => unitToScaledMeters(cutQty, cutUnit), [cutQty, cutUnit]);

  const addCutToCart = (rollToUse?: FabricRoll) => {
    const roll = rollToUse || selectedRoll;
    if (!roll) {
      notify('Select a fabric roll first.', 'error');
      return;
    }
    const neededScaled = unitToScaledMeters(cutQty, cutUnit);
    if (neededScaled <= 0) {
      notify('Enter a valid fabric length greater than 0.', 'error');
      return;
    }
    const alreadyInCart = cart
      .filter((c) => c.rollId === roll.id)
      .reduce((s, c) => s + c.lengthScaled, 0);
    if (alreadyInCart + neededScaled > roll.remainingLengthScaled) {
      notify(
        `Cannot oversell ${roll.rollCode}. Available: ${formatLength(roll.remainingLengthScaled - alreadyInCart, 'meter', lang)}.`,
        'error'
      );
      return;
    }
    const unitPricePerMPaisa = activeRateForRoll(roll);
    const lineTotalPaisa = computeLineTotalPaisa(neededScaled, unitPricePerMPaisa);
    setCart((prev) => [
      ...prev,
      {
        productId: roll.productId,
        productName: roll.productName,
        variantId: roll.variantId || '',
        color: roll.color || 'Standard',
        rollId: roll.id,
        rollCode: roll.rollCode,
        inputQty: Number(cutQty) || 0,
        inputUnit: cutUnit,
        lengthScaled: neededScaled,
        unitPricePerMPaisa,
        costPerMPaisa: roll.costPerMPaisa,
        lineTotalPaisa,
      },
    ]);
    setCustomRate('');
    setSelectedRoll(null);
    notify(`Added ${formatLength(neededScaled, 'meter', lang)} cut from ${roll.rollCode}.`, 'info');
  };

  const handleFifoQuickAdd = (productId: string) => {
    const neededScaled = unitToScaledMeters(cutQty, cutUnit);
    const candidates = data.rolls
      .filter((r) => r.productId === productId && r.remainingLengthScaled >= neededScaled)
      .sort((a, b) => a.rollCode.localeCompare(b.rollCode));
    if (!candidates.length) {
      notify('No single roll has enough remaining length for FIFO auto-pick.', 'error');
      return;
    }
    addCutToCart(candidates[0]);
  };

  const subtotalPaisa = cart.reduce((s, c) => s + c.lineTotalPaisa, 0);
  const discountPaisa = toPaisa(discountInput);
  const deliveryPaisa = toPaisa(deliveryInput);
  const vatPaisa = computeVatPaisa(Math.max(0, subtotalPaisa - discountPaisa), Number(vatRate) || 0);
  const totalPaisa = Math.max(0, subtotalPaisa - discountPaisa + vatPaisa + deliveryPaisa);
  const effectivePaidPaisa = paymentMethod === 'due' ? 0 : paidInput === '' ? totalPaisa : toPaisa(paidInput);
  const duePaisa = Math.max(0, totalPaisa - effectivePaidPaisa);

  const handleCheckout = async () => {
    if (!activeTenant || !cart.length) {
      notify('Add at least one fabric cut to the invoice.', 'error');
      return;
    }
    const branchId = data.branches[0]?.id || 'main';
    const customer = data.customers.find((c) => c.id === customerId);
    const idempotencyKey = generateSafeId('sale');

    if (!isOnline) {
      await enqueueOfflineSale({
        idempotencyKey,
        tenantId: activeTenant.id,
        createdAtIso: new Date().toISOString(),
        status: 'pending',
        payload: {
          branchId,
          customerId: customer?.id,
          customerName: customer?.name || 'Walk-in Customer',
          saleType,
          items: cart,
          discountPaisa,
          vatPaisa,
          deliveryPaisa,
          paidPaisa: effectivePaidPaisa,
          paymentMethod,
          notes,
        },
      });
      await refreshOfflineQueue();
      setCart([]);
      setPaidInput('');
      setDiscountInput('0');
      setDeliveryInput('0');
      setNotes('');
      notify('Saved offline — will sync automatically when reconnected.', 'info');
      return;
    }

    setCheckingOut(true);
    try {
      const sale = await completeSaleTransaction({
        tenantId: activeTenant.id,
        invoicePrefix: activeTenant.invoicePrefix || 'INV',
        branchId,
        customerId: customer?.id,
        customerName: customer?.name || 'Walk-in Customer',
        saleType,
        items: cart,
        discountPaisa,
        vatPaisa,
        deliveryPaisa,
        paidPaisa: effectivePaidPaisa,
        paymentMethod,
        notes,
        idempotencyKey,
      });
      setCompletedSale(sale);
      setCart([]);
      setPaidInput('');
      setDiscountInput('0');
      setDeliveryInput('0');
      setNotes('');
      await refreshWorkspace();
      notify(`Invoice ${sale.invoiceNo} completed & roll lengths updated!`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Checkout failed.', 'error');
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Offline / Conflict Queue Banner */}
      {offlineQueue.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-3.5 text-xs space-y-2">
          <div className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5" />
            Offline Queue ({offlineQueue.length})
          </div>
          {offlineQueue.map((q) => (
            <div key={q.idempotencyKey} className="flex items-center justify-between gap-2 text-amber-800 dark:text-amber-200">
              <span>
                {q.status.toUpperCase()} · {q.payload.items.length} cut(s) · {q.payload.customerName}
                {q.conflictReason ? ` — ${q.conflictReason}` : ''}
              </span>
              <button onClick={() => dismissOfflineItem(q.idempotencyKey)} className="underline">
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left: Roll Selection & Cutting Desk */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  onClick={() => setSaleType('retail')}
                  className={`px-3 py-1 text-xs font-medium rounded-md ${saleType === 'retail' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  {tr('retail', lang)}
                </button>
                <button
                  onClick={() => setSaleType('wholesale')}
                  className={`px-3 py-1 text-xs font-medium rounded-md ${saleType === 'wholesale' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  {tr('wholesale', lang)}
                </button>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  onClick={() => setRollStrategy('manual')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md ${rollStrategy === 'manual' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  {tr('manualPick', lang)}
                </button>
                <button
                  onClick={() => setRollStrategy('fifo')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md ${rollStrategy === 'fifo' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  {tr('fifoPick', lang)}
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && activeRolls.length === 1) {
                    setSelectedRoll(activeRolls[0]);
                  }
                }}
                placeholder="Scan barcode or search Roll ID / fabric / color (Press /)"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            {/* Active Cut Input Strip */}
            <div className="grid sm:grid-cols-4 gap-2 pt-1">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tr('cutLength', lang)}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={cutQty}
                  onChange={(e) => setCutQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Unit</label>
                <select
                  value={cutUnit}
                  onChange={(e) => setCutUnit(e.target.value as UnitOfMeasure)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                >
                  <option value="meter">Meter (m)</option>
                  <option value="yard">Yard / Gaj</option>
                  <option value="feet">Feet (ft)</option>
                  <option value="inch">Inch (in)</option>
                  <option value="piece">Piece</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Override Rate/m</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Default"
                  value={customRate}
                  onChange={(e) => setCustomRate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </div>
              <div className="flex flex-col justify-end">
                <div className="text-[11px] text-slate-500 mb-1 font-mono tabular-nums">
                  = {formatLength(cutScaledPreview, 'meter', lang)}
                </div>
                <button
                  onClick={() => addCutToCart()}
                  disabled={!selectedRoll}
                  className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#0F1E36] dark:bg-[#1D4ED8] text-white text-xs font-medium disabled:opacity-40"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  Add Cut
                </button>
              </div>
            </div>

            {selectedRoll && (
              <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">{selectedRoll.rollCode}</span>
                  {' · '}{selectedRoll.productName} ({selectedRoll.color || 'Standard'})
                </div>
                <div className="font-mono tabular-nums">
                  Available: <strong>{formatLength(selectedRoll.remainingLengthScaled, 'meter', lang)}</strong>
                  {' → '}After cut: <strong className={selectedRoll.remainingLengthScaled - cutScaledPreview < 0 ? 'text-red-600' : 'text-teal-700 dark:text-teal-400'}>
                    {formatLength(Math.max(0, selectedRoll.remainingLengthScaled - cutScaledPreview), 'meter', lang)}
                  </strong>
                </div>
              </div>
            )}
          </div>

          {/* Available Physical Rolls Grid */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 flex justify-between">
              <span>Available Rolls ({activeRolls.length})</span>
              <span>Click roll to select · Double-click to quick-cut</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5 p-3 max-h-[430px] overflow-y-auto">
              {activeRolls.map((r) => {
                const isSel = selectedRoll?.id === r.id;
                const pct = r.initialLengthScaled > 0 ? Math.round((r.remainingLengthScaled / r.initialLengthScaled) * 100) : 0;
                const price = saleType === 'wholesale' ? (r.wholesalePricePerMPaisa || r.retailPricePerMPaisa) : r.retailPricePerMPaisa;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRoll(r)}
                    onDoubleClick={() => addCutToCart(r)}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      isSel
                        ? 'border-[#1D4ED8] bg-blue-50/50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">{r.rollCode}</span>
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatMoney(price, currency, lang)}/m
                      </span>
                    </div>
                    <div className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 truncate">{r.productName}</div>
                    <div className="text-[11px] text-slate-500">{r.color || 'Standard'}</div>
                    <div className="mt-2 flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className={pct <= 15 ? 'text-amber-600 font-semibold' : 'text-teal-700 dark:text-teal-400 font-semibold'}>
                        {formatLength(r.remainingLengthScaled, 'meter', lang)} left
                      </span>
                      <span className="text-slate-400">{formatLength(r.remainingLengthScaled, 'yard', lang)}</span>
                    </div>
                    <div className="mt-1 w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className={`h-full ${pct <= 15 ? 'bg-amber-500' : 'bg-[#0D9488]'}`} style={{ width: `${pct}%` }} />
                    </div>
                    {rollStrategy === 'fifo' && (
                      <div className="mt-2 flex justify-end">
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFifoQuickAdd(r.productId);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-[#1D4ED8] font-medium hover:underline"
                        >
                          <Plus className="w-3 h-3" /> FIFO Cut
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
              {activeRolls.length === 0 && (
                <div className="sm:col-span-2 py-10 text-center text-xs text-slate-500">
                  No rolls with remaining stock. Add rolls in Roll Inventory or receive a purchase.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Invoice Cart & Checkout */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 lg:sticky lg:top-20">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <ShoppingCart className="w-4 h-4" />
              Current Invoice ({cart.length})
            </h2>
            {cart.length > 0 && (
              <button onClick={() => setCart([])} className="text-xs text-slate-500 hover:text-red-600">
                Clear
              </button>
            )}
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Customer (Optional for Walk-in)</label>
            <select
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                const c = data.customers.find((x) => x.id === e.target.value);
                if (c) setSaleType(c.type);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="">Walk-in Customer</option>
              {data.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.type}) {c.dueBalancePaisa > 0 ? `· Due ${formatMoney(c.dueBalancePaisa, currency, lang)}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
            {cart.map((item, idx) => (
              <div key={idx} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-white truncate">{item.productName}</div>
                  <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {item.rollCode} · {formatLength(item.lengthScaled, 'meter', lang)} × {formatMoney(item.unitPricePerMPaisa, currency, lang)}/m
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(item.lineTotalPaisa, currency, lang)}
                  </span>
                  <button
                    onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {cart.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                Select a roll on the left and enter cut length to begin billing.
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">{tr('discount', lang)}</label>
              <input type="number" min="0" value={discountInput} onChange={(e) => setDiscountInput(e.target.value)} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">VAT %</label>
              <input type="number" min="0" step="0.5" value={vatRate} onChange={(e) => setVatRate(e.target.value)} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">{tr('delivery', lang)}</label>
              <input type="number" min="0" value={deliveryInput} onChange={(e) => setDeliveryInput(e.target.value)} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
            </div>
          </div>

          <div className="space-y-1 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 rounded-lg p-3">
            <div className="flex justify-between text-slate-500"><span>{tr('subtotal', lang)}</span><span>{formatMoney(subtotalPaisa, currency, lang)}</span></div>
            <div className="flex justify-between text-slate-500"><span>{tr('vat', lang)}</span><span>{formatMoney(vatPaisa, currency, lang)}</span></div>
            <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-1.5 border-t border-slate-200 dark:border-slate-800">
              <span>{tr('grandTotal', lang)}</span>
              <span>{formatMoney(totalPaisa, currency, lang)}</span>
            </div>
            <div className="flex justify-between text-red-600 dark:text-red-400">
              <span>{tr('dueAmount', lang)}</span>
              <span>{formatMoney(duePaisa, currency, lang)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Payment Method</label>
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="cash">Cash</option>
                <option value="bkash">bKash</option>
                <option value="nagad">Nagad</option>
                <option value="bank">Bank Transfer</option>
                <option value="mixed">Mixed / Split</option>
                <option value="due">Full Due (Credit)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">{tr('paidAmount', lang)}</label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={paymentMethod === 'due'}
                placeholder={String((totalPaisa / 100).toFixed(2))}
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums disabled:opacity-50"
              />
            </div>
          </div>

          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Invoice notes (optional)"
            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />

          {duePaisa > 0 && !customerId && (
            <div className="flex items-start gap-2 text-[11px] text-amber-700 dark:text-amber-400">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              Select a customer to track due balances in their ledger.
            </div>
          )}

          <button
            id="pos-checkout-btn"
            onClick={handleCheckout}
            disabled={checkingOut || !cart.length}
            className="w-full py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors disabled:opacity-50"
          >
            {checkingOut ? 'Processing atomic roll cut...' : `${tr('completeSale', lang)} (F9)`}
          </button>
          <div className="text-[11px] text-slate-400 text-center font-mono">
            Exact decimal tracking · 1m = {METER_SCALE.toLocaleString()} units
          </div>
        </div>
      </div>

      {completedSale && activeTenant && (
        <PrintInvoiceModal
          sale={completedSale}
          tenant={activeTenant}
          lang={lang}
          onClose={() => setCompletedSale(null)}
        />
      )}
    </div>
  );
};
