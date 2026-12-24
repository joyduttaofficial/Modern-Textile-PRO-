import type { CurrencyCode, Lang, UnitOfMeasure } from './math.ts';

export type TenantRole =
  | 'owner'
  | 'branch_manager'
  | 'store_manager'
  | 'cashier'
  | 'sales_employee'
  | 'inventory_manager'
  | 'accountant'
  | 'warehouse_manager';

export type NavSection =
  | 'dashboard'
  | 'pos'
  | 'catalog'
  | 'rolls'
  | 'parties'
  | 'purchases'
  | 'warehouses'
  | 'finance'
  | 'returns'
  | 'reports'
  | 'staff'
  | 'super_admin';

export type DatePreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'custom';

export interface RolePermissions {
  canSell: boolean;
  canManageInventory: boolean;
  canManageFinance: boolean;
  canManageTeam: boolean;
  canViewReports: boolean;
  canEditSettings: boolean;
}

export const ROLE_PERMISSIONS: Record<TenantRole, RolePermissions> = {
  owner: {
    canSell: true,
    canManageInventory: true,
    canManageFinance: true,
    canManageTeam: true,
    canViewReports: true,
    canEditSettings: true,
  },
  branch_manager: {
    canSell: true,
    canManageInventory: true,
    canManageFinance: true,
    canManageTeam: true,
    canViewReports: true,
    canEditSettings: false,
  },
  store_manager: {
    canSell: true,
    canManageInventory: true,
    canManageFinance: true,
    canManageTeam: false,
    canViewReports: true,
    canEditSettings: false,
  },
  cashier: {
    canSell: true,
    canManageInventory: false,
    canManageFinance: false,
    canManageTeam: false,
    canViewReports: false,
    canEditSettings: false,
  },
  sales_employee: {
    canSell: true,
    canManageInventory: false,
    canManageFinance: false,
    canManageTeam: false,
    canViewReports: false,
    canEditSettings: false,
  },
  inventory_manager: {
    canSell: false,
    canManageInventory: true,
    canManageFinance: false,
    canManageTeam: false,
    canViewReports: true,
    canEditSettings: false,
  },
  warehouse_manager: {
    canSell: false,
    canManageInventory: true,
    canManageFinance: false,
    canManageTeam: false,
    canViewReports: true,
    canEditSettings: false,
  },
  accountant: {
    canSell: false,
    canManageInventory: false,
    canManageFinance: true,
    canManageTeam: false,
    canViewReports: true,
    canEditSettings: false,
  },
};

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  activeTenantId?: string;
  preferredLang: Lang;
  preferredTheme?: 'light' | 'dark';
  tenantIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  nameBn?: string;
  priceBdt: number;
  billingCycle: 'monthly' | 'yearly' | 'custom';
  maxBranches: number;
  maxUsers: number;
  rollTracking: boolean;
  reportsExport: boolean;
  isActive: boolean;
  features: string[];
  updatedAt?: unknown;
}

export const DEFAULT_PLANS: SubscriptionPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    nameBn: 'স্টার্টার',
    priceBdt: 499,
    billingCycle: 'monthly',
    maxBranches: 1,
    maxUsers: 2,
    rollTracking: false,
    reportsExport: false,
    isActive: true,
    features: ['Single Branch', 'Basic Inventory', 'POS Billing', 'Customer Management', 'Basic Reports'],
  },
  {
    id: 'professional',
    name: 'Professional',
    nameBn: 'প্রফেশনাল',
    priceBdt: 999,
    billingCycle: 'monthly',
    maxBranches: 2,
    maxUsers: 6,
    rollTracking: true,
    reportsExport: true,
    isActive: true,
    features: ['Roll-Level Inventory', 'Barcode & QR Labels', 'Supplier Management', 'Advanced Reports', 'Multiple Employees'],
  },
  {
    id: 'business',
    name: 'Business',
    nameBn: 'বিজনেস',
    priceBdt: 1999,
    billingCycle: 'monthly',
    maxBranches: 10,
    maxUsers: 25,
    rollTracking: true,
    reportsExport: true,
    isActive: true,
    features: ['Multiple Branches', 'Warehouse Management', 'Financial Reports & P&L', 'Employee Permissions', 'Excel/CSV/PDF Export'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    nameBn: 'এন্টারপ্রাইজ',
    priceBdt: 0,
    billingCycle: 'custom',
    maxBranches: 999,
    maxUsers: 999,
    rollTracking: true,
    reportsExport: true,
    isActive: true,
    features: ['Unlimited Branches', 'Custom Integrations', 'Dedicated Support', 'Enterprise Security Controls'],
  },
];

export interface Coupon {
  id: string;
  code: string;
  discountPercent: number;
  maxUses?: number;
  usedCount?: number;
  isActive: boolean;
  expiresAt?: string;
  createdAt?: unknown;
}

export interface SubscriptionPayment {
  id: string;
  tenantId: string;
  tenantName: string;
  planId: string;
  amountBdt: number;
  method: 'bkash' | 'nagad' | 'bank' | 'cash' | 'manual';
  referenceNo?: string;
  couponCode?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedBy: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportTicket {
  id: string;
  tenantId: string;
  tenantName: string;
  createdBy: string;
  subject: string;
  message: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Tenant {
  id: string;
  name: string;
  businessType: string;
  ownerUid: string;
  ownerEmail?: string;
  phone?: string;
  address?: string;
  currency: CurrencyCode;
  defaultUnit: UnitOfMeasure;
  defaultRollStrategy: 'manual' | 'fifo';
  vatRatePercent?: number;
  planId: string;
  subscriptionStatus: 'trial' | 'active' | 'expired' | 'suspended';
  trialEndsAt?: string;
  isActive: boolean;
  memberCount?: number;
  invoicePrefix?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TenantMember {
  id: string;
  uid: string;
  email: string;
  name: string;
  role: TenantRole;
  branchId?: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  address?: string;
  phone?: string;
  isMain?: boolean;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  branchId: string;
  address?: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode?: string;
  category: string;
  brand?: string;
  fabricType: string;
  collection?: string;
  designNo?: string;
  pattern?: string;
  composition?: string;
  widthInch?: string;
  gsm?: string;
  defaultSupplierId?: string;
  purchaseCostPaisa: number;
  retailPricePaisa: number;
  wholesalePricePaisa: number;
  minPricePaisa?: number;
  lowStockThresholdMm?: number;
  imageUrl?: string;
  description?: string;
  customAttributes?: Record<string, string>;
  status: 'active' | 'inactive';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductVariant {
  id: string;
  productId: string;
  color: string;
  colorHex?: string;
  sku: string;
  barcode?: string;
  retailPricePaisa: number;
  wholesalePricePaisa: number;
  status: 'active' | 'inactive';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FabricRoll {
  id: string;
  rollCode: string;
  barcode?: string;
  productId: string;
  productName: string;
  variantId?: string;
  color?: string;
  warehouseId: string;
  branchId: string;
  supplierId?: string;
  purchaseId?: string;
  initialLengthScaled: number;
  remainingLengthScaled: number;
  damagedLengthScaled?: number;
  baseUnit?: 'meter';
  displayUnit?: UnitOfMeasure;
  costPerMPaisa: number;
  retailPricePerMPaisa: number;
  wholesalePricePerMPaisa?: number;
  lowThresholdScaled?: number;
  purchaseDate?: string;
  status: 'full' | 'partially_sold' | 'low' | 'empty' | 'damaged' | 'reserved';
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryMovement {
  id: string;
  rollId: string;
  rollCode: string;
  productId: string;
  productName?: string;
  type: 'PURCHASE_IN' | 'SALE_OUT' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'RETURN_IN' | 'DAMAGE_OUT' | 'ADJUSTMENT';
  deltaScaled: number;
  beforeScaled: number;
  afterScaled: number;
  referenceType?: string;
  referenceId?: string;
  branchId?: string;
  warehouseId?: string;
  reason?: string;
  actorUid: string;
  actorName?: string;
  createdAt?: unknown;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  type: 'retail' | 'wholesale';
  creditLimitPaisa: number;
  openingBalancePaisa?: number;
  totalPurchasePaisa: number;
  totalPaidPaisa: number;
  dueBalancePaisa: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  name: string;
  company?: string;
  phone: string;
  email?: string;
  address?: string;
  taxId?: string;
  paymentTerms?: string;
  openingBalancePaisa?: number;
  totalPurchasePaisa: number;
  totalPaidPaisa: number;
  dueBalancePaisa: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SaleLineItem {
  productId: string;
  productName: string;
  variantId?: string;
  color?: string;
  rollId: string;
  rollCode: string;
  inputQty: number;
  inputUnit: UnitOfMeasure;
  lengthScaled: number;
  unitPricePerMPaisa: number;
  costPerMPaisa: number;
  lineTotalPaisa: number;
}

export interface Sale {
  id: string;
  invoiceNo: string;
  idempotencyKey?: string;
  branchId: string;
  customerId?: string;
  customerName?: string;
  saleType: 'retail' | 'wholesale';
  items: SaleLineItem[];
  subtotalPaisa: number;
  discountPaisa?: number;
  vatPaisa?: number;
  deliveryPaisa?: number;
  totalPaisa: number;
  costTotalPaisa?: number;
  paidPaisa: number;
  duePaisa: number;
  paymentMethod: 'cash' | 'bkash' | 'nagad' | 'bank' | 'mixed' | 'due';
  status: 'completed' | 'partial_return' | 'returned' | 'cancelled';
  dateKey: string;
  actorUid: string;
  actorName?: string;
  notes?: string;
  createdAt?: unknown;
}

export interface PurchaseLineItem {
  productId: string;
  productName: string;
  variantId?: string;
  color?: string;
  rollCount: number;
  lengthPerRollScaled: number;
  costPerMPaisa: number;
  lineTotalPaisa: number;
  receivedRolls?: number;
}

export interface Purchase {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName?: string;
  branchId: string;
  warehouseId: string;
  items: PurchaseLineItem[];
  totalPaisa: number;
  paidPaisa: number;
  duePaisa: number;
  status: 'ordered' | 'partially_received' | 'received' | 'returned';
  dateKey: string;
  actorUid: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Payment {
  id: string;
  direction: 'in' | 'out';
  partyType: 'customer' | 'supplier' | 'other';
  partyId?: string;
  partyName?: string;
  referenceId?: string;
  method: 'cash' | 'bkash' | 'nagad' | 'bank' | 'other';
  amountPaisa: number;
  branchId?: string;
  dateKey: string;
  notes?: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface Expense {
  id: string;
  type: 'expense' | 'income';
  category: string;
  title: string;
  amountPaisa: number;
  method: 'cash' | 'bkash' | 'nagad' | 'bank' | 'other';
  branchId?: string;
  dateKey: string;
  notes?: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface ReturnRecord {
  id: string;
  returnType: 'sales_return' | 'purchase_return';
  referenceId?: string;
  referenceNo: string;
  rollId?: string;
  rollCode?: string;
  partyName?: string;
  lengthScaled: number;
  refundPaisa: number;
  condition: 'resellable' | 'damaged';
  action: 'restock' | 'write_off' | 'exchange' | 'refund';
  reason?: string;
  status: 'approved' | 'pending';
  dateKey: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface StockTransfer {
  id: string;
  rollId: string;
  rollCode: string;
  productName?: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  toBranchId: string;
  lengthScaled: number;
  status: 'pending' | 'approved' | 'rejected';
  notes?: string;
  actorUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'low_stock' | 'low_roll' | 'customer_due' | 'supplier_due' | 'transfer' | 'subscription' | 'system';
  isRead: boolean;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  actorUid: string;
  actorName?: string;
  createdAt?: unknown;
}

export interface OfflineQueuedSale {
  idempotencyKey: string;
  tenantId: string;
  createdAtIso: string;
  status: 'pending' | 'conflict' | 'synced';
  conflictReason?: string;
  payload: {
    branchId: string;
    customerId?: string;
    customerName?: string;
    saleType: 'retail' | 'wholesale';
    items: SaleLineItem[];
    discountPaisa: number;
    vatPaisa: number;
    deliveryPaisa: number;
    paidPaisa: number;
    paymentMethod: 'cash' | 'bkash' | 'nagad' | 'bank' | 'mixed' | 'due';
    notes?: string;
  };
}

export const SWATCH_IMAGES = {
  hero: '/src/assets/images/hero_textile_warehouse_1798130167499.jpg',
  cotton: '/src/assets/images/swatch_cotton_1798130167827.jpg',
  linen: '/src/assets/images/swatch_linen_1798130168467.jpg',
  silk: '/src/assets/images/swatch_silk_1798130169361.jpg',
  denim: '/src/assets/images/swatch_denim_1798130168813.jpg',
};
