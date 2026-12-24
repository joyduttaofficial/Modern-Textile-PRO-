import React, { useEffect, useState } from 'react';
import { Check, Shield, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  adminUpdateTenantStatus,
  approveSubscriptionPayment,
  createCoupon,
  loadPlatformAdminData,
  savePlan,
  updateSupportTicketAdmin,
} from '../lib/db.ts';
import {
  DEFAULT_PLANS,
  type AuditLog,
  type Coupon,
  type SubscriptionPayment,
  type SubscriptionPlan,
  type SupportTicket,
  type Tenant,
} from '../lib/types.ts';

export const SuperAdminView: React.FC = () => {
  const { isSuperAdmin, notify } = useApp();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(DEFAULT_PLANS);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'tenants' | 'payments' | 'plans' | 'coupons' | 'tickets' | 'logs'>('tenants');

  const [cpnCode, setCpnCode] = useState('');
  const [cpnPct, setCpnPct] = useState('20');
  const [cpnExp, setCpnExp] = useState('2027-06-30');

  const load = async () => {
    setLoading(true);
    try {
      const res = await loadPlatformAdminData();
      setTenants(res.tenants);
      setPlans(res.plans.length ? res.plans : DEFAULT_PLANS);
      setCoupons(res.coupons);
      setPayments(res.payments);
      setTickets(res.tickets);
      setLogs(res.logs);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed loading platform stats.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) load();
  }, [isSuperAdmin]);

  if (!isSuperAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
        Platform Super Admin access requires a verified administrator account.
      </div>
    );
  }

  const activeSubs = tenants.filter((t) => t.subscriptionStatus === 'active').length;
  const trialSubs = tenants.filter((t) => t.subscriptionStatus === 'trial').length;
  const expiredSubs = tenants.filter((t) => t.subscriptionStatus === 'expired' || t.subscriptionStatus === 'suspended').length;
  const mrr = tenants
    .filter((t) => t.subscriptionStatus === 'active')
    .reduce((sum, t) => sum + (plans.find((p) => p.id === t.planId)?.priceBdt || 0), 0);
  const collected = payments.filter((p) => p.status === 'approved').reduce((s, p) => s + p.amountBdt, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
        <Shield className="w-4 h-4 text-[#1D4ED8]" />
        FabricOS Platform Super Admin (Private Tenant Customer/Sales Data Isolated)
      </div>

      {/* Platform KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Businesses', val: tenants.length },
          { label: 'Active Subs', val: activeSubs },
          { label: 'Trial Accounts', val: trialSubs },
          { label: 'Expired / Held', val: expiredSubs },
          { label: 'MRR (BDT)', val: `৳${mrr.toLocaleString('en-IN')}` },
          { label: 'Collected', val: `৳${collected.toLocaleString('en-IN')}` },
        ].map((k) => (
          <div key={k.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-500">{k.label}</div>
            <div className="text-lg font-bold font-mono tabular-nums mt-0.5">{k.val}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit text-xs">
        {(['tenants', 'payments', 'plans', 'coupons', 'tickets', 'logs'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-3 py-1.5 rounded-md font-medium capitalize ${tab === t ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}>
            {t}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-xs text-slate-500 p-8 text-center">Loading platform records...</div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          {tab === 'tenants' && (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">Business</th>
                  <th className="px-4 py-2.5 text-left font-medium">Owner</th>
                  <th className="px-4 py-2.5 text-left font-medium">Plan</th>
                  <th className="px-4 py-2.5 text-left font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tenants.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-medium">{t.name}<div className="text-[11px] text-slate-500">{t.businessType}</div></td>
                    <td className="px-4 py-3 font-mono text-slate-500">{t.ownerEmail || t.ownerUid}</td>
                    <td className="px-4 py-3 capitalize">{t.planId}</td>
                    <td className="px-4 py-3 capitalize font-medium">{t.subscriptionStatus}</td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      <button
                        onClick={async () => {
                          await adminUpdateTenantStatus(t.id, { subscriptionStatus: 'active', isActive: true });
                          await load(); notify(`Activated ${t.name}`, 'success');
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white"
                      >
                        Activate
                      </button>
                      <button
                        onClick={async () => {
                          await adminUpdateTenantStatus(t.id, { subscriptionStatus: 'suspended', isActive: false });
                          await load(); notify(`Suspended ${t.name}`, 'info');
                        }}
                        className="px-2.5 py-1 rounded border border-red-300 text-red-600"
                      >
                        Suspend
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'payments' && (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">Business</th>
                  <th className="px-4 py-2.5 text-left font-medium">Plan & Method</th>
                  <th className="px-4 py-2.5 text-left font-medium">Reference</th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-4 py-2.5 text-left font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium">{p.tenantName}</td>
                    <td className="px-4 py-3 capitalize">{p.planId} · {p.method}</td>
                    <td className="px-4 py-3 font-mono">{p.referenceNo || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">৳{p.amountBdt}</td>
                    <td className="px-4 py-3 capitalize">{p.status}</td>
                    <td className="px-4 py-3 text-right">
                      {p.status === 'pending' && (
                        <div className="inline-flex gap-1">
                          <button onClick={async () => { await approveSubscriptionPayment(p, 'approved'); await load(); notify('Payment approved!', 'success'); }} className="p-1.5 rounded bg-emerald-600 text-white"><Check className="w-3.5 h-3.5" /></button>
                          <button onClick={async () => { await approveSubscriptionPayment(p, 'rejected'); await load(); notify('Payment rejected.', 'info'); }} className="p-1.5 rounded bg-red-600 text-white"><X className="w-3.5 h-3.5" /></button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {payments.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-slate-500">No subscription payment proofs submitted.</td></tr>}
              </tbody>
            </table>
          )}

          {tab === 'plans' && (
            <div className="p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {plans.map((p) => (
                <div key={p.id} className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
                  <div className="font-semibold text-sm">{p.name}</div>
                  <input
                    type="number"
                    defaultValue={p.priceBdt}
                    onBlur={async (e) => {
                      const val = Number(e.target.value) || 0;
                      if (val !== p.priceBdt) {
                        await savePlan({ ...p, priceBdt: val });
                        await load();
                        notify(`Saved ${p.name} price: ৳${val}`, 'success');
                      }
                    }}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                  <div className="text-[11px] text-slate-500">Click outside field to save editable BDT price.</div>
                </div>
              ))}
            </div>
          )}

          {tab === 'coupons' && (
            <div className="p-4 space-y-4 text-xs">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await createCoupon(cpnCode, Number(cpnPct) || 0, cpnExp);
                  setCpnCode('');
                  await load();
                  notify('Coupon created.', 'success');
                }}
                className="flex flex-wrap gap-2"
              >
                <input required placeholder="CODE (e.g. LAUNCH20)" value={cpnCode} onChange={(e) => setCpnCode(e.target.value)} className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase" />
                <input type="number" min="1" max="100" value={cpnPct} onChange={(e) => setCpnPct(e.target.value)} className="w-24 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="date" value={cpnExp} onChange={(e) => setCpnExp(e.target.value)} className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="submit" className="px-3 py-1.5 rounded bg-[#1D4ED8] text-white font-medium">Create Coupon</button>
              </form>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {coupons.map((c) => (
                  <div key={c.id} className="py-2 flex justify-between font-mono">
                    <span className="font-semibold">{c.code}</span>
                    <span>{c.discountPercent}% off · Expires {c.expiresAt}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'tickets' && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {tickets.map((t) => (
                <div key={t.id} className="p-4 space-y-2">
                  <div className="flex justify-between font-semibold">
                    <span>{t.subject} · {t.tenantName}</span>
                    <span className="capitalize text-slate-500">{t.status}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">{t.message}</p>
                  <button
                    onClick={async () => {
                      await updateSupportTicketAdmin(t.id, 'resolved', 'Resolved by FabricOS platform team.');
                      await load();
                      notify('Ticket resolved.', 'success');
                    }}
                    className="px-2.5 py-1 rounded bg-[#0F1E36] text-white"
                  >
                    Mark Resolved
                  </button>
                </div>
              ))}
              {tickets.length === 0 && <div className="p-8 text-center text-slate-500">No support tickets.</div>}
            </div>
          )}

          {tab === 'logs' && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {logs.map((l) => (
                <div key={l.id} className="px-4 py-3 flex justify-between">
                  <div>
                    <span className="font-mono font-semibold">{l.action}</span> · {l.summary}
                  </div>
                  <span className="text-slate-400">{l.actorName}</span>
                </div>
              ))}
              {logs.length === 0 && <div className="p-8 text-center text-slate-500">No platform audit logs yet.</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
