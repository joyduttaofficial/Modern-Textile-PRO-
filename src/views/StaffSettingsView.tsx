import React, { useState } from 'react';
import { Bell, CheckCircle2, CreditCard, LifeBuoy, Settings2, Users } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  markNotificationRead,
  saveTenantMember,
  submitSubscriptionPayment,
  submitSupportTicket,
  updateTenantSettings,
} from '../lib/db.ts';
import type { CurrencyCode, UnitOfMeasure } from '../lib/math.ts';
import type { TenantRole } from '../lib/types.ts';

export const StaffSettingsView: React.FC = () => {
  const { activeTenant, data, plans, permissions, refreshWorkspace, refreshTenants, notify } = useApp();
  const [tab, setTab] = useState<'settings' | 'staff' | 'billing' | 'notifications' | 'audit'>('settings');

  // Business settings
  const [sName, setSName] = useState(activeTenant?.name || '');
  const [sPhone, setSPhone] = useState(activeTenant?.phone || '');
  const [sAddr, setSAddr] = useState(activeTenant?.address || '');
  const [sCurr, setSCurr] = useState<CurrencyCode>(activeTenant?.currency || 'BDT');
  const [sUnit, setSUnit] = useState<UnitOfMeasure>(activeTenant?.defaultUnit || 'meter');
  const [sRollStrat, setSRollStrat] = useState<'manual' | 'fifo'>(activeTenant?.defaultRollStrategy || 'manual');
  const [sVat, setSVat] = useState(String(activeTenant?.vatRatePercent ?? 0));
  const [sPrefix, setSPrefix] = useState(activeTenant?.invoicePrefix || 'INV');

  // Add staff form
  const [mUid, setMUid] = useState('');
  const [mName, setMName] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mRole, setMRole] = useState<TenantRole>('cashier');

  // Subscription manual payment & support
  const [payPlan, setPayPlan] = useState(activeTenant?.planId || 'professional');
  const [payMethod, setPayMethod] = useState<'bkash' | 'nagad' | 'bank'>('bkash');
  const [payRef, setPayRef] = useState('');
  const [coupon, setCoupon] = useState('');
  const [tktSub, setTktSub] = useState('');
  const [tktMsg, setTktMsg] = useState('');

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    await updateTenantSettings(activeTenant.id, {
      name: sName.trim(),
      phone: sPhone.trim(),
      address: sAddr.trim(),
      currency: sCurr,
      defaultUnit: sUnit,
      defaultRollStrategy: sRollStrat,
      vatRatePercent: Number(sVat) || 0,
      invoicePrefix: sPrefix.trim() || 'INV',
    });
    await refreshTenants(activeTenant.id);
    notify('Workspace settings saved.', 'success');
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !mUid.trim()) return;
    await saveTenantMember(
      activeTenant.id,
      mUid.trim().replace(/[^a-zA-Z0-9_-]/g, ''),
      { email: mEmail.trim(), name: mName.trim(), role: mRole, isActive: true, branchId: data.branches[0]?.id },
      false
    );
    setMUid(''); setMName(''); setMEmail('');
    await refreshWorkspace();
    notify('Employee RBAC profile saved.', 'success');
  };

  const handleSubmitPlanPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    const plan = plans.find((p) => p.id === payPlan);
    await submitSubscriptionPayment({
      tenantId: activeTenant.id,
      tenantName: activeTenant.name,
      planId: payPlan,
      amountBdt: plan?.priceBdt || 999,
      method: payMethod,
      referenceNo: payRef.trim(),
      couponCode: coupon.trim(),
    });
    setPayRef(''); setCoupon('');
    notify('Subscription payment submitted for manual admin verification.', 'success');
  };

  const handleTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !tktSub.trim()) return;
    await submitSupportTicket(activeTenant.id, activeTenant.name, tktSub.trim(), tktMsg.trim(), 'medium');
    setTktSub(''); setTktMsg('');
    notify('Support ticket submitted.', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
        {[
          { id: 'settings', label: 'Business Settings', icon: Settings2 },
          { id: 'staff', label: 'Employees & Roles', icon: Users },
          { id: 'billing', label: 'Plan & Support', icon: CreditCard },
          { id: 'notifications', label: `Alerts (${data.notifications.filter((n) => !n.isRead).length})`, icon: Bell },
          { id: 'audit', label: 'Audit Log', icon: CheckCircle2 },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                tab === item.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'settings' && (
        <div className="grid lg:grid-cols-3 gap-4">
          <form onSubmit={handleSaveSettings} className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-2 gap-3.5 text-xs">
            <div className="sm:col-span-2 text-sm font-semibold">Workspace & Invoice Preferences</div>
            <div><label className="block text-slate-500 mb-1">Business Name</label><input value={sName} onChange={(e) => setSName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="block text-slate-500 mb-1">Phone</label><input value={sPhone} onChange={(e) => setSPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div className="sm:col-span-2"><label className="block text-slate-500 mb-1">Address</label><input value={sAddr} onChange={(e) => setSAddr(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="block text-slate-500 mb-1">Currency</label><select value={sCurr} onChange={(e) => setSCurr(e.target.value as CurrencyCode)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="BDT">BDT (৳)</option><option value="INR">INR (₹)</option><option value="USD">USD ($)</option></select></div>
            <div><label className="block text-slate-500 mb-1">Default Unit</label><select value={sUnit} onChange={(e) => setSUnit(e.target.value as UnitOfMeasure)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="meter">Meter (m)</option><option value="yard">Yard / Gaj</option><option value="feet">Feet (ft)</option></select></div>
            <div><label className="block text-slate-500 mb-1">POS Roll Picking Default</label><select value={sRollStrat} onChange={(e) => setSRollStrat(e.target.value as 'manual' | 'fifo')} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="manual">Manual Roll Selection</option><option value="fifo">Automatic FIFO Roll Pick</option></select></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="block text-slate-500 mb-1">VAT %</label><input type="number" step="0.5" value={sVat} onChange={(e) => setSVat(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label className="block text-slate-500 mb-1">Invoice Prefix</label><input value={sPrefix} onChange={(e) => setSPrefix(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            </div>
            {permissions.canEditSettings && (
              <div className="sm:col-span-2 pt-2">
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white font-medium">Save Preferences</button>
              </div>
            )}
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold">Modular Gateway Integrations</h3>
            <p className="text-slate-500 leading-relaxed">
              Live API connectors remain inactive until merchant credentials are supplied and verified. Manual recording and WhatsApp share links work immediately.
            </p>
            {[
              { name: 'bKash Tokenized PGW', state: 'Manual tracking active · API not connected' },
              { name: 'Nagad Merchant PGW', state: 'Manual tracking active · API not connected' },
              { name: 'SMS & Email Reminders', state: 'In-app alerts active · Provider key required' },
              { name: 'WhatsApp Invoice Share', state: 'Active via formatted wa.me links' },
            ].map((g) => (
              <div key={g.name} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                <div className="font-medium text-slate-900 dark:text-white">{g.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{g.state}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'staff' && (
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">Employee</th>
                  <th className="px-4 py-2.5 text-left font-medium">Email</th>
                  <th className="px-4 py-2.5 text-left font-medium">RBAC Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.members.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-medium">{m.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{m.email}</td>
                    <td className="px-4 py-3 capitalize font-medium">{m.role.replace('_', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {permissions.canManageTeam && (
            <form onSubmit={handleAddMember} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold">Assign Team Role</h3>
              <input required placeholder="Employee User UID" value={mUid} onChange={(e) => setMUid(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input required placeholder="Full Name" value={mName} onChange={(e) => setMName(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input required type="email" placeholder="Google Email" value={mEmail} onChange={(e) => setMEmail(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={mRole} onChange={(e) => setMRole(e.target.value as TenantRole)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="branch_manager">Branch Manager</option>
                <option value="store_manager">Store Manager</option>
                <option value="cashier">Cashier</option>
                <option value="sales_employee">Sales Employee</option>
                <option value="inventory_manager">Inventory Manager</option>
                <option value="warehouse_manager">Warehouse Manager</option>
                <option value="accountant">Accountant</option>
              </select>
              <button type="submit" className="w-full py-2 rounded-lg bg-[#1D4ED8] text-white font-medium">Grant Access</button>
            </form>
          )}
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {plans.map((p) => (
              <div key={p.id} className={`bg-white dark:bg-slate-900 border rounded-xl p-4 ${activeTenant?.planId === p.id ? 'border-[#1D4ED8]' : 'border-slate-200 dark:border-slate-800'}`}>
                <div className="text-sm font-semibold">{p.name}</div>
                <div className="text-xl font-bold font-mono tabular-nums mt-1">
                  {p.priceBdt > 0 ? `৳${p.priceBdt}/mo` : 'Custom'}
                </div>
                <ul className="mt-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                  {p.features.map((f) => <li key={f}>· {f}</li>)}
                </ul>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <form onSubmit={handleSubmitPlanPayment} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold">Submit Subscription Payment (Manual Verification)</h3>
              <select value={payPlan} onChange={(e) => setPayPlan(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name} (৳{p.priceBdt}/mo)</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as typeof payMethod)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="bank">Bank Transfer</option>
                </select>
                <input placeholder="Coupon Code (optional)" value={coupon} onChange={(e) => setCoupon(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase" />
              </div>
              <input required placeholder="Transaction / Reference Number *" value={payRef} onChange={(e) => setPayRef(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="submit" className="w-full py-2 rounded-lg bg-[#1D4ED8] text-white font-medium">Submit Payment Proof</button>
            </form>

            <form onSubmit={handleTicket} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold inline-flex items-center gap-1.5"><LifeBuoy className="w-4 h-4" /> Contact Platform Support</h3>
              <input required placeholder="Subject" value={tktSub} onChange={(e) => setTktSub(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <textarea required rows={3} placeholder="Describe your issue or request..." value={tktMsg} onChange={(e) => setTktMsg(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="submit" className="w-full py-2 rounded-lg bg-[#0F1E36] dark:bg-[#1D4ED8] text-white font-medium">Open Support Ticket</button>
            </form>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {data.notifications.map((n) => (
            <div key={n.id} className={`p-4 flex items-center justify-between gap-3 ${n.isRead ? 'opacity-60' : ''}`}>
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{n.title}</div>
                <div className="text-slate-500 mt-0.5">{n.message}</div>
              </div>
              {!n.isRead && (
                <button
                  onClick={async () => {
                    if (!activeTenant) return;
                    await markNotificationRead(activeTenant.id, n.id);
                    await refreshWorkspace();
                  }}
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 whitespace-nowrap"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
          {data.notifications.length === 0 && (
            <div className="p-8 text-center text-slate-500">No low-stock or roll alerts right now.</div>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {data.auditLogs.map((log) => (
            <div key={log.id} className="px-4 py-3 flex justify-between gap-3">
              <div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white">{log.action}</div>
                <div className="text-slate-500">{log.summary}</div>
              </div>
              <div className="text-right text-slate-400 shrink-0">{log.actorName || 'Staff'}</div>
            </div>
          ))}
          {data.auditLogs.length === 0 && (
            <div className="p-8 text-center text-slate-500">No audit events recorded yet.</div>
          )}
        </div>
      )}
    </div>
  );
};
