import React, { useState } from 'react';
import { Globe, Layers, Moon, ShieldCheck, Sun, Ruler, ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { SUPPORTED_LANGUAGES, tr } from '../lib/i18n.ts';
import {
  ALL_COUNTRY_CODES,
  ALL_CURRENCY_CODES,
  COUNTRY_CONFIGS,
  CURRENCY_META,
  type CountryCode,
} from '../lib/countries.ts';
import { buildDefaultTaxComponents } from '../lib/taxEngine.ts';
import { DEFAULT_PLANS, SWATCH_IMAGES } from '../lib/types.ts';
import { createTenantWorkspace } from '../lib/db.ts';
import type { CurrencyCode, Lang, UnitOfMeasure } from '../lib/math.ts';
import { LanguageSwitcher } from './LanguageSwitcher.tsx';
import { PublicLanding } from './PublicLanding.tsx';

export const AuthScreen: React.FC<{ onOpenAdminPortal?: () => void }> = ({ onOpenAdminPortal }) => {
  const { handleGoogleSignIn, lang, setLang, theme, setTheme } = useApp();
  const [signingIn, setSigningIn] = useState(false);
  const [view, setView] = useState<'landing' | 'signin'>(() => {
    if (typeof window === 'undefined') return 'landing';
    const p = window.location.pathname.toLowerCase();
    return p === '/login' || p === '/register' || p === '/signin' ? 'signin' : 'landing';
  });

  const onSignIn = async () => {
    setSigningIn(true);
    try {
      await handleGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  if (view === 'landing') {
    return (
      <PublicLanding
        lang={lang}
        setLang={setLang}
        theme={theme}
        setTheme={setTheme}
        onStartSignIn={() => setView('signin')}
        onOpenAdminPortal={onOpenAdminPortal}
        signingIn={signingIn}
      />
    );
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white dark:bg-[#0B1220]">
      {/* Left: Editorial Textile Showroom */}
      <div className="relative hidden lg:flex flex-col justify-between p-12 bg-[#0F1E36] text-white overflow-hidden">
        <img
          src={SWATCH_IMAGES.hero}
          alt="Modern textile warehouse displaying neatly aligned fabric rolls"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#091322] via-[#0F1E36]/65 to-[#0F1E36]/40" />

        <div className="relative z-10 flex items-center gap-3">
          <img src="/icon.svg" alt="FabricOS" className="w-9 h-9 rounded-lg" />
          <span className="text-xl font-bold tracking-tight">FabricOS</span>
        </div>

        <div className="relative z-10 max-w-lg">
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-balance">
            {tr('brandTagline', lang)}
          </h1>
          <p className="mt-4 text-base text-slate-200 leading-relaxed">
            Built specifically for fabric retailers, wholesalers, and thaan-based textile traders worldwide.
            Track every single roll down to the centimeter with zero overselling.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
            <div>
              <Ruler className="w-5 h-5 text-teal-400 mb-2" />
              <div className="text-sm font-semibold">Roll-Level Math</div>
              <div className="text-xs text-slate-300 mt-0.5">Meter, cm, Yard, Feet, Inch</div>
            </div>
            <div>
              <Layers className="w-5 h-5 text-blue-400 mb-2" />
              <div className="text-sm font-semibold">Global Textile ERP</div>
              <div className="text-xs text-slate-300 mt-0.5">Multi-Currency, Tax & RTL</div>
            </div>
            <div>
              <ShieldCheck className="w-5 h-5 text-emerald-400 mb-2" />
              <div className="text-sm font-semibold">Multi-Tenant</div>
              <div className="text-xs text-slate-300 mt-0.5">Isolated workspaces & RBAC</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-300">
          Bangladesh · India · Pakistan · Nepal · Sri Lanka · UAE · Saudi Arabia · Malaysia · Global
        </div>
      </div>

      {/* Right: Clean Sign-In Panel */}
      <div className="flex flex-col justify-between p-6 sm:p-12">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setView('landing')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#1D4ED8]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div className="flex items-center gap-2 ms-auto">
            <LanguageSwitcher lang={lang} onChange={setLang} compact />
            <button
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label="Toggle theme"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="max-w-sm w-full mx-auto my-12">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {tr('signInTitle', lang)}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {tr('signInSubtitle', lang)}
          </p>

          <button
            onClick={onSignIn}
            disabled={signingIn}
            className="mt-8 w-full inline-flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-[#0F1E36] dark:bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#162A4A] dark:hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z" />
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z" />
              <path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.4 0 10.6 0 12s.6 3.6 1.6 5.6l3.7-2.8z" />
              <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z" />
            </svg>
            {signingIn ? 'Signing in...' : tr('continueGoogle', lang)}
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="font-medium text-slate-700 dark:text-slate-300">
              14-day free trial · Regional pricing in BDT, INR, PKR, AED, SAR, MYR, GBP & USD
            </div>
            <p>
              Secure Google authentication · Strict tenant data isolation · Offline-capable PWA.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>FabricOS Global Textile Operating System</span>
          {onOpenAdminPortal && (
            <button
              type="button"
              onClick={onOpenAdminPortal}
              className="font-medium text-slate-600 dark:text-slate-300 hover:text-[#1D4ED8] underline underline-offset-4 whitespace-nowrap"
            >
              Super Admin Login
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const OnboardingScreen: React.FC = () => {
  const { firebaseUser, refreshTenants, handleSignOut, notify, lang, setLang, isSuperAdmin, setSection } = useApp();
  const [countryCode, setCountryCode] = useState<CountryCode>('BD');
  const initialCfg = COUNTRY_CONFIGS.BD;

  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [businessType, setBusinessType] = useState('Retail & Wholesale Fabric Shop');
  const [branchName, setBranchName] = useState('Main Showroom');
  const [phone, setPhone] = useState(initialCfg.dialCode);
  const [address, setAddress] = useState('');
  const [taxRegistrationNo, setTaxRegistrationNo] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(initialCfg.defaultCurrency);
  const [preferredLang, setPreferredLang] = useState<Lang>(lang);
  const [timezone, setTimezone] = useState(initialCfg.timezone);
  const [defaultUnit, setDefaultUnit] = useState<UnitOfMeasure>(initialCfg.defaultUnit);
  const [defaultRollStrategy, setDefaultRollStrategy] = useState<'manual' | 'fifo'>('manual');
  const [planId, setPlanId] = useState('professional');
  const [vatRatePercent, setVatRatePercent] = useState(String(initialCfg.tax.defaultRatePercent));
  const [submitting, setSubmitting] = useState(false);

  const cfg = COUNTRY_CONFIGS[countryCode];
  const billingCurr = cfg.saasPricingMonthly.currency;
  const billingSym = CURRENCY_META[billingCurr]?.symbol || '$';

  const handleCountryChange = (nextCode: CountryCode) => {
    const nextCfg = COUNTRY_CONFIGS[nextCode];
    setCountryCode(nextCode);
    setCurrency(nextCfg.defaultCurrency);
    setPhone(nextCfg.dialCode);
    setTimezone(nextCfg.timezone);
    setDefaultUnit(nextCfg.defaultUnit);
    setVatRatePercent(String(nextCfg.tax.defaultRatePercent));
    if (!nextCfg.availableLangs.includes(preferredLang)) {
      setPreferredLang(nextCfg.defaultLang);
    }
  };

  const getRegionalPrice = (planKey: string) => {
    const p = cfg.saasPricingMonthly;
    if (planKey === 'starter') return p.starter;
    if (planKey === 'professional') return p.professional;
    if (planKey === 'business') return p.business;
    return 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      notify('Please enter your business name.', 'error');
      return;
    }
    setSubmitting(true);
    const rate = Math.max(0, Number(vatRatePercent) || 0);
    try {
      const tenant = await createTenantWorkspace({
        name,
        legalName: legalName.trim() || name.trim(),
        businessType,
        branchName,
        countryCode,
        phone,
        address,
        taxRegistrationNo: taxRegistrationNo.trim(),
        taxRegistrationLabel: cfg.tax.taxIdLabel,
        currency,
        billingCurrency: cfg.saasPricingMonthly.currency,
        preferredLang,
        timezone,
        dateFormat: cfg.dateFormat,
        numberFormat: cfg.numberFormat,
        defaultUnit,
        enabledUnits: cfg.recommendedUnits,
        defaultRollStrategy,
        vatRatePercent: rate,
        taxConfig: {
          enabled: rate > 0,
          label: countryCode === 'IN' ? 'GST' : cfg.tax.components[0]?.label || 'Tax',
          mode: 'exclusive',
          ratePercent: rate,
          components: buildDefaultTaxComponents(countryCode, rate, false),
          taxRegistrationNo: taxRegistrationNo.trim(),
          interState: false,
        },
        invoiceTemplate: cfg.invoiceTemplate,
        enabledPaymentMethods: cfg.paymentMethods,
        fiscalYearStartMonth: cfg.fiscalYearStartMonth,
        planId,
      });
      setLang(preferredLang);
      notify(`Workspace "${tenant.name}" created (${cfg.name} · ${currency}) with 14-day free trial!`, 'success');
      await refreshTenants(tenant.id);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create workspace.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1220] flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="FabricOS" className="w-7 h-7 rounded-lg" />
          <span className="text-base font-bold text-[#0F1E36] dark:text-white">FabricOS</span>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
          <span className="hidden sm:inline">{firebaseUser?.email}</span>
          {isSuperAdmin && (
            <button
              onClick={() => setSection('super_admin')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200"
            >
              Super Admin
            </button>
          )}
          <button
            onClick={handleSignOut}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {tr('signOut', lang)}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
          <div className="flex items-center gap-2 text-[#1D4ED8] dark:text-blue-400 text-xs font-semibold uppercase tracking-wide">
            <Globe className="w-4 h-4" />
            International Workspace Setup
          </div>
          <h1 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {tr('setupWorkspace', lang)}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Select your country to auto-configure currency, timezone, language, tax layout, invoice template, and local payment methods.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Country / Operating Market *
              </label>
              <select
                value={countryCode}
                onChange={(e) => handleCountryChange(e.target.value as CountryCode)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                {ALL_COUNTRY_CODES.map((code) => {
                  const c = COUNTRY_CONFIGS[code];
                  return (
                    <option key={code} value={code}>
                      {c.name} ({c.nativeName}) — {c.defaultCurrency} · {c.tax.taxIdLabel}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Business / Shop Display Name *
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g., Modern Cloth House"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Legal Entity Name (for Invoices)
              </label>
              <input
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Same as shop name if blank"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Business Category
              </label>
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option>Retail & Wholesale Fabric Shop</option>
                <option>Thaan & Roll Textile Trader</option>
                <option>Saree & Three-Piece Retailer</option>
                <option>Boutique & Fashion Fabric Store</option>
                <option>Garment Fabric Supplier</option>
                <option>Multi-Branch Textile Distributor</option>
                <option>Fabric Importer / Exporter</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Primary Branch Name
              </label>
              <input
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone Number ({cfg.dialCode})
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={`${cfg.dialCode}...`}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Business Address
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={cfg.sampleAddressPlaceholder}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {cfg.tax.taxIdLabel} (Optional)
              </label>
              <input
                value={taxRegistrationNo}
                onChange={(e) => setTaxRegistrationNo(e.target.value)}
                placeholder={cfg.tax.taxIdPlaceholder}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Tax % ({cfg.tax.components.map((c) => c.label).join(' / ')})
              </label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={vatRatePercent}
                onChange={(e) => setVatRatePercent(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Local Business Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {ALL_CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code} ({CURRENCY_META[code].symbol.trim()}) — {CURRENCY_META[code].name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Preferred Interface Language
              </label>
              <select
                value={preferredLang}
                onChange={(e) => setPreferredLang(e.target.value as Lang)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName} ({l.label}){l.dir === 'rtl' ? ' — RTL' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Base Unit
              </label>
              <select
                value={defaultUnit}
                onChange={(e) => setDefaultUnit(e.target.value as UnitOfMeasure)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="meter">Meter (m) — Recommended</option>
                <option value="yard">Yard / Gaj (0.9144 m)</option>
                <option value="cm">Centimeter (cm)</option>
                <option value="feet">Feet (0.3048 m)</option>
                <option value="inch">Inch (in)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                POS Roll Selection Default
              </label>
              <select
                value={defaultRollStrategy}
                onChange={(e) => setDefaultRollStrategy(e.target.value as 'manual' | 'fifo')}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="manual">Manual Roll Selection (Default)</option>
                <option value="fifo">Automatic FIFO Roll Selection</option>
              </select>
            </div>

            <div className="sm:col-span-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-600 dark:text-slate-400">
              <strong className="text-slate-800 dark:text-slate-200">{cfg.tax.regimeLabel}:</strong>{' '}
              {cfg.tax.requiresComplianceNotice}
              <div className="mt-1 font-mono text-[11px] text-slate-500">
                TZ: {timezone} · Date: {cfg.dateFormat} · Invoice: {cfg.invoiceTemplate} · Methods: {cfg.paymentMethods.join(', ')}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Select Starting Trial Plan (14 Days Free · Regional Billing in {billingCurr})
              </label>
              <div className="grid sm:grid-cols-4 gap-2">
                {DEFAULT_PLANS.map((p) => {
                  const regPrice = getRegionalPrice(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPlanId(p.id)}
                      className={`p-3 rounded-lg border text-start transition-colors ${
                        planId === p.id
                          ? 'border-[#1D4ED8] bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{p.name}</div>
                      <div className="text-xs font-mono text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                        {regPrice > 0 ? `${billingSym}${regPrice.toLocaleString('en-US')}/mo` : 'Custom'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
              >
                {submitting ? 'Creating Workspace...' : 'Launch FabricOS Workspace'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};
