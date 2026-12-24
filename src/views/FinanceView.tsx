import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { addExpenseOrIncome, deleteExpense } from '../lib/db.ts';
import { formatMoney, todayDateKey, toPaisa } from '../lib/math.ts';

export const FinanceView: React.FC = () => {
  const { activeTenant, data, lang, permissions, refreshWorkspace, notify } = useApp();
  const currency = activeTenant?.currency || 'BDT';

  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [category, setCategory] = useState('Rent');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'cash' | 'bkash' | 'nagad' | 'bank' | 'other'>('cash');

  const summary = useMemo(() => {
    const salesTotal = data.sales.reduce((s, x) => s + x.totalPaisa, 0);
    const cogs = data.sales.reduce((s, x) => s + (x.costTotalPaisa || 0), 0);
    const grossMargin = salesTotal - cogs;
    const operatingExpenses = data.expenses.filter((e) => e.type === 'expense').reduce((s, x) => s + x.amountPaisa, 0);
    const otherIncome = data.expenses.filter((e) => e.type === 'income').reduce((s, x) => s + x.amountPaisa, 0);
    const netProfit = grossMargin + otherIncome - operatingExpenses;

    const byMethod = { cash: 0, bkash: 0, nagad: 0, bank: 0, other: 0 };
    for (const p of data.payments) {
      const sign = p.direction === 'in' ? 1 : -1;
      byMethod[p.method] = (byMethod[p.method] || 0) + sign * p.amountPaisa;
    }

    return { salesTotal, cogs, grossMargin, operatingExpenses, otherIncome, netProfit, byMethod };
  }, [data]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !title.trim() || !amount) return;
    try {
      await addExpenseOrIncome(activeTenant.id, {
        type,
        category,
        title: title.trim(),
        amountPaisa: toPaisa(amount),
        method,
        branchId: data.branches[0]?.id || '',
        dateKey: todayDateKey(),
        notes: '',
      });
      setTitle('');
      setAmount('');
      await refreshWorkspace();
      notify(`${type === 'expense' ? 'Expense' : 'Income'} recorded.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed saving entry.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* P&L Statement */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Business Profit & Loss Summary
          </h2>
          <div className="space-y-2.5 text-sm font-mono tabular-nums">
            <div className="flex justify-between"><span className="font-sans text-slate-600 dark:text-slate-400">Sales Revenue</span><span>{formatMoney(summary.salesTotal, currency, lang)}</span></div>
            <div className="flex justify-between"><span className="font-sans text-slate-600 dark:text-slate-400">Cost of Goods Sold (Roll Cost)</span><span className="text-red-600">-{formatMoney(summary.cogs, currency, lang)}</span></div>
            <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 font-semibold"><span className="font-sans">Gross Margin</span><span>{formatMoney(summary.grossMargin, currency, lang)}</span></div>
            <div className="flex justify-between"><span className="font-sans text-slate-600 dark:text-slate-400">Other Income</span><span className="text-emerald-600">+{formatMoney(summary.otherIncome, currency, lang)}</span></div>
            <div className="flex justify-between"><span className="font-sans text-slate-600 dark:text-slate-400">Operating Expenses</span><span className="text-red-600">-{formatMoney(summary.operatingExpenses, currency, lang)}</span></div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-base font-bold">
              <span className="font-sans">Estimated Net Profit</span>
              <span className={summary.netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}>
                {formatMoney(summary.netProfit, currency, lang)}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-4">
            Management accounting summary only — consult a certified accountant for statutory tax filings.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Net Balance by Payment Account
          </h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            {(['cash', 'bkash', 'nagad', 'bank'] as const).map((m) => (
              <div key={m} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                <div className="text-slate-500 uppercase tracking-wide text-[10px]">{m}</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums">
                  {formatMoney(summary.byMethod[m], currency, lang)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add Expense / Income */}
      {permissions.canManageFinance && (
        <form onSubmit={handleAdd} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid sm:grid-cols-6 gap-2.5 text-xs items-end">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Type</label>
            <select value={type} onChange={(e) => setType(e.target.value as 'expense' | 'income')} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="expense">Expense</option>
              <option value="income">Other Income</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Category</label>
            <input value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-slate-500 mb-1">Description *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Electricity Bill / Staff Salary" className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Amount ({method})</label>
            <div className="flex gap-1">
              <input type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className="px-1.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="cash">Cash</option>
                <option value="bkash">bKash</option>
                <option value="nagad">Nagad</option>
                <option value="bank">Bank</option>
              </select>
            </div>
          </div>
          <button type="submit" className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-[#1D4ED8] text-white font-medium">
            <Plus className="w-3.5 h-3.5" /> Record
          </button>
        </form>
      )}

      {/* Cashbook Entries Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
          Expenses & Other Income Ledger
        </div>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="px-4 py-2.5 text-left font-medium">Date</th>
              <th className="px-4 py-2.5 text-left font-medium">Category</th>
              <th className="px-4 py-2.5 text-left font-medium">Description</th>
              <th className="px-4 py-2.5 text-left font-medium">Method</th>
              <th className="px-4 py-2.5 text-right font-medium">Amount</th>
              <th className="px-4 py-2.5 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.expenses.map((ex) => (
              <tr key={ex.id}>
                <td className="px-4 py-2.5 font-mono">{ex.dateKey}</td>
                <td className="px-4 py-2.5">{ex.category}</td>
                <td className="px-4 py-2.5 font-medium">{ex.title}</td>
                <td className="px-4 py-2.5 uppercase text-[11px] text-slate-500">{ex.method}</td>
                <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${ex.type === 'expense' ? 'text-red-600' : 'text-emerald-600'}`}>
                  {ex.type === 'expense' ? '-' : '+'}{formatMoney(ex.amountPaisa, currency, lang)}
                </td>
                <td className="px-4 py-2.5 text-right">
                  {permissions.canManageFinance && (
                    <button
                      onClick={async () => {
                        if (!activeTenant) return;
                        await deleteExpense(activeTenant.id, ex.id);
                        await refreshWorkspace();
                        notify('Entry deleted.', 'info');
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {data.expenses.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No expenses or income entries recorded yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
