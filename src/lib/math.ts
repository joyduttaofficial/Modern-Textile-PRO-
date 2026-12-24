/**
 * Exact fixed-precision arithmetic & international formatting for FabricOS.
 * Never uses binary floating-point arithmetic for financial or length totals.
 *
 * Lengths: 1 meter = 10,000 scaled integer units (0.0001 m precision)
 * Money:   1 currency unit = 100 minor scaled integer units (paisa / fils / cents / sen)
 */

export const METER_SCALE = 10_000;
export const METER_SCALE_BIG = 10_000n;
export const PAISA_SCALE = 100;

export type UnitOfMeasure =
  | 'meter'
  | 'cm'
  | 'mm'
  | 'yard'
  | 'feet'
  | 'inch'
  | 'piece'
  | 'roll'
  | 'thaan';

export type CurrencyCode =
  | 'BDT'
  | 'INR'
  | 'PKR'
  | 'NPR'
  | 'LKR'
  | 'AED'
  | 'SAR'
  | 'MYR'
  | 'USD'
  | 'GBP'
  | 'EUR';

export type Lang = 'en' | 'bn' | 'hi' | 'ur' | 'ar' | 'ne' | 'si';

export function isRtlLang(lang: Lang): boolean {
  return lang === 'ur' || lang === 'ar';
}

// Exact conversion factors to meters * 10,000 (fixed integer scaling)
const UNIT_TO_SCALED_METER: Record<Exclude<UnitOfMeasure, 'piece' | 'roll' | 'thaan'>, number> = {
  meter: 10_000, // 1 m = 1.0000 m
  cm: 100,       // 1 cm = 0.0100 m
  mm: 10,        // 1 mm = 0.0010 m
  yard: 9_144,   // 1 yd / gaj = 0.9144 m
  feet: 3_048,   // 1 ft = 0.3048 m
  inch: 254,     // 1 in = 0.0254 m
};

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toBnDigits(input: string): string {
  return input.replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function localizeDigits(input: string, lang: Lang): string {
  if (lang === 'bn') return toBnDigits(input);
  if (lang === 'ne') return input.replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)] ?? d);
  if (lang === 'ar') return input.replace(/\d/g, (d) => ARABIC_INDIC_DIGITS[Number(d)] ?? d);
  return input;
}

/**
 * Safely parse a decimal string like "12.75" into exact integer scaled units
 * without floating-point rounding drift.
 */
export function parseDecimalToScaled(raw: string | number, scaleDecimals: number): number {
  const str = String(raw).trim();
  if (!str) return 0;
  const neg = str.startsWith('-');
  const clean = neg ? str.slice(1) : str;
  if (!/^\d*(\.\d*)?$/.test(clean)) return 0;
  const [intPart = '0', fracPart = ''] = clean.split('.');
  const paddedFrac = (fracPart + '0'.repeat(scaleDecimals + 1)).slice(0, scaleDecimals + 1);
  const keepFrac = paddedFrac.slice(0, scaleDecimals);
  const roundDigit = Number(paddedFrac[scaleDecimals] ?? '0');
  let total = BigInt(intPart || '0') * BigInt(10 ** scaleDecimals) + BigInt(keepFrac || '0');
  if (roundDigit >= 5) {
    total += 1n;
  }
  const num = Number(total);
  return neg ? -num : num;
}

export function unitToScaledMeters(
  quantityRaw: string | number,
  unit: UnitOfMeasure,
  customFactorMeters = 1
): number {
  const qtyScaled = parseDecimalToScaled(quantityRaw, 4); // qty * 10,000
  if (unit === 'piece' || unit === 'roll' || unit === 'thaan') {
    const factorScaled = parseDecimalToScaled(customFactorMeters, 4);
    return Number((BigInt(qtyScaled) * BigInt(factorScaled)) / METER_SCALE_BIG);
  }
  const factor = BigInt(UNIT_TO_SCALED_METER[unit]);
  return Number((BigInt(qtyScaled) * factor) / METER_SCALE_BIG);
}

export function scaledMetersToUnitNumber(
  scaledMeters: number,
  unit: UnitOfMeasure,
  customFactorMeters = 1
): number {
  if (unit === 'meter') return scaledMeters / METER_SCALE;
  if (unit === 'piece' || unit === 'roll' || unit === 'thaan') {
    const factor = customFactorMeters > 0 ? customFactorMeters : 1;
    return scaledMeters / METER_SCALE / factor;
  }
  return scaledMeters / UNIT_TO_SCALED_METER[unit];
}

export function unitShortLabel(unit: UnitOfMeasure, lang: Lang = 'en'): string {
  const labels: Record<UnitOfMeasure, Partial<Record<Lang, string>> & { en: string }> = {
    meter: { en: 'm', bn: 'মি', hi: 'मी', ur: 'میٹر', ar: 'م', ne: 'मी', si: 'මී' },
    cm: { en: 'cm', bn: 'সেমি', hi: 'सेमी', ur: 'سینٹی میٹر', ar: 'سم', ne: 'सेमी', si: 'සෙ.මී' },
    mm: { en: 'mm', bn: 'মিমি', hi: 'मिमी', ur: 'ملی میٹر', ar: 'مم', ne: 'मिमी', si: 'මි.මී' },
    yard: { en: 'yd/gaj', bn: 'গজ', hi: 'गज', ur: 'گز', ar: 'ياردة', ne: 'गज', si: 'යාර' },
    feet: { en: 'ft', bn: 'ফুট', hi: 'फ़ुट', ur: 'فٹ', ar: 'قدم', ne: 'फिट', si: 'අඩි' },
    inch: { en: 'in', bn: 'ইঞ্চি', hi: 'इंच', ur: 'انچ', ar: 'بوصة', ne: 'इन्च', si: 'අඟල්' },
    piece: { en: 'pcs', bn: 'পিস', hi: 'पीस', ur: 'پیس', ar: 'قطعة', ne: 'पिस', si: 'කෑලි' },
    roll: { en: 'roll', bn: 'রোল', hi: 'रोल', ur: 'رول', ar: 'لفة', ne: 'रोल', si: 'රෝල්' },
    thaan: { en: 'thaan', bn: 'থান', hi: 'थान', ur: 'تھان', ar: 'ثوب', ne: 'थान', si: 'තාන්' },
  };
  return labels[unit][lang] ?? labels[unit].en;
}

export function formatLength(
  scaledMeters: number,
  unit: UnitOfMeasure = 'meter',
  lang: Lang = 'en',
  decimals = 2
): string {
  const val = scaledMetersToUnitNumber(scaledMeters, unit);
  const formatted = val.toFixed(decimals).replace(/\.00$/, '');
  const str = `${formatted} ${unitShortLabel(unit, lang)}`;
  return lang === 'bn' ? toBnDigits(str) : str;
}

export function toPaisa(raw: string | number): number {
  return parseDecimalToScaled(raw, 2);
}

export function fromPaisa(paisa: number): number {
  return paisa / PAISA_SCALE;
}

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  BDT: '৳',
  INR: '₹',
  PKR: '₨',
  NPR: 'रू',
  LKR: 'Rs ',
  AED: 'AED ',
  SAR: 'SAR ',
  MYR: 'RM',
  USD: '$',
  GBP: '£',
  EUR: '€',
};

const SOUTH_ASIAN_CURRENCIES = new Set<CurrencyCode>(['BDT', 'INR', 'PKR', 'NPR']);

export function currencySymbol(currency: CurrencyCode): string {
  return CURRENCY_SYMBOLS[currency] ?? '$';
}

export function formatMoney(
  minorUnits: number,
  currency: CurrencyCode = 'BDT',
  lang: Lang = 'en',
  showDecimals = false
): string {
  const neg = minorUnits < 0;
  const absMinor = Math.abs(Math.round(minorUnits));
  const whole = Math.floor(absMinor / PAISA_SCALE);
  const frac = absMinor % PAISA_SCALE;
  const locale = SOUTH_ASIAN_CURRENCIES.has(currency) ? 'en-IN' : 'en-US';
  const formattedWhole = whole.toLocaleString(locale);
  const body =
    showDecimals || frac !== 0
      ? `${formattedWhole}.${String(frac).padStart(2, '0')}`
      : formattedWhole;
  const out = `${neg ? '-' : ''}${currencySymbol(currency)}${body}`;
  return lang === 'bn' ? toBnDigits(out) : out;
}

export interface CurrencyConversionRecord {
  originalAmountMinor: number;
  originalCurrency: CurrencyCode;
  exchangeRate: number;
  convertedAmountMinor: number;
  targetCurrency: CurrencyCode;
  exchangeRateDate: string;
}

/**
 * Converts minor currency units with exact scaled-integer rounding while preserving
 * the original amount, currency, FX rate, and effective date.
 */
export function convertMinorUnits(
  originalAmountMinor: number,
  originalCurrency: CurrencyCode,
  targetCurrency: CurrencyCode,
  exchangeRate: number,
  exchangeRateDate = todayDateKey()
): CurrencyConversionRecord {
  const safeOriginal = Math.round(originalAmountMinor);
  if (originalCurrency === targetCurrency) {
    return {
      originalAmountMinor: safeOriginal,
      originalCurrency,
      exchangeRate: 1,
      convertedAmountMinor: safeOriginal,
      targetCurrency,
      exchangeRateDate,
    };
  }
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 1;
  const rateScaled = BigInt(parseDecimalToScaled(safeRate.toFixed(6), 6));
  const num = BigInt(safeOriginal) * rateScaled;
  const half = 500_000n;
  const converted = num >= 0n ? (num + half) / 1_000_000n : (num - half) / 1_000_000n;
  return {
    originalAmountMinor: safeOriginal,
    originalCurrency,
    exchangeRate: safeRate,
    convertedAmountMinor: Number(converted),
    targetCurrency,
    exchangeRateDate,
  };
}

/**
 * Exact BigInt line total:
 * (lengthScaled [m * 10000] * pricePerMMinor [currency * 100]) / 10000 => minor units
 */
export function computeLineTotalPaisa(lengthScaled: number, pricePerMPaisa: number): number {
  const num = BigInt(Math.round(lengthScaled)) * BigInt(Math.round(pricePerMPaisa));
  const half = 5_000n;
  const rounded = num >= 0n ? (num + half) / METER_SCALE_BIG : (num - half) / METER_SCALE_BIG;
  return Number(rounded);
}

export function computeVatPaisa(taxablePaisa: number, vatRatePercent: number): number {
  const rateScaled = BigInt(parseDecimalToScaled(vatRatePercent, 2)); // e.g. 7.5% -> 750
  const num = BigInt(Math.round(taxablePaisa)) * rateScaled;
  const rounded = (num + 5_000n) / 10_000n;
  return Number(rounded);
}

export function computeRollStatus(
  remainingScaled: number,
  initialScaled: number,
  lowThresholdScaled: number,
  isDamaged = false
): 'full' | 'partially_sold' | 'low' | 'empty' | 'damaged' {
  if (remainingScaled <= 0) return 'empty';
  if (isDamaged && remainingScaled <= lowThresholdScaled) return 'damaged';
  if (remainingScaled <= lowThresholdScaled) return 'low';
  if (remainingScaled < initialScaled) return 'partially_sold';
  return 'full';
}

export function todayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateForLocale(
  dateKeyOrIso: string,
  format: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' = 'YYYY-MM-DD',
  timezone?: string
): string {
  if (!dateKeyOrIso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKeyOrIso)) {
    const [y, m, d] = dateKeyOrIso.split('-');
    if (format === 'DD/MM/YYYY') return `${d}/${m}/${y}`;
    if (format === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
    return dateKeyOrIso;
  }
  try {
    const dt = new Date(dateKeyOrIso);
    if (Number.isNaN(dt.getTime())) return dateKeyOrIso;
    return new Intl.DateTimeFormat(format === 'MM/DD/YYYY' ? 'en-US' : 'en-GB', {
      timeZone: timezone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);
  } catch {
    return dateKeyOrIso;
  }
}

export function formatNumber(value: number, lang: Lang = 'en', locale = 'en-IN'): string {
  const str = value.toLocaleString(locale);
  return lang === 'bn' ? toBnDigits(str) : str;
}

export function generateSafeId(prefix = 'id'): string {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rnd}`;
}
