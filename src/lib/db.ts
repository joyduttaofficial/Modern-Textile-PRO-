import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  arrayUnion,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import { captureVisitorTelemetry, getAnalyticsConsent, getSavedSignupSource } from './analytics.ts';
import {
  computeLineTotalPaisa,
  computeRollStatus,
  generateSafeId,
  METER_SCALE,
  todayDateKey,
  toPaisa,
  type CurrencyCode,
  type Lang,
  type UnitOfMeasure,
} from './math.ts';
import {
  SWATCH_IMAGES,
  type AuditLog,
  type Branch,
  type CheckoutPaymentMethod,
  type Coupon,
  type Customer,
  type ExchangeRateEntry,
  type Expense,
  type FabricRoll,
  type InventoryMovement,
  type LeadRecord,
  type LeadStatus,
  type NotificationItem,
  type Payment,
  type PaymentBreakdown,
  type PlatformAdminMember,
  type PlatformAdminRole,
  type PlatformSettings,
  type Product,
  type ProductVariant,
  type Purchase,
  type PurchaseLineItem,
  type ReturnRecord,
  type Sale,
  type SaleLineItem,
  type SiteVisit,
  type StockTransfer,
  type SubscriptionPayment,
  type SubscriptionPlan,
  type Supplier,
  type SupportTicket,
  type TeamInvite,
  type Tenant,
  type TenantMember,
  type TenantRole,
  type UserProfile,
  type Warehouse,
} from './types.ts';
import type { CountryCode, InvoiceTemplateId, PaymentMethodId } from './countries.ts';
import type { TaxBreakdownComponent, TaxRuleConfig } from './taxEngine.ts';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function actorMeta() {
  const u = auth.currentUser;
  return {
    uid: u?.uid ?? 'unknown',
    name: u?.displayName || u?.email?.split('@')[0] || 'Staff',
    email: u?.email || '',
  };
}

// -----------------------------------------------------------------------------
// User Profile
// -----------------------------------------------------------------------------
export async function recordSiteVisit(
  eventType: SiteVisit['eventType'],
  options?: { path?: string; userUid?: string; userEmail?: string; force?: boolean }
): Promise<void> {
  // Respect explicit analytics opt-out for anonymous browsing telemetry
  if (!options?.force && getAnalyticsConsent() === 'declined') return;
  const visitId = generateSafeId('vis');
  try {
    const t = captureVisitorTelemetry(eventType, options?.path);
    await setDoc(
      doc(db, 'siteVisits', visitId),
      stripUndefined({
        sessionId: t.sessionId,
        eventType: t.eventType,
        path: t.path,
        referrer: t.referrer,
        utmSource: t.utmSource || '',
        utmMedium: t.utmMedium || '',
        utmCampaign: t.utmCampaign || '',
        deviceType: t.deviceType,
        browser: t.browser,
        os: t.os,
        language: t.language,
        timezone: t.timezone,
        countryHint: t.countryHint,
        screenSize: t.screenSize,
        userUid: options?.userUid || undefined,
        userEmail: options?.userEmail || undefined,
        dateKey: todayDateKey(),
        createdAt: serverTimestamp(),
      })
    );
  } catch {
    // Non-blocking telemetry: never interrupt browsing or checkout
  }
}

export async function syncUserProfile(
  uid: string,
  email: string,
  displayName: string,
  photoURL?: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const t = captureVisitorTelemetry('signup_complete');
    if (!snap.exists()) {
      const signupSource = getSavedSignupSource();
      const payload = stripUndefined({
        uid,
        email,
        displayName: displayName || email.split('@')[0] || 'Owner',
        photoURL: photoURL || '',
        preferredLang: 'en' as Lang,
        preferredTheme: 'light' as const,
        tenantIds: [],
        loginCount: 1,
        signupSource,
        signupLanguage: t.language,
        signupTimezone: tz.slice(0, 60),
        signupCountryHint: t.countryHint,
        authProvider: 'google.com',
        lastLoginAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(ref, payload);
      // Record signup conversion & platform audit trail (non-blocking)
      recordSiteVisit('signup_complete', { path: '/signup', userUid: uid, userEmail: email }).catch(() => {});
      setDoc(doc(db, 'platformAuditLogs', generateSafeId('plog')), {
        action: 'USER_SIGNUP',
        entityType: 'user',
        entityId: uid,
        summary: `New user signed up: ${email} (source: ${signupSource}, ${t.countryHint})`.slice(0, 400),
        actorUid: uid,
        actorName: displayName || email.split('@')[0] || 'User',
        createdAt: serverTimestamp(),
      }).catch(() => {});
      return {
        uid,
        email,
        displayName: payload.displayName as string,
        photoURL: payload.photoURL as string,
        preferredLang: 'en',
        preferredTheme: 'light',
        tenantIds: [],
        loginCount: 1,
        signupSource,
        signupLanguage: t.language,
        signupTimezone: tz.slice(0, 60),
        signupCountryHint: t.countryHint,
        authProvider: 'google.com',
      };
    }
    const existing = snap.data() as UserProfile;
    // Update lastLoginAt & loginCount once per session
    try {
      const loginFlag = `fabricos_login_ping_${uid}`;
      if (!sessionStorage.getItem(loginFlag)) {
        sessionStorage.setItem(loginFlag, '1');
        updateDoc(ref, {
          lastLoginAt: serverTimestamp(),
          loginCount: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch {
      // Ignore sessionStorage errors
    }
    return existing;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<Pick<UserProfile, 'preferredLang' | 'preferredTheme' | 'activeTenantId'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...stripUndefined(updates),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// Workspace Bootstrapping & Loading
// -----------------------------------------------------------------------------
export async function loadUserTenants(profile: UserProfile): Promise<Tenant[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const results = new Map<string, Tenant>();
    // 1. Owned tenants query
    const ownedSnap = await getDocs(
      query(collection(db, 'tenants'), where('ownerUid', '==', uid), limit(10))
    );
    ownedSnap.forEach((d) => {
      results.set(d.id, { id: d.id, ...(d.data() as Omit<Tenant, 'id'>) });
    });
    // 2. Member tenants via profile.tenantIds
    const extraIds = (profile.tenantIds || []).filter((id) => !results.has(id)).slice(0, 10);
    for (const id of extraIds) {
      const snap = await getDoc(doc(db, 'tenants', id));
      if (snap.exists()) {
        results.set(snap.id, { id: snap.id, ...(snap.data() as Omit<Tenant, 'id'>) });
      }
    }
    return Array.from(results.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tenants');
  }
}

export async function createTenantWorkspace(params: {
  name: string;
  legalName?: string;
  businessType: string;
  branchName: string;
  countryCode?: CountryCode;
  phone: string;
  address: string;
  taxRegistrationNo?: string;
  taxRegistrationLabel?: string;
  currency: CurrencyCode;
  billingCurrency?: CurrencyCode;
  preferredLang?: Lang;
  timezone?: string;
  dateFormat?: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  numberFormat?: 'en-IN' | 'en-US' | 'en-GB';
  defaultUnit: UnitOfMeasure;
  enabledUnits?: UnitOfMeasure[];
  defaultRollStrategy: 'manual' | 'fifo';
  vatRatePercent: number;
  taxConfig?: TaxRuleConfig;
  invoiceTemplate?: InvoiceTemplateId;
  enabledPaymentMethods?: PaymentMethodId[];
  fiscalYearStartMonth?: number;
  planId: string;
}): Promise<Tenant> {
  const actor = actorMeta();
  const tenantId = generateSafeId('biz');
  const branchId = generateSafeId('br');
  const warehouseId = generateSafeId('wh');
  const trialEnd = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  try {
    const batch = writeBatch(db);
    const tenantData = stripUndefined({
      name: params.name.trim(),
      legalName: params.legalName?.trim() || params.name.trim(),
      businessType: params.businessType.trim(),
      ownerUid: actor.uid,
      ownerEmail: actor.email,
      countryCode: params.countryCode || 'BD',
      phone: params.phone.trim(),
      address: params.address.trim(),
      taxRegistrationNo: params.taxRegistrationNo?.trim() || '',
      taxRegistrationLabel: params.taxRegistrationLabel || 'Tax ID',
      currency: params.currency,
      billingCurrency: params.billingCurrency || params.currency,
      preferredLang: params.preferredLang || 'en',
      timezone: params.timezone || 'Asia/Dhaka',
      dateFormat: params.dateFormat || 'DD/MM/YYYY',
      numberFormat: params.numberFormat || 'en-IN',
      defaultUnit: params.defaultUnit,
      enabledUnits: params.enabledUnits,
      defaultRollStrategy: params.defaultRollStrategy,
      vatRatePercent: params.vatRatePercent || 0,
      taxConfig: params.taxConfig,
      invoiceTemplate: params.invoiceTemplate || 'international',
      enabledPaymentMethods: params.enabledPaymentMethods,
      fiscalYearStartMonth: params.fiscalYearStartMonth || 1,
      privacyPolicyVersion: '2026-12',
      privacyConsentAt: new Date().toISOString(),
      planId: params.planId || 'professional',
      subscriptionStatus: 'trial' as const,
      trialEndsAt: trialEnd,
      isActive: true,
      memberCount: 1,
      invoicePrefix: 'INV',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tenants', tenantId), tenantData);
    batch.set(doc(db, 'tenants', tenantId, 'members', actor.uid), {
      uid: actor.uid,
      email: actor.email,
      name: actor.name,
      role: 'owner' as TenantRole,
      branchId,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tenants', tenantId, 'branches', branchId), {
      name: params.branchName.trim() || 'Main Showroom',
      code: 'BR-01',
      address: params.address.trim(),
      phone: params.phone.trim(),
      isMain: true,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tenants', tenantId, 'warehouses', warehouseId), {
      name: 'Main Warehouse',
      code: 'WH-01',
      branchId,
      address: params.address.trim(),
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', actor.uid), {
      activeTenantId: tenantId,
      tenantIds: arrayUnion(tenantId),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { id: tenantId, ...(tenantData as unknown as Omit<Tenant, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}`);
  }
}

export interface WorkspaceSnapshot {
  members: TenantMember[];
  branches: Branch[];
  warehouses: Warehouse[];
  products: Product[];
  variants: ProductVariant[];
  rolls: FabricRoll[];
  movements: InventoryMovement[];
  customers: Customer[];
  suppliers: Supplier[];
  sales: Sale[];
  purchases: Purchase[];
  payments: Payment[];
  expenses: Expense[];
  returns: ReturnRecord[];
  transfers: StockTransfer[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
}

async function fetchSub<T>(tenantId: string, sub: string, max = 200): Promise<T[]> {
  const path = `tenants/${tenantId}/${sub}`;
  try {
    const snap = await getDocs(query(collection(db, 'tenants', tenantId, sub), limit(max)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadWorkspaceSnapshot(tenantId: string): Promise<WorkspaceSnapshot> {
  const [
    members,
    branches,
    warehouses,
    products,
    variants,
    rolls,
    movements,
    customers,
    suppliers,
    sales,
    purchases,
    payments,
    expenses,
    returns,
    transfers,
    notifications,
    auditLogs,
  ] = await Promise.all([
    fetchSub<TenantMember>(tenantId, 'members', 50),
    fetchSub<Branch>(tenantId, 'branches', 50),
    fetchSub<Warehouse>(tenantId, 'warehouses', 50),
    fetchSub<Product>(tenantId, 'products', 200),
    fetchSub<ProductVariant>(tenantId, 'variants', 300),
    fetchSub<FabricRoll>(tenantId, 'rolls', 300),
    fetchSub<InventoryMovement>(tenantId, 'movements', 300),
    fetchSub<Customer>(tenantId, 'customers', 200),
    fetchSub<Supplier>(tenantId, 'suppliers', 100),
    fetchSub<Sale>(tenantId, 'sales', 250),
    fetchSub<Purchase>(tenantId, 'purchases', 150),
    fetchSub<Payment>(tenantId, 'payments', 250),
    fetchSub<Expense>(tenantId, 'expenses', 200),
    fetchSub<ReturnRecord>(tenantId, 'returns', 150),
    fetchSub<StockTransfer>(tenantId, 'transfers', 150),
    fetchSub<NotificationItem>(tenantId, 'notifications', 60),
    fetchSub<AuditLog>(tenantId, 'auditLogs', 120),
  ]);

  return {
    members,
    branches,
    warehouses,
    products,
    variants,
    rolls,
    movements,
    customers,
    suppliers,
    sales,
    purchases,
    payments,
    expenses,
    returns,
    transfers,
    notifications,
    auditLogs,
  };
}

// -----------------------------------------------------------------------------
// Generic Audit Helper
// -----------------------------------------------------------------------------
async function writeAudit(
  tenantId: string,
  action: string,
  entityType: string,
  summary: string,
  entityId = ''
) {
  const actor = actorMeta();
  const id = generateSafeId('aud');
  await setDoc(doc(db, 'tenants', tenantId, 'auditLogs', id), {
    action,
    entityType,
    entityId,
    summary: summary.slice(0, 400),
    actorUid: actor.uid,
    actorName: actor.name,
    createdAt: serverTimestamp(),
  });
}

// -----------------------------------------------------------------------------
// Catalog & Variants
// -----------------------------------------------------------------------------
export async function saveProduct(
  tenantId: string,
  data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateSafeId('prod');
  const path = `tenants/${tenantId}/products/${id}`;
  try {
    const clean = stripUndefined({
      ...data,
      updatedAt: serverTimestamp(),
    });
    if (existingId) {
      await updateDoc(doc(db, 'tenants', tenantId, 'products', id), clean);
      await writeAudit(tenantId, 'UPDATE_PRODUCT', 'product', `Updated fabric ${data.name}`, id);
    } else {
      await setDoc(doc(db, 'tenants', tenantId, 'products', id), {
        ...clean,
        createdAt: serverTimestamp(),
      });
      await writeAudit(tenantId, 'CREATE_PRODUCT', 'product', `Added fabric ${data.name}`, id);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteProduct(tenantId: string, productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tenants', tenantId, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tenants/${tenantId}/products/${productId}`);
  }
}

export async function addVariant(
  tenantId: string,
  data: Omit<ProductVariant, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateSafeId('var');
  try {
    await setDoc(doc(db, 'tenants', tenantId, 'variants', id), {
      ...stripUndefined(data),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tenants/${tenantId}/variants/${id}`);
  }
}

// -----------------------------------------------------------------------------
// Roll / Thaan Inventory (Atomic!)
// -----------------------------------------------------------------------------
export async function createFabricRoll(
  tenantId: string,
  data: Omit<FabricRoll, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const actor = actorMeta();
  const rollId = generateSafeId('roll');
  const movId = generateSafeId('mov');
  const path = `tenants/${tenantId}/rolls/${rollId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tenants', tenantId, 'rolls', rollId), {
      ...stripUndefined(data),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tenants', tenantId, 'movements', movId), {
      rollId,
      rollCode: data.rollCode,
      productId: data.productId,
      productName: data.productName,
      type: 'PURCHASE_IN',
      deltaScaled: data.initialLengthScaled,
      beforeScaled: 0,
      afterScaled: data.remainingLengthScaled,
      referenceType: data.purchaseId ? 'purchase' : 'opening',
      referenceId: data.purchaseId || rollId,
      branchId: data.branchId,
      warehouseId: data.warehouseId,
      reason: data.notes || 'Initial roll created',
      actorUid: actor.uid,
      actorName: actor.name,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAudit(tenantId, 'CREATE_ROLL', 'roll', `Created ${data.rollCode} (${data.initialLengthScaled / METER_SCALE}m)`, rollId);
    return rollId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adjustRollLength(params: {
  tenantId: string;
  rollId: string;
  newRemainingScaled: number;
  type: 'ADJUSTMENT' | 'DAMAGE_OUT';
  reason: string;
}): Promise<void> {
  const actor = actorMeta();
  const rollRef = doc(db, 'tenants', params.tenantId, 'rolls', params.rollId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(rollRef);
      if (!snap.exists()) throw new Error('Roll not found');
      const roll = snap.data() as FabricRoll;
      if (params.newRemainingScaled < 0) {
        throw new Error('Remaining length cannot be negative');
      }
      const delta = params.newRemainingScaled - roll.remainingLengthScaled;
      const damaged =
        params.type === 'DAMAGE_OUT' && delta < 0
          ? (roll.damagedLengthScaled || 0) + Math.abs(delta)
          : roll.damagedLengthScaled || 0;
      const newStatus = computeRollStatus(
        params.newRemainingScaled,
        roll.initialLengthScaled,
        roll.lowThresholdScaled ?? 10 * METER_SCALE,
        params.type === 'DAMAGE_OUT'
      );
      tx.update(rollRef, {
        remainingLengthScaled: params.newRemainingScaled,
        damagedLengthScaled: damaged,
        status: newStatus,
        notes: params.reason.slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      const movId = generateSafeId('mov');
      tx.set(doc(db, 'tenants', params.tenantId, 'movements', movId), {
        rollId: params.rollId,
        rollCode: roll.rollCode,
        productId: roll.productId,
        productName: roll.productName,
        type: params.type,
        deltaScaled: delta,
        beforeScaled: roll.remainingLengthScaled,
        afterScaled: params.newRemainingScaled,
        referenceType: 'adjustment',
        referenceId: movId,
        branchId: roll.branchId,
        warehouseId: roll.warehouseId,
        reason: params.reason.slice(0, 300),
        actorUid: actor.uid,
        actorName: actor.name,
        createdAt: serverTimestamp(),
      });
    });
    await writeAudit(params.tenantId, params.type, 'roll', params.reason, params.rollId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tenants/${params.tenantId}/rolls/${params.rollId}`);
  }
}

export async function createStockTransfer(params: {
  tenantId: string;
  roll: FabricRoll;
  toWarehouseId: string;
  toBranchId: string;
  notes: string;
}): Promise<void> {
  const actor = actorMeta();
  const id = generateSafeId('trf');
  try {
    await setDoc(doc(db, 'tenants', params.tenantId, 'transfers', id), {
      rollId: params.roll.id,
      rollCode: params.roll.rollCode,
      productName: params.roll.productName,
      fromWarehouseId: params.roll.warehouseId,
      toWarehouseId: params.toWarehouseId,
      toBranchId: params.toBranchId,
      lengthScaled: params.roll.remainingLengthScaled,
      status: 'pending',
      notes: params.notes.slice(0, 300),
      actorUid: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tenants/${params.tenantId}/transfers/${id}`);
  }
}

export async function resolveStockTransfer(
  tenantId: string,
  transfer: StockTransfer,
  decision: 'approved' | 'rejected'
): Promise<void> {
  const actor = actorMeta();
  try {
    await runTransaction(db, async (tx) => {
      const trfRef = doc(db, 'tenants', tenantId, 'transfers', transfer.id);
      const rollRef = doc(db, 'tenants', tenantId, 'rolls', transfer.rollId);
      const rollSnap = await tx.get(rollRef);
      tx.update(trfRef, { status: decision, updatedAt: serverTimestamp() });
      if (decision === 'approved' && rollSnap.exists()) {
        const roll = rollSnap.data() as FabricRoll;
        tx.update(rollRef, {
          warehouseId: transfer.toWarehouseId,
          branchId: transfer.toBranchId,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'tenants', tenantId, 'movements', generateSafeId('mov')), {
          rollId: transfer.rollId,
          rollCode: roll.rollCode,
          productId: roll.productId,
          productName: roll.productName,
          type: 'TRANSFER_OUT',
          deltaScaled: 0,
          beforeScaled: roll.remainingLengthScaled,
          afterScaled: roll.remainingLengthScaled,
          referenceType: 'transfer',
          referenceId: transfer.id,
          branchId: roll.branchId,
          warehouseId: transfer.fromWarehouseId,
          reason: `Transferred to ${transfer.toWarehouseId}`,
          actorUid: actor.uid,
          actorName: actor.name,
          createdAt: serverTimestamp(),
        });
        tx.set(doc(db, 'tenants', tenantId, 'movements', generateSafeId('mov')), {
          rollId: transfer.rollId,
          rollCode: roll.rollCode,
          productId: roll.productId,
          productName: roll.productName,
          type: 'TRANSFER_IN',
          deltaScaled: 0,
          beforeScaled: roll.remainingLengthScaled,
          afterScaled: roll.remainingLengthScaled,
          referenceType: 'transfer',
          referenceId: transfer.id,
          branchId: transfer.toBranchId,
          warehouseId: transfer.toWarehouseId,
          reason: `Received from ${transfer.fromWarehouseId}`,
          actorUid: actor.uid,
          actorName: actor.name,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}/transfers/${transfer.id}`);
  }
}

// -----------------------------------------------------------------------------
// ATOMIC POS SALE & ROLL CUTTING TRANSACTION (Prevents Overselling!)
// -----------------------------------------------------------------------------
export async function completeSaleTransaction(params: {
  tenantId: string;
  invoicePrefix: string;
  branchId: string;
  customerId?: string;
  customerName?: string;
  saleType: 'retail' | 'wholesale';
  items: SaleLineItem[];
  discountPaisa: number;
  vatPaisa: number;
  deliveryPaisa: number;
  paidPaisa: number;
  paymentMethod: CheckoutPaymentMethod;
  paymentBreakdown?: PaymentBreakdown;
  currency?: CurrencyCode;
  invoiceTemplate?: InvoiceTemplateId;
  taxMode?: 'exclusive' | 'inclusive' | 'exempt';
  taxComponents?: TaxBreakdownComponent[];
  customerTaxId?: string;
  placeOfSupply?: string;
  notes?: string;
  idempotencyKey?: string;
}): Promise<Sale> {
  const actor = actorMeta();
  const subtotalPaisa = params.items.reduce((acc, it) => acc + it.lineTotalPaisa, 0);
  const costTotalPaisa = params.items.reduce(
    (acc, it) => acc + computeLineTotalPaisa(it.lengthScaled, it.costPerMPaisa),
    0
  );
  const totalPaisa = Math.max(0, subtotalPaisa - params.discountPaisa + params.vatPaisa + params.deliveryPaisa);
  const paidPaisa = Math.max(0, Math.min(totalPaisa, params.paidPaisa));
  const duePaisa = totalPaisa - paidPaisa;
  const dateKey = todayDateKey();
  const saleId = params.idempotencyKey ? params.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100) : generateSafeId('sale');
  const invoiceNo = `${params.invoicePrefix || 'INV'}-${Date.now().toString().slice(-6)}`;

  try {
    await runTransaction(db, async (tx) => {
      // Idempotency check
      const saleRef = doc(db, 'tenants', params.tenantId, 'sales', saleId);
      const existingSale = await tx.get(saleRef);
      if (existingSale.exists()) {
        return; // Already committed safely
      }

      // Group requested cuts per rollId so multi-line cuts on the same roll sum cleanly
      const cutsByRoll = new Map<string, number>();
      for (const item of params.items) {
        cutsByRoll.set(item.rollId, (cutsByRoll.get(item.rollId) || 0) + item.lengthScaled);
      }

      // Phase 1: READ ALL rolls & optional customer first (Firestore tx rule)
      const rollDocs = new Map<string, FabricRoll>();
      for (const rollId of cutsByRoll.keys()) {
        const rSnap = await tx.get(doc(db, 'tenants', params.tenantId, 'rolls', rollId));
        if (!rSnap.exists()) {
          throw new Error(`INSUFFICIENT_STOCK: Roll ${rollId} not found.`);
        }
        const roll = { id: rSnap.id, ...(rSnap.data() as Omit<FabricRoll, 'id'>) };
        const needed = cutsByRoll.get(rollId) || 0;
        if (roll.remainingLengthScaled < needed) {
          throw new Error(
            `INSUFFICIENT_STOCK: ${roll.rollCode} has only ${(roll.remainingLengthScaled / METER_SCALE).toFixed(2)}m left (requested ${(needed / METER_SCALE).toFixed(2)}m).`
          );
        }
        rollDocs.set(rollId, roll);
      }

      let customerData: Customer | null = null;
      if (params.customerId) {
        const cSnap = await tx.get(doc(db, 'tenants', params.tenantId, 'customers', params.customerId));
        if (cSnap.exists()) {
          customerData = { id: cSnap.id, ...(cSnap.data() as Omit<Customer, 'id'>) };
        }
      }

      // Phase 2: WRITE roll updates, immutable movement records, sale, payment, customer ledger
      for (const [rollId, cutScaled] of cutsByRoll.entries()) {
        const roll = rollDocs.get(rollId)!;
        const afterScaled = roll.remainingLengthScaled - cutScaled;
        const newStatus = computeRollStatus(
          afterScaled,
          roll.initialLengthScaled,
          roll.lowThresholdScaled ?? 10 * METER_SCALE
        );
        tx.update(doc(db, 'tenants', params.tenantId, 'rolls', rollId), {
          remainingLengthScaled: afterScaled,
          status: newStatus,
          updatedAt: serverTimestamp(),
        });

        const movId = generateSafeId('mov');
        tx.set(doc(db, 'tenants', params.tenantId, 'movements', movId), {
          rollId,
          rollCode: roll.rollCode,
          productId: roll.productId,
          productName: roll.productName,
          type: 'SALE_OUT',
          deltaScaled: -cutScaled,
          beforeScaled: roll.remainingLengthScaled,
          afterScaled,
          referenceType: 'sale',
          referenceId: saleId,
          branchId: params.branchId,
          warehouseId: roll.warehouseId,
          reason: `POS invoice ${invoiceNo}`,
          actorUid: actor.uid,
          actorName: actor.name,
          createdAt: serverTimestamp(),
        });

        if (newStatus === 'low' || newStatus === 'empty') {
          tx.set(doc(db, 'tenants', params.tenantId, 'notifications', generateSafeId('ntf')), {
            title: newStatus === 'empty' ? `Roll Exhausted: ${roll.rollCode}` : `Low Roll Alert: ${roll.rollCode}`,
            message: `${roll.productName} (${roll.rollCode}) has ${(afterScaled / METER_SCALE).toFixed(2)}m remaining.`,
            category: 'low_roll',
            isRead: false,
            createdAt: serverTimestamp(),
          });
        }
      }

      tx.set(saleRef, stripUndefined({
        invoiceNo,
        idempotencyKey: params.idempotencyKey || saleId,
        branchId: params.branchId,
        customerId: params.customerId || '',
        customerName: params.customerName || 'Walk-in Customer',
        saleType: params.saleType,
        items: params.items,
        subtotalPaisa,
        discountPaisa: params.discountPaisa,
        vatPaisa: params.vatPaisa,
        deliveryPaisa: params.deliveryPaisa,
        totalPaisa,
        costTotalPaisa,
        paidPaisa,
        duePaisa,
        paymentMethod: params.paymentMethod,
        paymentBreakdown: params.paymentMethod === 'mixed' && params.paymentBreakdown ? params.paymentBreakdown : undefined,
        currency: params.currency,
        invoiceTemplate: params.invoiceTemplate,
        taxMode: params.taxMode,
        taxComponents: params.taxComponents,
        customerTaxId: params.customerTaxId || undefined,
        placeOfSupply: params.placeOfSupply || undefined,
        status: 'completed',
        dateKey,
        actorUid: actor.uid,
        actorName: actor.name,
        notes: (params.notes || '').slice(0, 400),
        createdAt: serverTimestamp(),
      }));

      if (paidPaisa > 0) {
        const splitEntries =
          params.paymentMethod === 'mixed' && params.paymentBreakdown
            ? (Object.entries(params.paymentBreakdown) as Array<[PaymentMethodId, number | undefined]>)
                .filter(([, amt]) => (amt || 0) > 0)
            : [];

        if (splitEntries.length > 0) {
          for (const [method, amt] of splitEntries) {
            tx.set(doc(db, 'tenants', params.tenantId, 'payments', generateSafeId('pay')), {
              direction: 'in',
              partyType: params.customerId ? 'customer' : 'other',
              partyId: params.customerId || '',
              partyName: params.customerName || 'Walk-in Customer',
              referenceId: saleId,
              method,
              amountPaisa: Math.round(amt || 0),
              currency: params.currency || 'BDT',
              branchId: params.branchId,
              dateKey,
              notes: `Split (${method}) for ${invoiceNo}`,
              actorUid: actor.uid,
              createdAt: serverTimestamp(),
            });
          }
        } else {
          tx.set(doc(db, 'tenants', params.tenantId, 'payments', generateSafeId('pay')), {
            direction: 'in',
            partyType: params.customerId ? 'customer' : 'other',
            partyId: params.customerId || '',
            partyName: params.customerName || 'Walk-in Customer',
            referenceId: saleId,
            method: params.paymentMethod === 'mixed' || params.paymentMethod === 'due' ? 'cash' : params.paymentMethod,
            amountPaisa: paidPaisa,
            currency: params.currency || 'BDT',
            branchId: params.branchId,
            dateKey,
            notes: `Payment for ${invoiceNo}`,
            actorUid: actor.uid,
            createdAt: serverTimestamp(),
          });
        }
      }

      if (params.customerId && customerData) {
        tx.update(doc(db, 'tenants', params.tenantId, 'customers', params.customerId), {
          totalPurchasePaisa: customerData.totalPurchasePaisa + totalPaisa,
          totalPaidPaisa: customerData.totalPaidPaisa + paidPaisa,
          dueBalancePaisa: customerData.dueBalancePaisa + duePaisa,
          updatedAt: serverTimestamp(),
        });
      }
    });

    await writeAudit(
      params.tenantId,
      'COMPLETE_SALE',
      'sale',
      `Invoice ${invoiceNo} · ${params.items.length} roll cut(s)`,
      saleId
    );

    return {
      id: saleId,
      invoiceNo,
      idempotencyKey: params.idempotencyKey || saleId,
      branchId: params.branchId,
      customerId: params.customerId,
      customerName: params.customerName || 'Walk-in Customer',
      saleType: params.saleType,
      items: params.items,
      subtotalPaisa,
      discountPaisa: params.discountPaisa,
      vatPaisa: params.vatPaisa,
      deliveryPaisa: params.deliveryPaisa,
      totalPaisa,
      costTotalPaisa,
      paidPaisa,
      duePaisa,
      paymentMethod: params.paymentMethod,
      paymentBreakdown: params.paymentMethod === 'mixed' && params.paymentBreakdown ? params.paymentBreakdown : undefined,
      status: 'completed',
      dateKey,
      actorUid: actor.uid,
      actorName: actor.name,
      notes: params.notes,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('INSUFFICIENT_STOCK:')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `tenants/${params.tenantId}/sales/${saleId}`);
  }
}

// -----------------------------------------------------------------------------
// Customers & Suppliers & Payments
// -----------------------------------------------------------------------------
export async function saveCustomer(
  tenantId: string,
  data: Omit<Customer, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateSafeId('cust');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'tenants', tenantId, 'customers', id), {
        ...stripUndefined(data),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'tenants', tenantId, 'customers', id), {
        ...stripUndefined(data),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `tenants/${tenantId}/customers/${id}`);
  }
}

export async function saveSupplier(
  tenantId: string,
  data: Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateSafeId('sup');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'tenants', tenantId, 'suppliers', id), {
        ...stripUndefined(data),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'tenants', tenantId, 'suppliers', id), {
        ...stripUndefined(data),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `tenants/${tenantId}/suppliers/${id}`);
  }
}

export async function recordPartyPayment(params: {
  tenantId: string;
  partyType: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  amountPaisa: number;
  method: PaymentMethodId;
  currency?: CurrencyCode;
  branchId?: string;
  notes?: string;
}): Promise<void> {
  const actor = actorMeta();
  const payId = generateSafeId('pay');
  const col = params.partyType === 'customer' ? 'customers' : 'suppliers';
  try {
    await runTransaction(db, async (tx) => {
      const partyRef = doc(db, 'tenants', params.tenantId, col, params.partyId);
      const snap = await tx.get(partyRef);
      if (!snap.exists()) throw new Error('Party not found');
      const d = snap.data() as Customer | Supplier;
      tx.update(partyRef, {
        totalPaidPaisa: d.totalPaidPaisa + params.amountPaisa,
        dueBalancePaisa: d.dueBalancePaisa - params.amountPaisa,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'tenants', params.tenantId, 'payments', payId), stripUndefined({
        direction: params.partyType === 'customer' ? 'in' : 'out',
        partyType: params.partyType,
        partyId: params.partyId,
        partyName: params.partyName,
        referenceId: params.partyId,
        method: params.method,
        currency: params.currency,
        amountPaisa: params.amountPaisa,
        branchId: params.branchId || '',
        dateKey: todayDateKey(),
        notes: (params.notes || '').slice(0, 300),
        actorUid: actor.uid,
        createdAt: serverTimestamp(),
      }));
    });
    await writeAudit(
      params.tenantId,
      params.partyType === 'customer' ? 'COLLECT_PAYMENT' : 'SUPPLIER_PAYMENT',
      params.partyType,
      `${params.partyName} · ${params.method}`,
      payId
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tenants/${params.tenantId}/payments/${payId}`);
  }
}

// -----------------------------------------------------------------------------
// Purchases & Auto Roll Creation on Goods Receiving
// -----------------------------------------------------------------------------
export async function createAndReceivePurchase(params: {
  tenantId: string;
  supplierId: string;
  supplierName: string;
  branchId: string;
  warehouseId: string;
  items: PurchaseLineItem[];
  paidPaisa: number;
  receiveNow: boolean;
  existingRollCount: number;
  purchaseCurrency?: CurrencyCode;
  originalTotalPaisa?: number;
  exchangeRate?: number;
  exchangeRateDate?: string;
  reportingCurrency?: CurrencyCode;
  notes?: string;
}): Promise<string> {
  const actor = actorMeta();
  const poId = generateSafeId('po');
  const poNumber = `PO-${Date.now().toString().slice(-6)}`;
  const totalPaisa = params.items.reduce((s, it) => s + it.lineTotalPaisa, 0);
  const duePaisa = Math.max(0, totalPaisa - params.paidPaisa);
  const dateKey = todayDateKey();

  try {
    await runTransaction(db, async (tx) => {
      const supRef = doc(db, 'tenants', params.tenantId, 'suppliers', params.supplierId);
      const supSnap = await tx.get(supRef);
      const sup = supSnap.exists() ? (supSnap.data() as Supplier) : null;

      tx.set(doc(db, 'tenants', params.tenantId, 'purchases', poId), stripUndefined({
        poNumber,
        supplierId: params.supplierId,
        supplierName: params.supplierName,
        branchId: params.branchId,
        warehouseId: params.warehouseId,
        items: params.items.map((it) => ({
          ...it,
          receivedRolls: params.receiveNow ? it.rollCount : 0,
        })),
        totalPaisa,
        paidPaisa: params.paidPaisa,
        duePaisa,
        purchaseCurrency: params.purchaseCurrency,
        originalTotalPaisa: params.originalTotalPaisa,
        exchangeRate: params.exchangeRate,
        exchangeRateDate: params.exchangeRateDate,
        reportingCurrency: params.reportingCurrency,
        status: params.receiveNow ? 'received' : 'ordered',
        dateKey,
        actorUid: actor.uid,
        notes: (params.notes || '').slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));

      if (params.receiveNow) {
        let rollSeq = params.existingRollCount + 1;
        for (const item of params.items) {
          for (let i = 0; i < item.rollCount; i++) {
            const rollId = generateSafeId('roll');
            const rollCode = `ROLL-${String(rollSeq++).padStart(4, '0')}`;
            tx.set(doc(db, 'tenants', params.tenantId, 'rolls', rollId), {
              rollCode,
              barcode: `890${rollSeq}${Date.now().toString().slice(-4)}`,
              productId: item.productId,
              productName: item.productName,
              variantId: item.variantId || '',
              color: item.color || 'Standard',
              warehouseId: params.warehouseId,
              branchId: params.branchId,
              supplierId: params.supplierId,
              purchaseId: poId,
              initialLengthScaled: item.lengthPerRollScaled,
              remainingLengthScaled: item.lengthPerRollScaled,
              damagedLengthScaled: 0,
              baseUnit: 'meter',
              displayUnit: 'meter',
              costPerMPaisa: item.costPerMPaisa,
              retailPricePerMPaisa: Math.round(item.costPerMPaisa * 1.4),
              wholesalePricePerMPaisa: Math.round(item.costPerMPaisa * 1.2),
              lowThresholdScaled: 10 * METER_SCALE,
              purchaseDate: dateKey,
              status: 'full',
              notes: `Received via ${poNumber}`,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            tx.set(doc(db, 'tenants', params.tenantId, 'movements', generateSafeId('mov')), {
              rollId,
              rollCode,
              productId: item.productId,
              productName: item.productName,
              type: 'PURCHASE_IN',
              deltaScaled: item.lengthPerRollScaled,
              beforeScaled: 0,
              afterScaled: item.lengthPerRollScaled,
              referenceType: 'purchase',
              referenceId: poId,
              branchId: params.branchId,
              warehouseId: params.warehouseId,
              reason: `Goods received (${poNumber})`,
              actorUid: actor.uid,
              actorName: actor.name,
              createdAt: serverTimestamp(),
            });
          }
        }
      }

      if (sup) {
        tx.update(supRef, {
          totalPurchasePaisa: sup.totalPurchasePaisa + totalPaisa,
          totalPaidPaisa: sup.totalPaidPaisa + params.paidPaisa,
          dueBalancePaisa: sup.dueBalancePaisa + duePaisa,
          updatedAt: serverTimestamp(),
        });
      }

      if (params.paidPaisa > 0) {
        tx.set(doc(db, 'tenants', params.tenantId, 'payments', generateSafeId('pay')), {
          direction: 'out',
          partyType: 'supplier',
          partyId: params.supplierId,
          partyName: params.supplierName,
          referenceId: poId,
          method: 'bank',
          amountPaisa: params.paidPaisa,
          branchId: params.branchId,
          dateKey,
          notes: `Advance/payment for ${poNumber}`,
          actorUid: actor.uid,
          createdAt: serverTimestamp(),
        });
      }
    });
    await writeAudit(params.tenantId, 'CREATE_PURCHASE', 'purchase', `${poNumber} from ${params.supplierName}`, poId);
    return poId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tenants/${params.tenantId}/purchases/${poId}`);
  }
}

export async function receivePendingPurchase(
  tenantId: string,
  po: Purchase,
  existingRollCount: number
): Promise<void> {
  const actor = actorMeta();
  const dateKey = todayDateKey();
  try {
    await runTransaction(db, async (tx) => {
      let rollSeq = existingRollCount + 1;
      for (const item of po.items) {
        const remainingToReceive = Math.max(0, item.rollCount - (item.receivedRolls || 0));
        for (let i = 0; i < remainingToReceive; i++) {
          const rollId = generateSafeId('roll');
          const rollCode = `ROLL-${String(rollSeq++).padStart(4, '0')}`;
          tx.set(doc(db, 'tenants', tenantId, 'rolls', rollId), {
            rollCode,
            barcode: `890${rollSeq}${Date.now().toString().slice(-4)}`,
            productId: item.productId,
            productName: item.productName,
            variantId: item.variantId || '',
            color: item.color || 'Standard',
            warehouseId: po.warehouseId,
            branchId: po.branchId,
            supplierId: po.supplierId,
            purchaseId: po.id,
            initialLengthScaled: item.lengthPerRollScaled,
            remainingLengthScaled: item.lengthPerRollScaled,
            damagedLengthScaled: 0,
            baseUnit: 'meter',
            displayUnit: 'meter',
            costPerMPaisa: item.costPerMPaisa,
            retailPricePerMPaisa: Math.round(item.costPerMPaisa * 1.4),
            wholesalePricePerMPaisa: Math.round(item.costPerMPaisa * 1.2),
            lowThresholdScaled: 10 * METER_SCALE,
            purchaseDate: dateKey,
            status: 'full',
            notes: `Received via ${po.poNumber}`,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          tx.set(doc(db, 'tenants', tenantId, 'movements', generateSafeId('mov')), {
            rollId,
            rollCode,
            productId: item.productId,
            productName: item.productName,
            type: 'PURCHASE_IN',
            deltaScaled: item.lengthPerRollScaled,
            beforeScaled: 0,
            afterScaled: item.lengthPerRollScaled,
            referenceType: 'purchase',
            referenceId: po.id,
            branchId: po.branchId,
            warehouseId: po.warehouseId,
            reason: `Goods received (${po.poNumber})`,
            actorUid: actor.uid,
            actorName: actor.name,
            createdAt: serverTimestamp(),
          });
        }
      }
      tx.update(doc(db, 'tenants', tenantId, 'purchases', po.id), {
        items: po.items.map((it) => ({ ...it, receivedRolls: it.rollCount })),
        status: 'received',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}/purchases/${po.id}`);
  }
}

// -----------------------------------------------------------------------------
// Expenses & Non-sales Income
// -----------------------------------------------------------------------------
export async function addExpenseOrIncome(
  tenantId: string,
  data: Omit<Expense, 'id' | 'actorUid' | 'createdAt'>
): Promise<void> {
  const actor = actorMeta();
  const id = generateSafeId('exp');
  try {
    await setDoc(doc(db, 'tenants', tenantId, 'expenses', id), {
      ...stripUndefined(data),
      actorUid: actor.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tenants/${tenantId}/expenses/${id}`);
  }
}

export async function deleteExpense(tenantId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tenants', tenantId, 'expenses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tenants/${tenantId}/expenses/${id}`);
  }
}

// -----------------------------------------------------------------------------
// Returns & Condition-Based Restocking
// -----------------------------------------------------------------------------
export async function processReturnTransaction(params: {
  tenantId: string;
  returnType: 'sales_return' | 'purchase_return';
  referenceId?: string;
  referenceNo: string;
  rollId?: string;
  rollCode?: string;
  partyName: string;
  lengthScaled: number;
  refundPaisa: number;
  condition: 'resellable' | 'damaged';
  action: 'restock' | 'write_off' | 'exchange' | 'refund';
  reason: string;
}): Promise<void> {
  const actor = actorMeta();
  const retId = generateSafeId('ret');
  try {
    await runTransaction(db, async (tx) => {
      let roll: FabricRoll | null = null;
      if (params.rollId) {
        const snap = await tx.get(doc(db, 'tenants', params.tenantId, 'rolls', params.rollId));
        if (snap.exists()) {
          roll = { id: snap.id, ...(snap.data() as Omit<FabricRoll, 'id'>) };
        }
      }

      if (roll && params.returnType === 'sales_return' && params.condition === 'resellable' && (params.action === 'restock' || params.action === 'exchange')) {
        const afterScaled = roll.remainingLengthScaled + params.lengthScaled;
        tx.update(doc(db, 'tenants', params.tenantId, 'rolls', roll.id), {
          remainingLengthScaled: afterScaled,
          status: computeRollStatus(afterScaled, roll.initialLengthScaled, roll.lowThresholdScaled ?? 10 * METER_SCALE),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'tenants', params.tenantId, 'movements', generateSafeId('mov')), {
          rollId: roll.id,
          rollCode: roll.rollCode,
          productId: roll.productId,
          productName: roll.productName,
          type: 'RETURN_IN',
          deltaScaled: params.lengthScaled,
          beforeScaled: roll.remainingLengthScaled,
          afterScaled,
          referenceType: 'return',
          referenceId: retId,
          branchId: roll.branchId,
          warehouseId: roll.warehouseId,
          reason: `Resellable return: ${params.reason}`,
          actorUid: actor.uid,
          actorName: actor.name,
          createdAt: serverTimestamp(),
        });
      }

      if (roll && params.returnType === 'purchase_return' && roll.remainingLengthScaled >= params.lengthScaled) {
        const afterScaled = roll.remainingLengthScaled - params.lengthScaled;
        tx.update(doc(db, 'tenants', params.tenantId, 'rolls', roll.id), {
          remainingLengthScaled: afterScaled,
          status: computeRollStatus(afterScaled, roll.initialLengthScaled, roll.lowThresholdScaled ?? 10 * METER_SCALE),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'tenants', params.tenantId, 'movements', generateSafeId('mov')), {
          rollId: roll.id,
          rollCode: roll.rollCode,
          productId: roll.productId,
          productName: roll.productName,
          type: 'DAMAGE_OUT',
          deltaScaled: -params.lengthScaled,
          beforeScaled: roll.remainingLengthScaled,
          afterScaled,
          referenceType: 'purchase_return',
          referenceId: retId,
          branchId: roll.branchId,
          warehouseId: roll.warehouseId,
          reason: `Returned to supplier: ${params.reason}`,
          actorUid: actor.uid,
          actorName: actor.name,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'tenants', params.tenantId, 'returns', retId), stripUndefined({
        returnType: params.returnType,
        referenceId: params.referenceId || '',
        referenceNo: params.referenceNo,
        rollId: params.rollId || '',
        rollCode: params.rollCode || '',
        partyName: params.partyName,
        lengthScaled: params.lengthScaled,
        refundPaisa: params.refundPaisa,
        condition: params.condition,
        action: params.action,
        reason: params.reason.slice(0, 300),
        status: 'approved',
        dateKey: todayDateKey(),
        actorUid: actor.uid,
        createdAt: serverTimestamp(),
      }));
    });
    await writeAudit(params.tenantId, 'PROCESS_RETURN', 'return', `${params.referenceNo} · ${params.condition}`, retId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tenants/${params.tenantId}/returns/${retId}`);
  }
}

// -----------------------------------------------------------------------------
// Branches, Warehouses, Team, Settings, Notifications
// -----------------------------------------------------------------------------
export async function addBranch(tenantId: string, name: string, code: string, address: string, phone: string) {
  const id = generateSafeId('br');
  try {
    await setDoc(doc(db, 'tenants', tenantId, 'branches', id), {
      name, code, address, phone, isMain: false, isActive: true,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tenants/${tenantId}/branches/${id}`);
  }
}

export async function addWarehouse(tenantId: string, name: string, code: string, branchId: string, address: string) {
  const id = generateSafeId('wh');
  try {
    await setDoc(doc(db, 'tenants', tenantId, 'warehouses', id), {
      name, code, branchId, address, isActive: true,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tenants/${tenantId}/warehouses/${id}`);
  }
}

export async function saveTenantMember(
  tenantId: string,
  memberUid: string,
  data: { email: string; name: string; role: TenantRole; branchId?: string; isActive: boolean },
  isUpdate: boolean
) {
  const path = `tenants/${tenantId}/members/${memberUid}`;
  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'tenants', tenantId, 'members', memberUid), {
        name: data.name,
        role: data.role,
        branchId: data.branchId || '',
        isActive: data.isActive,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'tenants', tenantId, 'members', memberUid), {
        uid: memberUid,
        email: data.email,
        name: data.name,
        role: data.role,
        branchId: data.branchId || '',
        isActive: data.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateTenantSettings(
  tenantId: string,
  updates: Partial<
    Pick<
      Tenant,
      | 'name'
      | 'legalName'
      | 'businessType'
      | 'countryCode'
      | 'phone'
      | 'address'
      | 'taxRegistrationNo'
      | 'taxRegistrationLabel'
      | 'currency'
      | 'billingCurrency'
      | 'preferredLang'
      | 'timezone'
      | 'dateFormat'
      | 'numberFormat'
      | 'defaultUnit'
      | 'enabledUnits'
      | 'defaultRollStrategy'
      | 'vatRatePercent'
      | 'taxConfig'
      | 'invoiceTemplate'
      | 'enabledPaymentMethods'
      | 'fiscalYearStartMonth'
      | 'invoicePrefix'
      | 'deletionRequestedAt'
    >
  > & { exchangeRates?: ExchangeRateEntry[] }
) {
  try {
    await updateDoc(doc(db, 'tenants', tenantId), {
      ...stripUndefined(updates as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tenants/${tenantId}`);
  }
}

export async function markNotificationRead(tenantId: string, notificationId: string) {
  try {
    await updateDoc(doc(db, 'tenants', tenantId, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tenants/${tenantId}/notifications/${notificationId}`);
  }
}

// -----------------------------------------------------------------------------
// Platform SaaS Admin & Billing
// -----------------------------------------------------------------------------
export async function loadPlans(): Promise<SubscriptionPlan[]> {
  try {
    const snap = await getDocs(query(collection(db, 'plans'), limit(20)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPlan, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'plans');
  }
}

export async function savePlan(plan: SubscriptionPlan) {
  try {
    await setDoc(doc(db, 'plans', plan.id), stripUndefined({
      name: plan.name,
      nameBn: plan.nameBn || '',
      priceBdt: plan.priceBdt,
      billingCycle: plan.billingCycle,
      maxBranches: plan.maxBranches,
      maxUsers: plan.maxUsers,
      rollTracking: plan.rollTracking,
      reportsExport: plan.reportsExport,
      isActive: plan.isActive,
      features: plan.features.slice(0, 12),
      regionalPrices: plan.regionalPrices,
      updatedAt: serverTimestamp(),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `plans/${plan.id}`);
  }
}

export async function loadPlatformSettings(): Promise<PlatformSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'global'));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<PlatformSettings, 'id'>) };
  } catch {
    return null;
  }
}

export async function savePlatformSettings(
  updates: Omit<PlatformSettings, 'id' | 'updatedAt' | 'updatedBy'>
): Promise<void> {
  const actor = actorMeta();
  try {
    await setDoc(
      doc(db, 'platformSettings', 'global'),
      stripUndefined({
        enabledMarkets: updates.enabledMarkets,
        activeGatewayProviders: updates.activeGatewayProviders,
        receivingAccounts: updates.receivingAccounts,
        maintenanceBanner: updates.maintenanceBanner,
        cmsContent: updates.cmsContent,
        seoConfig: updates.seoConfig,
        updatedBy: actor.email || actor.uid,
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    await setDoc(doc(db, 'platformAuditLogs', generateSafeId('plog')), {
      action: 'UPDATE_PLATFORM_SETTINGS',
      entityType: 'platformSettings',
      entityId: 'global',
      summary: 'Updated global market availability, CMS content, SEO, or payment gateway receiving settings.',
      actorUid: actor.uid,
      actorName: actor.name,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/global');
  }
}

export async function loadMySubscriptionPayments(): Promise<SubscriptionPayment[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'subscriptionPayments'), where('submittedBy', '==', uid), limit(50))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPayment, 'id'>) }));
  } catch {
    return [];
  }
}

export async function submitPublicLead(params: {
  name: string;
  email: string;
  phone?: string;
  country?: string;
  company?: string;
  inquiryType: LeadRecord['inquiryType'];
  message: string;
  source?: string;
}): Promise<string> {
  const id = generateSafeId('lead');
  try {
    await setDoc(
      doc(db, 'leads', id),
      stripUndefined({
        name: params.name.trim().slice(0, 120),
        email: params.email.trim().toLowerCase().slice(0, 180),
        phone: (params.phone || '').trim().slice(0, 40),
        country: (params.country || '').trim().slice(0, 16),
        company: (params.company || '').trim().slice(0, 140),
        inquiryType: params.inquiryType,
        message: params.message.trim().slice(0, 1500),
        source: (params.source || getSavedSignupSource() || 'website').slice(0, 80),
        status: 'new' as LeadStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    recordSiteVisit(
      params.inquiryType === 'demo' ? 'demo_submit' : 'contact_submit',
      { path: params.inquiryType === 'demo' ? '/demo' : '/contact', force: true }
    ).catch(() => {});
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leads/${id}`);
  }
}

export async function updateLeadAdmin(
  leadId: string,
  updates: Partial<Pick<LeadRecord, 'status' | 'assignedTo' | 'internalNotes'>>
): Promise<void> {
  const actor = actorMeta();
  try {
    await updateDoc(doc(db, 'leads', leadId), {
      ...stripUndefined(updates),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'platformAuditLogs', generateSafeId('plog')), {
      action: 'UPDATE_LEAD',
      entityType: 'lead',
      entityId: leadId,
      summary: `Updated lead ${leadId}: ${Object.keys(updates).join(', ')}`.slice(0, 400),
      actorUid: actor.uid,
      actorName: actor.name,
      createdAt: serverTimestamp(),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leads/${leadId}`);
  }
}

export async function deleteLeadAdmin(leadId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'leads', leadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `leads/${leadId}`);
  }
}

export async function savePlatformAdminMember(params: {
  id?: string;
  email: string;
  name: string;
  role: PlatformAdminRole;
  isActive: boolean;
}): Promise<string> {
  const actor = actorMeta();
  const id = params.id || generateSafeId('padm');
  try {
    await setDoc(
      doc(db, 'platformAdmins', id),
      stripUndefined({
        email: params.email.trim().toLowerCase().slice(0, 180),
        name: params.name.trim().slice(0, 120),
        role: params.role,
        isActive: params.isActive,
        addedBy: actor.email || actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    await setDoc(doc(db, 'platformAuditLogs', generateSafeId('plog')), {
      action: 'UPSERT_PLATFORM_ADMIN',
      entityType: 'platformAdmin',
      entityId: id,
      summary: `Configured admin ${params.email} with role ${params.role} (${params.isActive ? 'active' : 'disabled'})`.slice(0, 400),
      actorUid: actor.uid,
      actorName: actor.name,
      createdAt: serverTimestamp(),
    }).catch(() => {});
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `platformAdmins/${id}`);
  }
}

export async function deletePlatformAdminMember(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'platformAdmins', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `platformAdmins/${id}`);
  }
}

export async function loadPlatformAdminData() {
  const [
    tenantsSnap,
    usersSnap,
    visitsSnap,
    plansSnap,
    couponsSnap,
    paymentsSnap,
    ticketsSnap,
    logsSnap,
    settingsSnap,
    leadsSnap,
    adminsSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, 'tenants'), limit(250))),
    getDocs(query(collection(db, 'users'), limit(300))),
    getDocs(query(collection(db, 'siteVisits'), limit(600))),
    getDocs(query(collection(db, 'plans'), limit(25))),
    getDocs(query(collection(db, 'coupons'), limit(50))),
    getDocs(query(collection(db, 'subscriptionPayments'), limit(250))),
    getDocs(query(collection(db, 'supportTickets'), limit(200))),
    getDocs(query(collection(db, 'platformAuditLogs'), limit(200))),
    getDoc(doc(db, 'platformSettings', 'global')).catch(() => null),
    getDocs(query(collection(db, 'leads'), limit(250))).catch(() => null),
    getDocs(query(collection(db, 'platformAdmins'), limit(100))).catch(() => null),
  ]);
  return {
    tenants: tenantsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tenant, 'id'>) })),
    users: usersSnap.docs.map((d) => ({ ...(d.data() as UserProfile) })),
    visits: visitsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SiteVisit, 'id'>) })),
    plans: plansSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPlan, 'id'>) })),
    coupons: couponsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) })),
    payments: paymentsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPayment, 'id'>) })),
    tickets: ticketsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) })),
    logs: logsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })),
    leads: leadsSnap ? leadsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeadRecord, 'id'>) })) : [],
    platformAdmins: adminsSnap
      ? adminsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlatformAdminMember, 'id'>) }))
      : [],
    settings: settingsSnap && settingsSnap.exists()
      ? ({ id: settingsSnap.id, ...(settingsSnap.data() as Omit<PlatformSettings, 'id'>) })
      : null,
  };
}

export async function submitSubscriptionPayment(params: {
  tenantId: string;
  tenantName: string;
  planId: string;
  amountBdt: number;
  currency?: CurrencyCode;
  amountMajor?: number;
  method: PaymentMethodId | 'manual' | 'sslcommerz';
  referenceNo: string;
  couponCode?: string;
  gatewayVerified?: boolean;
  gatewayProvider?: string;
  notes?: string;
}) {
  const actor = actorMeta();
  const id = generateSafeId('subpay');
  try {
    await setDoc(doc(db, 'subscriptionPayments', id), stripUndefined({
      tenantId: params.tenantId,
      tenantName: params.tenantName,
      planId: params.planId,
      amountBdt: params.amountBdt,
      currency: params.currency,
      amountMajor: params.amountMajor,
      method: params.method,
      referenceNo: params.referenceNo.slice(0, 120),
      couponCode: params.couponCode || '',
      gatewayVerified: Boolean(params.gatewayVerified),
      gatewayProvider: params.gatewayProvider || undefined,
      status: 'pending',
      submittedBy: actor.uid,
      notes: (params.notes || '').slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    await setDoc(doc(db, 'platformAuditLogs', generateSafeId('plog')), {
      action: 'PAYMENT_SUBMITTED',
      entityType: 'subscriptionPayment',
      entityId: id,
      summary: `${params.tenantName} submitted ${params.currency || 'BDT'} ${params.amountMajor ?? params.amountBdt} via ${params.method}${params.gatewayVerified ? ' (gateway verified)' : ''}`.slice(0, 400),
      actorUid: actor.uid,
      actorName: actor.name,
      createdAt: serverTimestamp(),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `subscriptionPayments/${id}`);
  }
}

export async function approveSubscriptionPayment(
  payment: SubscriptionPayment,
  status: 'approved' | 'rejected' | 'refunded' | 'failed' | 'disputed',
  extra?: { notes?: string; gatewayFeeMajor?: number; netSettlementMajor?: number; refundReason?: string; invoiceNo?: string }
) {
  const actor = actorMeta();
  const invNo = extra?.invoiceNo || payment.invoiceNo || (status === 'approved' ? `INV-${todayDateKey().replace(/-/g, '')}-${payment.id.slice(-4).toUpperCase()}` : undefined);
  try {
    await updateDoc(
      doc(db, 'subscriptionPayments', payment.id),
      stripUndefined({
        status,
        notes: extra?.notes ?? payment.notes ?? '',
        gatewayFeeMajor: extra?.gatewayFeeMajor,
        netSettlementMajor: extra?.netSettlementMajor,
        refundReason: extra?.refundReason,
        invoiceNo: invNo,
        updatedAt: serverTimestamp(),
      })
    );
    if (status === 'approved') {
      await updateDoc(doc(db, 'tenants', payment.tenantId), {
        planId: payment.planId,
        subscriptionStatus: 'active',
        isActive: true,
        updatedAt: serverTimestamp(),
      });
    }
    await setDoc(doc(db, 'platformAuditLogs', generateSafeId('plog')), {
      action: `${status.toUpperCase()}_PAYMENT`,
      entityType: 'subscriptionPayment',
      entityId: payment.id,
      summary: `${status.toUpperCase()} ${payment.currency || 'BDT'} ${payment.amountMajor ?? payment.amountBdt} for ${payment.tenantName}${invNo ? ` (${invNo})` : ''}`.slice(0, 400),
      actorUid: actor.uid,
      actorName: actor.name,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `subscriptionPayments/${payment.id}`);
  }
}

export async function adminUpdateTenantStatus(
  tenantId: string,
  updates: Partial<Pick<Tenant, 'planId' | 'subscriptionStatus' | 'isActive'>>
) {
  const actor = actorMeta();
  try {
    await updateDoc(doc(db, 'tenants', tenantId), {
      ...stripUndefined(updates),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'platformAuditLogs', generateSafeId('plog')), {
      action: 'UPDATE_TENANT_STATUS',
      entityType: 'tenant',
      entityId: tenantId,
      summary: `Updated tenant status/plan: ${JSON.stringify(updates)}`,
      actorUid: actor.uid,
      actorName: actor.name,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tenants/${tenantId}`);
  }
}

export async function createCoupon(code: string, discountPercent: number, expiresAt: string) {
  const id = generateSafeId('cpn');
  try {
    await setDoc(doc(db, 'coupons', id), {
      code: code.trim().toUpperCase(),
      discountPercent,
      maxUses: 100,
      usedCount: 0,
      isActive: true,
      expiresAt,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `coupons/${id}`);
  }
}

export async function toggleCouponActive(couponId: string, isActive: boolean) {
  try {
    await updateDoc(doc(db, 'coupons', couponId), { isActive });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `coupons/${couponId}`);
  }
}

export async function deleteCoupon(couponId: string) {
  try {
    await deleteDoc(doc(db, 'coupons', couponId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `coupons/${couponId}`);
  }
}

export async function submitSupportTicket(
  tenantId: string,
  tenantName: string,
  subject: string,
  message: string,
  priority: 'low' | 'medium' | 'high'
) {
  const actor = actorMeta();
  const id = generateSafeId('tkt');
  try {
    await setDoc(doc(db, 'supportTickets', id), {
      tenantId,
      tenantName,
      createdBy: actor.uid,
      subject,
      message,
      priority,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function updateSupportTicketAdmin(
  ticketId: string,
  status: SupportTicket['status'],
  adminReply: string
) {
  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), {
      status,
      adminReply,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}

// -----------------------------------------------------------------------------
// Explicit User-Triggered Sample Data Loader (Never auto-runs on mount!)
// -----------------------------------------------------------------------------
export async function loadSampleTextileData(
  tenantId: string,
  branchId: string,
  warehouseId: string
): Promise<void> {
  const actor = actorMeta();
  const dateKey = todayDateKey();
  const batch = writeBatch(db);

  const p1 = generateSafeId('prod');
  const p2 = generateSafeId('prod');
  const p3 = generateSafeId('prod');
  const p4 = generateSafeId('prod');

  const products = [
    {
      id: p1, name: 'Premium Combed Cotton', sku: 'FAB-CTN-001', barcode: '8901001001',
      category: 'Cotton', brand: 'Dhaka Loom', fabricType: 'Combed Cotton', collection: 'Summer 2026',
      designNo: 'DL-402', pattern: 'Stripe', composition: '100% Cotton', widthInch: '58"', gsm: '145',
      purchaseCostPaisa: toPaisa(120), retailPricePaisa: toPaisa(180), wholesalePricePaisa: toPaisa(155),
      minPricePaisa: toPaisa(145), imageUrl: SWATCH_IMAGES.cotton, status: 'active',
    },
    {
      id: p2, name: 'Natural Belgian Linen', sku: 'FAB-LIN-002', barcode: '8901001002',
      category: 'Linen', brand: 'Narsingdi Weave', fabricType: 'Pure Linen', collection: 'Classic',
      designNo: 'NW-118', pattern: 'Solid', composition: '100% Flax Linen', widthInch: '56"', gsm: '180',
      purchaseCostPaisa: toPaisa(290), retailPricePaisa: toPaisa(420), wholesalePricePaisa: toPaisa(365),
      minPricePaisa: toPaisa(340), imageUrl: SWATCH_IMAGES.linen, status: 'active',
    },
    {
      id: p3, name: 'Deep Teal Mulberry Silk', sku: 'FAB-SLK-003', barcode: '8901001003',
      category: 'Silk', brand: 'Rajshahi Heritage', fabricType: 'Mulberry Silk', collection: 'Festive',
      designNo: 'RH-905', pattern: 'Luster Solid', composition: '100% Silk', widthInch: '44"', gsm: '95',
      purchaseCostPaisa: toPaisa(520), retailPricePaisa: toPaisa(780), wholesalePricePaisa: toPaisa(670),
      minPricePaisa: toPaisa(620), imageUrl: SWATCH_IMAGES.silk, status: 'active',
    },
    {
      id: p4, name: 'Indigo Selvedge Denim', sku: 'FAB-DNM-004', barcode: '8901001004',
      category: 'Denim', brand: 'Narayanganj Mills', fabricType: 'Twill Denim', collection: 'Core',
      designNo: 'NM-220', pattern: 'Diagonal Twill', composition: '98% Cotton, 2% Elastane', widthInch: '60"', gsm: '340',
      purchaseCostPaisa: toPaisa(240), retailPricePaisa: toPaisa(350), wholesalePricePaisa: toPaisa(305),
      minPricePaisa: toPaisa(285), imageUrl: SWATCH_IMAGES.denim, status: 'active',
    },
  ];

  for (const p of products) {
    const { id, ...rest } = p;
    batch.set(doc(db, 'tenants', tenantId, 'products', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const c1 = generateSafeId('cust');
  const c2 = generateSafeId('cust');
  const s1 = generateSafeId('sup');
  batch.set(doc(db, 'tenants', tenantId, 'customers', c1), {
    name: 'Karim Tailors & Boutique', phone: '+8801711223344', email: 'karim@tailors.bd',
    address: 'Islampur Road, Dhaka', type: 'wholesale', creditLimitPaisa: toPaisa(150000),
    openingBalancePaisa: 0, totalPurchasePaisa: toPaisa(18500), totalPaidPaisa: toPaisa(15000),
    dueBalancePaisa: toPaisa(3500), notes: 'Regular wholesale buyer',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'tenants', tenantId, 'customers', c2), {
    name: 'Nadia Rahman', phone: '+8801819556677', email: 'nadia@example.com',
    address: 'Dhanmondi 27, Dhaka', type: 'retail', creditLimitPaisa: toPaisa(10000),
    openingBalancePaisa: 0, totalPurchasePaisa: toPaisa(4200), totalPaidPaisa: toPaisa(4200),
    dueBalancePaisa: 0, notes: 'Walk-in boutique customer',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'tenants', tenantId, 'suppliers', s1), {
    name: 'Rahim Textile Mills', company: 'Rahim Group Ltd.', phone: '+8801911009988',
    email: 'orders@rahimtextile.bd', address: 'Madhabdi, Narsingdi', taxId: 'BIN-004829',
    paymentTerms: 'Net 15', openingBalancePaisa: 0, totalPurchasePaisa: toPaisa(85000),
    totalPaidPaisa: toPaisa(60000), dueBalancePaisa: toPaisa(25000),
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });

  const rollsData = [
    { code: 'ROLL-0001', p: products[0], color: 'Slate Blue', init: 100, rem: 35, status: 'partially_sold' },
    { code: 'ROLL-0002', p: products[0], color: 'Ivory White', init: 80, rem: 80, status: 'full' },
    { code: 'ROLL-0003', p: products[1], color: 'Natural Oatmeal', init: 60, rem: 8.5, status: 'low' },
    { code: 'ROLL-0004', p: products[2], color: 'Deep Teal', init: 50, rem: 42, status: 'partially_sold' },
    { code: 'ROLL-0005', p: products[3], color: 'Raw Indigo', init: 120, rem: 96, status: 'partially_sold' },
  ];

  for (const r of rollsData) {
    const rid = generateSafeId('roll');
    batch.set(doc(db, 'tenants', tenantId, 'rolls', rid), {
      rollCode: r.code, barcode: `890${r.code.slice(-4)}11`, productId: r.p.id, productName: r.p.name,
      color: r.color, warehouseId, branchId, supplierId: s1,
      initialLengthScaled: Math.round(r.init * METER_SCALE),
      remainingLengthScaled: Math.round(r.rem * METER_SCALE),
      damagedLengthScaled: 0, baseUnit: 'meter', displayUnit: 'meter',
      costPerMPaisa: r.p.purchaseCostPaisa, retailPricePerMPaisa: r.p.retailPricePaisa,
      wholesalePricePerMPaisa: r.p.wholesalePricePaisa, lowThresholdScaled: 12 * METER_SCALE,
      purchaseDate: dateKey, status: r.status, notes: 'Sample roll',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tenants', tenantId, 'movements', generateSafeId('mov')), {
      rollId: rid, rollCode: r.code, productId: r.p.id, productName: r.p.name,
      type: 'PURCHASE_IN', deltaScaled: Math.round(r.init * METER_SCALE),
      beforeScaled: 0, afterScaled: Math.round(r.init * METER_SCALE),
      referenceType: 'opening', referenceId: rid, branchId, warehouseId,
      reason: 'Sample stock loaded', actorUid: actor.uid, actorName: actor.name,
      createdAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'tenants', tenantId, 'expenses', generateSafeId('exp')), {
    type: 'expense', category: 'Rent', title: 'Showroom Monthly Rent',
    amountPaisa: toPaisa(12000), method: 'bank', branchId, dateKey,
    notes: 'Sample expense', actorUid: actor.uid, createdAt: serverTimestamp(),
  });

  await batch.commit();
}

// -----------------------------------------------------------------------------
// Email-Based Team Invites & Auto-Join on Google Sign-In
// -----------------------------------------------------------------------------
export async function createTeamInvite(params: {
  tenantId: string;
  tenantName: string;
  email: string;
  name: string;
  role: Exclude<TenantRole, 'owner'>;
  branchId?: string;
}): Promise<TeamInvite> {
  const actor = actorMeta();
  const inviteId = generateSafeId('inv');
  const normalizedEmail = params.email.trim().toLowerCase();
  const payload = stripUndefined({
    tenantId: params.tenantId,
    tenantName: params.tenantName.slice(0, 140),
    email: normalizedEmail,
    name: params.name.trim(),
    role: params.role,
    branchId: params.branchId || '',
    status: 'pending' as const,
    invitedBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'invites', inviteId), payload);
    await writeAudit(
      params.tenantId,
      'INVITE_STAFF',
      'invite',
      `Invited ${normalizedEmail} as ${params.role.replace('_', ' ')}`,
      inviteId
    );
    return {
      id: inviteId,
      tenantId: params.tenantId,
      tenantName: params.tenantName,
      email: normalizedEmail,
      name: params.name.trim(),
      role: params.role,
      branchId: params.branchId || '',
      status: 'pending',
      invitedBy: actor.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `invites/${inviteId}`);
  }
}

export async function loadTenantInvites(tenantId: string): Promise<TeamInvite[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'invites'), where('tenantId', '==', tenantId), limit(50))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeamInvite, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'invites');
  }
}

export async function revokeTeamInvite(inviteId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'invites', inviteId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `invites/${inviteId}`);
  }
}

/**
 * Checks both an explicit ?invite= token and any pending invites matching the signed-in Google email.
 * Atomically joins each invited workspace using Firestore rules verification (no UID copy-paste needed).
 */
export async function acceptPendingInvitesForUser(
  profile: UserProfile,
  urlInviteId?: string | null
): Promise<string[]> {
  const email = (auth.currentUser?.email || profile.email || '').trim().toLowerCase();
  const uid = auth.currentUser?.uid || profile.uid;
  if (!email || !uid) return [];

  const pendingMap = new Map<string, TeamInvite>();

  try {
    if (urlInviteId && /^[a-zA-Z0-9_-]+$/.test(urlInviteId)) {
      const directSnap = await getDoc(doc(db, 'invites', urlInviteId));
      if (directSnap.exists()) {
        const inv = { id: directSnap.id, ...(directSnap.data() as Omit<TeamInvite, 'id'>) };
        if (inv.status === 'pending' && inv.email.toLowerCase() === email) {
          pendingMap.set(inv.id, inv);
        }
      }
    }

    const qSnap = await getDocs(
      query(
        collection(db, 'invites'),
        where('email', '==', email),
        where('status', '==', 'pending'),
        limit(10)
      )
    );
    qSnap.forEach((d) => {
      pendingMap.set(d.id, { id: d.id, ...(d.data() as Omit<TeamInvite, 'id'>) });
    });
  } catch {
    return [];
  }

  const joinedTenantIds: string[] = [];
  for (const inv of pendingMap.values()) {
    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'tenants', inv.tenantId, 'members', uid),
        stripUndefined({
          uid,
          email,
          name: profile.displayName || inv.name || email.split('@')[0],
          role: inv.role,
          branchId: inv.branchId || '',
          inviteId: inv.id,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      batch.update(doc(db, 'invites', inv.id), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', uid), {
        tenantIds: arrayUnion(inv.tenantId),
        activeTenantId: inv.tenantId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      joinedTenantIds.push(inv.tenantId);
    } catch {
      // Skip invite if already accepted or revoked concurrently
    }
  }
  return joinedTenantIds;
}
