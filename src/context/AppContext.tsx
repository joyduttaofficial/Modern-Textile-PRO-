import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle, SUPER_ADMIN_EMAIL, testConnection } from '../lib/firebase.ts';
import {
  acceptPendingInvitesForUser,
  completeSaleTransaction,
  loadPlans,
  loadUserTenants,
  loadWorkspaceSnapshot,
  syncUserProfile,
  updateUserPreferences,
  type WorkspaceSnapshot,
} from '../lib/db.ts';
import {
  listOfflineSales,
  loadCatalogSnapshot,
  removeOfflineSale,
  saveCatalogSnapshot,
  updateOfflineSale,
} from '../lib/offlineQueue.ts';
import { generateSafeId, isRtlLang, type Lang } from '../lib/math.ts';
import { getLangMeta, SUPPORTED_LANGUAGES } from '../lib/i18n.ts';
import { resolveTenantCountry, type CountryConfig } from '../lib/countries.ts';
import {
  DEFAULT_PLANS,
  ROLE_PERMISSIONS,
  type DatePreset,
  type NavSection,
  type OfflineQueuedSale,
  type RolePermissions,
  type SubscriptionPlan,
  type Tenant,
  type TenantRole,
  type UserProfile,
} from '../lib/types.ts';
import { ToastContainer, type ToastMessage } from '../components/Toast.tsx';
import { useOnlineStatus } from '../components/PWAInstallButton.tsx';

const EMPTY_SNAPSHOT: WorkspaceSnapshot = {
  members: [],
  branches: [],
  warehouses: [],
  products: [],
  variants: [],
  rolls: [],
  movements: [],
  customers: [],
  suppliers: [],
  sales: [],
  purchases: [],
  payments: [],
  expenses: [],
  returns: [],
  transfers: [],
  notifications: [],
  auditLogs: [],
};

interface AppContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isSuperAdmin: boolean;
  tenants: Tenant[];
  activeTenant: Tenant | null;
  activeRole: TenantRole;
  permissions: RolePermissions;
  plans: SubscriptionPlan[];
  data: WorkspaceSnapshot;
  loadingData: boolean;
  section: NavSection;
  setSection: (s: NavSection) => void;
  lang: Lang;
  setLang: (l: Lang) => void;
  isRtl: boolean;
  countryConfig: CountryConfig;
  theme: 'light' | 'dark';
  setTheme: (t: 'light' | 'dark') => void;
  branchFilter: string;
  setBranchFilter: (id: string) => void;
  datePreset: DatePreset;
  setDatePreset: (p: DatePreset) => void;
  customStartDate: string;
  setCustomStartDate: (d: string) => void;
  customEndDate: string;
  setCustomEndDate: (d: string) => void;
  isOnline: boolean;
  offlineQueue: OfflineQueuedSale[];
  syncOfflineQueue: () => Promise<void>;
  refreshWorkspace: (tenantOverride?: Tenant) => Promise<void>;
  refreshTenants: (selectTenantId?: string) => Promise<void>;
  selectTenant: (id: string) => Promise<void>;
  handleGoogleSignIn: () => Promise<void>;
  handleSignOut: () => Promise<void>;
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
  dismissOfflineItem: (key: string) => Promise<void>;
  refreshOfflineQueue: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [activeTenant, setActiveTenant] = useState<Tenant | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(DEFAULT_PLANS);
  const [data, setData] = useState<WorkspaceSnapshot>(EMPTY_SNAPSHOT);
  const [loadingData, setLoadingData] = useState(false);
  const [section, setSection] = useState<NavSection>('dashboard');
  const [lang, setLangState] = useState<Lang>('en');
  const [theme, setThemeState] = useState<'light' | 'dark'>('light');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('this_month');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedSale[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const isOnline = useOnlineStatus();

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = generateSafeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Apply theme, lang, html lang, and RTL dir attributes on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const meta = getLangMeta(lang);
    root.setAttribute('data-lang', lang);
    root.setAttribute('lang', meta.htmlLang);
    root.setAttribute('dir', meta.dir);
  }, [theme, lang]);

  // Honor initial ?lang= query param before sign-in
  useEffect(() => {
    const urlLang = new URLSearchParams(window.location.search).get('lang');
    if (urlLang && SUPPORTED_LANGUAGES.some((l) => l.code === urlLang)) {
      setLangState(urlLang as Lang);
    }
  }, []);

  // Startup connection check
  useEffect(() => {
    testConnection();
  }, []);

  const refreshOfflineQueue = useCallback(async () => {
    if (!activeTenant) {
      setOfflineQueue([]);
      return;
    }
    const items = await listOfflineSales(activeTenant.id);
    setOfflineQueue(items);
  }, [activeTenant]);

  const refreshWorkspace = useCallback(
    async (tenantOverride?: Tenant) => {
      const target = tenantOverride || activeTenant;
      if (!target) return;
      setLoadingData(true);
      try {
        if (!navigator.onLine) {
          const cached = await loadCatalogSnapshot<WorkspaceSnapshot>(target.id);
          if (cached) {
            setData(cached);
            notify('Loaded cached workspace data (offline mode).', 'info');
          }
          return;
        }
        const snap = await loadWorkspaceSnapshot(target.id);
        setData(snap);
        await saveCatalogSnapshot(target.id, snap as unknown as Record<string, unknown>);
        const queued = await listOfflineSales(target.id);
        setOfflineQueue(queued);
      } catch (err) {
        console.error('Failed loading workspace:', err);
        const cached = await loadCatalogSnapshot<WorkspaceSnapshot>(target.id);
        if (cached) {
          setData(cached);
        }
        notify('Could not refresh live workspace data.', 'error');
      } finally {
        setLoadingData(false);
      }
    },
    [activeTenant, notify]
  );

  const refreshTenants = useCallback(
    async (selectTenantId?: string) => {
      if (!profile) return;
      const list = await loadUserTenants(profile);
      setTenants(list);
      const chosen =
        list.find((t) => t.id === selectTenantId) ||
        list.find((t) => t.id === profile.activeTenantId) ||
        list[0] ||
        null;
      setActiveTenant(chosen);
      if (chosen) {
        await refreshWorkspace(chosen);
      } else {
        setData(EMPTY_SNAPSHOT);
      }
    },
    [profile, refreshWorkspace]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setTenants([]);
        setActiveTenant(null);
        setData(EMPTY_SNAPSHOT);
        setAuthReady(true);
        return;
      }
      try {
        const p = await syncUserProfile(
          user.uid,
          user.email || '',
          user.displayName || user.email?.split('@')[0] || 'Owner',
          user.photoURL || ''
        );

        // Auto-join any pending team invites matching this Google email or ?invite= link
        const urlParams = new URLSearchParams(window.location.search);
        const urlInviteId = urlParams.get('invite');
        const joinedIds = await acceptPendingInvitesForUser(p, urlInviteId);
        let activeProfile = p;
        if (joinedIds.length > 0) {
          activeProfile = {
            ...p,
            tenantIds: Array.from(new Set([...(p.tenantIds || []), ...joinedIds])),
            activeTenantId: joinedIds[0],
          };
          if (urlInviteId) {
            urlParams.delete('invite');
            const qs = urlParams.toString();
            window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
          }
          notify(`Joined ${joinedIds.length} invited shop workspace(s)!`, 'success');
        }

        setProfile(activeProfile);
        if (activeProfile.preferredLang) setLangState(activeProfile.preferredLang);
        if (activeProfile.preferredTheme) setThemeState(activeProfile.preferredTheme);
        const [tenantList, livePlans] = await Promise.all([
          loadUserTenants(activeProfile),
          loadPlans().catch(() => DEFAULT_PLANS),
        ]);
        setPlans(livePlans.length ? livePlans : DEFAULT_PLANS);
        setTenants(tenantList);
        const initialTenant =
          tenantList.find((t) => t.id === activeProfile.activeTenantId) || tenantList[0] || null;
        setActiveTenant(initialTenant);
        if (initialTenant) {
          setLoadingData(true);
          try {
            const snap = await loadWorkspaceSnapshot(initialTenant.id);
            setData(snap);
            await saveCatalogSnapshot(initialTenant.id, snap as unknown as Record<string, unknown>);
            const queued = await listOfflineSales(initialTenant.id);
            setOfflineQueue(queued);
          } finally {
            setLoadingData(false);
          }
        }
      } catch (err) {
        console.error('Initialization error:', err);
        notify('Account loaded with limited permissions. Please check your connection.', 'error');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [notify]);

  const setLang = useCallback(
    (next: Lang) => {
      setLangState(next);
      if (firebaseUser) {
        updateUserPreferences(firebaseUser.uid, { preferredLang: next }).catch(() => {});
      }
    },
    [firebaseUser]
  );

  const setTheme = useCallback(
    (next: 'light' | 'dark') => {
      setThemeState(next);
      if (firebaseUser) {
        updateUserPreferences(firebaseUser.uid, { preferredTheme: next }).catch(() => {});
      }
    },
    [firebaseUser]
  );

  const selectTenant = useCallback(
    async (id: string) => {
      const target = tenants.find((t) => t.id === id);
      if (!target) return;
      setActiveTenant(target);
      setBranchFilter('all');
      if (firebaseUser) {
        updateUserPreferences(firebaseUser.uid, { activeTenantId: id }).catch(() => {});
      }
      await refreshWorkspace(target);
    },
    [tenants, firebaseUser, refreshWorkspace]
  );

  const syncOfflineQueue = useCallback(async () => {
    if (!activeTenant || !navigator.onLine) return;
    const queued = await listOfflineSales(activeTenant.id);
    const pending = queued.filter((q) => q.status === 'pending');
    if (!pending.length) return;
    let syncedCount = 0;
    let conflictCount = 0;
    for (const item of pending) {
      try {
        await completeSaleTransaction({
          tenantId: activeTenant.id,
          invoicePrefix: activeTenant.invoicePrefix || 'INV',
          ...item.payload,
          idempotencyKey: item.idempotencyKey,
        });
        await removeOfflineSale(item.idempotencyKey);
        syncedCount += 1;
      } catch (err) {
        conflictCount += 1;
        await updateOfflineSale({
          ...item,
          status: 'conflict',
          conflictReason: err instanceof Error ? err.message : 'Stock conflict during sync',
        });
      }
    }
    await refreshWorkspace(activeTenant);
    if (syncedCount > 0) notify(`Synced ${syncedCount} offline sale(s).`, 'success');
    if (conflictCount > 0) notify(`${conflictCount} offline sale(s) flagged for review.`, 'error');
  }, [activeTenant, refreshWorkspace, notify]);

  useEffect(() => {
    if (isOnline && activeTenant && offlineQueue.some((q) => q.status === 'pending')) {
      syncOfflineQueue();
    }
  }, [isOnline, activeTenant, offlineQueue, syncOfflineQueue]);

  const dismissOfflineItem = useCallback(
    async (key: string) => {
      await removeOfflineSale(key);
      await refreshOfflineQueue();
    },
    [refreshOfflineQueue]
  );

  const handleGoogleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sign-in cancelled or failed.', 'error');
    }
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    await logOut();
    setSection('dashboard');
  }, []);

  const isSuperAdmin = Boolean(
    firebaseUser?.emailVerified && firebaseUser.email === SUPER_ADMIN_EMAIL
  );

  const activeRole: TenantRole = useMemo(() => {
    if (!activeTenant || !firebaseUser) return 'owner';
    if (activeTenant.ownerUid === firebaseUser.uid) return 'owner';
    const member = data.members.find((m) => m.uid === firebaseUser.uid);
    return member?.role || 'cashier';
  }, [activeTenant, firebaseUser, data.members]);

  const permissions = ROLE_PERMISSIONS[activeRole];

  const value: AppContextValue = {
    authReady,
    firebaseUser,
    profile,
    isSuperAdmin,
    tenants,
    activeTenant,
    activeRole,
    permissions,
    plans,
    data,
    loadingData,
    section,
    setSection,
    lang,
    setLang,
    isRtl: isRtlLang(lang),
    countryConfig: resolveTenantCountry(activeTenant),
    theme,
    setTheme,
    branchFilter,
    setBranchFilter,
    datePreset,
    setDatePreset,
    customStartDate,
    setCustomStartDate,
    customEndDate,
    setCustomEndDate,
    isOnline,
    offlineQueue,
    syncOfflineQueue,
    refreshWorkspace,
    refreshTenants,
    selectTenant,
    handleGoogleSignIn,
    handleSignOut,
    notify,
    dismissOfflineItem,
    refreshOfflineQueue,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
