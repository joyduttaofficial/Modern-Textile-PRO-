import React, { useState } from 'react';
import { Globe, Layers, Moon, ShieldCheck, Sun, Ruler } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { tr } from '../lib/i18n.ts';
import { SWATCH_IMAGES, DEFAULT_PLANS } from '../lib/types.ts';
import { createTenantWorkspace } from '../lib/db.ts';
import type { CurrencyCode, UnitOfMeasure } from '../lib/math.ts';

export const AuthScreen: React.FC = () => {
  const { handleGoogleSignIn, lang, setLang, theme, setTheme } = useApp();
  const [signingIn, setSigningIn] = useState(false);

  const onSignIn = async () => {
    setSigningIn(true);
    try {
      await handleGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  };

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
            Built specifically for fabric retailers, wholesalers, and thaan-based textile traders.
            Track every single roll down to the centimeter with zero overselling.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
            <div>
              <Ruler className="w-5 h-5 text-teal-400 mb-2" />
              <div className="text-sm font-semibold">Roll-Level Math</div>
              <div className="text-xs text-slate-300 mt-0.5">Meter, Gaj, Feet, Inch exact tracking</div>
            </div>
            <div>
              <Layers className="w-5 h-5 text-blue-400 mb-2" />
              <div className="text-sm font-semibold">Full Textile ERP</div>
              <div className="text-xs text-slate-300 mt-0.5">POS, Purchases, Ledgers & P&L</div>
            </div>
            <div>
              <ShieldCheck className="w-5 h-5 text-emerald-400 mb-2" />
              <div className="text-sm font-semibold">Multi-Tenant</div>
              <div className="text-xs text-slate-300 mt-0.5">Isolated workspaces & RBAC roles</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-300">
          Bangladesh · India · Pakistan · Nepal · Sri Lanka · Global Textile Markets
        </div>
      </div>

      {/* Right: Clean Sign-In Panel */}
      <div className="flex flex-col justify-between p-6 sm:p-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <img src="/icon.svg" alt="FabricOS" className="w-8 h-8 rounded-lg" />
            <span className="text-lg font-bold text-[#0F1E36] dark:text-white">FabricOS</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              {lang === 'en' ? 'বাংলা' : 'English'}
            </button>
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
              Pricing starting from ৳499/month · 14-day free trial
            </div>
            <p>
              Secure Google authentication · Strict tenant data isolation · Offline-capable PWA.
            </p>
          </div>
        </div>

        <div className="text-xs text-slate-400 text-center lg:text-left">
          FabricOS Textile Operating System
        </div>
      </div>
    </div>
  );
};

export const OnboardingScreen: React.FC = () => {
  const { firebaseUser, refreshTenants, handleSignOut, notify, lang, isSuperAdmin, setSection } = useApp();
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('Retail & Wholesale Fabric Shop');
  const [branchName, setBranchName] = useState('Main Showroom');
  const [phone, setPhone] = useState('+880');
  const [address, setAddress] = useState('Islampur, Dhaka');
  const [currency, setCurrency] = useState<CurrencyCode>('BDT');
  const [defaultUnit, setDefaultUnit] = useState<UnitOfMeasure>('meter');
  const [defaultRollStrategy, setDefaultRollStrategy] = useState<'manual' | 'fifo'>('manual');
  const [planId, setPlanId] = useState('professional');
  const [vatRatePercent, setVatRatePercent] = useState('0');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      notify('Please enter your business name.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const tenant = await createTenantWorkspace({
        name,
        businessType,
        branchName,
        phone,
        address,
        currency,
        defaultUnit,
        defaultRollStrategy,
        vatRatePercent: Number(vatRatePercent) || 0,
        planId,
      });
      notify(`Workspace "${tenant.name}" created with 14-day free trial!`, 'success');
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

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {tr('setupWorkspace', lang)}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure your fabric shop, default measurement unit, and roll picking workflow.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Business / Shop Name *
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g., Modern Cloth Store"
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
                Phone Number
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+88017..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Address
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="BDT">BDT (৳) — Bangladesh Taka</option>
                <option value="INR">INR (₹) — Indian Rupee</option>
                <option value="USD">USD ($) — US Dollar</option>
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
                <option value="feet">Feet (0.3048 m)</option>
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

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default VAT %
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

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Select Starting Trial Plan (14 Days Free)
              </label>
              <div className="grid sm:grid-cols-4 gap-2">
                {DEFAULT_PLANS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlanId(p.id)}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      planId === p.id
                        ? 'border-[#1D4ED8] bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{p.name}</div>
                    <div className="text-xs font-mono text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                      {p.priceBdt > 0 ? `৳${p.priceBdt}/mo` : 'Custom'}
                    </div>
                  </button>
                ))}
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
