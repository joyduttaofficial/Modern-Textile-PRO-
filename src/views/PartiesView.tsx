import React, { useMemo, useState } from 'react';
import { Banknote, Plus, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { recordPartyPayment, saveCustomer, saveSupplier } from '../lib/db.ts';
import {
  ALL_COUNTRY_CODES,
  ALL_CURRENCY_CODES,
  COUNTRY_CONFIGS,
  type CountryCode,
  type PaymentMethodId,
} from '../lib/countries.ts';
import { getPaymentMethodLabel } from '../lib/paymentAdapters.ts';
import { tr } from '../lib/i18n.ts';
import { formatMoney, toPaisa, type CurrencyCode } from '../lib/math.ts';
import type { Customer, Supplier } from '../lib/types.ts';

export const PartiesView: React.FC = () => {
  const { activeTenant, countryConfig, data, lang, refreshWorkspace, notify } = useApp();
  const currency = activeTenant?.currency || 'BDT';
  const availableMethods: PaymentMethodId[] =
    activeTenant?.enabledPaymentMethods?.length
      ? activeTenant.enabledPaymentMethods
      : countryConfig.paymentMethods;

  const [tab, setTab] = useState<'customers' | 'suppliers'>('customers');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [payTarget, setPayTarget] = useState<{ type: 'customer' | 'supplier'; id: string; name: string; duePaisa: number } | null>(null);
  const [ledgerTarget, setLedgerTarget] = useState<{ type: 'customer' | 'supplier'; id: string; name: string } | null>(null);

  const [cForm, setCForm] = useState({
    name: '',
    phone: countryConfig.dialCode,
    email: '',
    address: '',
    countryCode: countryConfig.code as CountryCode,
    taxId: '',
    type: 'retail' as 'retail' | 'wholesale',
    creditLimit: '20000',
    opening: '0',
    notes: '',
  });
  const [sForm, setSForm] = useState({
    name: '',
    company: '',
    phone: countryConfig.dialCode,
    email: '',
    address: '',
    countryCode: countryConfig.code as CountryCode,
    currency: currency as CurrencyCode,
    taxId: '',
    paymentTerms: 'Net 15',
    opening: '0',
  });
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethodId>(availableMethods[0] || 'cash');
  const [payNotes, setPayNotes] = useState('');

  const openAddModal = () => {
    setCForm((prev) => ({ ...prev, phone: countryConfig.dialCode, countryCode: countryConfig.code }));
    setSForm((prev) => ({ ...prev, phone: countryConfig.dialCode, countryCode: countryConfig.code, currency }));
    setShowAdd(true);
  };

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.customers.filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));
  }, [data.customers, search]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.suppliers.filter((s) => !q || s.name.toLowerCase().includes(q) || s.phone.includes(q) || (s.company || '').toLowerCase().includes(q));
  }, [data.suppliers, search]);

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    const openPaisa = toPaisa(cForm.opening);
    try {
      await saveCustomer(activeTenant.id, {
        name: cForm.name.trim(),
        phone: cForm.phone.trim(),
        email: cForm.email.trim(),
        address: cForm.address.trim(),
        countryCode: cForm.countryCode,
        taxId: cForm.taxId.trim() || undefined,
        type: cForm.type,
        creditLimitPaisa: toPaisa(cForm.creditLimit),
        openingBalancePaisa: openPaisa,
        totalPurchasePaisa: 0,
        totalPaidPaisa: 0,
        dueBalancePaisa: openPaisa,
        notes: cForm.notes.trim(),
      });
      setShowAdd(false);
      await refreshWorkspace();
      notify('Customer added.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed saving customer.', 'error');
    }
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    const openPaisa = toPaisa(sForm.opening);
    try {
      await saveSupplier(activeTenant.id, {
        name: sForm.name.trim(),
        company: sForm.company.trim(),
        phone: sForm.phone.trim(),
        email: sForm.email.trim(),
        address: sForm.address.trim(),
        countryCode: sForm.countryCode,
        currency: sForm.currency,
        taxId: sForm.taxId.trim(),
        paymentTerms: sForm.paymentTerms.trim(),
        openingBalancePaisa: openPaisa,
        totalPurchasePaisa: 0,
        totalPaidPaisa: 0,
        dueBalancePaisa: openPaisa,
      });
      setShowAdd(false);
      await refreshWorkspace();
      notify('Supplier added.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed saving supplier.', 'error');
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !payTarget) return;
    const amountPaisa = toPaisa(payAmount);
    if (amountPaisa <= 0) {
      notify('Enter an amount greater than 0.', 'error');
      return;
    }
    try {
      await recordPartyPayment({
        tenantId: activeTenant.id,
        partyType: payTarget.type,
        partyId: payTarget.id,
        partyName: payTarget.name,
        amountPaisa,
        method: payMethod,
        currency,
        branchId: data.branches[0]?.id,
        notes: payNotes,
      });
      setPayTarget(null);
      setPayAmount('');
      setPayNotes('');
      await refreshWorkspace();
      notify('Payment recorded and ledger updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed recording payment.', 'error');
    }
  };

  const totalDue = tab === 'customers'
    ? data.customers.reduce((s, c) => s + Math.max(0, c.dueBalancePaisa), 0)
    : data.suppliers.reduce((s, x) => s + Math.max(0, x.dueBalancePaisa), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button onClick={() => setTab('customers')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${tab === 'customers' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}>
            {tr('customers', lang)} ({data.customers.length})
          </button>
          <button onClick={() => setTab('suppliers')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${tab === 'suppliers' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}>
            {tr('suppliers', lang)} ({data.suppliers.length})
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            Total {tab === 'customers' ? 'Receivable' : 'Payable'}: <strong className="text-red-600 dark:text-red-400">{formatMoney(totalDue, currency, lang)}</strong>
          </span>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or phone..." className="ps-8 pe-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
          </div>
          <button onClick={openAddModal} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium">
            <Plus className="w-3.5 h-3.5" />
            Add {tab === 'customers' ? 'Customer' : 'Supplier'}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="px-4 py-3 text-start font-medium">Name & Contact</th>
              <th className="px-4 py-3 text-start font-medium">{tab === 'customers' ? 'Type / Country' : 'Terms / Currency'}</th>
              <th className="px-4 py-3 text-end font-medium">Total Volume</th>
              <th className="px-4 py-3 text-end font-medium">Total Paid</th>
              <th className="px-4 py-3 text-end font-medium">Balance Due</th>
              <th className="px-4 py-3 text-end font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {tab === 'customers'
              ? filteredCustomers.map((c: Customer) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-white">{c.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {c.phone}{c.taxId ? ` · ${c.taxId}` : ''}{c.address ? ` · ${c.address}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-600 dark:text-slate-400">
                      {c.type}{c.countryCode ? ` · ${c.countryCode}` : ''}
                    </td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums">{formatMoney(c.totalPurchasePaisa, currency, lang)}</td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{formatMoney(c.totalPaidPaisa, currency, lang)}</td>
                    <td className={`px-4 py-3 text-end font-mono tabular-nums font-semibold ${c.dueBalancePaisa > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
                      {formatMoney(c.dueBalancePaisa, currency, lang)}
                    </td>
                    <td className="px-4 py-3 text-end whitespace-nowrap space-x-1.5">
                      <button onClick={() => setLedgerTarget({ type: 'customer', id: c.id, name: c.name })} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">Ledger</button>
                      <button onClick={() => { setPayTarget({ type: 'customer', id: c.id, name: c.name, duePaisa: c.dueBalancePaisa }); setPayAmount(c.dueBalancePaisa > 0 ? String(c.dueBalancePaisa / 100) : ''); }} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F1E36] dark:bg-[#1D4ED8] text-white">
                        <Banknote className="w-3 h-3" /> Collect
                      </button>
                    </td>
                  </tr>
                ))
              : filteredSuppliers.map((s: Supplier) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-white">{s.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {s.company ? `${s.company} · ` : ''}{s.phone}{s.taxId ? ` · ${s.taxId}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                      {s.paymentTerms || 'Standard'}{s.currency ? ` · ${s.currency}` : ''}
                    </td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums">{formatMoney(s.totalPurchasePaisa, currency, lang)}</td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{formatMoney(s.totalPaidPaisa, currency, lang)}</td>
                    <td className={`px-4 py-3 text-end font-mono tabular-nums font-semibold ${s.dueBalancePaisa > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
                      {formatMoney(s.dueBalancePaisa, currency, lang)}
                    </td>
                    <td className="px-4 py-3 text-end whitespace-nowrap space-x-1.5">
                      <button onClick={() => setLedgerTarget({ type: 'supplier', id: s.id, name: s.name })} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">Ledger</button>
                      <button onClick={() => { setPayTarget({ type: 'supplier', id: s.id, name: s.name, duePaisa: s.dueBalancePaisa }); setPayAmount(s.dueBalancePaisa > 0 ? String(s.dueBalancePaisa / 100) : ''); }} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F1E36] dark:bg-[#1D4ED8] text-white">
                        <Banknote className="w-3 h-3" /> Pay
                      </button>
                    </td>
                  </tr>
                ))}
            {((tab === 'customers' && filteredCustomers.length === 0) || (tab === 'suppliers' && filteredSuppliers.length === 0)) && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No {tab} found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold">Add {tab === 'customers' ? 'Customer' : 'Supplier'}</h3>
              <button onClick={() => setShowAdd(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {tab === 'customers' ? (
              <form onSubmit={handleSaveCustomer} className="space-y-3 text-sm">
                <input required placeholder="Customer Name *" value={cForm.name} onChange={(e) => setCForm({ ...cForm, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input required placeholder={`Phone (${countryConfig.dialCode}...)`} value={cForm.phone} onChange={(e) => setCForm({ ...cForm, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={cForm.type} onChange={(e) => setCForm({ ...cForm, type: e.target.value as 'retail' | 'wholesale' })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="retail">Retail</option>
                    <option value="wholesale">Wholesale</option>
                  </select>
                  <select value={cForm.countryCode} onChange={(e) => setCForm({ ...cForm, countryCode: e.target.value as CountryCode })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {ALL_COUNTRY_CODES.map((c) => <option key={c} value={c}>{COUNTRY_CONFIGS[c].name}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" min="0" placeholder="Credit Limit" value={cForm.creditLimit} onChange={(e) => setCForm({ ...cForm, creditLimit: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <input placeholder={`${countryConfig.tax.taxIdLabel} (opt)`} value={cForm.taxId} onChange={(e) => setCForm({ ...cForm, taxId: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
                <input placeholder="Address" value={cForm.address} onChange={(e) => setCForm({ ...cForm, address: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" min="0" placeholder="Opening Due Balance" value={cForm.opening} onChange={(e) => setCForm({ ...cForm, opening: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="submit" className="w-full py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium">Save Customer</button>
              </form>
            ) : (
              <form onSubmit={handleSaveSupplier} className="space-y-3 text-sm">
                <input required placeholder="Supplier Name *" value={sForm.name} onChange={(e) => setSForm({ ...sForm, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input placeholder="Company Name" value={sForm.company} onChange={(e) => setSForm({ ...sForm, company: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input required placeholder={`Phone (${countryConfig.dialCode}...)`} value={sForm.phone} onChange={(e) => setSForm({ ...sForm, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={sForm.countryCode} onChange={(e) => setSForm({ ...sForm, countryCode: e.target.value as CountryCode })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {ALL_COUNTRY_CODES.map((c) => <option key={c} value={c}>{COUNTRY_CONFIGS[c].name}</option>)}
                  </select>
                  <select value={sForm.currency} onChange={(e) => setSForm({ ...sForm, currency: e.target.value as CurrencyCode })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                    {ALL_CURRENCY_CODES.map((code) => <option key={code} value={code}>{code}</option>)}
                  </select>
                </div>
                <input placeholder={`${countryConfig.tax.taxIdLabel} / Supplier Tax ID`} value={sForm.taxId} onChange={(e) => setSForm({ ...sForm, taxId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input placeholder="Payment Terms (e.g. Net 15)" value={sForm.paymentTerms} onChange={(e) => setSForm({ ...sForm, paymentTerms: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input placeholder="Address" value={sForm.address} onChange={(e) => setSForm({ ...sForm, address: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" min="0" placeholder="Opening Payable" value={sForm.opening} onChange={(e) => setSForm({ ...sForm, opening: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="submit" className="w-full py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium">Save Supplier</button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">{payTarget.type === 'customer' ? 'Collect Payment' : 'Pay Supplier'}</h3>
              <button onClick={() => setPayTarget(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="text-xs text-slate-500 mb-3">
              {payTarget.name} · Current Due: <strong className="font-mono">{formatMoney(payTarget.duePaisa, currency, lang)}</strong>
            </div>
            <form onSubmit={handlePay} className="space-y-3 text-sm">
              <input type="number" step="0.01" min="0.01" required placeholder="Amount" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethodId)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {availableMethods.map((m) => (
                  <option key={m} value={m}>{getPaymentMethodLabel(m)}</option>
                ))}
              </select>
              <input placeholder="Reference / Notes" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="submit" className="w-full py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium">Confirm Payment</button>
            </form>
          </div>
        </div>
      )}

      {/* Ledger Modal */}
      {ledgerTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Statement · {ledgerTarget.name}</h3>
              <button onClick={() => setLedgerTarget(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.payments.filter((p) => p.partyId === ledgerTarget.id).map((p) => (
                <div key={p.id} className="py-2.5 flex justify-between">
                  <div>
                    <div className="font-medium">{getPaymentMethodLabel(p.method)} payment</div>
                    <div className="text-slate-500">{p.dateKey} · {p.notes}</div>
                  </div>
                  <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatMoney(p.amountPaisa, p.currency || currency, lang)}
                  </div>
                </div>
              ))}
              {ledgerTarget.type === 'customer' && data.sales.filter((s) => s.customerId === ledgerTarget.id).map((s) => (
                <div key={s.id} className="py-2.5 flex justify-between">
                  <div>
                    <div className="font-mono font-medium">{s.invoiceNo}</div>
                    <div className="text-slate-500">{s.dateKey} · {s.items.length} cut(s)</div>
                  </div>
                  <div className="text-end font-mono tabular-nums">
                    <div>{formatMoney(s.totalPaisa, s.currency || currency, lang)}</div>
                    <div className="text-[11px] text-red-500">Due {formatMoney(s.duePaisa, s.currency || currency, lang)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
