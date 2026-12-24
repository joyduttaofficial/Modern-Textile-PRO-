import type { Lang } from './math.ts';

type TranslationDict = Record<string, { en: string; bn: string }>;

const DICT: TranslationDict = {
  // Brand
  brandTagline: {
    en: 'Smart Inventory. Smarter Fabric Business.',
    bn: 'স্মার্ট ইনভেন্টরি। স্মার্টার কাপড় ব্যবসা।',
  },
  signInTitle: {
    en: 'Sign in to FabricOS',
    bn: 'ফ্যাব্রিকওএস-এ সাইন ইন করুন',
  },
  signInSubtitle: {
    en: 'Roll-level textile inventory, fast cutting POS, ledgers, and multi-branch ERP.',
    bn: 'রোল/থান ভিত্তিক ইনভেন্টরি, দ্রুত পিওএস বিলিং, খাতা ও মাল্টি-ব্রাঞ্চ ইআরপি।',
  },
  continueGoogle: {
    en: 'Continue with Google',
    bn: 'গুগল দিয়ে চালিয়ে যান',
  },
  setupWorkspace: {
    en: 'Create Business Workspace',
    bn: 'নতুন ব্যবসায়িক ওয়ার্কস্পেস তৈরি করুন',
  },
  loadSampleData: {
    en: 'Load Sample Textile Data',
    bn: 'নমুনা টেক্সটাইল ডেটা লোড করুন',
  },

  // Navigation Groups & Items
  navOperations: { en: 'Operations', bn: 'কার্যক্রম' },
  navInventory: { en: 'Inventory', bn: 'ইনভেন্টরি' },
  navFinance: { en: 'Finance', bn: 'অর্থ ও হিসাব' },
  navPlatform: { en: 'Platform', bn: 'প্ল্যাটফর্ম' },

  dashboard: { en: 'Dashboard', bn: 'ড্যাশবোর্ড' },
  pos: { en: 'POS Billing', bn: 'পিওএস বিলিং' },
  catalog: { en: 'Fabric Catalog', bn: 'কাপড় ক্যাটালগ' },
  rolls: { en: 'Roll Inventory', bn: 'রোল ও থান স্টক' },
  parties: { en: 'Customers & Suppliers', bn: 'ক্রেতা ও সরবরাহকারী' },
  purchases: { en: 'Purchases', bn: 'ক্রয় ব্যবস্থাপনা' },
  warehouses: { en: 'Warehouses', bn: 'গুদাম ও শাখা' },
  finance: { en: 'Accounting', bn: 'অ্যাকাউন্টিং' },
  returns: { en: 'Returns & Refunds', bn: 'ফেরত ও রিফান্ড' },
  reports: { en: 'Reports', bn: 'রিপোর্ট ও বিশ্লেষণ' },
  staff: { en: 'Staff & Settings', bn: 'স্টাফ ও সেটিংস' },
  super_admin: { en: 'Super Admin', bn: 'সুপার অ্যাডমিন' },

  // Common Actions
  search: { en: 'Search...', bn: 'খুঁজুন...' },
  allBranches: { en: 'All Branches', bn: 'সকল শাখা' },
  add: { en: 'Add', bn: 'যোগ করুন' },
  save: { en: 'Save', bn: 'সংরক্ষণ' },
  cancel: { en: 'Cancel', bn: 'বাতিল' },
  close: { en: 'Close', bn: 'বন্ধ' },
  delete: { en: 'Delete', bn: 'মুছুন' },
  edit: { en: 'Edit', bn: 'সম্পাদনা' },
  print: { en: 'Print', bn: 'প্রিন্ট' },
  exportCsv: { en: 'Export CSV', bn: 'সিএসভি ডাউনলোড' },
  exportExcel: { en: 'Export Excel', bn: 'এক্সেল ডাউনলোড' },
  refresh: { en: 'Refresh', bn: 'রিফ্রেশ' },
  signOut: { en: 'Sign out', bn: 'সাইন আউট' },
  openPos: { en: 'Open POS', bn: 'পিওএস খুলুন' },

  // Date Filters
  today: { en: 'Today', bn: 'আজ' },
  yesterday: { en: 'Yesterday', bn: 'গতকাল' },
  this_week: { en: 'This Week', bn: 'এই সপ্তাহ' },
  this_month: { en: 'This Month', bn: 'এই মাস' },
  last_month: { en: 'Last Month', bn: 'গত মাস' },
  custom: { en: 'Custom', bn: 'কাস্টম' },

  // Dashboard KPIs
  totalSales: { en: 'Total Sales', bn: 'মোট বিক্রয়' },
  totalPurchases: { en: 'Purchases', bn: 'মোট ক্রয়' },
  grossProfit: { en: 'Gross Profit', bn: 'মোট লাভ' },
  totalExpenses: { en: 'Expenses', bn: 'মোট খরচ' },
  receivables: { en: 'Receivables', bn: 'বকেয়া পাওনা' },
  payables: { en: 'Supplier Payables', bn: 'সরবরাহকারী দেনা' },
  inventoryValue: { en: 'Inventory Value', bn: 'স্টক মূল্য' },
  stockQuantity: { en: 'Stock Length', bn: 'মোট স্টক দৈর্ঘ্য' },
  activeProducts: { en: 'Active Fabrics', bn: 'সক্রিয় কাপড়' },
  lowStockAlerts: { en: 'Low Stock Alerts', bn: 'কম স্টক সতর্কতা' },
  nearEmptyRolls: { en: 'Near-Empty Rolls', bn: 'প্রায় শেষ রোল' },
  recentTransactions: { en: 'Recent Transactions', bn: 'সাম্প্রতিক লেনদেন' },
  bestSelling: { en: 'Best-Selling Fabrics', bn: 'সর্বাধিক বিক্রিত কাপড়' },
  topCustomers: { en: 'Top Customers', bn: 'শীর্ষ ক্রেতা' },
  revenueTrend: { en: 'Sales & Profit Trend', bn: 'বিক্রয় ও লাভের প্রবণতা' },
  branchPerformance: { en: 'Branch Performance', bn: 'শাখাভিত্তিক পারফরম্যান্স' },
  cashFlowSummary: { en: 'Cash Flow Summary', bn: 'ক্যাশ ফ্লো সারাংশ' },

  // POS & Roll Inventory
  rollId: { en: 'Roll ID', bn: 'রোল আইডি' },
  initialLength: { en: 'Initial Length', bn: 'প্রাথমিক দৈর্ঘ্য' },
  remainingLength: { en: 'Remaining Length', bn: 'অবশিষ্ট দৈর্ঘ্য' },
  cutLength: { en: 'Cut Length', bn: 'কাটা দৈর্ঘ্য' },
  retail: { en: 'Retail', bn: 'খুচরা' },
  wholesale: { en: 'Wholesale', bn: 'পাইকারি' },
  manualPick: { en: 'Manual Roll Pick', bn: 'ম্যানুয়াল রোল নির্বাচন' },
  fifoPick: { en: 'FIFO Auto-Pick', bn: 'স্বয়ংক্রিয় FIFO রোল' },
  subtotal: { en: 'Subtotal', bn: 'সাবটোটাল' },
  discount: { en: 'Discount', bn: 'ছাড়' },
  vat: { en: 'VAT / Tax', bn: 'ভ্যাট / ট্যাক্স' },
  delivery: { en: 'Delivery', bn: 'ডেলিভারি' },
  grandTotal: { en: 'Total', bn: 'মোট' },
  paidAmount: { en: 'Paid', bn: 'পরিশোধিত' },
  dueAmount: { en: 'Due', bn: 'বকেয়া' },
  completeSale: { en: 'Complete Sale', bn: 'বিক্রয় সম্পন্ন করুন' },
  offlineMode: { en: 'Offline Mode', bn: 'অফলাইন মোড' },
  pendingSync: { en: 'Pending Sync', bn: 'সিঙ্ক অপেক্ষমাণ' },
  syncNow: { en: 'Sync Now', bn: 'এখনই সিঙ্ক করুন' },

  // Parties & Status
  customers: { en: 'Customers', bn: 'ক্রেতা' },
  suppliers: { en: 'Suppliers', bn: 'সরবরাহকারী' },
  full: { en: 'Full', bn: 'পূর্ণ' },
  partially_sold: { en: 'Partial', bn: 'আংশিক বিক্রিত' },
  low: { en: 'Low', bn: 'কম' },
  empty: { en: 'Empty', bn: 'শেষ' },
  damaged: { en: 'Damaged', bn: 'ক্ষতিগ্রস্ত' },
  reserved: { en: 'Reserved', bn: 'সংরক্ষিত' },
  active: { en: 'Active', bn: 'সক্রিয়' },
  inactive: { en: 'Inactive', bn: 'নিষ্ক্রিয়' },
  pending: { en: 'Pending', bn: 'অপেক্ষমাণ' },
  approved: { en: 'Approved', bn: 'অনুমোদিত' },
  rejected: { en: 'Rejected', bn: 'প্রত্যাখ্যাত' },
};

export function tr(key: string, lang: Lang): string {
  const entry = DICT[key];
  if (!entry) return key;
  return entry[lang] ?? entry.en;
}
