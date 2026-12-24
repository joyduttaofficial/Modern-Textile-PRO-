import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Globe,
  LifeBuoy,
  MailPlus,
  Settings2,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  createTeamInvite,
  loadMySubscriptionPayments,
  loadPlatformSettings,
  loadTenantInvites,
  markNotificationRead,
  revokeTeamInvite,
  submitSubscriptionPayment,
  submitSupportTicket,
  updateTenantSettings,
} from '../lib/db.ts';
import {
  ALL_COUNTRY_CODES,
  ALL_CURRENCY_CODES,
  COUNTRY_CONFIGS,
  CURRENCY_META,
  getReferenceExchangeRate,
  type CountryCode,
  type InvoiceTemplateId,
  type PaymentMethodId,
} from '../lib/countries.ts';
import { buildDefaultTaxComponents } from '../lib/taxEngine.ts';
import { getPaymentMethodLabel, getPaymentMethodsForCountry } from '../lib/paymentAdapters.ts';
import { SUPPORTED_LANGUAGES } from '../lib/i18n.ts';
import { todayDateKey, type CurrencyCode, type Lang, type UnitOfMeasure } from '../lib/math.ts';
import type { ExchangeRateEntry, PlatformSettings, SubscriptionPayment, TeamInvite, TenantRole } from '../lib/types.ts';

const INVOICE_TEMPLATES: { id: InvoiceTemplateId; label: string }[] = [
  { id: 'bd_vat', label: 'Bangladesh VAT (BIN / Mushak-ready)' },
  { id: 'in_gst', label: 'India GST (CGST/SGST/IGST & HSN)' },
  { id: 'pk_sales', label: 'Pakistan Sales Tax (NTN / STRN)' },
  { id: 'np_vat', label: 'Nepal VAT (PAN / VAT)' },
  { id: 'lk_vat', label: 'Sri Lanka VAT (TIN / VAT)' },
  { id: 'ae_vat', label: 'UAE Tax Invoice (TRN / VAT)' },
  { id: 'sa_vat', label: 'Saudi Arabia VAT (Reference Layout)' },
  { id: 'international', label: 'International Standard Invoice' },
];

export const StaffSettingsView: React.FC = () => {
  const {
    activeTenant,
    countryConfig,
    data,
    plans,
    permissions,
    refreshWorkspace,
    refreshTenants,
    setLang,
    notify,
    firebaseUser,
  } = useApp();
  const [tab, setTab] = useState<'settings' | 'tax_fx' | 'staff' | 'billing' | 'privacy' | 'notifications' | 'audit'>('settings');

  // Business & Regional Settings
  const [sName, setSName] = useState(activeTenant?.name || '');
  const [sLegalName, setSLegalName] = useState(activeTenant?.legalName || activeTenant?.name || '');
  const [sCountry, setSCountry] = useState<CountryCode>(countryConfig.code);
  const [sPhone, setSPhone] = useState(activeTenant?.phone || '');
  const [sAddr, setSAddr] = useState(activeTenant?.address || '');
  const [sCurr, setSCurr] = useState<CurrencyCode>(activeTenant?.currency || 'BDT');
  const [sLang, setSLang] = useState<Lang>(activeTenant?.preferredLang || 'en');
  const [sTz, setSTz] = useState(activeTenant?.timezone || countryConfig.timezone);
  const [sDateFmt, setSDateFmt] = useState<'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'>(
    activeTenant?.dateFormat || countryConfig.dateFormat
  );
  const [sFiscalMonth, setSFiscalMonth] = useState(
    String(activeTenant?.fiscalYearStartMonth ?? countryConfig.fiscalYearStartMonth)
  );
  const [sUnit, setSUnit] = useState<UnitOfMeasure>(activeTenant?.defaultUnit || 'meter');
  const [sRollStrat, setSRollStrat] = useState<'manual' | 'fifo'>(activeTenant?.defaultRollStrategy || 'manual');
  const [sPrefix, setSPrefix] = useState(activeTenant?.invoicePrefix || 'INV');
  const [sInvTemplate, setSInvTemplate] = useState<InvoiceTemplateId>(
    activeTenant?.invoiceTemplate || countryConfig.invoiceTemplate
  );
  const [sPaymentMethods, setSPaymentMethods] = useState<PaymentMethodId[]>(
    activeTenant?.enabledPaymentMethods?.length
      ? activeTenant.enabledPaymentMethods
      : countryConfig.paymentMethods
  );

  // Tax & FX Engine Settings
  const [tRegNo, setTRegNo] = useState(activeTenant?.taxRegistrationNo || '');
  const [tRate, setTRate] = useState(String(activeTenant?.taxConfig?.ratePercent ?? activeTenant?.vatRatePercent ?? 0));
  const [tMode, setTMode] = useState<'exclusive' | 'inclusive' | 'exempt'>(
    activeTenant?.taxConfig?.mode || 'exclusive'
  );
  const [tInterState, setTInterState] = useState(Boolean(activeTenant?.taxConfig?.interState));
  const [fxCurr, setFxCurr] = useState<CurrencyCode>('USD');
  const [fxRate, setFxRate] = useState(
    String(getReferenceExchangeRate('USD', activeTenant?.currency || 'BDT'))
  );
  const [fxDate, setFxDate] = useState(todayDateKey());
  const [exchangeRates, setExchangeRates] = useState<ExchangeRateEntry[]>(
    activeTenant?.exchangeRates || []
  );

  // Email invite form
  const [mName, setMName] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mRole, setMRole] = useState<Exclude<TenantRole, 'owner'>>('cashier');
  const [mBranchId, setMBranchId] = useState(data.branches[0]?.id || '');
  const [invites, setInvites] = useState<TeamInvite[]>([]);
  const [lastInviteLink, setLastInviteLink] = useState('');
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    if (tab !== 'staff' || !activeTenant || !permissions.canManageTeam) return;
    loadTenantInvites(activeTenant.id)
      .then((list) => setInvites(list))
      .catch(() => {});
  }, [tab, activeTenant, permissions.canManageTeam]);

  // Subscription manual payment & support
  const billingCurr: CurrencyCode =
    activeTenant?.billingCurrency || countryConfig.saasPricingMonthly.currency;
  const billingSym = CURRENCY_META[billingCurr]?.symbol || '$';
  const saasMethods = getPaymentMethodsForCountry(countryConfig.code, 'saas_billing');
  const [payPlan, setPayPlan] = useState(activeTenant?.planId || 'professional');
  const [payMethod, setPayMethod] = useState<PaymentMethodId | 'manual'>(
    saasMethods[0]?.id || 'bank'
  );
  const [payRef, setPayRef] = useState('');
  const [coupon, setCoupon] = useState('');
  const [tktSub, setTktSub] = useState('');
  const [tktMsg, setTktMsg] = useState('');
  const [platformCfg, setPlatformCfg] = useState<PlatformSettings | null>(null);
  const [myPayments, setMyPayments] = useState<SubscriptionPayment[]>([]);
  const [gatewayCfg, setGatewayCfg] = useState<Record<string, { configured: boolean; mode: string }>>({});
  const [checkoutBusy, setCheckoutBusy] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment_status')) setTab('billing');
  }, []);

  useEffect(() => {
    if (tab !== 'billing' || !activeTenant) return;
    loadPlatformSettings().then(setPlatformCfg).catch(() => {});
    loadMySubscriptionPayments().then(setMyPayments).catch(() => {});
    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { gateways?: Record<string, { configured: boolean; mode: string }> } | null) => {
        if (j?.gateways) setGatewayCfg(j.gateways);
      })
      .catch(() => {});

    // Auto-verify returning Stripe checkout session if present
    const params = new URLSearchParams(window.location.search);
    const pStatus = params.get('payment_status');
    const provider = params.get('provider');
    const sessionId = params.get('session_id');
    const planParam = params.get('plan');
    if (pStatus === 'success' && provider === 'stripe' && sessionId && firebaseUser) {
      firebaseUser.getIdToken().then(async (token) => {
        const resp = await fetch('/api/payments/verify-stripe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ sessionId }),
        });
        if (resp.ok) {
          const verified = (await resp.json()) as { referenceNo: string; amountMajor: number; currency: CurrencyCode; planId: string };
          await submitSubscriptionPayment({
            tenantId: activeTenant.id,
            tenantName: activeTenant.name,
            planId: verified.planId || planParam || activeTenant.planId,
            amountBdt: verified.amountMajor,
            currency: verified.currency,
            amountMajor: verified.amountMajor,
            method: 'stripe',
            referenceNo: verified.referenceNo,
            gatewayVerified: true,
            gatewayProvider: 'stripe',
          });
          loadMySubscriptionPayments().then(setMyPayments).catch(() => {});
          notify('Stripe payment verified and submitted for final activation.', 'success');
        }
        window.history.replaceState({}, '', window.location.pathname);
      }).catch(() => {});
    }
  }, [tab, activeTenant, firebaseUser, notify]);

  const handleOnlineCheckout = async (provider: 'stripe' | 'razorpay' | 'sslcommerz') => {
    if (!activeTenant || !firebaseUser) return;
    const price = getPlanPrice(payPlan);
    if (price <= 0) {
      notify('Custom Enterprise plans require contacting platform support.', 'info');
      return;
    }
    setCheckoutBusy(provider);
    try {
      const token = await firebaseUser.getIdToken();
      const resp = await fetch('/api/payments/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          provider,
          tenantId: activeTenant.id,
          tenantName: activeTenant.name,
          planId: payPlan,
          currency: billingCurr,
          amountMajor: price,
          customerPhone: activeTenant.phone,
        }),
      });
      const json = (await resp.json()) as { checkoutUrl?: string; mode?: string; message?: string; error?: string; orderId?: string };
      if (!resp.ok) {
        notify(json.error || 'Could not start online checkout.', 'error');
        return;
      }
      if (json.checkoutUrl && /^https?:\/\//i.test(json.checkoutUrl)) {
        window.location.assign(json.checkoutUrl);
        return;
      }
      if (json.orderId) {
        notify(`Razorpay order created (${json.orderId}). Complete payment and paste your reference below.`, 'info');
        setPayRef(json.orderId);
        return;
      }
      notify(json.message || 'Gateway is in manual verification mode. Submit your payment proof below.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to connect to payment server.', 'error');
    } finally {
      setCheckoutBusy('');
    }
  };

  const selectedCountryCfg = COUNTRY_CONFIGS[sCountry];
  const countryAdapters = getPaymentMethodsForCountry(sCountry, 'customer_checkout');

  const getPlanPrice = (planId: string): number => {
    const plan = plans.find((p) => p.id === planId);
    if (plan?.regionalPrices && plan.regionalPrices[billingCurr] !== undefined) {
      return plan.regionalPrices[billingCurr]!;
    }
    const defaults = COUNTRY_CONFIGS[countryConfig.code].saasPricingMonthly;
    if (billingCurr === defaults.currency) {
      if (planId === 'starter') return defaults.starter;
      if (planId === 'professional') return defaults.professional;
      if (planId === 'business') return defaults.business;
      return 0;
    }
    if (billingCurr === 'BDT') return plan?.priceBdt || 0;
    const baseBdt = plan?.priceBdt || 0;
    return baseBdt > 0 ? Math.max(1, Math.round(baseBdt * getReferenceExchangeRate('BDT', billingCurr))) : 0;
  };

  const togglePaymentMethod = (id: PaymentMethodId) => {
    setSPaymentMethods((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((x) => x !== id)
          : prev
        : [...prev, id]
    );
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    await updateTenantSettings(activeTenant.id, {
      name: sName.trim(),
      legalName: sLegalName.trim() || sName.trim(),
      countryCode: sCountry,
      phone: sPhone.trim(),
      address: sAddr.trim(),
      currency: sCurr,
      preferredLang: sLang,
      timezone: sTz.trim() || selectedCountryCfg.timezone,
      dateFormat: sDateFmt,
      numberFormat: selectedCountryCfg.numberFormat,
      fiscalYearStartMonth: Math.min(12, Math.max(1, parseInt(sFiscalMonth, 10) || 1)),
      defaultUnit: sUnit,
      defaultRollStrategy: sRollStrat,
      invoicePrefix: sPrefix.trim() || 'INV',
      invoiceTemplate: sInvTemplate,
      enabledPaymentMethods: sPaymentMethods.length ? sPaymentMethods : selectedCountryCfg.paymentMethods,
    });
    setLang(sLang);
    await refreshTenants(activeTenant.id);
    notify('Regional & workspace settings saved.', 'success');
  };

  const handleSaveTax = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    const rate = Math.max(0, Number(tRate) || 0);
    await updateTenantSettings(activeTenant.id, {
      vatRatePercent: rate,
      taxRegistrationNo: tRegNo.trim(),
      taxRegistrationLabel: selectedCountryCfg.tax.taxIdLabel,
      taxConfig: {
        enabled: tMode !== 'exempt' && rate > 0,
        label: sCountry === 'IN' ? 'GST' : selectedCountryCfg.tax.components[0]?.label || 'Tax',
        mode: tMode,
        ratePercent: rate,
        components: buildDefaultTaxComponents(sCountry, rate, tInterState),
        taxRegistrationNo: tRegNo.trim(),
        interState: tInterState,
      },
      exchangeRates,
    });
    await refreshTenants(activeTenant.id);
    notify('Tax rules and exchange rates updated.', 'success');
  };

  const handleAddFxRate = () => {
    const rateNum = Number(fxRate);
    if (!rateNum || rateNum <= 0 || fxCurr === sCurr) {
      notify('Choose a foreign currency and enter a positive rate.', 'error');
      return;
    }
    const entry: ExchangeRateEntry = {
      currency: fxCurr,
      rateToBase: rateNum,
      effectiveDate: fxDate || todayDateKey(),
      source: 'manual',
      updatedAtIso: new Date().toISOString(),
    };
    setExchangeRates((prev) => [entry, ...prev.filter((r) => r.currency !== fxCurr)]);
    notify(`Staged 1 ${fxCurr} = ${rateNum} ${sCurr}. Click Save Tax & FX Rates to persist.`, 'info');
  };

  const handleExportWorkspaceJson = () => {
    if (!activeTenant) return;
    const payload = {
      exportedAtIso: new Date().toISOString(),
      tenant: {
        id: activeTenant.id,
        name: activeTenant.name,
        legalName: activeTenant.legalName,
        countryCode: activeTenant.countryCode,
        currency: activeTenant.currency,
        taxRegistrationNo: activeTenant.taxRegistrationNo,
      },
      counts: {
        products: data.products.length,
        rolls: data.rolls.length,
        customers: data.customers.length,
        suppliers: data.suppliers.length,
        sales: data.sales.length,
        purchases: data.purchases.length,
        payments: data.payments.length,
        expenses: data.expenses.length,
      },
      data: {
        branches: data.branches,
        warehouses: data.warehouses,
        products: data.products,
        rolls: data.rolls,
        customers: data.customers,
        suppliers: data.suppliers,
        sales: data.sales,
        purchases: data.purchases,
        payments: data.payments,
        expenses: data.expenses,
        returns: data.returns,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fabricos-export-${activeTenant.id}-${todayDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Workspace JSON backup downloaded.', 'success');
  };

  const handleRequestDeletion = async () => {
    if (!activeTenant) return;
    await updateTenantSettings(activeTenant.id, {
      deletionRequestedAt: new Date().toISOString(),
    });
    await refreshTenants(activeTenant.id);
    notify('Deletion request logged. Platform support will confirm before removing data.', 'info');
  };

  const buildInviteUrl = (inviteId: string) =>
    `${window.location.origin}/?invite=${encodeURIComponent(inviteId)}`;

  const handleCopyInvite = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      notify('Invite link copied to clipboard.', 'success');
    } catch {
      notify('Copy the invite link manually from the box below.', 'info');
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !mEmail.trim()) return;
    setInviting(true);
    try {
      const inv = await createTeamInvite({
        tenantId: activeTenant.id,
        tenantName: activeTenant.name,
        email: mEmail.trim().toLowerCase(),
        name: mName.trim() || mEmail.trim().split('@')[0],
        role: mRole,
        branchId: mBranchId || data.branches[0]?.id,
      });
      const url = buildInviteUrl(inv.id);
      setLastInviteLink(url);
      setInvites((prev) => [inv, ...prev]);
      setMName('');
      setMEmail('');
      await handleCopyInvite(url);
      notify(`Invite created for ${inv.email}. They will auto-join on Google sign-in.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed creating invite.', 'error');
    } finally {
      setInviting(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    try {
      await revokeTeamInvite(inviteId);
      setInvites((prev) => prev.map((i) => (i.id === inviteId ? { ...i, status: 'revoked' } : i)));
      notify('Invite revoked.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed revoking invite.', 'error');
    }
  };

  const handleSubmitPlanPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    const plan = plans.find((p) => p.id === payPlan);
    const regionalPrice = getPlanPrice(payPlan);
    await submitSubscriptionPayment({
      tenantId: activeTenant.id,
      tenantName: activeTenant.name,
      planId: payPlan,
      amountBdt: plan?.priceBdt || regionalPrice,
      currency: billingCurr,
      amountMajor: regionalPrice,
      method: payMethod,
      referenceNo: payRef.trim(),
      couponCode: coupon.trim(),
    });
    setPayRef('');
    setCoupon('');
    loadMySubscriptionPayments().then(setMyPayments).catch(() => {});
    notify('Subscription payment submitted for manual admin verification.', 'success');
  };

  const handleTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !tktSub.trim()) return;
    await submitSupportTicket(activeTenant.id, activeTenant.name, tktSub.trim(), tktMsg.trim(), 'medium');
    setTktSub('');
    setTktMsg('');
    notify('Support ticket submitted.', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
        {[
          { id: 'settings', label: 'Regional & Business', icon: Settings2 },
          { id: 'tax_fx', label: 'Tax & FX Rates', icon: Globe },
          { id: 'staff', label: 'Employees & Roles', icon: Users },
          { id: 'billing', label: 'Plan & Support', icon: CreditCard },
          { id: 'privacy', label: 'Data & Privacy', icon: ShieldAlert },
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
            <div className="sm:col-span-2 text-sm font-semibold">Workspace, Localization & Invoice Preferences</div>
            <div>
              <label className="block text-slate-500 mb-1">Country / Market</label>
              <select
                value={sCountry}
                onChange={(e) => {
                  const next = e.target.value as CountryCode;
                  setSCountry(next);
                  setSInvTemplate(COUNTRY_CONFIGS[next].invoiceTemplate);
                  setSTz(COUNTRY_CONFIGS[next].timezone);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {ALL_COUNTRY_CODES.map((c) => (
                  <option key={c} value={c}>{COUNTRY_CONFIGS[c].name} ({COUNTRY_CONFIGS[c].code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Business Display Name</label>
              <input value={sName} onChange={(e) => setSName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Legal Entity Name</label>
              <input value={sLegalName} onChange={(e) => setSLegalName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Phone</label>
              <input value={sPhone} onChange={(e) => setSPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-500 mb-1">Address</label>
              <input value={sAddr} onChange={(e) => setSAddr(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Base Business Currency</label>
              <select value={sCurr} onChange={(e) => setSCurr(e.target.value as CurrencyCode)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {ALL_CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>{code} ({CURRENCY_META[code].symbol.trim()}) — {CURRENCY_META[code].name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Default Language</label>
              <select value={sLang} onChange={(e) => setSLang(e.target.value as Lang)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.nativeName} ({l.label}){l.dir === 'rtl' ? ' — RTL' : ''}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">IANA Timezone</label>
              <input value={sTz} onChange={(e) => setSTz(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-slate-500 mb-1">Date Format</label>
                <select value={sDateFmt} onChange={(e) => setSDateFmt(e.target.value as typeof sDateFmt)} className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">FY Start Month</label>
                <input type="number" min="1" max="12" value={sFiscalMonth} onChange={(e) => setSFiscalMonth(e.target.value)} className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Default Unit</label>
              <select value={sUnit} onChange={(e) => setSUnit(e.target.value as UnitOfMeasure)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="meter">Meter (m)</option>
                <option value="cm">Centimeter (cm)</option>
                <option value="mm">Millimeter (mm)</option>
                <option value="yard">Yard / Gaj</option>
                <option value="feet">Feet (ft)</option>
                <option value="inch">Inch (in)</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">POS Roll Picking Default</label>
              <select value={sRollStrat} onChange={(e) => setSRollStrat(e.target.value as 'manual' | 'fifo')} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="manual">Manual Roll Selection</option>
                <option value="fifo">Automatic FIFO Roll Pick</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Invoice Template</label>
              <select value={sInvTemplate} onChange={(e) => setSInvTemplate(e.target.value as InvoiceTemplateId)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {INVOICE_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>{tpl.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Invoice Prefix</label>
              <input value={sPrefix} onChange={(e) => setSPrefix(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>

            <div className="sm:col-span-2 pt-1">
              <label className="block text-slate-500 mb-1.5">Enabled Counter Checkout Payment Methods</label>
              <div className="flex flex-wrap gap-2">
                {countryAdapters.map((adapter) => {
                  const active = sPaymentMethods.includes(adapter.id);
                  return (
                    <button
                      type="button"
                      key={adapter.id}
                      onClick={() => togglePaymentMethod(adapter.id)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                        active
                          ? 'border-[#1D4ED8] bg-blue-50 dark:bg-blue-950/30 text-[#1D4ED8] dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {adapter.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {permissions.canEditSettings && (
              <div className="sm:col-span-2 pt-2">
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white font-medium">
                  Save Regional Preferences
                </button>
              </div>
            )}
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold">Payment Provider Adapters ({selectedCountryCfg.code})</h3>
            <p className="text-slate-500 leading-relaxed">
              Live API connectors remain in manual verification mode until server-side merchant keys are configured.
            </p>
            {countryAdapters.map((g) => (
              <div key={g.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-900 dark:text-white">{g.name}</span>
                  <span className="text-[10px] font-mono text-slate-500 uppercase">{g.integrationMode.replace('_', ' ')}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{g.notes}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'tax_fx' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <form onSubmit={handleSaveTax} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <div>
              <h3 className="text-sm font-semibold">{selectedCountryCfg.tax.regimeLabel}</h3>
              <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                {selectedCountryCfg.tax.requiresComplianceNotice}
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-500 mb-1">{selectedCountryCfg.tax.taxIdLabel}</label>
                <input value={tRegNo} onChange={(e) => setTRegNo(e.target.value)} placeholder={selectedCountryCfg.tax.taxIdPlaceholder} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Default Tax Rate (%)</label>
                <input type="number" min="0" max="50" step="0.5" value={tRate} onChange={(e) => setTRate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Tax Calculation Mode</label>
                <select value={tMode} onChange={(e) => setTMode(e.target.value as typeof tMode)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="exclusive">Exclusive (Added on top)</option>
                  <option value="inclusive">Inclusive (Extracted from price)</option>
                  <option value="exempt">Tax Exempt (0%)</option>
                </select>
              </div>
              {sCountry === 'IN' && (
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={tInterState} onChange={(e) => setTInterState(e.target.checked)} />
                    Default to Inter-State (IGST)
                  </label>
                </div>
              )}
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-1">
              <div className="font-medium text-slate-700 dark:text-slate-300">Active Invoice Component Split</div>
              {buildDefaultTaxComponents(sCountry, Number(tRate) || 0, tInterState).map((c) => (
                <div key={c.id} className="font-mono text-slate-600 dark:text-slate-400">
                  {c.label}: {c.ratePercent}%
                </div>
              ))}
              {(Number(tRate) || 0) === 0 && <div className="text-slate-500">No tax applied (0%).</div>}
            </div>
            {permissions.canEditSettings && (
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white font-medium">
                Save Tax & FX Rates
              </button>
            )}
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <div>
              <h3 className="text-sm font-semibold">Manual Exchange Rates (Base: {sCurr})</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                No live FX API key connected. Override reference rates manually for international supplier POs. Historical POs keep the rate captured on the order date.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 items-end">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Foreign</label>
                <select
                  value={fxCurr}
                  onChange={(e) => {
                    const c = e.target.value as CurrencyCode;
                    setFxCurr(c);
                    setFxRate(String(getReferenceExchangeRate(c, sCurr)));
                  }}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                >
                  {ALL_CURRENCY_CODES.filter((c) => c !== sCurr).map((code) => (
                    <option key={code} value={code}>{code}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">1 {fxCurr} =</label>
                <input type="number" step="0.000001" min="0.000001" value={fxRate} onChange={(e) => setFxRate(e.target.value)} className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
              <button type="button" onClick={handleAddFxRate} className="px-3 py-2 rounded-lg bg-[#0F1E36] dark:bg-[#1D4ED8] text-white font-medium">
                Stage Rate
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {exchangeRates.map((r) => (
                <div key={r.currency} className="py-2 flex items-center justify-between font-mono">
                  <span>1 {r.currency} = {r.rateToBase} {sCurr}</span>
                  <span className="text-slate-500">{r.effectiveDate} · {r.source}</span>
                </div>
              ))}
              {exchangeRates.length === 0 && (
                <div className="py-4 text-slate-500">Using built-in reference rates until custom overrides are saved.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'staff' && (
        <div className="grid lg:grid-cols-3 gap-4 items-start">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white">
                Active Team ({data.members.length})
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 text-start font-medium">Employee</th>
                    <th className="px-4 py-2.5 text-start font-medium">Email</th>
                    <th className="px-4 py-2.5 text-start font-medium">RBAC Role</th>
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

            {permissions.canManageTeam && invites.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white">
                  Sent Email Invites ({invites.length})
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 text-start font-medium">Email</th>
                      <th className="px-4 py-2.5 text-start font-medium">Role</th>
                      <th className="px-4 py-2.5 text-start font-medium">Status</th>
                      <th className="px-4 py-2.5 text-end font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {invites.map((inv) => (
                      <tr key={inv.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-slate-900 dark:text-white">{inv.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">{inv.email}</div>
                        </td>
                        <td className="px-4 py-2.5 capitalize">{inv.role.replace('_', ' ')}</td>
                        <td className={`px-4 py-2.5 capitalize font-medium ${inv.status === 'accepted' ? 'text-emerald-600' : inv.status === 'revoked' ? 'text-red-500' : 'text-amber-600'}`}>
                          {inv.status}
                        </td>
                        <td className="px-4 py-2.5 text-end whitespace-nowrap space-x-1">
                          {inv.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleCopyInvite(buildInviteUrl(inv.id))}
                                title="Copy invite link"
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRevokeInvite(inv.id)}
                                title="Revoke invite"
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {permissions.canManageTeam && (
            <form onSubmit={handleInviteMember} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
                <MailPlus className="w-4 h-4 text-[#1D4ED8]" />
                Invite Staff by Email
              </h3>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                No user ID needed. Share the generated invite link — they auto-join with this role on Google sign-in.
              </p>
              <input required placeholder="Full Name" value={mName} onChange={(e) => setMName(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input required type="email" placeholder="Staff Google Email" value={mEmail} onChange={(e) => setMEmail(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={mRole} onChange={(e) => setMRole(e.target.value as Exclude<TenantRole, 'owner'>)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="branch_manager">Branch Manager</option>
                <option value="store_manager">Store Manager</option>
                <option value="cashier">Cashier</option>
                <option value="sales_employee">Sales Employee</option>
                <option value="inventory_manager">Inventory Manager</option>
                <option value="warehouse_manager">Warehouse Manager</option>
                <option value="accountant">Accountant</option>
              </select>
              {data.branches.length > 0 && (
                <select value={mBranchId} onChange={(e) => setMBranchId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {data.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              )}
              <button type="submit" disabled={inviting} className="w-full py-2 rounded-lg bg-[#1D4ED8] text-white font-medium disabled:opacity-50">
                {inviting ? 'Creating link...' : 'Create Invite Link'}
              </button>
              {lastInviteLink && (
                <div className="mt-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="text-[10px] font-medium text-slate-500">Share this link with your staff member:</div>
                  <input readOnly value={lastInviteLink} className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[10px]" />
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite(lastInviteLink)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline"
                  >
                    <Copy className="w-3 h-3" /> Copy Link
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-4">
          <div className="text-xs text-slate-500">
            SaaS Subscription Billing Currency: <strong className="font-mono text-slate-900 dark:text-white">{billingCurr}</strong> (separate from your shop currency <span className="font-mono">{activeTenant?.currency}</span>).
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {plans.map((p) => {
              const price = getPlanPrice(p.id);
              return (
                <div key={p.id} className={`bg-white dark:bg-slate-900 border rounded-xl p-4 ${activeTenant?.planId === p.id ? 'border-[#1D4ED8]' : 'border-slate-200 dark:border-slate-800'}`}>
                  <div className="text-sm font-semibold">{p.name}</div>
                  <div className="text-xl font-bold font-mono tabular-nums mt-1">
                    {price > 0 ? `${billingSym}${price.toLocaleString('en-US')}/mo` : 'Custom'}
                  </div>
                  <ul className="mt-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                    {p.features.map((f) => <li key={f}>· {f}</li>)}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Online Payment Gateways */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Online Payment Gateways</h3>
                <p className="text-[11px] text-slate-500">
                  Pay instantly when server-side credentials are active, or use manual verification below.
                </p>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                Selected Plan: <strong className="capitalize text-slate-900 dark:text-white">{payPlan}</strong> ({billingSym}{getPlanPrice(payPlan).toLocaleString('en-US')})
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'stripe', label: 'Pay with Stripe (Card)' },
                  { id: 'sslcommerz', label: 'Pay with SSLCommerz (bKash / Nagad / Card)' },
                  { id: 'razorpay', label: 'Pay with Razorpay (UPI / Card)' },
                ] as const
              ).map((gw) => {
                const live = Boolean(gatewayCfg[gw.id]?.configured);
                return (
                  <button
                    key={gw.id}
                    type="button"
                    disabled={checkoutBusy === gw.id}
                    onClick={() => void handleOnlineCheckout(gw.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                      live
                        ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {checkoutBusy === gw.id ? 'Connecting...' : gw.label}
                    {live ? ' · Live' : ' · Manual'}
                  </button>
                );
              })}
            </div>
          </div>

          {platformCfg?.receivingAccounts && Object.values(platformCfg.receivingAccounts).some(Boolean) && (
            <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs space-y-2">
              <div className="font-semibold text-slate-900 dark:text-white">Official Receiving Accounts (Manual Transfer)</div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                {platformCfg.receivingAccounts.bkashNumber && <div>bKash: {platformCfg.receivingAccounts.bkashNumber}</div>}
                {platformCfg.receivingAccounts.nagadNumber && <div>Nagad: {platformCfg.receivingAccounts.nagadNumber}</div>}
                {platformCfg.receivingAccounts.upiId && <div>UPI: {platformCfg.receivingAccounts.upiId}</div>}
                {platformCfg.receivingAccounts.jazzcashNumber && <div>JazzCash: {platformCfg.receivingAccounts.jazzcashNumber}</div>}
                {platformCfg.receivingAccounts.easypaisaNumber && <div>Easypaisa: {platformCfg.receivingAccounts.easypaisaNumber}</div>}
                {platformCfg.receivingAccounts.bankAccountNo && (
                  <div>
                    {platformCfg.receivingAccounts.bankName || 'Bank'}: {platformCfg.receivingAccounts.bankAccountNo}
                    {platformCfg.receivingAccounts.bankAccountName ? ` (${platformCfg.receivingAccounts.bankAccountName})` : ''}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="grid lg:grid-cols-2 gap-4">
            <form onSubmit={handleSubmitPlanPayment} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold">Submit Subscription Payment (Manual Verification)</h3>
              <select value={payPlan} onChange={(e) => setPayPlan(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {plans.map((p) => {
                  const pr = getPlanPrice(p.id);
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} ({pr > 0 ? `${billingSym}${pr.toLocaleString('en-US')}/mo` : 'Custom'})
                    </option>
                  );
                })}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethodId | 'manual')} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {saasMethods.map((m) => (
                    <option key={m.id} value={m.id}>{getPaymentMethodLabel(m.id)}</option>
                  ))}
                  <option value="manual">Manual Invoice / Wire</option>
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

          {myPayments.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold">Your Subscription Payment History</div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {myPayments.map((mp) => (
                  <div key={mp.id} className="px-4 py-2.5 flex justify-between gap-2">
                    <span className="capitalize">{mp.planId} · {mp.method} · <span className="font-mono text-slate-500">{mp.referenceNo}</span></span>
                    <span className="font-mono tabular-nums capitalize">
                      {mp.currency || 'BDT'} {mp.amountMajor ?? mp.amountBdt} · <strong>{mp.status}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'privacy' && (
        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold">Workspace Data Export</h3>
            <p className="text-slate-500 leading-relaxed">
              Export your isolated workspace records (products, rolls, customers, suppliers, invoices, purchases, payments, expenses) in portable JSON format at any time.
            </p>
            <button onClick={handleExportWorkspaceJson} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white font-medium">
              <Download className="w-3.5 h-3.5" />
              Download JSON Backup
            </button>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 font-mono">
              Privacy Policy Version: {activeTenant?.privacyPolicyVersion || '2026-12'}
              {activeTenant?.privacyConsentAt ? ` · Accepted ${activeTenant.privacyConsentAt.slice(0, 10)}` : ''}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-red-700 dark:text-red-400">Account Deletion Request</h3>
            <p className="text-slate-500 leading-relaxed">
              To protect financial audit history, workspace deletion is processed manually after owner verification. Submitting a request flags your workspace for review without destroying active data immediately.
            </p>
            {activeTenant?.deletionRequestedAt ? (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-mono text-[11px]">
                Deletion request logged on {activeTenant.deletionRequestedAt.slice(0, 10)}.
              </div>
            ) : (
              permissions.canEditSettings && (
                <button
                  onClick={handleRequestDeletion}
                  className="px-4 py-2 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 font-medium hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  Request Workspace Deletion
                </button>
              )
            )}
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
              <div className="text-end text-slate-400 shrink-0">{log.actorName || 'Staff'}</div>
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
