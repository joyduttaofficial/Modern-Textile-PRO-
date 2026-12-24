import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Database, Plus, ShoppingCart } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { loadSampleTextileData } from '../lib/db.ts';
import { tr } from '../lib/i18n.ts';
import {
  computeLineTotalPaisa,
  formatLength,
  formatMoney,
  formatNumber,
  todayDateKey,
} from '../lib/math.ts';
import type { DatePreset } from '../lib/types.ts';

function dateRangeForPreset(preset: DatePreset, customStart: string, customEnd: string): [string, string] {
  const now = new Date();
  const fmt = (d: Date) => todayDateKey(d);
  if (preset === 'today') return [fmt(now), fmt(now)];
  if (preset === 'yesterday') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return [fmt(y), fmt(y)];
  }
  if (preset === 'this_week') {
    const s = new Date(now);
    s.setDate(s.getDate() - 6);
    return [fmt(s), fmt(now)];
  }
  if (preset === 'this_month') {
    const s = new Date(now.getFullYear(), now.getMonth(), 1);
    return [fmt(s), fmt(now)];
  }
  if (preset === 'last_month') {
    const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const e = new Date(now.getFullYear(), now.getMonth(), 0);
    return [fmt(s), fmt(e)];
  }
  return [customStart || '2000-01-01', customEnd || '2099-12-31'];
}

export const DashboardView: React.FC = () => {
  const {
    activeTenant,
    data,
    branchFilter,
    datePreset,
    setDatePreset,
    customStartDate,
    setCustomStartDate,
    customEndDate,
    setCustomEndDate,
    lang,
    setSection,
    refreshWorkspace,
    notify,
  } = useApp();

  const [seeding, setSeeding] = useState(false);

  const currency = activeTenant?.currency || 'BDT';
  const [startKey, endKey] = useMemo(
    () => dateRangeForPreset(datePreset, customStartDate, customEndDate),
    [datePreset, customStartDate, customEndDate]
  );

  const metrics = useMemo(() => {
    const inRange = (d: string) => d >= startKey && d <= endKey;
    const inBranch = (b?: string) => branchFilter === 'all' || !b || b === branchFilter;

    const sales = data.sales.filter((s) => inRange(s.dateKey) && inBranch(s.branchId));
    const purchases = data.purchases.filter((p) => inRange(p.dateKey) && inBranch(p.branchId));
    const expenses = data.expenses.filter((e) => inRange(e.dateKey) && inBranch(e.branchId));
    const payments = data.payments.filter((p) => inRange(p.dateKey) && inBranch(p.branchId));
    const rolls = data.rolls.filter((r) => inBranch(r.branchId));

    const totalSalesPaisa = sales.reduce((s, x) => s + x.totalPaisa, 0);
    const totalCostPaisa = sales.reduce((s, x) => s + (x.costTotalPaisa || 0), 0);
    const grossProfitPaisa = totalSalesPaisa - totalCostPaisa;
    const totalPurchasePaisa = purchases.reduce((s, x) => s + x.totalPaisa, 0);
    const totalExpensePaisa = expenses.filter((e) => e.type === 'expense').reduce((s, x) => s + x.amountPaisa, 0);
    const otherIncomePaisa = expenses.filter((e) => e.type === 'income').reduce((s, x) => s + x.amountPaisa, 0);

    const receivablesPaisa = data.customers.reduce((s, c) => s + Math.max(0, c.dueBalancePaisa), 0);
    const payablesPaisa = data.suppliers.reduce((s, x) => s + Math.max(0, x.dueBalancePaisa), 0);

    const inventoryValuePaisa = rolls.reduce(
      (s, r) => s + computeLineTotalPaisa(r.remainingLengthScaled, r.costPerMPaisa),
      0
    );
    const totalStockScaled = rolls.reduce((s, r) => s + r.remainingLengthScaled, 0);
    const activeProducts = data.products.filter((p) => p.status === 'active').length;
    const lowRolls = rolls.filter((r) => r.status === 'low' || r.status === 'empty' || r.status === 'damaged');

    const cashInPaisa = payments.filter((p) => p.direction === 'in').reduce((s, x) => s + x.amountPaisa, 0) + otherIncomePaisa;
    const cashOutPaisa = payments.filter((p) => p.direction === 'out').reduce((s, x) => s + x.amountPaisa, 0) + totalExpensePaisa;

    // Best-selling fabrics
    const fabricMap = new Map<string, { name: string; revenuePaisa: number; metersScaled: number }>();
    for (const s of sales) {
      for (const it of s.items) {
        const cur = fabricMap.get(it.productId) || { name: it.productName, revenuePaisa: 0, metersScaled: 0 };
        cur.revenuePaisa += it.lineTotalPaisa;
        cur.metersScaled += it.lengthScaled;
        fabricMap.set(it.productId, cur);
      }
    }
    const bestSellers = Array.from(fabricMap.values()).sort((a, b) => b.revenuePaisa - a.revenuePaisa).slice(0, 5);

    // Top customers
    const topCustomers = [...data.customers].sort((a, b) => b.totalPurchasePaisa - a.totalPurchasePaisa).slice(0, 5);

    // Daily trend
    const dayMap = new Map<string, { day: string; sales: number; profit: number }>();
    for (const s of sales) {
      const k = s.dateKey;
      const cur = dayMap.get(k) || { day: k.slice(5), sales: 0, profit: 0 };
      cur.sales += s.totalPaisa / 100;
      cur.profit += (s.totalPaisa - (s.costTotalPaisa || 0)) / 100;
      dayMap.set(k, cur);
    }
    const trend = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);

    // Branch performance
    const branchPerf = data.branches.map((b) => ({
      name: b.name,
      sales: data.sales
        .filter((s) => s.branchId === b.id && inRange(s.dateKey))
        .reduce((sum, s) => sum + s.totalPaisa / 100, 0),
    }));

    return {
      totalSalesPaisa,
      grossProfitPaisa,
      totalPurchasePaisa,
      totalExpensePaisa,
      receivablesPaisa,
      payablesPaisa,
      inventoryValuePaisa,
      totalStockScaled,
      activeProducts,
      lowRolls,
      cashInPaisa,
      cashOutPaisa,
      bestSellers,
      topCustomers,
      trend,
      branchPerf,
      recentSales: [...sales].sort((a, b) => b.dateKey.localeCompare(a.dateKey)).slice(0, 6),
    };
  }, [data, startKey, endKey, branchFilter]);

  const handleLoadSample = async () => {
    if (!activeTenant || !data.branches[0] || !data.warehouses[0]) return;
    setSeeding(true);
    try {
      await loadSampleTextileData(activeTenant.id, data.branches[0].id, data.warehouses[0].id);
      await refreshWorkspace();
      notify('Sample textile products, rolls, and parties loaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load sample data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const isEmpty = data.products.length === 0 && data.rolls.length === 0 && data.sales.length === 0;

  return (
    <div className="space-y-6">
      {/* Header & Date Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {activeTenant?.name || tr('dashboard', lang)}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {startKey} — {endKey} · {activeTenant?.countryCode || 'BD'} · Reporting Currency: {currency} · {metrics.activeProducts} {tr('activeProducts', lang)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
            {(['today', 'yesterday', 'this_week', 'this_month', 'last_month', 'custom'] as DatePreset[]).map((p) => (
              <button
                key={p}
                onClick={() => setDatePreset(p)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                  datePreset === p
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tr(p, lang)}
              </button>
            ))}
          </div>
          {datePreset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
          )}
        </div>
      </div>

      {/* Empty Workspace Onboarding Card */}
      {isEmpty && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Your workspace is ready — add your first fabric rolls
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              All dashboard KPIs reflect live database records. Add fabrics manually or load optional starter textile data to explore POS cutting right away.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              onClick={() => setSection('catalog')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Fabric
            </button>
            <button
              onClick={handleLoadSample}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-60"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Loading...' : tr('loadSampleData', lang)}
            </button>
          </div>
        </div>
      )}

      {/* Primary KPI Grid (8 real database metrics) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: tr('totalSales', lang), value: formatMoney(metrics.totalSalesPaisa, currency, lang), sub: `${metrics.recentSales.length} invoices` },
          { label: tr('grossProfit', lang), value: formatMoney(metrics.grossProfitPaisa, currency, lang), sub: `Net after expenses: ${formatMoney(metrics.grossProfitPaisa - metrics.totalExpensePaisa, currency, lang)}` },
          { label: tr('totalPurchases', lang), value: formatMoney(metrics.totalPurchasePaisa, currency, lang), sub: `${data.purchases.length} POs total` },
          { label: tr('totalExpenses', lang), value: formatMoney(metrics.totalExpensePaisa, currency, lang), sub: `Cash out: ${formatMoney(metrics.cashOutPaisa, currency, lang)}` },
          { label: tr('inventoryValue', lang), value: formatMoney(metrics.inventoryValuePaisa, currency, lang), sub: `Cost basis valuation` },
          { label: tr('stockQuantity', lang), value: formatLength(metrics.totalStockScaled, 'meter', lang), sub: `${formatNumber(data.rolls.length, lang)} physical rolls` },
          { label: tr('receivables', lang), value: formatMoney(metrics.receivablesPaisa, currency, lang), sub: `${data.customers.filter((c) => c.dueBalancePaisa > 0).length} customers due` },
          { label: tr('payables', lang), value: formatMoney(metrics.payablesPaisa, currency, lang), sub: `${data.suppliers.filter((s) => s.dueBalancePaisa > 0).length} suppliers due` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white tracking-tight">
              {kpi.value}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr('revenueTrend', lang)}
            </h2>
            <span className="text-xs text-slate-500">Sales · Gross Profit ({currency})</span>
          </div>
          {metrics.trend.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-xs text-slate-500 gap-2">
              <span>No sales recorded in the selected period.</span>
              <button
                onClick={() => setSection('pos')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                {tr('openPos', lang)}
              </button>
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={metrics.trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="sales" stroke="#1D4ED8" fill="#1D4ED8" fillOpacity={0.12} name="Sales" />
                  <Area type="monotone" dataKey="profit" stroke="#0D9488" fill="#0D9488" fillOpacity={0.12} name="Gross Profit" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            {tr('cashFlowSummary', lang)}
          </h2>
          <div className="space-y-3 text-sm font-mono tabular-nums">
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="font-sans text-slate-600 dark:text-slate-400">Cash Inflow</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                {formatMoney(metrics.cashInPaisa, currency, lang)}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="font-sans text-slate-600 dark:text-slate-400">Cash Outflow</span>
              <span className="text-red-700 dark:text-red-400 font-semibold">
                {formatMoney(metrics.cashOutPaisa, currency, lang)}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="font-sans font-medium text-slate-900 dark:text-white">Net Cash Flow</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {formatMoney(metrics.cashInPaisa - metrics.cashOutPaisa, currency, lang)}
              </span>
            </div>
          </div>

          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-6 mb-2">
            {tr('branchPerformance', lang)}
          </h3>
          <div className="h-32 mt-auto">
            {metrics.branchPerf.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.branchPerf}>
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis hide />
                  <Tooltip />
                  <Bar dataKey="sales" fill="#0F1E36" radius={[4, 4, 0, 0]} name="Sales" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-xs text-slate-400 pt-8 text-center">No branches configured.</div>
            )}
          </div>
        </div>
      </div>

      {/* Operational Lists Row */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* Near-Empty & Low Rolls Alert */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              {tr('nearEmptyRolls', lang)}
            </h2>
            <button onClick={() => setSection('rolls')} className="text-xs text-[#1D4ED8] hover:underline">
              View all
            </button>
          </div>
          {metrics.lowRolls.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">All fabric rolls have healthy remaining length.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.lowRolls.slice(0, 6).map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0 pr-2">
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">{r.rollCode}</div>
                    <div className="text-slate-500 truncate">{r.productName} · {r.color || 'Standard'}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums font-medium text-amber-700 dark:text-amber-400">
                      {formatLength(r.remainingLengthScaled, 'meter', lang)}
                    </div>
                    <div className="text-[11px] text-slate-500 capitalize">{tr(r.status, lang)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Best-Selling Fabrics */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            {tr('bestSelling', lang)}
          </h2>
          {metrics.bestSellers.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Sales data will populate top fabrics here.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.bestSellers.map((f) => (
                <div key={f.name} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0 pr-2">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{f.name}</div>
                    <div className="text-slate-500 font-mono tabular-nums">
                      {formatLength(f.metersScaled, 'meter', lang)} sold
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatMoney(f.revenuePaisa, currency, lang)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Transactions & Top Customers */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            {tr('recentTransactions', lang)}
          </h2>
          {metrics.recentSales.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No invoices recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.recentSales.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0 pr-2">
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">{s.invoiceNo}</div>
                    <div className="text-slate-500 truncate">{s.customerName || 'Walk-in'} · {s.dateKey}</div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {formatMoney(s.totalPaisa, currency, lang)}
                    </div>
                    <div className="text-[11px] text-slate-500 capitalize">{s.paymentMethod}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
