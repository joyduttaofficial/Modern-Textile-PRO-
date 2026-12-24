import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { processReturnTransaction } from '../lib/db.ts';
import { formatLength, formatMoney, METER_SCALE, toPaisa } from '../lib/math.ts';

export const ReturnsView: React.FC = () => {
  const { activeTenant, data, lang, refreshWorkspace, notify } = useApp();
  const currency = activeTenant?.currency || 'BDT';

  const [returnType, setReturnType] = useState<'sales_return' | 'purchase_return'>('sales_return');
  const [referenceNo, setReferenceNo] = useState('');
  const [rollId, setRollId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [lengthM, setLengthM] = useState('1');
  const [refund, setRefund] = useState('0');
  const [condition, setCondition] = useState<'resellable' | 'damaged'>('resellable');
  const [action, setAction] = useState<'restock' | 'write_off' | 'exchange' | 'refund'>('restock');
  const [reason, setReason] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    const roll = data.rolls.find((r) => r.id === rollId);
    try {
      await processReturnTransaction({
        tenantId: activeTenant.id,
        returnType,
        referenceNo: referenceNo.trim() || `RET-${Date.now().toString().slice(-4)}`,
        rollId: roll?.id,
        rollCode: roll?.rollCode,
        partyName: partyName.trim() || 'Walk-in',
        lengthScaled: Math.round((Number(lengthM) || 0) * METER_SCALE),
        refundPaisa: toPaisa(refund),
        condition,
        action,
        reason: reason.trim(),
      });
      setReferenceNo(''); setReason(''); setRefund('0');
      await refreshWorkspace();
      notify('Return processed with condition verification.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed processing return.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-4 gap-3 text-xs">
        <div className="sm:col-span-4 text-sm font-semibold text-slate-900 dark:text-white">
          Process Sales / Purchase Return
        </div>
        <select value={returnType} onChange={(e) => setReturnType(e.target.value as typeof returnType)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="sales_return">Customer Sales Return</option>
          <option value="purchase_return">Supplier Purchase Return</option>
        </select>
        <input placeholder="Invoice / PO Ref #" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <input placeholder="Customer / Supplier Name" value={partyName} onChange={(e) => setPartyName(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <select value={rollId} onChange={(e) => setRollId(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="">Select Roll (optional)</option>
          {data.rolls.map((r) => <option key={r.id} value={r.id}>{r.rollCode} · {r.productName}</option>)}
        </select>
        <input type="number" step="0.01" min="0" placeholder="Length (m)" value={lengthM} onChange={(e) => setLengthM(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <input type="number" step="0.01" min="0" placeholder="Refund Amount" value={refund} onChange={(e) => setRefund(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <select value={condition} onChange={(e) => setCondition(e.target.value as typeof condition)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="resellable">Resellable (Eligible to Restock)</option>
          <option value="damaged">Damaged (Do Not Restock)</option>
        </select>
        <select value={action} onChange={(e) => setAction(e.target.value as typeof action)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="restock">Restock Roll</option>
          <option value="refund">Refund Only</option>
          <option value="exchange">Product Exchange</option>
          <option value="write_off">Damaged Write-Off</option>
        </select>
        <input required placeholder="Return reason *" value={reason} onChange={(e) => setReason(e.target.value)} className="sm:col-span-3 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#1D4ED8] text-white font-medium">
          <RotateCcw className="w-3.5 h-3.5" /> Process Return
        </button>
      </form>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="px-4 py-2.5 text-left font-medium">Date</th>
              <th className="px-4 py-2.5 text-left font-medium">Type & Ref</th>
              <th className="px-4 py-2.5 text-left font-medium">Party & Roll</th>
              <th className="px-4 py-2.5 text-right font-medium">Length</th>
              <th className="px-4 py-2.5 text-left font-medium">Condition</th>
              <th className="px-4 py-2.5 text-right font-medium">Refund</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.returns.map((ret) => (
              <tr key={ret.id}>
                <td className="px-4 py-2.5 font-mono">{ret.dateKey}</td>
                <td className="px-4 py-2.5 capitalize">{ret.returnType.replace('_', ' ')} · <span className="font-mono">{ret.referenceNo}</span></td>
                <td className="px-4 py-2.5">{ret.partyName || '—'} {ret.rollCode ? `· ${ret.rollCode}` : ''}</td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatLength(ret.lengthScaled, 'meter', lang)}</td>
                <td className="px-4 py-2.5 capitalize">{ret.condition} · {ret.action}</td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatMoney(ret.refundPaisa, currency, lang)}</td>
              </tr>
            ))}
            {data.returns.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No returns logged yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
