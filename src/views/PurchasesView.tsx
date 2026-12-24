import React, { useState } from 'react';
import { PackageCheck, Plus, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { createAndReceivePurchase, receivePendingPurchase } from '../lib/db.ts';
import {
  ALL_CURRENCY_CODES,
  CURRENCY_META,
  getReferenceExchangeRate,
} from '../lib/countries.ts';
import {
  computeLineTotalPaisa,
  convertMinorUnits,
  formatMoney,
  METER_SCALE,
  todayDateKey,
  toPaisa,
  type CurrencyCode,
} from '../lib/math.ts';

export const PurchasesView: React.FC = () => {
  const { activeTenant, data, lang, permissions, refreshWorkspace, notify } = useApp();
  const baseCurrency: CurrencyCode = activeTenant?.currency || 'BDT';

  const [showCreate, setShowCreate] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [productId, setProductId] = useState('');
  const [color, setColor] = useState('Standard');
  const [rollCount, setRollCount] = useState('3');
  const [lengthPerRoll, setLengthPerRoll] = useState('100');
  const [costPerM, setCostPerM] = useState('120');
  const [paidInput, setPaidInput] = useState('0');
  const [receiveNow, setReceiveNow] = useState(true);
  const [notes, setNotes] = useState('');

  // Multi-currency purchasing support
  const [poCurrency, setPoCurrency] = useState<CurrencyCode>(baseCurrency);
  const [fxRate, setFxRate] = useState('1');
  const [fxDate, setFxDate] = useState(todayDateKey());

  const lookupTenantRate = (fromCurr: CurrencyCode): { rate: number; date: string } => {
    if (fromCurr === baseCurrency) return { rate: 1, date: todayDateKey() };
    const saved = activeTenant?.exchangeRates?.find((r) => r.currency === fromCurr);
    if (saved && saved.rateToBase > 0) {
      return { rate: saved.rateToBase, date: saved.effectiveDate || todayDateKey() };
    }
    return {
      rate: getReferenceExchangeRate(fromCurr, baseCurrency),
      date: todayDateKey(),
    };
  };

  const openModal = () => {
    const p = data.products[0];
    const sup = data.suppliers[0];
    const startCurr: CurrencyCode = sup?.currency || baseCurrency;
    const fx = lookupTenantRate(startCurr);
    setSupplierId(sup?.id || '');
    setWarehouseId(data.warehouses[0]?.id || '');
    setProductId(p?.id || '');
    setCostPerM(p ? String(p.purchaseCostPaisa / 100) : '120');
    setPoCurrency(startCurr);
    setFxRate(String(fx.rate));
    setFxDate(fx.date);
    setShowCreate(true);
  };

  const handlePoCurrencyChange = (nextCurr: CurrencyCode) => {
    const fx = lookupTenantRate(nextCurr);
    setPoCurrency(nextCurr);
    setFxRate(String(fx.rate));
    setFxDate(fx.date);
  };

  const previewRollCount = Math.max(1, parseInt(rollCount, 10) || 1);
  const previewLenScaled = Math.round((Number(lengthPerRoll) || 0) * METER_SCALE);
  const previewOrigCostPaisa = toPaisa(costPerM);
  const previewOrigTotalPaisa = computeLineTotalPaisa(previewLenScaled * previewRollCount, previewOrigCostPaisa);
  const activeFxRate = poCurrency === baseCurrency ? 1 : Math.max(0.000001, Number(fxRate) || 1);
  const previewBaseTotalPaisa = poCurrency === baseCurrency
    ? previewOrigTotalPaisa
    : convertMinorUnits(previewOrigTotalPaisa, poCurrency, baseCurrency, activeFxRate, fxDate).convertedAmountMinor;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    const sup = data.suppliers.find((s) => s.id === supplierId);
    const wh = data.warehouses.find((w) => w.id === warehouseId);
    const prod = data.products.find((p) => p.id === productId);
    if (!sup || !wh || !prod) {
      notify('Select supplier, warehouse, and fabric product.', 'error');
      return;
    }
    const rCount = previewRollCount;
    const lenScaled = previewLenScaled;
    const origCostPaisa = previewOrigCostPaisa;
    const baseCostPaisa = poCurrency === baseCurrency
      ? origCostPaisa
      : convertMinorUnits(origCostPaisa, poCurrency, baseCurrency, activeFxRate, fxDate).convertedAmountMinor;
    const baseLineTotal = computeLineTotalPaisa(lenScaled * rCount, baseCostPaisa);
    const origLineTotal = computeLineTotalPaisa(lenScaled * rCount, origCostPaisa);
    const paidOrigOrBase = toPaisa(paidInput);
    const paidBasePaisa = poCurrency === baseCurrency
      ? paidOrigOrBase
      : convertMinorUnits(paidOrigOrBase, poCurrency, baseCurrency, activeFxRate, fxDate).convertedAmountMinor;

    try {
      await createAndReceivePurchase({
        tenantId: activeTenant.id,
        supplierId: sup.id,
        supplierName: sup.name,
        branchId: wh.branchId,
        warehouseId: wh.id,
        items: [{
          productId: prod.id,
          productName: prod.name,
          color: color.trim() || 'Standard',
          rollCount: rCount,
          lengthPerRollScaled: lenScaled,
          costPerMPaisa: baseCostPaisa,
          lineTotalPaisa: baseLineTotal,
        }],
        paidPaisa: paidBasePaisa,
        receiveNow,
        existingRollCount: data.rolls.length,
        purchaseCurrency: poCurrency,
        originalTotalPaisa: origLineTotal,
        exchangeRate: activeFxRate,
        exchangeRateDate: fxDate,
        reportingCurrency: baseCurrency,
        notes,
      });
      setShowCreate(false);
      await refreshWorkspace();
      notify(
        receiveNow
          ? `Purchase received (${poCurrency}${poCurrency !== baseCurrency ? ` → ${baseCurrency}` : ''}) & ${rCount} roll(s) minted!`
          : 'Purchase order created (pending receiving).',
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Purchase creation failed.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Purchase Orders & Roll Receiving</h2>
          <p className="text-xs text-slate-500">
            Supports domestic & multi-currency supplier orders while preserving original FX rates and converting to reporting currency ({baseCurrency}).
          </p>
        </div>
        {permissions.canManageInventory && (
          <button onClick={openModal} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium">
            <Plus className="w-4 h-4" />
            New Purchase Order
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="px-4 py-3 text-start font-medium">PO Number</th>
              <th className="px-4 py-3 text-start font-medium">Supplier</th>
              <th className="px-4 py-3 text-start font-medium">Items / Rolls</th>
              <th className="px-4 py-3 text-end font-medium">Total ({baseCurrency})</th>
              <th className="px-4 py-3 text-end font-medium">Paid</th>
              <th className="px-4 py-3 text-end font-medium">Due</th>
              <th className="px-4 py-3 text-start font-medium">Status</th>
              <th className="px-4 py-3 text-end font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.purchases.map((po) => {
              const hasFx = po.purchaseCurrency && po.purchaseCurrency !== baseCurrency && po.originalTotalPaisa !== undefined;
              return (
                <tr key={po.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-white">
                    {po.poNumber}
                    {hasFx && (
                      <div className="text-[10px] font-normal text-blue-600 dark:text-blue-400">
                        FX: {po.purchaseCurrency}→{baseCurrency} @{po.exchangeRate}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {po.supplierName || 'Supplier'}
                    <div className="text-[11px] text-slate-500">{po.dateKey}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                    {po.items.map((it, i) => (
                      <div key={i}>{it.productName} · {it.rollCount} rolls × {(it.lengthPerRollScaled / METER_SCALE).toFixed(1)}m</div>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-end font-mono tabular-nums">
                    <div>{formatMoney(po.totalPaisa, baseCurrency, lang)}</div>
                    {hasFx && (
                      <div className="text-[10px] text-slate-500">
                        Orig: {formatMoney(po.originalTotalPaisa!, po.purchaseCurrency!, lang)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-end font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatMoney(po.paidPaisa, baseCurrency, lang)}
                  </td>
                  <td className="px-4 py-3 text-end font-mono tabular-nums text-red-600 dark:text-red-400">
                    {formatMoney(po.duePaisa, baseCurrency, lang)}
                  </td>
                  <td className="px-4 py-3 capitalize font-medium">{po.status.replace('_', ' ')}</td>
                  <td className="px-4 py-3 text-end">
                    {po.status === 'ordered' && permissions.canManageInventory && (
                      <button
                        onClick={async () => {
                          if (!activeTenant) return;
                          await receivePendingPurchase(activeTenant.id, po, data.rolls.length);
                          await refreshWorkspace();
                          notify('Rolls created and goods marked received!', 'success');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0D9488] text-white text-xs"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Receive Rolls
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {data.purchases.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No purchase orders created yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold">Create Purchase Order & Mint Rolls</h3>
              <button onClick={() => setShowCreate(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreate} className="grid sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Supplier *</label>
                <select
                  required
                  value={supplierId}
                  onChange={(e) => {
                    setSupplierId(e.target.value);
                    const sup = data.suppliers.find((x) => x.id === e.target.value);
                    if (sup?.currency) handlePoCurrencyChange(sup.currency);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}{s.currency ? ` (${s.currency})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Warehouse *</label>
                <select required value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {data.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-500 mb-1">Fabric Product *</label>
                <select
                  required
                  value={productId}
                  onChange={(e) => {
                    const p = data.products.find((x) => x.id === e.target.value);
                    setProductId(e.target.value);
                    if (p && poCurrency === baseCurrency) setCostPerM(String(p.purchaseCostPaisa / 100));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
                </select>
              </div>

              {/* Currency & FX */}
              <div>
                <label className="block text-xs text-slate-500 mb-1">Supplier Invoice Currency</label>
                <select
                  value={poCurrency}
                  onChange={(e) => handlePoCurrencyChange(e.target.value as CurrencyCode)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {ALL_CURRENCY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code} ({CURRENCY_META[code].symbol.trim()})
                    </option>
                  ))}
                </select>
              </div>
              {poCurrency !== baseCurrency ? (
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    FX Rate (1 {poCurrency} = X {baseCurrency})
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    min="0.000001"
                    required
                    value={fxRate}
                    onChange={(e) => setFxRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Rate Date</label>
                  <input
                    type="date"
                    value={fxDate}
                    onChange={(e) => setFxDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-500 mb-1">Color / Shade</label>
                <input value={color} onChange={(e) => setColor(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Number of Rolls</label>
                <input type="number" min="1" max="50" required value={rollCount} onChange={(e) => setRollCount(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Length per Roll (m)</label>
                <input type="number" step="0.1" min="1" required value={lengthPerRoll} onChange={(e) => setLengthPerRoll(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Cost / m ({poCurrency})</label>
                <input type="number" step="0.01" min="0" required value={costPerM} onChange={(e) => setCostPerM(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Paid Now ({poCurrency})</label>
                <input type="number" step="0.01" min="0" value={paidInput} onChange={(e) => setPaidInput(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input type="checkbox" checked={receiveNow} onChange={(e) => setReceiveNow(e.target.checked)} />
                  Receive goods & mint Roll IDs now
                </label>
              </div>

              {poCurrency !== baseCurrency && (
                <div className="sm:col-span-2 p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                  <div className="font-mono tabular-nums">
                    Original: <strong>{formatMoney(previewOrigTotalPaisa, poCurrency, lang)}</strong> · Converted ({baseCurrency}): <strong>{formatMoney(previewBaseTotalPaisa, baseCurrency, lang)}</strong>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Manual/reference FX rate saved historically ({fxDate}). Original supplier currency values are never overwritten.
                  </div>
                </div>
              )}

              <div className="sm:col-span-2">
                <input placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium">Save Purchase</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
