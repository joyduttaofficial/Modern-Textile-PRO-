import { getCountryConfig, type CountryCode } from './countries.ts';
import { parseDecimalToScaled } from './math.ts';

export interface TaxComponentConfig {
  id: string;
  label: string;
  ratePercent: number;
}

export interface TaxRuleConfig {
  enabled: boolean;
  label: string;
  mode: 'exclusive' | 'inclusive' | 'exempt';
  ratePercent: number;
  components: TaxComponentConfig[];
  effectiveFrom?: string; // ISO YYYY-MM-DD
  taxRegistrationNo?: string;
  hsnOrCode?: string;
  interState?: boolean; // For India GST: IGST vs CGST+SGST
}

export interface TaxBreakdownComponent {
  id: string;
  label: string;
  ratePercent: number;
  amountPaisa: number;
}

export interface TaxBreakdownResult {
  taxableBasePaisa: number;
  totalTaxPaisa: number;
  grossTotalPaisa: number;
  effectiveRatePercent: number;
  mode: 'exclusive' | 'inclusive' | 'exempt';
  label: string;
  components: TaxBreakdownComponent[];
  disclaimer: string;
}

/**
 * Exact integer-scaled percentage calculation (no float rounding drift).
 * ratePercent up to 2 decimal places (e.g. 7.5% -> 750 basis hundredths).
 */
function calcPercentPaisa(basePaisa: number, ratePercent: number): number {
  const safeBase = Math.max(0, Math.round(basePaisa));
  const rateScaled = BigInt(Math.max(0, parseDecimalToScaled(ratePercent, 2)));
  const num = BigInt(safeBase) * rateScaled;
  return Number((num + 5_000n) / 10_000n);
}

/**
 * Builds default tax components for a country and rate (e.g., India CGST 2.5% + SGST 2.5% or IGST 5%).
 */
export function buildDefaultTaxComponents(
  countryCode: CountryCode,
  ratePercent: number,
  interState = false
): TaxComponentConfig[] {
  const safeRate = Math.max(0, ratePercent);
  if (safeRate === 0) return [];
  if (countryCode === 'IN') {
    if (interState) {
      return [{ id: 'igst', label: 'IGST', ratePercent: safeRate }];
    }
    const half = Number((safeRate / 2).toFixed(2));
    const otherHalf = Number((safeRate - half).toFixed(2));
    return [
      { id: 'cgst', label: 'CGST', ratePercent: half },
      { id: 'sgst', label: 'SGST', ratePercent: otherHalf },
    ];
  }
  const cfg = getCountryConfig(countryCode);
  return cfg.tax.components.map((c) => ({
    id: c.id,
    label: c.label,
    ratePercent: Number(((safeRate * c.sharePercent) / 100).toFixed(2)),
  }));
}

/**
 * Calculates exclusive, inclusive, or exempt tax with exact multi-component breakdown.
 * Never fabricates legal compliance — always attaches local review notice.
 */
export function calculateTaxBreakdown(params: {
  amountPaisa: number; // Net subtotal after discount (before tax if exclusive, incl. tax if inclusive)
  ratePercent: number;
  mode?: 'exclusive' | 'inclusive' | 'exempt';
  countryCode?: CountryCode;
  customComponents?: TaxComponentConfig[];
  interState?: boolean;
  label?: string;
}): TaxBreakdownResult {
  const country = getCountryConfig(params.countryCode);
  const mode = params.mode || 'exclusive';
  const safeAmount = Math.max(0, Math.round(params.amountPaisa));
  const rate = mode === 'exempt' ? 0 : Math.max(0, Number(params.ratePercent) || 0);

  if (mode === 'exempt' || rate === 0 || safeAmount === 0) {
    return {
      taxableBasePaisa: safeAmount,
      totalTaxPaisa: 0,
      grossTotalPaisa: safeAmount,
      effectiveRatePercent: 0,
      mode: mode === 'exempt' ? 'exempt' : mode,
      label: params.label || (mode === 'exempt' ? 'Tax Exempt' : country.tax.components[0]?.label || 'Tax'),
      components: [],
      disclaimer: country.tax.requiresComplianceNotice,
    };
  }

  let taxableBasePaisa = safeAmount;
  let totalTaxPaisa = 0;

  if (mode === 'inclusive') {
    // base = round(gross * 10000 / (10000 + rateScaled))
    const rateScaled = BigInt(parseDecimalToScaled(rate, 2));
    const denom = 10_000n + rateScaled;
    taxableBasePaisa = Number((BigInt(safeAmount) * 10_000n + denom / 2n) / denom);
    totalTaxPaisa = safeAmount - taxableBasePaisa;
  } else {
    totalTaxPaisa = calcPercentPaisa(safeAmount, rate);
  }

  const rawComponents =
    params.customComponents && params.customComponents.length > 0
      ? params.customComponents
      : buildDefaultTaxComponents(country.code, rate, Boolean(params.interState));

  const compSumRate = rawComponents.reduce((s, c) => s + Math.max(0, c.ratePercent), 0);

  const components: TaxBreakdownComponent[] = [];
  let allocated = 0;
  rawComponents.forEach((comp, idx) => {
    const isLast = idx === rawComponents.length - 1;
    let amt = 0;
    if (isLast) {
      amt = Math.max(0, totalTaxPaisa - allocated);
    } else if (compSumRate > 0) {
      amt = Math.round((totalTaxPaisa * comp.ratePercent) / compSumRate);
    }
    allocated += amt;
    components.push({
      id: comp.id,
      label: comp.label,
      ratePercent: comp.ratePercent,
      amountPaisa: amt,
    });
  });

  return {
    taxableBasePaisa,
    totalTaxPaisa,
    grossTotalPaisa: mode === 'inclusive' ? safeAmount : safeAmount + totalTaxPaisa,
    effectiveRatePercent: rate,
    mode,
    label: params.label || (country.code === 'IN' ? 'GST' : country.tax.components[0]?.label || 'Tax'),
    components,
    disclaimer: country.tax.requiresComplianceNotice,
  };
}
