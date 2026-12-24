import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthScreen, OnboardingScreen } from './components/AuthScreen.tsx';
import { SuperAdminLogin } from './components/SuperAdminLogin.tsx';
import { AppShell } from './components/AppShell.tsx';
import { DashboardView } from './views/DashboardView.tsx';
import { CatalogView } from './views/CatalogView.tsx';
import { RollsView } from './views/RollsView.tsx';
import { POSView } from './views/POSView.tsx';
import { PartiesView } from './views/PartiesView.tsx';
import { PurchasesView } from './views/PurchasesView.tsx';
import { WarehousesView } from './views/WarehousesView.tsx';
import { FinanceView } from './views/FinanceView.tsx';
import { ReturnsView } from './views/ReturnsView.tsx';
import { ReportsView } from './views/ReportsView.tsx';
import { StaffSettingsView } from './views/StaffSettingsView.tsx';
import { SuperAdminView } from './views/SuperAdminView.tsx';
import { hasLoggedSessionPageview, markSessionPageviewLogged } from './lib/analytics.ts';
import { recordSiteVisit } from './lib/db.ts';

function detectAdminPortalRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.toLowerCase();
  const q = new URLSearchParams(window.location.search).get('portal');
  return (
    p === '/super-admin' ||
    p.startsWith('/super-admin/') ||
    p === '/admin' ||
    p === '/admin-login' ||
    q === 'admin'
  );
}

const FabricOSRouter: React.FC = () => {
  const { authReady, firebaseUser, activeTenant, section, setSection, isSuperAdmin } = useApp();
  const [adminPortal, setAdminPortal] = useState<boolean>(() => detectAdminPortalRoute());

  // Record one unique website visitor session event per browser session
  useEffect(() => {
    if (!hasLoggedSessionPageview()) {
      markSessionPageviewLogged();
      recordSiteVisit('pageview', { path: window.location.pathname || '/' }).catch(() => {});
    }
  }, []);

  // Sync browser back/forward navigation for /super-admin
  useEffect(() => {
    const onPop = () => setAdminPortal(detectAdminPortalRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Handle Stripe/SSLCommerz return parameters by jumping to billing tab
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment_status') && activeTenant) {
      setSection('staff');
    }
  }, [authReady, firebaseUser, activeTenant, setSection]);

  const openAdminPortal = () => {
    window.history.pushState({}, '', '/super-admin/login');
    setAdminPortal(true);
  };

  const exitAdminPortal = () => {
    window.history.pushState({}, '', '/');
    setAdminPortal(false);
    setSection('dashboard');
  };

  const enterAdminConsole = () => {
    window.history.pushState({}, '', '/super-admin/dashboard');
    setAdminPortal(true);
    setSection('super_admin');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-[#0B1220] gap-3">
        <img src="/icon.svg" alt="FabricOS" className="w-10 h-10 rounded-xl" />
        <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Loading FabricOS...
        </div>
      </div>
    );
  }

  // Dedicated Super Admin Login & Full-Screen Enterprise Console
  if (adminPortal) {
    if (!firebaseUser || !isSuperAdmin) {
      return (
        <SuperAdminLogin
          onBackToSite={exitAdminPortal}
          onEnterConsole={enterAdminConsole}
        />
      );
    }
    return <SuperAdminView onExitPortal={exitAdminPortal} standalone />;
  }

  if (!firebaseUser) {
    return <AuthScreen onOpenAdminPortal={openAdminPortal} />;
  }

  if (!activeTenant) {
    if (section === 'super_admin' && isSuperAdmin) {
      return (
        <AppShell>
          <SuperAdminView onExitPortal={exitAdminPortal} />
        </AppShell>
      );
    }
    return <OnboardingScreen />;
  }

  return (
    <AppShell>
      {section === 'dashboard' && <DashboardView />}
      {section === 'pos' && <POSView />}
      {section === 'catalog' && <CatalogView />}
      {section === 'rolls' && <RollsView />}
      {section === 'parties' && <PartiesView />}
      {section === 'purchases' && <PurchasesView />}
      {section === 'warehouses' && <WarehousesView />}
      {section === 'finance' && <FinanceView />}
      {section === 'returns' && <ReturnsView />}
      {section === 'reports' && <ReportsView />}
      {section === 'staff' && <StaffSettingsView />}
      {section === 'super_admin' && <SuperAdminView onExitPortal={exitAdminPortal} />}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <FabricOSRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
