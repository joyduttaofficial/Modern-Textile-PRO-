import React from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthScreen, OnboardingScreen } from './components/AuthScreen.tsx';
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

const FabricOSRouter: React.FC = () => {
  const { authReady, firebaseUser, activeTenant, section, isSuperAdmin } = useApp();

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

  if (!firebaseUser) {
    return <AuthScreen />;
  }

  if (!activeTenant) {
    if (section === 'super_admin' && isSuperAdmin) {
      return (
        <AppShell>
          <SuperAdminView />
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
      {section === 'super_admin' && <SuperAdminView />}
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
