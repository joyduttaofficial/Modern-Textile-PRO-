import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Globe,
  Layers,
  Mail,
  MapPin,
  Moon,
  Phone,
  QrCode,
  Ruler,
  ShieldCheck,
  ShoppingCart,
  Sun,
} from 'lucide-react';
import {
  ALL_COUNTRY_CODES,
  COUNTRY_CONFIGS,
  CURRENCY_META,
  type CountryCode,
} from '../lib/countries.ts';
import { tr } from '../lib/i18n.ts';
import {
  SWATCH_IMAGES,
  type CmsFaqItem,
  type LeadRecord,
  type PlatformCmsContent,
} from '../lib/types.ts';
import type { Lang } from '../lib/math.ts';
import { LanguageSwitcher } from './LanguageSwitcher.tsx';
import { loadPlatformSettings, recordSiteVisit, submitPublicLead } from '../lib/db.ts';
import {
  getAnalyticsConsent,
  setAnalyticsConsent,
  type AnalyticsConsentState,
} from '../lib/analytics.ts';

interface PublicLandingProps {
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: 'light' | 'dark';
  setTheme: (t: 'light' | 'dark') => void;
  onStartSignIn: () => void;
  onOpenAdminPortal?: () => void;
  signingIn: boolean;
}

const SHOWCASE_COUNTRIES: CountryCode[] = ['BD', 'IN', 'PK', 'AE', 'SA', 'MY', 'GB', 'US'];

const DEFAULT_FAQS: CmsFaqItem[] = [
  {
    q: 'How is FabricOS different from a generic retail POS?',
    a: 'FabricOS tracks exact remaining lengths down to 0.0001 meter per individual roll or thaan, converts meters/yards/feet/cm automatically, prevents overselling, and prints QR + 1D barcode roll tags.',
  },
  {
    q: 'Does FabricOS support multi-country tax invoices and currencies?',
    a: 'Yes. Each workspace selects its own country, base currency, tax regime (VAT, GST with CGST/SGST/IGST, Sales Tax, TRN), invoice template, language (including Urdu & Arabic RTL), and payment methods.',
  },
  {
    q: 'How are online SaaS subscription payments processed?',
    a: 'When merchant keys are configured on the server, Stripe, Razorpay, and SSLCommerz run live verified checkouts. Otherwise, shops can pay via official bKash, Nagad, UPI, JazzCash, Easypaisa, or bank transfer with manual admin approval.',
  },
  {
    q: 'Can multiple branches and staff members share one workspace?',
    a: 'Yes. Owners can invite staff via email link with auto-join on Google sign-in across 8 distinct permission roles (Owner, Branch Manager, Store Manager, Cashier, Sales, Inventory, Accountant, Warehouse).',
  },
];

const COUNTRY_SOLUTIONS: Record<
  'BD' | 'IN' | 'PK' | 'AE',
  {
    headline: string;
    summary: string;
    highlights: string[];
  }
> = {
  BD: {
    headline: 'Built for Islampur, Narsingdi & Nationwide Fabric Shops',
    summary: 'Exact meter/gaj/feet tracking, BIN & Mushak-ready VAT invoices, and bKash/Nagad/bank ledger workflows.',
    highlights: ['BDT (৳) & Bengali (বাংলা) UI', 'bKash, Nagad & bank split checkout', 'Thaan & roll-level QR labels'],
  },
  IN: {
    headline: 'Tailored for Surat, Mumbai, Delhi & Regional Textile Hubs',
    summary: 'GST-ready invoices with CGST/SGST and inter-state IGST calculation, GSTIN headers, and UPI payment tracking.',
    highlights: ['INR (₹) & Hindi (हिन्दी) UI', 'CGST/SGST vs IGST tax breakdown', 'HSN/SAC invoice line fields'],
  },
  PK: {
    headline: 'Engineered for Lahore, Faisalabad, Karachi & Textile Markets',
    summary: 'Urdu RTL interface support, NTN/STRN sales tax templates, and JazzCash/Easypaisa manual reconciliation.',
    highlights: ['PKR (₨) & Urdu (اردو) RTL layout', 'NTN / STRN tax-ready invoices', 'JazzCash & Easypaisa records'],
  },
  AE: {
    headline: 'Ready for Dubai, Sharjah & Gulf Textile Wholesalers',
    summary: 'Arabic RTL invoicing with TRN VAT breakdown, multi-currency supplier purchasing, and card/wire tracking.',
    highlights: ['AED & Arabic (العربية) RTL layout', 'TRN Tax Invoice (5% VAT ready)', 'Multi-currency import POs'],
  },
};

export const PublicLanding: React.FC<PublicLandingProps> = ({
  lang,
  setLang,
  theme,
  setTheme,
  onStartSignIn,
  onOpenAdminPortal,
  signingIn,
}) => {
  const [selectedMarket, setSelectedMarket] = useState<CountryCode>('BD');
  const [solutionTab, setSolutionTab] = useState<'BD' | 'IN' | 'PK' | 'AE'>('BD');
  const [banner, setBanner] = useState('');
  const [cms, setCms] = useState<PlatformCmsContent>({});
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [consent, setConsent] = useState<AnalyticsConsentState>(() => getAnalyticsConsent());

  // Lead capture form state
  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadCompany, setLeadCompany] = useState('');
  const [leadCountry, setLeadCountry] = useState<CountryCode>('BD');
  const [leadType, setLeadType] = useState<LeadRecord['inquiryType']>('demo');
  const [leadMsg, setLeadMsg] = useState('');
  const [leadSending, setLeadSending] = useState(false);
  const [leadSubmitted, setLeadSubmitted] = useState(false);
  const [leadError, setLeadError] = useState('');

  useEffect(() => {
    loadPlatformSettings()
      .then((s) => {
        if (!s) return;
        if (s.maintenanceBanner) setBanner(s.maintenanceBanner);
        if (s.cmsContent) setCms(s.cmsContent);
        if (s.seoConfig?.title) {
          document.title = s.seoConfig.title;
        }
        if (s.seoConfig?.description) {
          const meta = document.querySelector('meta[name="description"]');
          if (meta) meta.setAttribute('content', s.seoConfig.description);
        }
      })
      .catch(() => {});
  }, []);

  // Scroll to section matching route path on initial load (/features, /pricing, /about, /contact)
  useEffect(() => {
    const p = window.location.pathname.toLowerCase().replace(/^\/+/, '');
    if (['features', 'pricing', 'about', 'contact', 'markets'].includes(p)) {
      const el = document.getElementById(p);
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 80);
      }
    }
  }, []);

  const handleSignInClick = (planHint?: string) => {
    if (planHint) {
      recordSiteVisit('plan_select', { path: `/pricing/${planHint.toLowerCase()}` }).catch(() => {});
    }
    recordSiteVisit('signin_click', { path: '/login' }).catch(() => {});
    onStartSignIn();
  };

  const navigateSection = (sectionId: string, path: string, event?: 'features_view' | 'pricing_view') => {
    window.history.pushState({}, '', path);
    if (event) recordSiteVisit(event, { path }).catch(() => {});
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError('');
    if (!leadName.trim() || !leadEmail.trim() || !leadMsg.trim()) {
      setLeadError('Please complete your name, email, and message.');
      return;
    }
    setLeadSending(true);
    try {
      await submitPublicLead({
        name: leadName,
        email: leadEmail,
        phone: leadPhone,
        company: leadCompany,
        country: leadCountry,
        inquiryType: leadType,
        message: leadMsg,
      });
      setLeadSubmitted(true);
      setLeadName('');
      setLeadEmail('');
      setLeadPhone('');
      setLeadCompany('');
      setLeadMsg('');
    } catch (err) {
      setLeadError(err instanceof Error ? err.message : 'Unable to send your message right now. Please try again.');
    } finally {
      setLeadSending(false);
    }
  };

  const market = COUNTRY_CONFIGS[selectedMarket];
  const sym = CURRENCY_META[market.saasPricingMonthly.currency]?.symbol || '$';
  const solution = COUNTRY_SOLUTIONS[solutionTab];
  const faqs = cms.faqs && cms.faqs.length > 0 ? cms.faqs : DEFAULT_FAQS;

  return (
    <div className="min-h-screen bg-white dark:bg-[#0B1220] text-slate-900 dark:text-slate-100">
      {banner && (
        <div className="bg-[#0F1E36] text-slate-100 text-xs text-center py-2 px-4 border-b border-white/10">
          {banner}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#0B1220]/90 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              window.history.pushState({}, '', '/');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 shrink-0"
          >
            <img src="/icon.svg" alt="FabricOS" className="w-8 h-8 rounded-lg" />
            <span className="text-lg font-bold tracking-tight text-[#0F1E36] dark:text-white">FabricOS</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-300">
            <button type="button" onClick={() => navigateSection('features', '/features', 'features_view')} className="hover:text-[#1D4ED8] transition-colors">
              Features
            </button>
            <button type="button" onClick={() => navigateSection('markets', '/markets')} className="hover:text-[#1D4ED8] transition-colors">
              Markets
            </button>
            <button type="button" onClick={() => navigateSection('pricing', '/pricing', 'pricing_view')} className="hover:text-[#1D4ED8] transition-colors">
              Pricing
            </button>
            <button type="button" onClick={() => navigateSection('about', '/about')} className="hover:text-[#1D4ED8] transition-colors">
              About
            </button>
            <button type="button" onClick={() => navigateSection('contact', '/contact')} className="hover:text-[#1D4ED8] transition-colors">
              Contact
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <LanguageSwitcher lang={lang} onChange={setLang} compact />
            <button
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <button
              onClick={() => handleSignInClick()}
              disabled={signingIn}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F1E36] dark:bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#162A4A] dark:hover:bg-[#1E40AF] transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {signingIn ? 'Signing in...' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section (CMS-Controlled) */}
      <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#1D4ED8] dark:text-blue-400 uppercase">
              <Globe className="w-3.5 h-3.5" />
              {cms.heroEyebrow || 'One Platform. Every Fabric Business. Every Market.'}
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight text-slate-900 dark:text-white text-balance">
              {cms.heroHeadline || tr('brandTagline', lang)}
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {cms.heroSubheadline ||
                'Roll- and thaan-level textile ERP engineered for retail fabric shops, wholesalers, and multi-branch distributors across South Asia, the Gulf, Southeast Asia, UK, and US.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={() => handleSignInClick()}
                disabled={signingIn}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
              >
                {signingIn ? 'Signing in...' : cms.primaryCtaLabel || 'Start 14-Day Free Trial'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeadType('demo');
                  navigateSection('contact', '/contact');
                }}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {cms.secondaryCtaLabel || 'Book a Demo'}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400 pt-2">
              <span>11 ISO Currencies</span>
              <span>7 Languages + RTL</span>
              <span>Offline-Capable PWA</span>
              <span>Google Auth · Isolated Workspaces</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0F1E36] aspect-[4/3]">
              <img
                src={SWATCH_IMAGES.hero}
                alt="Organized textile warehouse displaying neatly aligned fabric rolls"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-90"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#091322]/90 via-[#091322]/45 to-transparent p-5 text-white">
                <div className="grid grid-cols-3 gap-4 text-xs">
                  <div>
                    <div className="font-mono font-bold text-base">0.0001m</div>
                    <div className="text-slate-300 text-[11px]">Scaled Roll Precision</div>
                  </div>
                  <div>
                    <div className="font-mono font-bold text-base">21</div>
                    <div className="text-slate-300 text-[11px]">Live ERP & Tax Reports</div>
                  </div>
                  <div>
                    <div className="font-mono font-bold text-base">8 Roles</div>
                    <div className="text-slate-300 text-[11px]">Strict Tenant RBAC</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Modules */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 scroll-mt-16">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Built Around Real Fabric Roll Workflows
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Unlike generic retail POS systems, FabricOS tracks exact physical lengths per roll from purchase receiving to the final centimeter cut.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: Ruler,
              title: 'Individual Roll / Thaan Tracking',
              desc: 'Track initial, sold, damaged, and remaining lengths per physical roll in meters, cm, mm, yards (gaj), feet, or inches.',
            },
            {
              icon: ShoppingCart,
              title: 'Counter POS & Split Checkout',
              desc: 'Hold/resume multiple carts, camera barcode/QR scanning (F2), floor-price & credit guardrails, and multi-method split payments.',
            },
            {
              icon: QrCode,
              title: 'QR & 1D Barcode Roll Labels',
              desc: 'Generate printable fabric roll hang-tag sheets with both QR codes and 1D barcodes directly from inventory.',
            },
            {
              icon: Layers,
              title: 'Multi-Currency Purchasing',
              desc: 'Order from foreign textile mills while preserving original currency, FX rate, rate date, and base reporting currency totals.',
            },
            {
              icon: BarChart3,
              title: 'Tax & Financial Reporting',
              desc: 'Country-ready VAT/GST/Sales Tax invoice templates, P&L, cashbooks, due ledgers, and 21 CSV/Excel/PDF reports.',
            },
            {
              icon: ShieldCheck,
              title: 'Tenant Isolation & Privacy',
              desc: 'Workspace-scoped access rules, email invite links with auto-join, immutable stock movement logs, and JSON data export.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <Icon className="w-5 h-5 text-[#1D4ED8] dark:text-blue-400 mb-3" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{feat.title}</h3>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Country Solutions */}
      <section id="markets" className="bg-slate-50 dark:bg-slate-900/50 border-y border-slate-200 dark:border-slate-800 py-16 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Country Solutions</h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                One global core platform adapting tax labels, currencies, languages, units, and invoice templates to your market.
              </p>
            </div>
            <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg text-xs">
              {(['BD', 'IN', 'PK', 'AE'] as const).map((code) => (
                <button
                  key={code}
                  onClick={() => setSolutionTab(code)}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    solutionTab === code
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {COUNTRY_CONFIGS[code].name}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 grid md:grid-cols-3 gap-6 items-center">
            <div className="md:col-span-2 space-y-2">
              <div className="text-xs font-mono text-[#1D4ED8] dark:text-blue-400 uppercase">
                {COUNTRY_CONFIGS[solutionTab].code} · {COUNTRY_CONFIGS[solutionTab].defaultCurrency} · {COUNTRY_CONFIGS[solutionTab].tax.regimeLabel}
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{solution.headline}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{solution.summary}</p>
            </div>
            <div className="space-y-2 border-t md:border-t-0 md:border-s border-slate-100 dark:border-slate-800 pt-4 md:pt-0 md:ps-6">
              {solution.highlights.map((h) => (
                <div key={h} className="text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488] shrink-0" />
                  {h}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Regional Pricing */}
      <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 scroll-mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Transparent Regional Pricing</h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Start with a 14-day free trial. Subscription billing currency is managed independently from your shop currency.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="landing-market" className="text-slate-500">Market:</label>
            <select
              id="landing-market"
              value={selectedMarket}
              onChange={(e) => setSelectedMarket(e.target.value as CountryCode)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium"
            >
              {SHOWCASE_COUNTRIES.map((code) => (
                <option key={code} value={code}>
                  {COUNTRY_CONFIGS[code].name} ({COUNTRY_CONFIGS[code].saasPricingMonthly.currency})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              name: 'Starter',
              price: market.saasPricingMonthly.starter,
              desc: 'Single branch fabric shops starting digital billing.',
              items: ['1 Branch · 2 Staff', 'Basic Inventory & POS', 'Customer Due Ledger', 'Basic Reports'],
            },
            {
              name: 'Professional',
              price: market.saasPricingMonthly.professional,
              highlight: true,
              desc: 'Roll-based retailers and growing textile traders.',
              items: ['2 Branches · 6 Staff', 'Full Roll/Thaan Tracking', 'QR + 1D Barcode Labels', 'Multi-Method Checkout'],
            },
            {
              name: 'Business',
              price: market.saasPricingMonthly.business,
              desc: 'Multi-branch wholesalers and distributors.',
              items: ['10 Branches · 25 Staff', 'Warehouse Transfers', 'P&L & Tax Summary', 'CSV / Excel / PDF Export'],
            },
            {
              name: 'Enterprise',
              price: 0,
              desc: 'High-volume textile importers & trading groups.',
              items: ['Unlimited Branches', 'Custom Integrations', 'Dedicated Onboarding', 'Security & Audit Review'],
            },
          ].map((plan) => (
            <div
              key={plan.name}
              className={`rounded-xl p-5 border flex flex-col ${
                plan.highlight
                  ? 'border-[#1D4ED8] bg-blue-50/40 dark:bg-blue-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">{plan.name}</div>
              <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                {plan.price > 0 ? `${sym}${plan.price.toLocaleString('en-US')}` : 'Custom'}
                {plan.price > 0 && <span className="text-xs font-sans font-normal text-slate-500">/mo</span>}
              </div>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{plan.desc}</p>
              <ul className="mt-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 flex-1">
                {plan.items.map((item) => (
                  <li key={item}>· {item}</li>
                ))}
              </ul>
              <button
                onClick={() => {
                  if (plan.price > 0) {
                    handleSignInClick(plan.name);
                  } else {
                    setLeadType('enterprise');
                    navigateSection('contact', '/contact');
                  }
                }}
                disabled={signingIn}
                className={`mt-5 w-full py-2 rounded-lg text-xs font-semibold transition-colors ${
                  plan.highlight
                    ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                    : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {plan.price > 0 ? 'Start Free Trial' : 'Contact Team'}
              </button>
            </div>
          ))}
        </div>

        <p className="mt-6 text-[11px] text-slate-500 dark:text-slate-400">
          Note: Tax templates are configurable reference layouts and should be reviewed with a qualified local tax advisor before statutory filing. Payment gateways operate in verified manual mode until merchant credentials are configured server-side.
        </p>
      </section>

      {/* About & FAQs (CMS-Controlled) */}
      <section id="about" className="bg-slate-50 dark:bg-slate-900/50 border-y border-slate-200 dark:border-slate-800 py-16 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#1D4ED8] dark:text-blue-400">
              About FabricOS
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {cms.aboutHeadline || 'Dedicated Infrastructure for the Modern Textile Trade'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {cms.aboutBody ||
                'From busy wholesale markets in Dhaka, Surat, and Lahore to international textile distributors across the Gulf, UK, and US, FabricOS replaces paper roll ledgers with precise, cloud-synced operations engineered around real cutting-table workflows.'}
            </p>
            <div className="space-y-2 pt-2 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#1D4ED8]" />
                <span>{cms.contactEmail || 'support@fabricos.global'}</span>
              </div>
              {cms.contactPhone && (
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#1D4ED8]" />
                  <span>{cms.contactPhone}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#1D4ED8]" />
                <span>{cms.contactAddress || 'Serving South Asia, Gulf, Southeast Asia, UK & North America'}</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Frequently Asked Questions</h3>
            {faqs.map((faq, idx) => (
              <div
                key={faq.q}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full px-5 py-3.5 text-start flex items-center justify-between gap-3 text-sm font-medium text-slate-900 dark:text-white"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                  />
                </button>
                {openFaq === idx && (
                  <div className="px-5 pb-4 text-xs text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Book a Demo & Contact Form (Connected to Firestore `leads` -> Super Admin!) */}
      <section id="contact" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 scroll-mt-16">
        <div className="grid lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#1D4ED8] dark:text-blue-400">
              Sales & Demo Center
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Book a Live Demo or Contact Our Team
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Need multi-branch setup guidance, custom wholesale migration, or Enterprise invoicing? Send your request directly to our platform team—every inquiry is tracked in our Super Admin lead center.
            </p>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            {leadSubmitted ? (
              <div className="py-8 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <div className="text-base font-semibold text-slate-900 dark:text-white">
                  Inquiry Received
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Thank you for contacting FabricOS. Our team has logged your request and will reply to your email shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setLeadSubmitted(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleLeadSubmit} className="grid sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name *</label>
                  <input
                    required
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="e.g. Tariq Ahmed"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Work Email *</label>
                  <input
                    required
                    type="email"
                    value={leadEmail}
                    onChange={(e) => setLeadEmail(e.target.value)}
                    placeholder="name@shop.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Phone / WhatsApp</label>
                  <input
                    value={leadPhone}
                    onChange={(e) => setLeadPhone(e.target.value)}
                    placeholder="+880 / +91 / +92..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Shop / Company Name</label>
                  <input
                    value={leadCompany}
                    onChange={(e) => setLeadCompany(e.target.value)}
                    placeholder="e.g. Royal Fabrics"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Country</label>
                  <select
                    value={leadCountry}
                    onChange={(e) => setLeadCountry(e.target.value as CountryCode)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    {ALL_COUNTRY_CODES.map((c) => (
                      <option key={c} value={c}>{COUNTRY_CONFIGS[c].name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Inquiry Type</label>
                  <select
                    value={leadType}
                    onChange={(e) => setLeadType(e.target.value as LeadRecord['inquiryType'])}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="demo">Book a Demo</option>
                    <option value="contact">General Contact</option>
                    <option value="pricing">Pricing Question</option>
                    <option value="enterprise">Enterprise / Custom Setup</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Message *</label>
                  <textarea
                    required
                    rows={3}
                    value={leadMsg}
                    onChange={(e) => setLeadMsg(e.target.value)}
                    placeholder="Tell us about your branches, fabric categories, and how we can help..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                {leadError && (
                  <div className="sm:col-span-2 text-xs text-red-600 dark:text-red-400">{leadError}</div>
                )}
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={leadSending}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    {leadSending ? 'Submitting...' : 'Submit Request'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>{cms.footerNote || 'FabricOS · Smart Inventory. Smarter Fabric Business.'}</div>
          <div className="flex flex-wrap items-center gap-4">
            <span>Bangladesh · India · Pakistan · Nepal · Sri Lanka · UAE · Saudi Arabia · Malaysia · UK · US</span>
            {onOpenAdminPortal && (
              <button
                type="button"
                onClick={onOpenAdminPortal}
                className="font-medium text-slate-700 dark:text-slate-200 hover:text-[#1D4ED8] underline underline-offset-4 whitespace-nowrap"
              >
                Admin Portal
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Privacy-Conscious First-Party Analytics Consent Notice */}
      {consent === 'unset' && (
        <div className="fixed bottom-4 inset-x-4 max-w-2xl mx-auto z-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-slate-600 dark:text-slate-300 flex-1 min-w-[220px]">
            We use privacy-conscious, first-party session analytics (no IP storage, no third-party ad trackers) to measure site performance.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAnalyticsConsent('declined');
                setConsent('declined');
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={() => {
                setAnalyticsConsent('granted');
                setConsent('granted');
                recordSiteVisit('pageview', { path: window.location.pathname || '/', force: true }).catch(() => {});
              }}
              className="px-3 py-1.5 rounded-lg bg-[#0F1E36] dark:bg-[#1D4ED8] text-white font-medium"
            >
              Accept
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
