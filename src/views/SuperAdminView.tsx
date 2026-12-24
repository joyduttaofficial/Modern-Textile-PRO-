import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  Activity,
  BarChart3,
  Building2,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Inbox,
  Layers,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  RefreshCw,
  ScrollText,
  Search,
  Server,
  Shield,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  adminUpdateTenantStatus,
  approveSubscriptionPayment,
  createCoupon,
  deleteCoupon,
  deleteLeadAdmin,
  deletePlatformAdminMember,
  loadPlatformAdminData,
  savePlan,
  savePlatformAdminMember,
  savePlatformSettings,
  toggleCouponActive,
  updateLeadAdmin,
  updateSupportTicketAdmin,
} from '../lib/db.ts';
import {
  ALL_COUNTRY_CODES,
  ALL_CURRENCY_CODES,
  COUNTRY_CONFIGS,
  CURRENCY_META,
  resolveTenantCountry,
  type CountryCode,
} from '../lib/countries.ts';
import { classifyTrafficSource, downloadCsv } from '../lib/analytics.ts';
import { PAYMENT_PROVIDER_ADAPTERS } from '../lib/paymentAdapters.ts';
import { SUPER_ADMIN_EMAIL } from '../lib/firebase.ts';
import type { CurrencyCode } from '../lib/math.ts';
import {
  DEFAULT_PLANS,
  type AuditLog,
  type Coupon,
  type LeadRecord,
  type PlatformAdminMember,
  type PlatformCmsContent,
  type PlatformSeoConfig,
  type PlatformSettings,
  type ReceivingAccountsConfig,
  type SiteVisit,
  type SubscriptionPayment,
  type SubscriptionPlan,
  type SupportTicket,
  type Tenant,
  type UserProfile,
} from '../lib/types.ts';
import { AdminCmsPanel } from '../components/admin/AdminCmsPanel.tsx';
import { AdminLeadsPanel } from '../components/admin/AdminLeadsPanel.tsx';
import { AdminPlatformPanel, type SystemHealthMetrics } from '../components/admin/AdminPlatformPanel.tsx';
import { RealtimeWorldMap } from '../components/admin/RealtimeWorldMap.tsx';

type AdminTab =
  | 'overview'
  | 'visitors'
  | 'cms'
  | 'leads'
  | 'users'
  | 'tenants'
  | 'plans'
  | 'payments'
  | 'tickets'
  | 'markets'
  | 'team'
  | 'health'
  | 'logs';

type DateRangeKey = 'today' | '7d' | '30d' | '90d' | 'all';

interface GatewayDiagnostics {
  gateways: Record<
    string,
    {
      configured: boolean;
      mode: string;
      readinessLabel?: string;
      currencies: string[];
      webhookConfigured?: boolean;
      sandbox?: boolean;
    }
  >;
  webhooks: {
    stripeUrl: string;
    sslcommerzUrl: string;
    recentEvents: Array<{
      id: string;
      provider: string;
      eventType: string;
      referenceId: string;
      amount: number;
      currency: string;
      status: string;
      verified: boolean;
      receivedAtIso: string;
    }>;
  };
  checkedAtIso: string;
}

function formatTs(val: unknown): string {
  if (!val) return '—';
  if (typeof val === 'string') return val.slice(0, 16).replace('T', ' ');
  if (typeof val === 'object' && val !== null) {
    const maybe = val as { seconds?: number; toDate?: () => Date };
    if (typeof maybe.toDate === 'function') {
      return maybe.toDate().toISOString().slice(0, 16).replace('T', ' ');
    }
    if (typeof maybe.seconds === 'number') {
      return new Date(maybe.seconds * 1000).toISOString().slice(0, 16).replace('T', ' ');
    }
  }
  return '—';
}

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string') return Date.parse(val) || 0;
  if (typeof val === 'object' && val !== null) {
    const maybe = val as { seconds?: number; toMillis?: () => number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

function rangeCutoffMs(range: DateRangeKey): number {
  const now = Date.now();
  if (range === 'today') {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    return d.getTime();
  }
  if (range === '7d') return now - 7 * 86400_000;
  if (range === '30d') return now - 30 * 86400_000;
  if (range === '90d') return now - 90 * 86400_000;
  return 0;
}

export const SuperAdminView: React.FC<{ onExitPortal?: () => void; standalone?: boolean }> = ({
  onExitPortal,
  standalone = false,
}) => {
  const { isSuperAdmin, firebaseUser, notify, theme, setTheme, handleSignOut } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');
  const [livePoll, setLivePoll] = useState(false);
  const [loading, setLoading] = useState(true);

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [visits, setVisits] = useState<SiteVisit[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(DEFAULT_PLANS);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [platformAdmins, setPlatformAdmins] = useState<PlatformAdminMember[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [diagnostics, setDiagnostics] = useState<GatewayDiagnostics | null>(null);
  const [health, setHealth] = useState<SystemHealthMetrics | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);

  // Inspection drawer (selected user or tenant)
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);

  // Filters & search
  const [visitSearch, setVisitSearch] = useState('');
  const [visitEventFilter, setVisitEventFilter] = useState<'all' | SiteVisit['eventType']>('all');
  const [userSearch, setUserSearch] = useState('');
  const [tenantSearch, setTenantSearch] = useState('');
  const [tenantStatusFilter, setTenantStatusFilter] = useState<'all' | Tenant['subscriptionStatus']>('all');
  const [payFilter, setPayFilter] = useState<'all' | SubscriptionPayment['status']>('all');
  const [logSearch, setLogSearch] = useState('');

  // Settings, CMS & SEO editors
  const [pricingCurr, setPricingCurr] = useState<CurrencyCode>('USD');
  const [enabledMarkets, setEnabledMarkets] = useState<Record<string, boolean>>({});
  const [receiving, setReceiving] = useState<ReceivingAccountsConfig>({});
  const [maintenanceBanner, setMaintenanceBanner] = useState('');
  const [cms, setCms] = useState<PlatformCmsContent>({});
  const [seo, setSeo] = useState<PlatformSeoConfig>({});
  const [savingSettings, setSavingSettings] = useState(false);

  // Coupon form
  const [cpnCode, setCpnCode] = useState('');
  const [cpnPct, setCpnPct] = useState('20');
  const [cpnExp, setCpnExp] = useState('2027-06-30');

  // Ticket replies
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});

  const loadDiagnostics = useCallback(async () => {
    if (!firebaseUser || !isSuperAdmin) return;
    setDiagLoading(true);
    try {
      const token = await firebaseUser.getIdToken();
      const [gResp, hResp] = await Promise.all([
        fetch('/api/admin/gateway-diagnostics', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/system-health', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (gResp.ok) setDiagnostics((await gResp.json()) as GatewayDiagnostics);
      if (hResp.ok) setHealth((await hResp.json()) as SystemHealthMetrics);
    } catch {
      // Backend diagnostics optional if offline
    } finally {
      setDiagLoading(false);
    }
  }, [firebaseUser, isSuperAdmin]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await loadPlatformAdminData();
      setTenants(res.tenants);
      setUsers(res.users);
      setVisits([...res.visits].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)));
      setPlans(res.plans.length ? res.plans : DEFAULT_PLANS);
      setCoupons(res.coupons);
      setPayments([...res.payments].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)));
      setTickets([...res.tickets].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)));
      setLogs([...res.logs].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)));
      setLeads([...res.leads].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)));
      setPlatformAdmins(res.platformAdmins);
      setSettings(res.settings);

      const mInit: Record<string, boolean> = {};
      ALL_COUNTRY_CODES.forEach((c) => {
        mInit[c] = res.settings?.enabledMarkets?.[c] ?? COUNTRY_CONFIGS[c].defaultEnabled;
      });
      setEnabledMarkets(mInit);
      setReceiving(res.settings?.receivingAccounts || {});
      setMaintenanceBanner(res.settings?.maintenanceBanner || '');
      setCms(res.settings?.cmsContent || {});
      setSeo(res.settings?.seoConfig || {});
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed loading platform records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (isSuperAdmin) {
      void load();
      void loadDiagnostics();
    }
  }, [isSuperAdmin, load, loadDiagnostics]);

  // Controlled 30s live polling when enabled
  useEffect(() => {
    if (!livePoll || !isSuperAdmin) return;
    const id = window.setInterval(() => {
      void load();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [livePoll, isSuperAdmin, load]);

  const cutoff = useMemo(() => rangeCutoffMs(dateRange), [dateRange]);
  const rangedVisits = useMemo(
    () => (cutoff > 0 ? visits.filter((v) => toMillis(v.createdAt) >= cutoff) : visits),
    [visits, cutoff]
  );
  const rangedPayments = useMemo(
    () => (cutoff > 0 ? payments.filter((p) => toMillis(p.createdAt) >= cutoff) : payments),
    [payments, cutoff]
  );
  const rangedUsers = useMemo(
    () => (cutoff > 0 ? users.filter((u) => toMillis(u.createdAt) >= cutoff) : users),
    [users, cutoff]
  );

  // Derived analytics
  const activeNowSessions = useMemo(() => {
    const fiveMinAgo = Date.now() - 5 * 60_000;
    return new Set(visits.filter((v) => toMillis(v.createdAt) >= fiveMinAgo).map((v) => v.sessionId)).size;
  }, [visits]);

  const uniqueSessions = useMemo(() => new Set(rangedVisits.map((v) => v.sessionId)).size, [rangedVisits]);
  const pageviewCount = useMemo(() => rangedVisits.filter((v) => v.eventType === 'pageview').length, [rangedVisits]);
  const pricingClicks = useMemo(() => rangedVisits.filter((v) => v.eventType === 'pricing_view').length, [rangedVisits]);
  const signinClicks = useMemo(() => rangedVisits.filter((v) => v.eventType === 'signin_click').length, [rangedVisits]);
  const demoSubmits = useMemo(() => rangedVisits.filter((v) => v.eventType === 'demo_submit' || v.eventType === 'contact_submit').length, [rangedVisits]);
  const conversionPct = useMemo(
    () => (uniqueSessions > 0 ? ((rangedUsers.length / uniqueSessions) * 100).toFixed(1) : '0.0'),
    [uniqueSessions, rangedUsers.length]
  );

  const activeSubs = tenants.filter((t) => t.subscriptionStatus === 'active').length;
  const trialSubs = tenants.filter((t) => t.subscriptionStatus === 'trial').length;
  const expiredSubs = tenants.filter((t) => t.subscriptionStatus === 'expired' || t.subscriptionStatus === 'suspended').length;
  const pendingPayments = payments.filter((p) => p.status === 'pending');
  const openTickets = tickets.filter((t) => t.status === 'open' || t.status === 'in_progress');
  const newLeads = leads.filter((l) => l.status === 'new');

  const collectedByCurrency = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of rangedPayments) {
      if (p.status !== 'approved') continue;
      const c = p.currency || 'BDT';
      const amt = p.amountMajor ?? p.amountBdt;
      map.set(c, (map.get(c) || 0) + amt);
    }
    return map;
  }, [rangedPayments]);

  const trafficBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of rangedVisits) {
      const cat = classifyTrafficSource(v.referrer, v.utmSource);
      map.set(cat, (map.get(cat) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [rangedVisits]);

  const browserBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of rangedVisits) {
      const b = v.browser || 'Unknown';
      map.set(b, (map.get(b) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [rangedVisits]);

  const byCountry = useMemo(() => {
    const map = new Map<CountryCode, { total: number; active: number; trial: number }>();
    for (const t of tenants) {
      const code = resolveTenantCountry(t).code;
      const cur = map.get(code) || { total: 0, active: 0, trial: 0 };
      cur.total += 1;
      if (t.subscriptionStatus === 'active') cur.active += 1;
      if (t.subscriptionStatus === 'trial') cur.trial += 1;
      map.set(code, cur);
    }
    return map;
  }, [tenants]);

  const trendData = useMemo(() => {
    const days: string[] = [];
    for (let i = 13; i >= 0; i -= 1) {
      days.push(new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10));
    }
    const visitMap = new Map<string, number>();
    const signupMap = new Map<string, number>();
    for (const v of visits) {
      if (v.eventType === 'pageview') visitMap.set(v.dateKey, (visitMap.get(v.dateKey) || 0) + 1);
      if (v.eventType === 'signup_complete') signupMap.set(v.dateKey, (signupMap.get(v.dateKey) || 0) + 1);
    }
    return days.map((d) => ({
      day: d.slice(5),
      visitors: visitMap.get(d) || 0,
      signups: signupMap.get(d) || 0,
    }));
  }, [visits]);

  const countryChartData = useMemo(
    () =>
      Array.from(byCountry.entries())
        .map(([code, stat]) => ({ country: code, businesses: stat.total }))
        .sort((a, b) => b.businesses - a.businesses)
        .slice(0, 8),
    [byCountry]
  );

  // Filtered table datasets
  const filteredVisits = useMemo(() => {
    const q = visitSearch.trim().toLowerCase();
    return rangedVisits.filter((v) => {
      if (visitEventFilter !== 'all' && v.eventType !== visitEventFilter) return false;
      if (!q) return true;
      return (
        v.path.toLowerCase().includes(q) ||
        v.referrer.toLowerCase().includes(q) ||
        (v.utmSource || '').toLowerCase().includes(q) ||
        (v.userEmail || '').toLowerCase().includes(q) ||
        v.countryHint.toLowerCase().includes(q) ||
        (v.browser || '').toLowerCase().includes(q)
      );
    });
  }, [rangedVisits, visitEventFilter, visitSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return [...users]
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
      .filter((u) => {
        if (!q) return true;
        return (
          u.email.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          (u.signupSource || '').toLowerCase().includes(q) ||
          (u.signupCountryHint || '').toLowerCase().includes(q)
        );
      });
  }, [users, userSearch]);

  const filteredTenants = useMemo(() => {
    const q = tenantSearch.trim().toLowerCase();
    return tenants.filter((t) => {
      if (tenantStatusFilter !== 'all' && t.subscriptionStatus !== tenantStatusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        (t.ownerEmail || '').toLowerCase().includes(q) ||
        (t.countryCode || '').toLowerCase().includes(q)
      );
    });
  }, [tenants, tenantSearch, tenantStatusFilter]);

  const filteredPayments = useMemo(
    () => payments.filter((p) => (payFilter === 'all' ? true : p.status === payFilter)),
    [payments, payFilter]
  );

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        (l.actorName || '').toLowerCase().includes(q)
      );
    });
  }, [logs, logSearch]);

  const saveGlobalSettings = async (nextMarkets?: Record<string, boolean>) => {
    setSavingSettings(true);
    try {
      await savePlatformSettings({
        enabledMarkets: nextMarkets || enabledMarkets,
        receivingAccounts: receiving,
        maintenanceBanner: maintenanceBanner.trim(),
        cmsContent: cms,
        seoConfig: seo,
        activeGatewayProviders: settings?.activeGatewayProviders || ['stripe', 'razorpay', 'sslcommerz', 'paypal'],
      });
      await load();
      notify('Platform settings & website content published.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed saving settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const copyText = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      notify('Copied to clipboard.', 'success');
    } catch {
      notify('Please copy manually.', 'info');
    }
  };

  const handleExportBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      platform: 'FabricOS Global SaaS',
      counts: {
        users: users.length,
        tenants: tenants.length,
        visits: visits.length,
        leads: leads.length,
        payments: payments.length,
        tickets: tickets.length,
        auditLogs: logs.length,
      },
      data: { users, tenants, plans, coupons, payments, tickets, leads, platformAdmins, logs, settings },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fabricos-platform-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Platform JSON snapshot downloaded.', 'success');
  };

  const handleRefundStripe = async (p: SubscriptionPayment) => {
    if (!firebaseUser) return;
    if (p.method === 'stripe' && p.referenceNo?.startsWith('pi_')) {
      try {
        const token = await firebaseUser.getIdToken();
        const resp = await fetch('/api/payments/refund-stripe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ paymentIntentId: p.referenceNo, reason: 'requested_by_customer' }),
        });
        const j = (await resp.json()) as { error?: string; refundId?: string };
        if (!resp.ok) {
          notify(j.error || 'Could not process automatic Stripe refund.', 'error');
          return;
        }
        await approveSubscriptionPayment(p, 'refunded', { refundReason: `Stripe refund ${j.refundId}` });
        await load();
        notify(`Stripe refund completed (${j.refundId}).`, 'success');
        return;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Refund API unreachable.', 'error');
        return;
      }
    }
    await approveSubscriptionPayment(p, 'refunded', { refundReason: 'Marked refunded manually by Super Admin' });
    await load();
    notify('Payment marked refunded in records.', 'info');
  };

  const navGroups: Array<{ group: string; items: Array<{ id: AdminTab; label: string; icon: React.FC<{ className?: string }>; count?: number }> }> = [
    {
      group: 'Overview',
      items: [
        { id: 'overview', label: 'Executive Dashboard', icon: BarChart3 },
        { id: 'visitors', label: 'Live Visitors & Funnel', icon: Activity, count: activeNowSessions || undefined },
      ],
    },
    {
      group: 'Website',
      items: [
        { id: 'cms', label: 'Pages, CMS & SEO', icon: FileText },
        { id: 'leads', label: 'Leads & Inquiries', icon: Inbox, count: newLeads.length || undefined },
      ],
    },
    {
      group: 'Customers',
      items: [
        { id: 'users', label: 'All Users & Signups', icon: Users, count: users.length || undefined },
        { id: 'tenants', label: 'Businesses (Tenants)', icon: Building2, count: tenants.length || undefined },
      ],
    },
    {
      group: 'Finance & Billing',
      items: [
        { id: 'payments', label: 'Payments & Gateways', icon: CreditCard, count: pendingPayments.length || undefined },
        { id: 'plans', label: 'Plans & Coupons', icon: Layers },
      ],
    },
    {
      group: 'Support',
      items: [{ id: 'tickets', label: 'Support Tickets', icon: MessageSquare, count: openTickets.length || undefined }],
    },
    {
      group: 'Platform',
      items: [
        { id: 'markets', label: 'Countries & Currencies', icon: Globe },
        { id: 'team', label: 'Admin Team & Roles', icon: Shield },
        { id: 'health', label: 'System Health & Backup', icon: Server },
        { id: 'logs', label: 'Security Audit Logs', icon: ScrollText },
      ],
    },
  ];

  if (!isSuperAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
        Platform Super Admin access requires a verified administrator account.
      </div>
    );
  }

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 h-16 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="FabricOS" className="w-7 h-7 rounded-lg" />
          <div>
            <div className="text-sm font-bold text-white leading-tight">FabricOS</div>
            <div className="text-[10px] text-slate-400">Super Admin</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1 text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((grp) => (
          <div key={grp.group} className="space-y-1">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {grp.group}
            </div>
            {grp.items.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25 text-slate-200">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-800 space-y-1.5 text-xs">
        {onExitPortal && (
          <button
            type="button"
            onClick={onExitPortal}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Public Website
          </button>
        )}
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-red-300"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  const mainContent = (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {standalone && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white capitalize">
              {navGroups.flatMap((g) => g.items).find((i) => i.id === tab)?.label || 'Super Admin'}
            </h1>
            <div className="text-xs text-slate-500">
              {firebaseUser?.email} · {byCountry.size} markets · {pendingPayments.length} pending payment(s) · {newLeads.length} new lead(s)
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as DateRangeKey)}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="all">All Time</option>
          </select>
          <button
            type="button"
            onClick={() => setLivePoll((v) => !v)}
            className={`px-3 py-2 rounded-lg border font-medium whitespace-nowrap ${
              livePoll
                ? 'border-emerald-500 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
            }`}
          >
            {livePoll ? 'Auto-Refresh: 30s' : 'Auto-Refresh: Off'}
          </button>
          <button
            type="button"
            onClick={() => {
              void load();
              void loadDiagnostics();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {standalone && (
            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Embedded tab bar fallback (only when rendered inside tenant AppShell) */}
      {!standalone && (
        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
          {navGroups.flatMap((g) => g.items).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
          Loading platform records...
        </div>
      ) : (
        <>
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: 'Active Now (5m)', value: String(activeNowSessions), sub: `${uniqueSessions} sessions in range` },
                  { label: 'Pageviews', value: String(pageviewCount), sub: `${demoSubmits} leads/demos` },
                  { label: 'Signed-Up Users', value: String(users.length), sub: `${conversionPct}% conversion` },
                  { label: 'Workspaces', value: String(tenants.length), sub: `${trialSubs} trial · ${expiredSubs} exp/susp` },
                  { label: 'Active Paid Subs', value: String(activeSubs), sub: `${byCountry.size} countries` },
                  { label: 'Open Queue', value: String(pendingPayments.length + openTickets.length), sub: `${pendingPayments.length} pay · ${openTickets.length} tkt` },
                ].map((k) => (
                  <div key={k.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="text-[11px] font-medium text-slate-500">{k.label}</div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">{k.value}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{k.sub}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Verified SaaS Subscription Revenue:</span>
                  {collectedByCurrency.size > 0 ? (
                    Array.from(collectedByCurrency.entries()).map(([curr, amt]) => (
                      <span key={curr} className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {curr} <strong>{CURRENCY_META[curr as CurrencyCode]?.symbol || ''}{amt.toLocaleString('en-US')}</strong>
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-500">No approved SaaS payments in this date range.</span>
                  )}
                </div>
                <span className="text-[11px] text-slate-400">Strictly separated from tenant fabric shop sales.</span>
              </div>

              <RealtimeWorldMap
                visits={visits}
                tenants={tenants}
                autoRefresh={livePoll}
                onToggleAutoRefresh={() => setLivePoll((v) => !v)}
              />

              <div className="grid lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">Traffic & Signups (Last 14 Days)</h3>
                  <p className="text-xs text-slate-500 mb-4">Daily pageviews compared with completed signups</p>
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                        <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Area type="monotone" dataKey="visitors" name="Pageviews" stroke="#1D4ED8" fill="#1D4ED8" fillOpacity={0.14} strokeWidth={2} />
                        <Area type="monotone" dataKey="signups" name="Signups" stroke="#0D9488" fill="#0D9488" fillOpacity={0.18} strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Conversion Funnel</h3>
                    <p className="text-xs text-slate-500">Actual recorded events</p>
                  </div>
                  <div className="space-y-3 text-xs">
                    {[
                      { label: 'Unique Sessions', val: uniqueSessions },
                      { label: 'Pricing Views', val: pricingClicks },
                      { label: 'Demo / Contact Leads', val: demoSubmits },
                      { label: 'Sign-In Clicks', val: signinClicks },
                      { label: 'Registered Users', val: rangedUsers.length },
                      { label: 'Active Paid Subs', val: activeSubs },
                    ].map((step) => {
                      const pct = uniqueSessions ? Math.min(100, Math.round((step.val / uniqueSessions) * 100)) : 0;
                      return (
                        <div key={step.label} className="space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-600 dark:text-slate-300">{step.label}</span>
                            <span className="font-mono tabular-nums font-semibold">{step.val} ({pct}%)</span>
                          </div>
                          <div className="h-1.5 w-full rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div className="h-full bg-[#1D4ED8] rounded" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Businesses by Country</h3>
                  {countryChartData.length === 0 ? (
                    <div className="h-[190px] flex items-center justify-center text-xs text-slate-500">No workspaces registered yet.</div>
                  ) : (
                    <div className="h-[190px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={countryChartData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                          <XAxis dataKey="country" tick={{ fontSize: 11 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="businesses" name="Businesses" fill="#0F1E36" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Signups</h3>
                    <button onClick={() => setTab('users')} className="text-xs text-[#1D4ED8] hover:underline">View all</button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {filteredUsers.slice(0, 5).map((u) => (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => setSelectedUser(u)}
                        className="w-full px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-start"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-white truncate">{u.displayName}</div>
                          <div className="font-mono text-[11px] text-slate-500 truncate">{u.email}</div>
                        </div>
                        <div className="text-end shrink-0 text-[11px] text-slate-500 font-mono">
                          <div>{u.signupCountryHint || 'GLOBAL'} · {u.signupSource || 'direct'}</div>
                          <div>{formatTs(u.createdAt)}</div>
                        </div>
                      </button>
                    ))}
                    {users.length === 0 && <div className="p-8 text-center text-slate-500">No user signups recorded yet.</div>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* LIVE VISITORS & FUNNEL */}
          {tab === 'visitors' && (
            <div className="space-y-5">
              <RealtimeWorldMap
                visits={visits}
                tenants={tenants}
                autoRefresh={livePoll}
                onToggleAutoRefresh={() => setLivePoll((v) => !v)}
              />

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-slate-500">Active Sessions (last 5m)</div>
                  <div className="text-2xl font-bold font-mono mt-1">{activeNowSessions}</div>
                  <div className="text-[11px] text-slate-400">Pseudonymous first-party sessions</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-slate-500 mb-1.5 font-medium">Traffic Sources</div>
                  <div className="space-y-1">
                    {trafficBreakdown.slice(0, 4).map(([src, cnt]) => (
                      <div key={src} className="flex justify-between font-mono text-[11px]">
                        <span className="text-slate-600 dark:text-slate-300">{src}</span>
                        <span>{cnt}</span>
                      </div>
                    ))}
                    {trafficBreakdown.length === 0 && <span className="text-slate-400">—</span>}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:col-span-2">
                  <div className="text-slate-500 mb-1.5 font-medium">Browsers Observed</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1">
                    {browserBreakdown.map(([b, cnt]) => (
                      <div key={b} className="flex justify-between font-mono text-[11px]">
                        <span className="text-slate-600 dark:text-slate-300">{b}</span>
                        <span>{cnt}</span>
                      </div>
                    ))}
                    {browserBreakdown.length === 0 && <span className="text-slate-400">—</span>}
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute start-2.5 top-2.5 text-slate-400" />
                      <input
                        value={visitSearch}
                        onChange={(e) => setVisitSearch(e.target.value)}
                        placeholder="Search path, referrer, browser, email..."
                        className="ps-8 pe-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-64"
                      />
                    </div>
                    <select
                      value={visitEventFilter}
                      onChange={(e) => setVisitEventFilter(e.target.value as typeof visitEventFilter)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="all">All events</option>
                      <option value="pageview">Pageviews</option>
                      <option value="features_view">Features views</option>
                      <option value="pricing_view">Pricing views</option>
                      <option value="plan_select">Plan selections</option>
                      <option value="signin_click">Sign-in clicks</option>
                      <option value="demo_submit">Demo requests</option>
                      <option value="contact_submit">Contact forms</option>
                      <option value="signup_complete">Signups</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'fabricos-visitors.csv',
                        ['Time', 'Event', 'Path', 'Source', 'Referrer', 'UTM', 'Device', 'Browser', 'OS', 'Country Hint', 'User'],
                        filteredVisits.map((v) => [
                          formatTs(v.createdAt),
                          v.eventType,
                          v.path,
                          classifyTrafficSource(v.referrer, v.utmSource),
                          v.referrer,
                          v.utmSource || '',
                          v.deviceType,
                          v.browser || '',
                          v.os || '',
                          v.countryHint,
                          v.userEmail || 'Anonymous',
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 text-start font-medium">Timestamp</th>
                        <th className="px-4 py-2.5 text-start font-medium">Event / Path</th>
                        <th className="px-4 py-2.5 text-start font-medium">Source</th>
                        <th className="px-4 py-2.5 text-start font-medium">Device / Browser</th>
                        <th className="px-4 py-2.5 text-start font-medium">Region / Lang</th>
                        <th className="px-4 py-2.5 text-start font-medium">Identity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredVisits.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">{formatTs(v.createdAt)}</td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium capitalize text-slate-900 dark:text-white">{v.eventType.replace('_', ' ')}</div>
                            <div className="font-mono text-[11px] text-slate-500">{v.path}</div>
                          </td>
                          <td className="px-4 py-2.5">
                            <div>{classifyTrafficSource(v.referrer, v.utmSource)} · {v.utmSource || v.referrer}</div>
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                            <span className="capitalize">{v.deviceType}</span> · {v.browser || '—'} / {v.os || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            {v.countryHint} · {v.language}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                            {v.userEmail || 'Anonymous session'}
                          </td>
                        </tr>
                      ))}
                      {filteredVisits.length === 0 && (
                        <tr><td colSpan={6} className="p-8 text-center text-slate-500">No visitor events match this filter.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* CMS & SEO */}
          {tab === 'cms' && (
            <AdminCmsPanel
              cms={cms}
              setCms={setCms}
              seo={seo}
              setSeo={setSeo}
              banner={maintenanceBanner}
              setBanner={setMaintenanceBanner}
              saving={savingSettings}
              onSave={() => saveGlobalSettings()}
            />
          )}

          {/* LEADS */}
          {tab === 'leads' && (
            <AdminLeadsPanel
              leads={leads}
              formatTs={formatTs}
              onUpdateLead={async (id, updates) => {
                await updateLeadAdmin(id, updates);
                await load();
                notify('Lead updated.', 'success');
              }}
              onDeleteLead={async (id) => {
                await deleteLeadAdmin(id);
                await load();
                notify('Lead deleted.', 'info');
              }}
            />
          )}

          {/* USERS */}
          {tab === 'users' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute start-2.5 top-2.5 text-slate-400" />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user name, email, source..."
                    className="ps-8 pe-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs w-64"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'fabricos-users.csv',
                      ['Name', 'Email', 'Joined', 'Last Login', 'Logins', 'Source', 'Country Hint', 'Timezone', 'Lang'],
                      filteredUsers.map((u) => [
                        u.displayName,
                        u.email,
                        formatTs(u.createdAt),
                        formatTs(u.lastLoginAt || u.updatedAt),
                        u.loginCount ?? 1,
                        u.signupSource || 'direct',
                        u.signupCountryHint || '',
                        u.signupTimezone || '',
                        u.preferredLang,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 text-start font-medium">User</th>
                      <th className="px-4 py-2.5 text-start font-medium">Source / Region</th>
                      <th className="px-4 py-2.5 text-start font-medium">Joined</th>
                      <th className="px-4 py-2.5 text-start font-medium">Last Login</th>
                      <th className="px-4 py-2.5 text-end font-medium">Logins</th>
                      <th className="px-4 py-2.5 text-end font-medium">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredUsers.map((u) => (
                      <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">{u.displayName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-600 dark:text-slate-300">
                          {u.signupSource || 'direct'} · {u.signupCountryHint || '—'} · {u.preferredLang}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{formatTs(u.createdAt)}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{formatTs(u.lastLoginAt || u.updatedAt)}</td>
                        <td className="px-4 py-3 text-end font-mono tabular-nums">{u.loginCount ?? 1}</td>
                        <td className="px-4 py-3 text-end">
                          <button
                            type="button"
                            onClick={() => setSelectedUser(u)}
                            className="text-[#1D4ED8] hover:underline font-medium"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TENANTS */}
          {tab === 'tenants' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 text-xs">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute start-2.5 top-2.5 text-slate-400" />
                  <input
                    value={tenantSearch}
                    onChange={(e) => setTenantSearch(e.target.value)}
                    placeholder="Search shop name, owner email, country..."
                    className="ps-8 pe-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-64"
                  />
                </div>
                <select
                  value={tenantStatusFilter}
                  onChange={(e) => setTenantStatusFilter(e.target.value as typeof tenantStatusFilter)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="all">All statuses</option>
                  <option value="trial">Trial</option>
                  <option value="active">Active</option>
                  <option value="expired">Expired</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 text-start font-medium">Business</th>
                      <th className="px-4 py-2.5 text-start font-medium">Country / Curr</th>
                      <th className="px-4 py-2.5 text-start font-medium">Owner</th>
                      <th className="px-4 py-2.5 text-start font-medium">Plan</th>
                      <th className="px-4 py-2.5 text-start font-medium">Status</th>
                      <th className="px-4 py-2.5 text-end font-medium">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredTenants.map((t) => {
                      const tc = resolveTenantCountry(t);
                      return (
                        <tr key={t.id}>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setSelectedTenant(t)}
                              className="font-medium text-slate-900 dark:text-white hover:text-[#1D4ED8] text-start"
                            >
                              {t.name}
                            </button>
                            <div className="text-[11px] text-slate-500">
                              {t.businessType}{t.deletionRequestedAt ? ' · Deletion requested' : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">{tc.code} · {t.currency}</td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{t.ownerEmail || t.ownerUid}</td>
                          <td className="px-4 py-3">
                            <select
                              value={t.planId}
                              onChange={async (e) => {
                                await adminUpdateTenantStatus(t.id, { planId: e.target.value });
                                await load();
                                notify(`Changed ${t.name} plan to ${e.target.value}.`, 'success');
                              }}
                              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 capitalize"
                            >
                              {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                          </td>
                          <td className="px-4 py-3 capitalize font-medium">{t.subscriptionStatus}</td>
                          <td className="px-4 py-3 text-end space-x-1.5 whitespace-nowrap">
                            <button
                              onClick={async () => {
                                await adminUpdateTenantStatus(t.id, { subscriptionStatus: 'active', isActive: true });
                                await load();
                                notify(`Activated ${t.name}`, 'success');
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white"
                            >
                              Activate
                            </button>
                            <button
                              onClick={async () => {
                                await adminUpdateTenantStatus(t.id, { subscriptionStatus: 'suspended', isActive: false });
                                await load();
                                notify(`Suspended ${t.name}`, 'info');
                              }}
                              className="px-2.5 py-1 rounded border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400"
                            >
                              Suspend
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PAYMENTS & GATEWAYS */}
          {tab === 'payments' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Payment Gateway Readiness (Server-Side)</h3>
                    <p className="text-xs text-slate-500">Add merchant keys in Settings → Secrets to switch any gateway from manual verification to live API checkout.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadDiagnostics()}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    {diagLoading ? 'Checking...' : 'Check Status'}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 text-start font-medium">Gateway</th>
                        <th className="px-4 py-2.5 text-start font-medium">Readiness Status</th>
                        <th className="px-4 py-2.5 text-start font-medium">Currencies</th>
                        <th className="px-4 py-2.5 text-start font-medium">Required Env Keys</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {[
                        { id: 'stripe', name: 'Stripe Checkout (Global)', keys: 'STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET' },
                        { id: 'razorpay', name: 'Razorpay (India)', keys: 'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET' },
                        { id: 'sslcommerz', name: 'SSLCommerz (Bangladesh)', keys: 'SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD' },
                        { id: 'paypal', name: 'PayPal (International)', keys: 'PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET' },
                      ].map((g) => {
                        const info = diagnostics?.gateways?.[g.id];
                        return (
                          <tr key={g.id}>
                            <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{g.name}</td>
                            <td className="px-4 py-3 font-mono text-[11px]">
                              <span className={info?.configured ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400'}>
                                {info?.readinessLabel || (info?.configured ? 'Live Credentials Verified' : 'Awaiting Credentials')}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{info?.currencies?.join(', ') || '—'}</td>
                            <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{g.keys}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {diagnostics?.webhooks && (
                  <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 grid md:grid-cols-2 gap-3 text-xs">
                    {[
                      { label: 'Stripe Webhook', url: diagnostics.webhooks.stripeUrl },
                      { label: 'SSLCommerz IPN', url: diagnostics.webhooks.sslcommerzUrl },
                    ].map((w) => (
                      <div key={w.label} className="flex items-center gap-2">
                        <span className="text-slate-500 shrink-0">{w.label}:</span>
                        <input readOnly value={w.url} className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px] min-w-0" />
                        <button type="button" onClick={() => void copyText(w.url)} className="p-1.5 rounded border border-slate-200 dark:border-slate-700">
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Official Receiving Accounts */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Manual Receiving Accounts</h3>
                  <p className="text-xs text-slate-500">Shown to tenants in Billing for bKash, Nagad, UPI, JazzCash, Easypaisa, and bank transfers.</p>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {(
                    [
                      ['bkashNumber', 'bKash Merchant / Personal'],
                      ['nagadNumber', 'Nagad Number'],
                      ['upiId', 'India UPI ID'],
                      ['jazzcashNumber', 'Pakistan JazzCash'],
                      ['easypaisaNumber', 'Pakistan Easypaisa'],
                      ['bankName', 'Bank Name'],
                      ['bankAccountName', 'Account Holder Name'],
                      ['bankAccountNo', 'Account / IBAN'],
                      ['bankRoutingOrSwift', 'Routing / SWIFT Code'],
                    ] as Array<[keyof ReceivingAccountsConfig, string]>
                  ).map(([field, label]) => (
                    <div key={field}>
                      <label className="block text-[11px] text-slate-500 mb-1">{label}</label>
                      <input
                        value={receiving[field] || ''}
                        onChange={(e) => setReceiving((prev) => ({ ...prev, [field]: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void saveGlobalSettings()}
                  className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium disabled:opacity-50"
                >
                  {savingSettings ? 'Saving...' : 'Save Receiving Accounts'}
                </button>
              </div>

              {/* Subscription Payments Queue & Reconciliation */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    SaaS Subscription Reconciliation ({filteredPayments.length})
                  </h3>
                  <div className="flex items-center gap-2 text-xs">
                    <select
                      value={payFilter}
                      onChange={(e) => setPayFilter(e.target.value as typeof payFilter)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="all">All statuses</option>
                      <option value="pending">Pending review</option>
                      <option value="approved">Approved</option>
                      <option value="failed">Failed</option>
                      <option value="refunded">Refunded</option>
                      <option value="rejected">Rejected</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          'fabricos-saas-payments.csv',
                          ['Date', 'Invoice', 'Tenant', 'Plan', 'Method', 'Reference', 'Currency', 'Amount', 'Status', 'Verified'],
                          filteredPayments.map((p) => [
                            formatTs(p.createdAt),
                            p.invoiceNo || '',
                            p.tenantName,
                            p.planId,
                            p.method,
                            p.referenceNo || '',
                            p.currency || 'BDT',
                            p.amountMajor ?? p.amountBdt,
                            p.status,
                            p.gatewayVerified ? 'Yes' : 'No',
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                    >
                      <Download className="w-3.5 h-3.5" /> CSV
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 text-start font-medium">Business / Invoice</th>
                        <th className="px-4 py-2.5 text-start font-medium">Plan & Method</th>
                        <th className="px-4 py-2.5 text-start font-medium">Reference</th>
                        <th className="px-4 py-2.5 text-end font-medium">Amount</th>
                        <th className="px-4 py-2.5 text-start font-medium">Status</th>
                        <th className="px-4 py-2.5 text-end font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredPayments.map((p) => {
                        const pCurr = (p.currency || 'BDT') as CurrencyCode;
                        const sym = CURRENCY_META[pCurr]?.symbol || '';
                        const amt = p.amountMajor ?? p.amountBdt;
                        return (
                          <tr key={p.id}>
                            <td className="px-4 py-3 font-medium">
                              {p.tenantName}
                              <div className="font-mono text-[11px] text-slate-400">
                                {p.invoiceNo || formatTs(p.createdAt)}
                              </div>
                            </td>
                            <td className="px-4 py-3 capitalize">{p.planId} · {p.method}</td>
                            <td className="px-4 py-3 font-mono text-[11px]">
                              {p.referenceNo || '—'}
                              {p.gatewayVerified && <div className="text-emerald-600 font-sans font-medium">Gateway Verified</div>}
                            </td>
                            <td className="px-4 py-3 text-end font-mono tabular-nums">{sym}{amt} ({pCurr})</td>
                            <td className="px-4 py-3 capitalize font-medium">{p.status}</td>
                            <td className="px-4 py-3 text-end space-x-1 whitespace-nowrap">
                              {p.status === 'pending' && (
                                <>
                                  <button
                                    onClick={async () => {
                                      await approveSubscriptionPayment(p, 'approved');
                                      await load();
                                      notify('Approved & workspace activated!', 'success');
                                    }}
                                    className="p-1.5 rounded bg-emerald-600 text-white"
                                    title="Approve"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={async () => {
                                      await approveSubscriptionPayment(p, 'rejected');
                                      await load();
                                      notify('Rejected.', 'info');
                                    }}
                                    className="p-1.5 rounded bg-red-600 text-white"
                                    title="Reject"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {p.status === 'approved' && (
                                <button
                                  onClick={() => void handleRefundStripe(p)}
                                  className="px-2 py-1 rounded border border-amber-300 text-amber-700 dark:text-amber-400 text-[11px]"
                                >
                                  Refund
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredPayments.length === 0 && (
                        <tr><td colSpan={6} className="p-8 text-center text-slate-500">No subscription payments found.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
                  All Regional Payment Adapters Registry (BD · IN · PK · Global)
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="px-4 py-2 text-start font-medium">Adapter</th>
                        <th className="px-4 py-2 text-start font-medium">Scope</th>
                        <th className="px-4 py-2 text-start font-medium">Markets</th>
                        <th className="px-4 py-2 text-start font-medium">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {Object.values(PAYMENT_PROVIDER_ADAPTERS).map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-2 font-medium">{a.name}</td>
                          <td className="px-4 py-2 capitalize text-slate-500">{a.scope.replace('_', ' ')}</td>
                          <td className="px-4 py-2 font-mono text-[11px]">{a.countries.join(', ')}</td>
                          <td className="px-4 py-2 text-slate-500">{a.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PLANS & COUPONS */}
          {tab === 'plans' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-slate-500 font-medium">Edit Regional Currency:</label>
                  <select
                    value={pricingCurr}
                    onChange={(e) => setPricingCurr(e.target.value as CurrencyCode)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  >
                    {ALL_CURRENCY_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {plans.map((p) => {
                    const curVal = p.regionalPrices?.[pricingCurr] ?? (pricingCurr === 'BDT' ? p.priceBdt : 0);
                    return (
                      <div key={`${p.id}-${pricingCurr}`} className="border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-2">
                        <div className="font-semibold text-sm">{p.name}</div>
                        <label className="block text-[10px] text-slate-500">Base BDT / mo</label>
                        <input
                          type="number"
                          defaultValue={p.priceBdt}
                          onBlur={async (e) => {
                            const val = Number(e.target.value) || 0;
                            if (val !== p.priceBdt) {
                              await savePlan({ ...p, priceBdt: val });
                              await load();
                              notify(`Saved ${p.name} BDT price`, 'success');
                            }
                          }}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                        />
                        <label className="block text-[10px] text-slate-500">{pricingCurr} Override / mo</label>
                        <input
                          type="number"
                          defaultValue={curVal}
                          onBlur={async (e) => {
                            const val = Number(e.target.value) || 0;
                            if (val !== curVal) {
                              await savePlan({ ...p, regionalPrices: { ...(p.regionalPrices || {}), [pricingCurr]: val } });
                              await load();
                              notify(`Saved ${p.name} ${pricingCurr} price`, 'success');
                            }
                          }}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
                <h3 className="text-sm font-semibold">Discount Coupons</h3>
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
                    <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 font-mono">
                      <span><strong>{c.code}</strong> · {c.discountPercent}% off · Exp {c.expiresAt}</span>
                      <div className="flex items-center gap-2 font-sans">
                        <button
                          onClick={async () => {
                            await toggleCouponActive(c.id, !c.isActive);
                            await load();
                          }}
                          className={`px-2 py-1 rounded text-[11px] font-medium ${c.isActive ? 'bg-emerald-600 text-white' : 'border border-slate-300 dark:border-slate-700 text-slate-500'}`}
                        >
                          {c.isActive ? 'Active' : 'Paused'}
                        </button>
                        <button
                          onClick={async () => {
                            await deleteCoupon(c.id);
                            await load();
                          }}
                          className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {coupons.length === 0 && <div className="py-4 text-slate-500">No coupons created yet.</div>}
                </div>
              </div>
            </div>
          )}

          {/* MARKETS */}
          {tab === 'markets' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 text-start font-medium">Country</th>
                    <th className="px-4 py-2.5 text-start font-medium">Currency / Tax</th>
                    <th className="px-4 py-2.5 text-start font-medium">Businesses</th>
                    <th className="px-4 py-2.5 text-start font-medium">Ref FX (1 USD)</th>
                    <th className="px-4 py-2.5 text-end font-medium">Availability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ALL_COUNTRY_CODES.map((code) => {
                    const c = COUNTRY_CONFIGS[code];
                    const stats = byCountry.get(code) || { total: 0, active: 0, trial: 0 };
                    const fx = CURRENCY_META[c.defaultCurrency]?.referenceRateToUsd ?? 1;
                    const isOn = enabledMarkets[code] !== false;
                    return (
                      <tr key={code}>
                        <td className="px-4 py-3 font-medium">{c.name} <span className="text-slate-400 font-mono">({c.code})</span></td>
                        <td className="px-4 py-3 text-slate-500"><span className="font-mono">{c.defaultCurrency}</span> · {c.tax.taxIdLabel}</td>
                        <td className="px-4 py-3 font-mono tabular-nums">{stats.total} ({stats.active} active)</td>
                        <td className="px-4 py-3 font-mono text-slate-500">{fx} {c.defaultCurrency}</td>
                        <td className="px-4 py-3 text-end">
                          <button
                            onClick={async () => {
                              const next = { ...enabledMarkets, [code]: !isOn };
                              setEnabledMarkets(next);
                              await saveGlobalSettings(next);
                            }}
                            className={`px-2.5 py-1 rounded font-medium ${isOn ? 'bg-emerald-600 text-white' : 'border border-slate-300 dark:border-slate-700 text-slate-500'}`}
                          >
                            {isOn ? 'Enabled' : 'Disabled'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* TICKETS */}
          {tab === 'tickets' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {tickets.map((t) => (
                <div key={t.id} className="p-5 space-y-2.5">
                  <div className="flex flex-wrap justify-between gap-2 font-semibold">
                    <span>{t.subject} · {t.tenantName}</span>
                    <span className="capitalize text-slate-500">{t.priority} · {t.status} · {formatTs(t.createdAt)}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{t.message}</p>
                  <textarea
                    rows={2}
                    placeholder="Write reply to tenant..."
                    value={ticketReplies[t.id] ?? t.adminReply ?? ''}
                    onChange={(e) => setTicketReplies((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        await updateSupportTicketAdmin(t.id, 'in_progress', ticketReplies[t.id] || 'Investigating your request.');
                        await load();
                        notify('Reply saved.', 'info');
                      }}
                      className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700"
                    >
                      Mark In Progress
                    </button>
                    <button
                      onClick={async () => {
                        await updateSupportTicketAdmin(t.id, 'resolved', ticketReplies[t.id] || 'Resolved by FabricOS platform team.');
                        await load();
                        notify('Ticket resolved.', 'success');
                      }}
                      className="px-3 py-1.5 rounded bg-[#0F1E36] text-white"
                    >
                      Mark Resolved
                    </button>
                  </div>
                </div>
              ))}
              {tickets.length === 0 && <div className="p-8 text-center text-slate-500">No support tickets.</div>}
            </div>
          )}

          {/* TEAM & ROLES */}
          {tab === 'team' && (
            <AdminPlatformPanel
              mode="team"
              admins={platformAdmins}
              primaryAdminEmail={SUPER_ADMIN_EMAIL}
              health={health}
              onRefreshHealth={loadDiagnostics}
              onExportBackupJson={handleExportBackup}
              onSaveAdmin={async (m) => {
                await savePlatformAdminMember(m);
                await load();
                notify(`Saved admin role for ${m.email}.`, 'success');
              }}
              onDeleteAdmin={async (id) => {
                await deletePlatformAdminMember(id);
                await load();
                notify('Admin record removed.', 'info');
              }}
            />
          )}

          {/* SYSTEM HEALTH */}
          {tab === 'health' && (
            <AdminPlatformPanel
              mode="health"
              admins={platformAdmins}
              primaryAdminEmail={SUPER_ADMIN_EMAIL}
              health={health}
              onRefreshHealth={loadDiagnostics}
              onExportBackupJson={handleExportBackup}
              onSaveAdmin={async () => {}}
              onDeleteAdmin={async () => {}}
            />
          )}

          {/* AUDIT LOGS */}
          {tab === 'logs' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800">
                <div className="relative w-64">
                  <Search className="w-3.5 h-3.5 absolute start-2.5 top-2.5 text-slate-400" />
                  <input
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Filter audit logs..."
                    className="ps-8 pe-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-full"
                  />
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLogs.map((l) => (
                  <div key={l.id} className="px-4 py-3 flex flex-wrap justify-between gap-2">
                    <div><span className="font-mono font-semibold text-slate-900 dark:text-white">{l.action}</span> · {l.summary}</div>
                    <span className="font-mono text-[11px] text-slate-400">{l.actorName} · {formatTs(l.createdAt)}</span>
                  </div>
                ))}
                {filteredLogs.length === 0 && <div className="p-8 text-center text-slate-500">No platform audit logs yet.</div>}
              </div>
            </div>
          )}
        </>
      )}

      {/* User Detail Slide-Over Drawer */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end" onClick={() => setSelectedUser(null)}>
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full overflow-y-auto p-6 space-y-5 shadow-2xl text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="text-base font-bold text-slate-900 dark:text-white">{selectedUser.displayName}</div>
                <div className="font-mono text-slate-500">{selectedUser.email}</div>
              </div>
              <button onClick={() => setSelectedUser(null)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><div className="text-slate-400">Signup Source</div><div className="font-medium mt-0.5">{selectedUser.signupSource || 'direct'}</div></div>
              <div><div className="text-slate-400">Region Hint</div><div className="font-mono mt-0.5">{selectedUser.signupCountryHint || 'GLOBAL'}</div></div>
              <div><div className="text-slate-400">Joined</div><div className="font-mono mt-0.5">{formatTs(selectedUser.createdAt)}</div></div>
              <div><div className="text-slate-400">Last Login</div><div className="font-mono mt-0.5">{formatTs(selectedUser.lastLoginAt || selectedUser.updatedAt)}</div></div>
              <div><div className="text-slate-400">Login Count</div><div className="font-mono mt-0.5">{selectedUser.loginCount ?? 1}</div></div>
              <div><div className="text-slate-400">Language</div><div className="font-mono mt-0.5">{selectedUser.preferredLang}</div></div>
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="font-semibold text-slate-900 dark:text-white">Linked Workspaces</div>
              {tenants
                .filter((t) => t.ownerUid === selectedUser.uid || (selectedUser.tenantIds || []).includes(t.id))
                .map((t) => (
                  <div key={t.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="font-medium">{t.name}</div>
                      <div className="text-[11px] text-slate-500">{t.planId} · {t.subscriptionStatus} · {t.currency}</div>
                    </div>
                    <button onClick={() => { setSelectedUser(null); setSelectedTenant(t); }} className="text-[#1D4ED8] hover:underline">Open</button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Tenant Detail Slide-Over Drawer */}
      {selectedTenant && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end" onClick={() => setSelectedTenant(null)}>
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full overflow-y-auto p-6 space-y-5 shadow-2xl text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="text-base font-bold text-slate-900 dark:text-white">{selectedTenant.name}</div>
                <div className="text-slate-500">{selectedTenant.businessType} · {selectedTenant.countryCode || 'BD'}</div>
              </div>
              <button onClick={() => setSelectedTenant(null)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><div className="text-slate-400">Owner</div><div className="font-mono mt-0.5 break-all">{selectedTenant.ownerEmail || selectedTenant.ownerUid}</div></div>
              <div><div className="text-slate-400">Plan / Status</div><div className="capitalize font-medium mt-0.5">{selectedTenant.planId} · {selectedTenant.subscriptionStatus}</div></div>
              <div><div className="text-slate-400">Currency</div><div className="font-mono mt-0.5">{selectedTenant.currency}</div></div>
              <div><div className="text-slate-400">Base Unit</div><div className="capitalize mt-0.5">{selectedTenant.defaultUnit}</div></div>
              <div><div className="text-slate-400">Phone</div><div className="font-mono mt-0.5">{selectedTenant.phone || '—'}</div></div>
              <div><div className="text-slate-400">Tax ID</div><div className="font-mono mt-0.5">{selectedTenant.taxRegistrationNo || '—'}</div></div>
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="font-semibold">Payment History</div>
              {payments.filter((p) => p.tenantId === selectedTenant.id).map((p) => (
                <div key={p.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between font-mono text-[11px]">
                  <span>{p.planId} · {p.method}</span>
                  <span className="capitalize">{p.currency || 'BDT'} {p.amountMajor ?? p.amountBdt} · {p.status}</span>
                </div>
              ))}
              {payments.filter((p) => p.tenantId === selectedTenant.id).length === 0 && (
                <div className="text-slate-400">No subscription payments recorded.</div>
              )}
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="font-semibold">Support Tickets</div>
              {tickets.filter((t) => t.tenantId === selectedTenant.id).map((t) => (
                <div key={t.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="font-medium">{t.subject}</div>
                  <div className="text-[11px] text-slate-500 capitalize">{t.priority} · {t.status}</div>
                </div>
              ))}
              {tickets.filter((t) => t.tenantId === selectedTenant.id).length === 0 && (
                <div className="text-slate-400">No tickets opened.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (!standalone) {
    return mainContent;
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-[#0A1426] border-e border-slate-800 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-64 bg-[#0A1426] h-full z-10">{renderSidebarContent()}</aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
        {mainContent}
      </main>
    </div>
  );
};
