import React, { useState } from 'react';
import {
  BarChart3,
  Building2,
  CreditCard,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Settings,
  Shield,
  ShoppingCart,
  Sun,
  Truck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { tr } from '../lib/i18n.ts';
import type { NavSection } from '../lib/types.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface NavGroup {
  labelKey: string;
  items: { id: NavSection; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: 'navOperations',
    items: [
      { id: 'dashboard', icon: LayoutDashboard },
      { id: 'pos', icon: ShoppingCart },
      { id: 'returns', icon: RotateCcw },
    ],
  },
  {
    labelKey: 'navInventory',
    items: [
      { id: 'catalog', icon: Package },
      { id: 'rolls', icon: ScrollText },
      { id: 'purchases', icon: Truck },
      { id: 'warehouses', icon: Building2 },
    ],
  },
  {
    labelKey: 'navFinance',
    items: [
      { id: 'parties', icon: Users },
      { id: 'finance', icon: CreditCard },
      { id: 'reports', icon: BarChart3 },
    ],
  },
  {
    labelKey: 'navPlatform',
    items: [
      { id: 'staff', icon: Settings },
      { id: 'super_admin', icon: Shield, adminOnly: true },
    ],
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeTenant,
    tenants,
    selectTenant,
    activeRole,
    isSuperAdmin,
    section,
    setSection,
    lang,
    setLang,
    theme,
    setTheme,
    branchFilter,
    setBranchFilter,
    data,
    isOnline,
    offlineQueue,
    syncOfflineQueue,
    refreshWorkspace,
    loadingData,
    handleSignOut,
    firebaseUser,
  } = useApp();

  const [mobileOpen, setMobileOpen] = useState(false);

  const pendingOffline = offlineQueue.filter((q) => q.status === 'pending' || q.status === 'conflict').length;
  const unreadNotifs = data.notifications.filter((n) => !n.isRead).length;

  const renderNav = (onPick?: () => void) => (
    <div className="flex flex-col h-full bg-[#0F1E36] text-slate-200">
      <div className="px-5 py-4 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/icon.svg" alt="FabricOS" className="w-7 h-7 rounded-md shrink-0" />
          <span className="text-base font-bold text-white tracking-tight truncate">FabricOS</span>
        </div>
        {onPick && (
          <button onClick={onPick} className="text-slate-400 hover:text-white lg:hidden">
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {tenants.length > 0 && (
        <div className="px-4 py-3 border-b border-white/10">
          <select
            aria-label="Select business workspace"
            value={activeTenant?.id || ''}
            onChange={(e) => selectTenant(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-md bg-white/10 border border-white/10 text-xs font-medium text-white focus:outline-none"
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id} className="text-slate-900">
                {t.name}
              </option>
            ))}
          </select>
          <div className="mt-1.5 text-[11px] text-slate-400 flex items-center justify-between px-0.5 capitalize">
            <span>{activeRole.replace('_', ' ')}</span>
            <span>{activeTenant?.planId} · {activeTenant?.subscriptionStatus}</span>
          </div>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => !item.adminOnly || isSuperAdmin);
          if (!visibleItems.length) return null;
          return (
            <div key={group.labelKey}>
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400 tracking-wide">
                {tr(group.labelKey, lang)}
              </div>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setSection(item.id);
                        onPick?.();
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#1D4ED8] text-white'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{tr(item.id, lang)}</span>
                      {item.id === 'staff' && unreadNotifs > 0 && (
                        <span className="ml-auto text-[11px] font-mono text-amber-300 tabular-nums">
                          {unreadNotifs}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10">
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <div className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center text-xs font-semibold text-white shrink-0">
            {(firebaseUser?.displayName || firebaseUser?.email || 'U').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-white truncate">
              {firebaseUser?.displayName || 'Business Owner'}
            </div>
            <div className="text-[11px] text-slate-400 truncate">{firebaseUser?.email}</div>
          </div>
          <button
            onClick={handleSignOut}
            title={tr('signOut', lang)}
            className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-white/10"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {renderNav()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[260px] h-full shadow-2xl">{renderNav(() => setMobileOpen(false))}</div>
          <div className="flex-1 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 h-14 px-4 sm:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {tr(section, lang)}
            </div>
            {data.branches.length > 0 && section !== 'super_admin' && (
              <select
                aria-label="Filter by branch"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="hidden sm:block ml-2 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200"
              >
                <option value="all">{tr('allBranches', lang)}</option>
                {data.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                <WifiOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tr('offlineMode', lang)}</span>
              </span>
            )}
            {pendingOffline > 0 && isOnline && (
              <button
                onClick={syncOfflineQueue}
                className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-800 dark:text-amber-300 whitespace-nowrap"
              >
                {tr('syncNow', lang)} ({pendingOffline})
              </button>
            )}
            <PWAInstallButton />
            <button
              onClick={() => refreshWorkspace()}
              title={tr('refresh', lang)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>
            <button
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label="Toggle color theme"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
            {section !== 'pos' && (
              <button
                onClick={() => setSection('pos')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                {tr('openPos', lang)}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
