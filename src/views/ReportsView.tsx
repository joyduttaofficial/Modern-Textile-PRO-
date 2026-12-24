import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { exportRowsToCsv, exportRowsToExcel } from '../lib/export.ts';
import { computeLineTotalPaisa, METER_SCALE } from '../lib/math.ts';

type ReportId =
  | 'daily_sales' | 'monthly_sales' | 'annual_sales' | 'product_sales' | 'fabric_sales'
  | 'color_sales' | 'roll_stock' | 'remaining_length' | 'purchases' | 'supplier_due'
  | 'customer_due' | 'pnl' | 'expenses' | 'valuation' | 'dead_stock'
  | 'employee_perf' | 'branch_perf' | 'returns' | 'collections' | 'best_sellers' | 'tax_summary';

const REPORTS: { id: ReportId; label: string }[] = [
  { id: 'daily_sales', label: '1. Daily Sales Report' },
  { id: 'monthly_sales', label: '2. Monthly Sales Report' },
  { id: 'annual_sales', label: '3. Annual Sales Report' },
  { id: 'product_sales', label: '4. Product-wise Sales' },
  { id: 'fabric_sales', label: '5. Fabric-wise Sales' },
  { id: 'color_sales', label: '6. Color-wise Sales' },
  { id: 'roll_stock', label: '7. Roll-wise Stock Report' },
  { id: 'remaining_length', label: '8. Remaining Length Report' },
  { id: 'purchases', label: '9. Purchase Report (Multi-Currency)' },
  { id: 'supplier_due', label: '10. Supplier Due Report' },
  { id: 'customer_due', label: '11. Customer Due Report' },
  { id: 'pnl', label: '12. Profit & Loss Report' },
  { id: 'expenses', label: '13. Expense Report' },
  { id: 'valuation', label: '14. Inventory Valuation' },
  { id: 'dead_stock', label: '15. Dead Stock Report' },
  { id: 'employee_perf', label: '16. Employee Performance' },
  { id: 'branch_perf', label: '17. Branch Performance' },
  { id: 'returns', label: '18. Return & Refund Report' },
  { id: 'collections', label: '19. Payment Collection Report' },
  { id: 'best_sellers', label: '20. Best-Selling Products' },
  { id: 'tax_summary', label: '21. Tax Summary Report (VAT / GST / Sales Tax)' },
];

export const ReportsView: React.FC = () => {
  const { activeTenant, data, branchFilter } = useApp();
  const [selected, setSelected] = useState<ReportId>('roll_stock');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const rows: Record<string, string | number>[] = useMemo(() => {
    const inDate = (d: string) => (!startDate || d >= startDate) && (!endDate || d <= endDate);
    const inBranch = (b?: string) => branchFilter === 'all' || !b || b === branchFilter;
    const sales = data.sales.filter((s) => inDate(s.dateKey) && inBranch(s.branchId));
    const rolls = data.rolls.filter((r) => inBranch(r.branchId));

    const num = (paisa: number) => Number((paisa / 100).toFixed(2));
    const mtr = (scaled: number) => Number((scaled / METER_SCALE).toFixed(2));

    switch (selected) {
      case 'daily_sales':
        return sales.map((s) => ({
          Date: s.dateKey, Invoice: s.invoiceNo, Customer: s.customerName || 'Walk-in',
          Type: s.saleType, Total: num(s.totalPaisa), Paid: num(s.paidPaisa), Due: num(s.duePaisa),
        }));
      case 'monthly_sales':
      case 'annual_sales': {
        const len = selected === 'monthly_sales' ? 7 : 4;
        const map = new Map<string, { invoices: number; total: number; paid: number; due: number }>();
        for (const s of sales) {
          const k = s.dateKey.slice(0, len);
          const cur = map.get(k) || { invoices: 0, total: 0, paid: 0, due: 0 };
          cur.invoices += 1; cur.total += s.totalPaisa; cur.paid += s.paidPaisa; cur.due += s.duePaisa;
          map.set(k, cur);
        }
        return Array.from(map.entries()).map(([Period, v]) => ({
          Period, Invoices: v.invoices, Total: num(v.total), Paid: num(v.paid), Due: num(v.due),
        }));
      }
      case 'product_sales':
      case 'best_sellers': {
        const map = new Map<string, { meters: number; revenue: number }>();
        for (const s of sales) {
          for (const it of s.items) {
            const c = map.get(it.productName) || { meters: 0, revenue: 0 };
            c.meters += it.lengthScaled; c.revenue += it.lineTotalPaisa;
            map.set(it.productName, c);
          }
        }
        return Array.from(map.entries())
          .sort((a, b) => b[1].revenue - a[1].revenue)
          .map(([Product, v]) => ({ Product, MetersSold: mtr(v.meters), Revenue: num(v.revenue) }));
      }
      case 'fabric_sales': {
        const map = new Map<string, { meters: number; revenue: number }>();
        for (const s of sales) {
          for (const it of s.items) {
            const ft = data.products.find((p) => p.id === it.productId)?.fabricType || 'Other';
            const c = map.get(ft) || { meters: 0, revenue: 0 };
            c.meters += it.lengthScaled; c.revenue += it.lineTotalPaisa;
            map.set(ft, c);
          }
        }
        return Array.from(map.entries()).map(([FabricType, v]) => ({ FabricType, MetersSold: mtr(v.meters), Revenue: num(v.revenue) }));
      }
      case 'color_sales': {
        const map = new Map<string, { meters: number; revenue: number }>();
        for (const s of sales) {
          for (const it of s.items) {
            const col = it.color || 'Standard';
            const c = map.get(col) || { meters: 0, revenue: 0 };
            c.meters += it.lengthScaled; c.revenue += it.lineTotalPaisa;
            map.set(col, c);
          }
        }
        return Array.from(map.entries()).map(([Color, v]) => ({ Color, MetersSold: mtr(v.meters), Revenue: num(v.revenue) }));
      }
      case 'roll_stock':
      case 'remaining_length':
        return rolls.map((r) => ({
          RollID: r.rollCode, Fabric: r.productName, Color: r.color || 'Standard',
          Initial_m: mtr(r.initialLengthScaled), Remaining_m: mtr(r.remainingLengthScaled),
          Remaining_yd: Number((r.remainingLengthScaled / 9144).toFixed(2)),
          Status: r.status,
        }));
      case 'purchases':
        return data.purchases.filter((p) => inDate(p.dateKey) && inBranch(p.branchId)).map((p) => ({
          Date: p.dateKey,
          PO: p.poNumber,
          Supplier: p.supplierName || '',
          Status: p.status,
          OrigCurr: p.purchaseCurrency || activeTenant?.currency || 'BDT',
          OrigTotal: p.originalTotalPaisa !== undefined ? num(p.originalTotalPaisa) : num(p.totalPaisa),
          FXRate: p.exchangeRate ?? 1,
          ReportingTotal: num(p.totalPaisa),
          Paid: num(p.paidPaisa),
          Due: num(p.duePaisa),
        }));
      case 'supplier_due':
        return data.suppliers.map((s) => ({
          Supplier: s.name, Phone: s.phone, TotalPurchase: num(s.totalPurchasePaisa),
          Paid: num(s.totalPaidPaisa), Due: num(s.dueBalancePaisa),
        }));
      case 'customer_due':
        return data.customers.map((c) => ({
          Customer: c.name, Type: c.type, Phone: c.phone, TotalPurchase: num(c.totalPurchasePaisa),
          Paid: num(c.totalPaidPaisa), Due: num(c.dueBalancePaisa),
        }));
      case 'pnl': {
        const rev = sales.reduce((s, x) => s + x.totalPaisa, 0);
        const cogs = sales.reduce((s, x) => s + (x.costTotalPaisa || 0), 0);
        const exp = data.expenses.filter((e) => e.type === 'expense' && inDate(e.dateKey)).reduce((s, x) => s + x.amountPaisa, 0);
        const inc = data.expenses.filter((e) => e.type === 'income' && inDate(e.dateKey)).reduce((s, x) => s + x.amountPaisa, 0);
        return [
          { LineItem: 'Sales Revenue', Amount: num(rev) },
          { LineItem: 'Cost of Goods Sold', Amount: -num(cogs) },
          { LineItem: 'Gross Margin', Amount: num(rev - cogs) },
          { LineItem: 'Other Income', Amount: num(inc) },
          { LineItem: 'Operating Expenses', Amount: -num(exp) },
          { LineItem: 'Net Profit', Amount: num(rev - cogs + inc - exp) },
        ];
      }
      case 'expenses':
        return data.expenses.filter((e) => inDate(e.dateKey) && inBranch(e.branchId)).map((e) => ({
          Date: e.dateKey, Type: e.type, Category: e.category, Title: e.title, Method: e.method, Amount: num(e.amountPaisa),
        }));
      case 'valuation':
        return rolls.map((r) => ({
          RollID: r.rollCode, Fabric: r.productName, Remaining_m: mtr(r.remainingLengthScaled),
          CostPerM: num(r.costPerMPaisa), StockValue: num(computeLineTotalPaisa(r.remainingLengthScaled, r.costPerMPaisa)),
        }));
      case 'dead_stock': {
        const soldRollIds = new Set(data.sales.flatMap((s) => s.items.map((i) => i.rollId)));
        return rolls
          .filter((r) => r.remainingLengthScaled > 0 && !soldRollIds.has(r.id))
          .map((r) => ({
            RollID: r.rollCode, Fabric: r.productName, Color: r.color || '', Remaining_m: mtr(r.remainingLengthScaled),
            Value: num(computeLineTotalPaisa(r.remainingLengthScaled, r.costPerMPaisa)),
          }));
      }
      case 'employee_perf': {
        const map = new Map<string, { invoices: number; revenue: number }>();
        for (const s of sales) {
          const k = s.actorName || 'Staff';
          const c = map.get(k) || { invoices: 0, revenue: 0 };
          c.invoices += 1; c.revenue += s.totalPaisa;
          map.set(k, c);
        }
        return Array.from(map.entries()).map(([Employee, v]) => ({ Employee, Invoices: v.invoices, Revenue: num(v.revenue) }));
      }
      case 'branch_perf':
        return data.branches.map((b) => {
          const bs = sales.filter((s) => s.branchId === b.id);
          return {
            Branch: b.name, Invoices: bs.length,
            Sales: num(bs.reduce((a, x) => a + x.totalPaisa, 0)),
          };
        });
      case 'returns':
        return data.returns.filter((r) => inDate(r.dateKey)).map((r) => ({
          Date: r.dateKey, Type: r.returnType, Ref: r.referenceNo, Roll: r.rollCode || '—',
          Length_m: mtr(r.lengthScaled), Condition: r.condition, Refund: num(r.refundPaisa),
        }));
      case 'collections':
        return data.payments.filter((p) => inDate(p.dateKey) && p.direction === 'in').map((p) => ({
          Date: p.dateKey, Party: p.partyName || 'Walk-in', Method: p.method, Amount: num(p.amountPaisa), Notes: p.notes || '',
        }));
      case 'tax_summary': {
        const compTotals = new Map<string, { label: string; invoices: number; taxPaisa: number }>();
        for (const s of sales) {
          if (s.taxComponents && s.taxComponents.length > 0) {
            for (const c of s.taxComponents) {
              const key = `${c.label} (${c.ratePercent}%)`;
              const cur = compTotals.get(key) || { label: key, invoices: 0, taxPaisa: 0 };
              cur.invoices += 1;
              cur.taxPaisa += c.amountPaisa;
              compTotals.set(key, cur);
            }
          } else if ((s.vatPaisa || 0) > 0) {
            const key = 'Tax / VAT';
            const cur = compTotals.get(key) || { label: key, invoices: 0, taxPaisa: 0 };
            cur.invoices += 1;
            cur.taxPaisa += s.vatPaisa || 0;
            compTotals.set(key, cur);
          }
        }
        return Array.from(compTotals.values()).map((t) => ({
          TaxComponent: t.label,
          Invoices: t.invoices,
          Currency: activeTenant?.currency || 'BDT',
          TaxCollected: num(t.taxPaisa),
        }));
      }
      default:
        return [];
    }
  }, [selected, data, startDate, endDate, branchFilter, activeTenant?.currency]);

  const headers = rows.length ? Object.keys(rows[0]) : [];
  const reportTitle = REPORTS.find((r) => r.id === selected)?.label || 'Report';

  return (
    <div className="space-y-4">
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-end gap-3 text-xs">
        <div className="flex-1 min-w-[220px]">
          <label className="block text-[11px] text-slate-500 mb-1">Select Report (21 Live Reports)</label>
          <select value={selected} onChange={(e) => setSelected(e.target.value as ReportId)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium">
            {REPORTS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">From Date</label>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">To Date</label>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportRowsToCsv(`fabricos-${selected}.csv`, rows)}
            disabled={!rows.length}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            onClick={() => exportRowsToExcel(`fabricos-${selected}.xlsx`, reportTitle.slice(0, 28), rows)}
            disabled={!rows.length}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D4ED8] text-white font-medium"
          >
            <Printer className="w-3.5 h-3.5" /> PDF / Print
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">{reportTitle}</h2>
            <p className="text-[11px] text-slate-500">
              {activeTenant?.name} · Reporting Currency: {activeTenant?.currency || 'BDT'} · {rows.length} row(s)
              {selected === 'tax_summary' ? ' · Management summary only — verify filings with a local tax advisor.' : ''}
              {selected === 'purchases' ? ' · Multi-currency POs preserve original FX rate and order date.' : ''}
            </p>
          </div>
        </div>
        {rows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No matching database records for this report and date range.
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                {headers.map((h) => (
                  <th key={h} className="px-4 py-2.5 text-left font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((row, idx) => (
                <tr key={idx}>
                  {headers.map((h) => (
                    <td key={h} className={`px-4 py-2.5 whitespace-nowrap ${typeof row[h] === 'number' ? 'font-mono tabular-nums' : ''}`}>
                      {String(row[h])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
