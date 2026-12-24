import type { Lang } from './math.ts';

export interface LanguageMeta {
  code: Lang;
  nativeName: string;
  label: string;
  dir: 'ltr' | 'rtl';
  htmlLang: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'en', nativeName: 'English', label: 'EN', dir: 'ltr', htmlLang: 'en' },
  { code: 'bn', nativeName: 'বাংলা', label: 'BN', dir: 'ltr', htmlLang: 'bn' },
  { code: 'hi', nativeName: 'हिन्दी', label: 'HI', dir: 'ltr', htmlLang: 'hi' },
  { code: 'ur', nativeName: 'اردو', label: 'UR', dir: 'rtl', htmlLang: 'ur' },
  { code: 'ar', nativeName: 'العربية', label: 'AR', dir: 'rtl', htmlLang: 'ar' },
  { code: 'ne', nativeName: 'नेपाली', label: 'NE', dir: 'ltr', htmlLang: 'ne' },
  { code: 'si', nativeName: 'සිංහල', label: 'SI', dir: 'ltr', htmlLang: 'si' },
];

export function getLangMeta(lang: Lang): LanguageMeta {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang) || SUPPORTED_LANGUAGES[0];
}

type TranslationEntry = { en: string } & Partial<Record<Exclude<Lang, 'en'>, string>>;
type TranslationDict = Record<string, TranslationEntry>;

const DICT: TranslationDict = {
  // Brand
  brandTagline: {
    en: 'One Platform. Every Fabric Business. Every Market.',
    bn: 'স্মার্ট ইনভেন্টরি। স্মার্টার কাপড় ব্যবসা।',
    hi: 'एक प्लेटफ़ॉर्म। हर फ़ैब्रिक बिज़नेस। हर बाज़ार।',
    ur: 'ایک پلیٹ فارم۔ ہر کپڑے کا کاروبار۔ ہر مارکیٹ۔',
    ar: 'منصة واحدة. كل تجارة أقمشة. كل سوق.',
    ne: 'एक प्लेटफर्म। हरेक कपडा व्यवसाय। हरेक बजार।',
    si: 'එක් වේදිකාවක්. සෑම රෙදි ව්‍යාපාරයක්ම. සෑම වෙළඳපොළක්ම.',
  },
  signInTitle: {
    en: 'Sign in to FabricOS',
    bn: 'ফ্যাব্রিকওএস-এ সাইন ইন করুন',
    hi: 'FabricOS में साइन इन करें',
    ur: 'FabricOS میں سائن ان کریں',
    ar: 'تسجيل الدخول إلى FabricOS',
    ne: 'FabricOS मा साइन इन गर्नुहोस्',
    si: 'FabricOS වෙත පිවිසෙන්න',
  },
  signInSubtitle: {
    en: 'Global roll-level textile inventory, fast cutting POS, multi-currency ledgers, and multi-branch ERP.',
    bn: 'রোল/থান ভিত্তিক ইনভেন্টরি, দ্রুত পিওএস বিলিং, খাতা ও মাল্টি-ব্রাঞ্চ ইআরপি।',
    hi: 'रोल-स्तरीय टेक्सटाइल इन्वेंट्री, तेज़ कटिंग POS, बहु-मुद्रा खाते और मल्टी-ब्रांच ERP।',
    ur: 'رول لیول ٹیکسٹائل انوینٹری، تیز کٹنگ POS، ملٹی کرنسی لیجر اور ملٹی برانچ ERP۔',
    ar: 'مخزون الأقمشة على مستوى اللفة، نقطة بيع سريعة للقص، دفاتر متعددة العملات ونظام ERP متعدد الفروع.',
    ne: 'रोल-स्तरीय कपडा इन्भेन्टरी, छिटो कटिङ POS, बहु-मुद्रा खाता र बहु-शाखा ERP।',
    si: 'රෝල් මට්ටමේ රෙදි ඉන්වෙන්ටරි, වේගවත් POS බිල්පත් සහ බහු-ශාඛා ERP පද්ධතිය.',
  },
  continueGoogle: {
    en: 'Continue with Google',
    bn: 'গুগল দিয়ে চালিয়ে যান',
    hi: 'Google से जारी रखें',
    ur: 'Google کے ساتھ جاری رکھیں',
    ar: 'المتابعة باستخدام Google',
    ne: 'Google मार्फत जारी राख्नुहोस्',
    si: 'Google සමඟ ඉදිරියට යන්න',
  },
  setupWorkspace: {
    en: 'Create Global Business Workspace',
    bn: 'নতুন ব্যবসায়িক ওয়ার্কস্পেস তৈরি করুন',
    hi: 'नया बिज़नेस वर्कस्पेस बनाएँ',
    ur: 'نیا کاروباری ورک اسپیس بنائیں',
    ar: 'إنشاء مساحة عمل تجارية',
    ne: 'नयाँ व्यवसाय कार्यक्षेत्र बनाउनुहोस्',
    si: 'නව ව්‍යාපාරික වැඩබිමක් සාදන්න',
  },
  loadSampleData: {
    en: 'Load Sample Textile Data',
    bn: 'নমুনা টেক্সটাইল ডেটা লোড করুন',
    hi: 'नमूना टेक्सटाइल डेटा लोड करें',
    ur: 'نمونہ ٹیکسٹائل ڈیٹا لوڈ کریں',
    ar: 'تحميل بيانات أقمشة تجريبية',
    ne: 'नमुना कपडा डेटा लोड गर्नुहोस्',
    si: 'නියැදි රෙදි දත්ත පූරණය කරන්න',
  },

  // Navigation Groups
  navOperations: {
    en: 'Operations',
    bn: 'কার্যক্রম',
    hi: 'संचालन',
    ur: 'آپریشنز',
    ar: 'العمليات',
    ne: 'सञ्चालन',
    si: 'මෙහෙයුම්',
  },
  navInventory: {
    en: 'Inventory',
    bn: 'ইনভেন্টরি',
    hi: 'इन्वेंट्री',
    ur: 'انوینٹری',
    ar: 'المخزون',
    ne: 'इन्भेन्टरी',
    si: 'තොග',
  },
  navFinance: {
    en: 'Finance',
    bn: 'অর্থ ও হিসাব',
    hi: 'वित्त',
    ur: 'مالیات',
    ar: 'المالية',
    ne: 'वित्त',
    si: 'මූල්‍ය',
  },
  navPlatform: {
    en: 'Platform',
    bn: 'প্ল্যাটফর্ম',
    hi: 'प्लेटफ़ॉर्म',
    ur: 'پلیٹ فارم',
    ar: 'المنصة',
    ne: 'प्लेटफर्म',
    si: 'වේදිකාව',
  },

  // Navigation Items
  dashboard: { en: 'Dashboard', bn: 'ড্যাশবোর্ড', hi: 'डैशबोर्ड', ur: 'ڈیش بورڈ', ar: 'لوحة التحكم', ne: 'ड्यासबोर्ड', si: 'උපකරණ පුවරුව' },
  pos: { en: 'POS Billing', bn: 'পিওএস বিলিং', hi: 'POS बिलिंग', ur: 'POS بلنگ', ar: 'نقطة البيع', ne: 'POS बिलिङ', si: 'POS බිල්පත්' },
  catalog: { en: 'Fabric Catalog', bn: 'কাপড় ক্যাটালগ', hi: 'फ़ैब्रिक कैटलॉग', ur: 'فیبرک کیٹلاگ', ar: 'كتالوج الأقمشة', ne: 'कपडा सूची', si: 'රෙදි නාමාවලිය' },
  rolls: { en: 'Roll Inventory', bn: 'রোল ও থান স্টক', hi: 'रोल इन्वेंट्री', ur: 'رول انوینٹری', ar: 'مخزون اللفات', ne: 'रोल स्टक', si: 'රෝල් ඉන්වෙන්ටරි' },
  parties: { en: 'Customers & Suppliers', bn: 'ক্রেতা ও সরবরাহকারী', hi: 'ग्राहक और सप्लायर', ur: 'گاہک اور سپلائرز', ar: 'العملاء والموردون', ne: 'ग्राहक र आपूर्तिकर्ता', si: 'පාරිභෝගිකයින්' },
  purchases: { en: 'Purchases', bn: 'ক্রয় ব্যবস্থাপনা', hi: 'खरीद', ur: 'خریداری', ar: 'المشتريات', ne: 'खरिद', si: 'මිලදී ගැනීම්' },
  warehouses: { en: 'Warehouses', bn: 'গুদাম ও শাখা', hi: 'गोदाम और शाखा', ur: 'گودام اور شاخیں', ar: 'المستودعات', ne: 'गोदाम र शाखा', si: 'ගබඩා සහ ශාඛා' },
  finance: { en: 'Accounting', bn: 'অ্যাকাউন্টিং', hi: 'लेखांकन', ur: 'اکاؤنٹنگ', ar: 'المحاسبة', ne: 'लेखा', si: 'ගිණුම්කරණය' },
  returns: { en: 'Returns & Refunds', bn: 'ফেরত ও রিফান্ড', hi: 'रिटर्न और रिफ़ंड', ur: 'واپسی اور ریفنڈ', ar: 'المرتجعات', ne: 'फिर्ता', si: 'ආපසු ගැනීම්' },
  reports: { en: 'Reports', bn: 'রিপোর্ট ও বিশ্লেষণ', hi: 'रिपोर्ट', ur: 'رپورٹس', ar: 'التقارير', ne: 'रिपोर्ट', si: 'වාර්තා' },
  staff: { en: 'Staff & Settings', bn: 'স্টাফ ও সেটিংস', hi: 'स्टाफ़ और सेटिंग्स', ur: 'عملہ اور ترتیبات', ar: 'الفريق والإعدادات', ne: 'कर्मचारी र सेटिङ', si: 'කාර්ය මණ්ඩලය' },
  super_admin: { en: 'Super Admin', bn: 'সুপার অ্যাডমিন', hi: 'सुपर एडमिन', ur: 'سپر ایڈمن', ar: 'المشرف العام', ne: 'सुपर एडमिन', si: 'සුපිරි පරිපාලක' },

  // Common Actions
  search: { en: 'Search...', bn: 'খুঁজুন...', hi: 'खोजें...', ur: 'تلاش کریں...', ar: 'بحث...', ne: 'खोज्नुहोस्...', si: 'සොයන්න...' },
  allBranches: { en: 'All Branches', bn: 'সকল শাখা', hi: 'सभी शाखाएँ', ur: 'تمام شاخیں', ar: 'جميع الفروع', ne: 'सबै शाखा', si: 'සියලුම ශාඛා' },
  add: { en: 'Add', bn: 'যোগ করুন', hi: 'जोड़ें', ur: 'شامل کریں', ar: 'إضافة', ne: 'थप्नुहोस्', si: 'එකතු කරන්න' },
  save: { en: 'Save', bn: 'সংরক্ষণ', hi: 'सहेजें', ur: 'محفوظ کریں', ar: 'حفظ', ne: 'बचत', si: 'සුරකින්න' },
  cancel: { en: 'Cancel', bn: 'বাতিল', hi: 'रद्द करें', ur: 'منسوخ', ar: 'إلغاء', ne: 'रद्द', si: 'අවලංගු කරන්න' },
  close: { en: 'Close', bn: 'বন্ধ', hi: 'बंद करें', ur: 'بند کریں', ar: 'إغلاق', ne: 'बन्द', si: 'වසන්න' },
  delete: { en: 'Delete', bn: 'মুছুন', hi: 'हटाएँ', ur: 'حذف کریں', ar: 'حذف', ne: 'हटाउनुहोस्', si: 'මකන්න' },
  edit: { en: 'Edit', bn: 'সম্পাদনা', hi: 'संपादित करें', ur: 'ترمیم', ar: 'تعديل', ne: 'सम्पादन', si: 'සංස්කරණය' },
  print: { en: 'Print', bn: 'প্রিন্ট', hi: 'प्रिंट', ur: 'پرنٹ', ar: 'طباعة', ne: 'प्रिन्ट', si: 'මුද්‍රණය' },
  exportCsv: { en: 'Export CSV', bn: 'সিএসভি ডাউনলোড', hi: 'CSV निर्यात', ur: 'CSV برآمد', ar: 'تصدير CSV', ne: 'CSV निर्यात', si: 'CSV බාගන්න' },
  exportExcel: { en: 'Export Excel', bn: 'এক্সেল ডাউনলোড', hi: 'Excel निर्यात', ur: 'Excel برآمد', ar: 'تصدير Excel', ne: 'Excel निर्यात', si: 'Excel බාගන්න' },
  refresh: { en: 'Refresh', bn: 'রিফ্রেশ', hi: 'रीफ़्रेश', ur: 'ریفریش', ar: 'تحديث', ne: 'रिफ्रेस', si: 'නැවුම් කරන්න' },
  signOut: { en: 'Sign out', bn: 'সাইন আউট', hi: 'साइन आउट', ur: 'سائن آؤٹ', ar: 'تسجيل الخروج', ne: 'साइन आउट', si: 'ඉවත් වන්න' },
  openPos: { en: 'Open POS', bn: 'পিওএস খুলুন', hi: 'POS खोलें', ur: 'POS کھولیں', ar: 'فتح نقطة البيع', ne: 'POS खोल्नुहोस्', si: 'POS විවෘත කරන්න' },
  email: { en: 'Email', bn: 'ইমেইল', hi: 'ईमेल', ur: 'ای میل', ar: 'البريد الإلكتروني', ne: 'इमेल', si: 'විද්‍යුත් තැපෑල' },

  // Date Filters
  today: { en: 'Today', bn: 'আজ', hi: 'आज', ur: 'آج', ar: 'اليوم', ne: 'आज', si: 'අද' },
  yesterday: { en: 'Yesterday', bn: 'গতকাল', hi: 'कल', ur: 'کل', ar: 'أمس', ne: 'हिजो', si: 'ඊයේ' },
  this_week: { en: 'This Week', bn: 'এই সপ্তাহ', hi: 'इस सप्ताह', ur: 'اس ہفتے', ar: 'هذا الأسبوع', ne: 'यो हप्ता', si: 'මෙම සතිය' },
  this_month: { en: 'This Month', bn: 'এই মাস', hi: 'इस माह', ur: 'اس مہینے', ar: 'هذا الشهر', ne: 'यो महिना', si: 'මෙම මාසය' },
  last_month: { en: 'Last Month', bn: 'গত মাস', hi: 'पिछले माह', ur: 'گزشتہ ماہ', ar: 'الشهر الماضي', ne: 'गत महिना', si: 'පසුගිය මාසය' },
  custom: { en: 'Custom', bn: 'কাস্টম', hi: 'कस्टम', ur: 'حسب ضرورت', ar: 'مخصص', ne: 'कस्टम', si: 'අභිරුචි' },

  // Dashboard KPIs
  totalSales: { en: 'Total Sales', bn: 'মোট বিক্রয়', hi: 'कुल बिक्री', ur: 'کل فروخت', ar: 'إجمالي المبيعات', ne: 'कुल बिक्री', si: 'මුළු විකුණුම්' },
  totalPurchases: { en: 'Purchases', bn: 'মোট ক্রয়', hi: 'कुल खरीद', ur: 'کل خریداری', ar: 'المشتريات', ne: 'कुल खरिद', si: 'මිලදී ගැනීම්' },
  grossProfit: { en: 'Gross Profit', bn: 'মোট লাভ', hi: 'सकल लाभ', ur: 'مجموعی منافع', ar: 'إجمالي الربح', ne: 'कुल नाफा', si: 'දළ ලාභය' },
  totalExpenses: { en: 'Expenses', bn: 'মোট খরচ', hi: 'खर्च', ur: 'اخراجات', ar: 'المصروفات', ne: 'खर्च', si: 'වියදම්' },
  receivables: { en: 'Receivables', bn: 'বকেয়া পাওনা', hi: 'प्राप्य राशि', ur: 'قابل وصول', ar: 'المستحقات', ne: 'लिनुपर्ने बाँकी', si: 'ලැබිය යුතු මුදල්' },
  payables: { en: 'Supplier Payables', bn: 'সরবরাহকারী দেনা', hi: 'देय राशि', ur: 'قابل ادائیگی', ar: 'الذمم الدائنة', ne: 'तिर्नुपर्ने बाँकी', si: 'ගෙවිය යුතු මුදල්' },
  inventoryValue: { en: 'Inventory Value', bn: 'স্টক মূল্য', hi: 'इन्वेंट्री मूल्य', ur: 'اسٹاک مالیت', ar: 'قيمة المخزون', ne: 'स्टक मूल्य', si: 'තොග වටිනාකම' },
  stockQuantity: { en: 'Stock Length', bn: 'মোট স্টক দৈর্ঘ্য', hi: 'स्टॉक लंबाई', ur: 'اسٹاک لمبائی', ar: 'طول المخزون', ne: 'स्टक लम्बाइ', si: 'තොග දිග' },
  activeProducts: { en: 'Active Fabrics', bn: 'সক্রিয় কাপড়', hi: 'सक्रिय फ़ैब्रिक', ur: 'فعال کپڑے', ar: 'أقمشة نشطة', ne: 'सक्रिय कपडा', si: 'සක්‍රීය රෙදි' },
  lowStockAlerts: { en: 'Low Stock Alerts', bn: 'কম স্টক সতর্কতা', hi: 'कम स्टॉक अलर्ट', ur: 'کم اسٹاک الرٹ', ar: 'تنبيهات نقص المخزون', ne: 'कम स्टक सूचना', si: 'අඩු තොග ඇඟවීම්' },
  nearEmptyRolls: { en: 'Near-Empty Rolls', bn: 'প্রায় শেষ রোল', hi: 'लगभग खाली रोल', ur: 'قریب ختم رول', ar: 'لفات أوشكت على النفاد', ne: 'सकिन लागेका रोल', si: 'අවසන් වෙමින් පවතින රෝල්' },
  recentTransactions: { en: 'Recent Transactions', bn: 'সাম্প্রতিক লেনদেন', hi: 'हालिया लेनदेन', ur: 'حالیہ لین دین', ar: 'المعاملات الأخيرة', ne: 'हालैका कारोबार', si: 'මෑත ගනුදෙනු' },
  bestSelling: { en: 'Best-Selling Fabrics', bn: 'সর্বাধিক বিক্রিত কাপড়', hi: 'सर्वाधिक बिकने वाले फ़ैब्रिक', ur: 'سب سے زیادہ فروخت', ar: 'الأقمشة الأكثر مبيعاً', ne: 'सर्वाधिक बिक्रि', si: 'වැඩියෙන්ම අලෙවි වූ රෙදි' },
  topCustomers: { en: 'Top Customers', bn: 'শীর্ষ ক্রেতা', hi: 'शीर्ष ग्राहक', ur: 'سرفہرست گاہک', ar: 'أهم العملاء', ne: 'शीर्ष ग्राहक', si: 'ප්‍රධාන පාරිභෝගිකයින්' },
  revenueTrend: { en: 'Sales & Profit Trend', bn: 'বিক্রয় ও লাভের প্রবণতা', hi: 'बिक्री व लाभ रुझान', ur: 'فروخت اور منافع کا رجحان', ar: 'اتجاه المبيعات والأرباح', ne: 'बिक्री र नाफा प्रवृत्ति', si: 'විකුණුම් සහ ලාභ ප්‍රවණතාව' },
  branchPerformance: { en: 'Branch Performance', bn: 'শাখাভিত্তিক পারফরম্যান্স', hi: 'शाखा प्रदर्शन', ur: 'برانچ کارکردگی', ar: 'أداء الفروع', ne: 'शाखा प्रदर्शन', si: 'ශාඛා කාර්ය සාධනය' },
  cashFlowSummary: { en: 'Cash Flow Summary', bn: 'ক্যাশ ফ্লো সারাংশ', hi: 'नकदी प्रवाह सारांश', ur: 'کیش فلو خلاصہ', ar: 'ملخص التدفق النقدي', ne: 'नगद प्रवाह सारांश', si: 'මුදල් ප්‍රවාහ සාරාංශය' },

  // POS & Invoice
  rollId: { en: 'Roll ID', bn: 'রোল আইডি', hi: 'रोल आईडी', ur: 'رول آئی ڈی', ar: 'رقم اللفة', ne: 'रोल आईडी', si: 'රෝල් අංකය' },
  initialLength: { en: 'Initial Length', bn: 'প্রাথমিক দৈর্ঘ্য', hi: 'प्रारंभिक लंबाई', ur: 'ابتدائی لمبائی', ar: 'الطول الأولي', ne: 'प्रारम्भिक लम्बाइ', si: 'මුල් දිග' },
  remainingLength: { en: 'Remaining Length', bn: 'অবশিষ্ট দৈর্ঘ্য', hi: 'शेष लंबाई', ur: 'باقی لمبائی', ar: 'الطول المتبقي', ne: 'बाँकी लम्बाइ', si: 'ඉතිරි දිග' },
  cutLength: { en: 'Cut Length', bn: 'কাটা দৈর্ঘ্য', hi: 'कट लंबाई', ur: 'کٹ لمبائی', ar: 'طول القص', ne: 'कट लम्बाइ', si: 'කපන දිග' },
  retail: { en: 'Retail', bn: 'খুচরা', hi: 'खुदरा', ur: 'ریٹیل', ar: 'تجزئة', ne: 'खुद्रा', si: 'සිල්ලර' },
  wholesale: { en: 'Wholesale', bn: 'পাইকারি', hi: 'थोक', ur: 'ہول سیل', ar: 'جملة', ne: 'थोक', si: 'තොග' },
  manualPick: { en: 'Manual Roll Pick', bn: 'ম্যানুয়াল রোল নির্বাচন', hi: 'मैनुअल रोल चयन', ur: 'مینول رول انتخاب', ar: 'اختيار يدوي للفة', ne: 'म्यानुअल रोल छनोट', si: 'අතින් රෝල් තේරීම' },
  fifoPick: { en: 'FIFO Auto-Pick', bn: 'স্বয়ংক্রিয় FIFO রোল', hi: 'स्वतः FIFO चयन', ur: 'خودکار FIFO انتخاب', ar: 'اختيار FIFO تلقائي', ne: 'स्वत: FIFO छनोट', si: 'ස්වයංක්‍රීය FIFO' },
  subtotal: { en: 'Subtotal', bn: 'সাবটোটাল', hi: 'उप-योग', ur: 'ذیلی کل', ar: 'المجموع الفرعي', ne: 'उप-योग', si: 'උප එකතුව' },
  discount: { en: 'Discount', bn: 'ছাড়', hi: 'छूट', ur: 'رعایت', ar: 'الخصم', ne: 'छुट', si: 'වට්ටම්' },
  vat: { en: 'VAT / Tax', bn: 'ভ্যাট / ট্যাক্স', hi: 'जीएसटी / टैक्स', ur: 'ٹیکس / VAT', ar: 'الضريبة / VAT', ne: 'भ्याट / कर', si: 'වැට් / බදු' },
  delivery: { en: 'Delivery', bn: 'ডেলিভারি', hi: 'डिलीवरी', ur: 'ڈیلیوری', ar: 'التوصيل', ne: 'डेलिभरी', si: 'බෙදාහැරීම' },
  grandTotal: { en: 'Total', bn: 'মোট', hi: 'कुल राशि', ur: 'کل رقم', ar: 'الإجمالي', ne: 'कुल रकम', si: 'මුළු එකතුව' },
  paidAmount: { en: 'Paid', bn: 'পরিশোধিত', hi: 'भुगतान', ur: 'ادا شدہ', ar: 'المدفوع', ne: 'भुक्तानी', si: 'ගෙවූ මුදල' },
  dueAmount: { en: 'Due', bn: 'বকেয়া', hi: 'बकाया', ur: 'بقایا', ar: 'المتبقي', ne: 'बाँकी', si: 'හිඟ මුදල' },
  completeSale: { en: 'Complete Sale', bn: 'বিক্রয় সম্পন্ন করুন', hi: 'बिक्री पूर्ण करें', ur: 'فروخت مکمل کریں', ar: 'إتمام البيع', ne: 'बिक्री सम्पन्न गर्नुहोस्', si: 'විකිණීම සම්පූර්ණ කරන්න' },
  offlineMode: { en: 'Offline Mode', bn: 'অফলাইন মোড', hi: 'ऑफ़लाइन मोड', ur: 'آف لائن موڈ', ar: 'وضع عدم الاتصال', ne: 'अफलाइन मोड', si: 'නොබැඳි ප්‍රකාරය' },
  pendingSync: { en: 'Pending Sync', bn: 'সিঙ্ক অপেক্ষমাণ', hi: 'सिंक लंबित', ur: 'سنک زیر التواء', ar: 'بانتظار المزامنة', ne: 'सिंक बाँकी', si: 'සමමුහුර්ත කිරීමට' },
  syncNow: { en: 'Sync Now', bn: 'এখনই সিঙ্ক করুন', hi: 'अभी सिंक करें', ur: 'ابھی سنک کریں', ar: 'مزامنة الآن', ne: 'अहिले सिंक गर्नुहोस्', si: 'දැන් සමමුහුර්ත කරන්න' },
  scanCode: { en: 'Scan QR / Barcode', bn: 'QR / বারকোড স্ক্যান', hi: 'QR / बारकोड स्कैन', ur: 'QR / بارکوڈ اسکین', ar: 'مسح QR / باركود', ne: 'QR / बारकोड स्क्यान', si: 'QR / බාර්කෝඩ් ස්කෑන්' },
  scannerTitle: { en: 'Roll Scanner', bn: 'রোল স্ক্যানার', hi: 'रोल स्कैनर', ur: 'رول اسکینر', ar: 'ماسح اللفات', ne: 'रोल स्क्यानर', si: 'රෝල් ස්කෑනරය' },
  scannerHint: { en: 'Point camera at a FabricOS QR tag or barcode label', bn: 'ফ্যাব্রিকওএস QR ট্যাগ বা বারকোডে ক্যামেরা ধরুন', hi: 'FabricOS QR टैग या बारकोड पर कैमरा रखें', ur: 'FabricOS QR ٹیگ یا بارکوڈ پر کیمرہ رکھیں', ar: 'وجّه الكاميرا نحو رمز QR أو باركود اللفة', ne: 'QR ट्याग वा बारकोडमा क्यामेरा राख्नुहोस्', si: 'QR ටැගය හෝ බාර්කෝඩ් වෙත කැමරාව යොමු කරන්න' },
  selectMode: { en: 'Select Roll', bn: 'রোল নির্বাচন', hi: 'रोल चुनें', ur: 'رول منتخب کریں', ar: 'اختيار لفة', ne: 'रोल छान्नुहोस्', si: 'රෝල තෝරන්න' },
  continuousMode: { en: 'Quick-Cut & Keep Open', bn: 'দ্রুত কাট ও চালু রাখুন', hi: 'त्वरित कट व खुला रखें', ur: 'فوری کٹ اور کھلا رکھیں', ar: 'قص سريع وإبقاء الماسح مفتوحاً', ne: 'छिटो कट र खुला राख्नुहोस्', si: 'ක්ෂණික කැපුම' },
  switchCamera: { en: 'Switch Camera', bn: 'ক্যামেরা বদলান', hi: 'कैमरा बदलें', ur: 'کیمرہ بدلیں', ar: 'تبديل الكاميرا', ne: 'क्यामेरा बदल्नुहोस्', si: 'කැමරාව මාරු කරන්න' },
  uploadPhoto: { en: 'Scan Photo', bn: 'ছবি স্ক্যান', hi: 'फ़ोटो स्कैन', ur: 'تصویر اسکین', ar: 'مسح صورة', ne: 'फोटो स्क्यान', si: 'ඡායාරූප ස්කෑන්' },
  manualCodePlaceholder: { en: 'Enter or paste Roll ID / barcode...', bn: 'রোল আইডি বা বারকোড লিখুন...', hi: 'रोल आईडी या बारकोड दर्ज करें...', ur: 'رول آئی ڈی یا بارکوڈ لکھیں...', ar: 'أدخل رقم اللفة أو الباركود...', ne: 'रोल आईडी वा बारकोड लेख्नुहोस्...', si: 'රෝල් අංකය ඇතුළත් කරන්න...' },
  invoiceNo: { en: 'Invoice', bn: 'চালান নং', hi: 'चालान नं', ur: 'انوائس نمبر', ar: 'رقم الفاتورة', ne: 'बिल नं', si: 'ඉන්වොයිසිය' },
  customer: { en: 'Customer', bn: 'ক্রেতা', hi: 'ग्राहक', ur: 'گاہک', ar: 'العميل', ne: 'ग्राहक', si: 'පාරිභෝගිකයා' },
  billedBy: { en: 'Billed by', bn: 'বিলকারী', hi: 'बिलकर्ता', ur: 'بل بنانے والا', ar: 'بواسطة', ne: 'बिल गर्ने', si: 'බිල් කළේ' },
  thankYou: { en: 'Thank you for your business.', bn: 'আপনার ব্যবসার জন্য ধন্যবাদ।', hi: 'आपके व्यापार के लिए धन्यवाद।', ur: 'آپ کے کاروبار کا شکریہ۔', ar: 'شكراً لتعاملكم معنا.', ne: 'तपाईंको व्यापारको लागि धन्यवाद।', si: 'ඔබගේ ව්‍යාපාරයට ස්තූතියි.' },

  // Parties & Status
  customers: { en: 'Customers', bn: 'ক্রেতা', hi: 'ग्राहक', ur: 'گاہک', ar: 'العملاء', ne: 'ग्राहक', si: 'පාරිභෝගිකයින්' },
  suppliers: { en: 'Suppliers', bn: 'সরবরাহকারী', hi: 'सप्लायर', ur: 'سپلائرز', ar: 'الموردون', ne: 'आपूर्तिकर्ता', si: 'සැපයුම්කරුවන්' },
  full: { en: 'Full', bn: 'পূর্ণ', hi: 'पूर्ण', ur: 'مکمل', ar: 'ممتلئ', ne: 'पूर्ण', si: 'සම්පූර්ණ' },
  partially_sold: { en: 'Partial', bn: 'আংশিক বিক্রিত', hi: 'आंशिक', ur: 'جزوی', ar: 'جزئي', ne: 'आंशिक', si: 'අර්ධ' },
  low: { en: 'Low', bn: 'কম', hi: 'कम', ur: 'کم', ar: 'منخفض', ne: 'कम', si: 'අඩු' },
  empty: { en: 'Empty', bn: 'শেষ', hi: 'खाली', ur: 'خالی', ar: 'فارغ', ne: 'खाली', si: 'හිස්' },
  damaged: { en: 'Damaged', bn: 'ক্ষতিগ্রস্ত', hi: 'क्षतिग्रस्त', ur: 'خراب', ar: 'تالف', ne: 'क्षतिग्रस्त', si: 'හානි වූ' },
  reserved: { en: 'Reserved', bn: 'সংরক্ষিত', hi: 'आरक्षित', ur: 'محفوظ', ar: 'محجوز', ne: 'सुरक्षित', si: 'වෙන් කළ' },
  active: { en: 'Active', bn: 'সক্রিয়', hi: 'सक्रिय', ur: 'فعال', ar: 'نشط', ne: 'सक्रिय', si: 'සක්‍රීය' },
  inactive: { en: 'Inactive', bn: 'নিষ্ক্রিয়', hi: 'निष्क्रिय', ur: 'غیر فعال', ar: 'غير نشط', ne: 'निष्क्रिय', si: 'අක්‍රීය' },
  pending: { en: 'Pending', bn: 'অপেক্ষমাণ', hi: 'लंबित', ur: 'زیر التواء', ar: 'قيد الانتظار', ne: 'बाँकी', si: 'පොරොත්තු' },
  approved: { en: 'Approved', bn: 'অনুমোদিত', hi: 'स्वीकृत', ur: 'منظور شدہ', ar: 'معتمد', ne: 'स्वीकृत', si: 'අනුමත' },
  rejected: { en: 'Rejected', bn: 'প্রত্যাখ্যাত', hi: 'अस्वीकृत', ur: 'مسترد', ar: 'مرفوض', ne: 'अस्वीकृत', si: 'ප්‍රතික්ෂේපිත' },
};

export function tr(key: string, lang: Lang): string {
  const entry = DICT[key];
  if (!entry) return key;
  return (entry as Record<string, string>)[lang] ?? entry.en;
}
