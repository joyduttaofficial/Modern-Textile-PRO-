/**
 * Exact fixed-precision arithmetic for FabricOS.
 * Never uses binary floating-point arithmetic for financial or length totals.
 *
 * Lengths: 1 meter = 10,000 scaled integer units (0.0001 m precision)
 * Money:   1 currency unit (BDT) = 100 paisa scaled integer units
 */

export const METER_SCALE = 10_000;
export const METER_SCALE_BIG = 10_000n;
export const PAISA_SCALE = 100;

export type UnitOfMeasure = 'meter' | 'yard' | 'feet' | 'inch' | 'piece' | 'roll' | 'thaan';
export type CurrencyCode = 'BDT' | 'INR' | 'USD';
export type Lang = 'en' | 'bn';

// Exact conversion factors to meters * 10,000 (fixed integer scaling)
const UNIT_TO_SCALED_METER: Record<Exclude<UnitOfMeasure, 'piece' | 'roll' | 'thaan'>, number> = {
  meter: 10_000, // 1 m = 1.0000 m
  yard: 9_144,   // 1 yd / gaj = 0.9144 m
  feet: 3_048,   // 1 ft = 0.3048 m
  inch: 254,     // 1 in = 0.0254 m
};

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnDigits(input: string): string {
  return input.replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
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
  const labels: Record<UnitOfMeasure, [string, string]> = {
    meter: ['m', 'মি'],
    yard: ['yd/gaj', 'গজ'],
    feet: ['ft', 'ফুট'],
    inch: ['in', 'ইঞ্চি'],
    piece: ['pcs', 'পিস'],
    roll: ['roll', 'রোল'],
    thaan: ['thaan', 'থান'],
  };
  return labels[unit][lang === 'bn' ? 1 : 0];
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

export function currencySymbol(currency: CurrencyCode): string {
  if (currency === 'INR') return '₹';
  if (currency === 'USD') return '$';
  return '৳';
}

export function formatMoney(
  paisa: number,
  currency: CurrencyCode = 'BDT',
  lang: Lang = 'en',
  showDecimals = false
): string {
  const neg = paisa < 0;
  const absPaisa = Math.abs(Math.round(paisa));
  const whole = Math.floor(absPaisa / PAISA_SCALE);
  const frac = absPaisa % PAISA_SCALE;
  const formattedWhole = whole.toLocaleString(currency === 'USD' ? 'en-US' : 'en-IN');
  const body =
    showDecimals || frac !== 0
      ? `${formattedWhole}.${String(frac).padStart(2, '0')}`
      : formattedWhole;
  const out = `${neg ? '-' : ''}${currencySymbol(currency)}${body}`;
  return lang === 'bn' ? toBnDigits(out) : out;
}

/**
 * Exact BigInt line total:
 * (lengthScaled [m * 10000] * pricePerMPaisa [BDT * 100]) / 10000 => paisa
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

export function formatNumber(value: number, lang: Lang = 'en'): string {
  const str = value.toLocaleString('en-IN');
  return lang === 'bn' ? toBnDigits(str) : str;
}

export function generateSafeId(prefix = 'id'): string {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rnd}`;
}
