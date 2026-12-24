import assert from 'node:assert/strict';
import {
  COUNTRY_CONFIGS,
  getReferenceExchangeRate,
  resolveTenantCountry,
} from '../src/lib/countries.ts';
import { calculateTaxBreakdown } from '../src/lib/taxEngine.ts';
import {
  convertMinorUnits,
  formatMoney,
  isRtlLang,
  METER_SCALE,
  unitToScaledMeters,
} from '../src/lib/math.ts';
import { getPaymentMethodsForCountry } from '../src/lib/paymentAdapters.ts';
import { tr } from '../src/lib/i18n.ts';

// Scenario A: Bangladesh VAT / BDT / Legacy Tenant Compatibility
const legacyBd = resolveTenantCountry({ currency: 'BDT' });
assert.equal(legacyBd.code, 'BD');
assert.equal(legacyBd.invoiceTemplate, 'bd_vat');
assert.equal(legacyBd.defaultCurrency, 'BDT');
const bdTax = calculateTaxBreakdown({
  amountPaisa: 100_000, // ৳1000.00
  ratePercent: 7.5,
  mode: 'exclusive',
  countryCode: 'BD',
});
assert.equal(bdTax.totalTaxPaisa, 7_500);
assert.equal(bdTax.grossTotalPaisa, 107_500);
assert.ok(bdTax.disclaimer.length > 10);

// Scenario B: India GST (Intra-State CGST+SGST & Inter-State IGST) / INR
const inIntra = calculateTaxBreakdown({
  amountPaisa: 200_000, // ₹2000.00
  ratePercent: 5,
  mode: 'exclusive',
  countryCode: 'IN',
  interState: false,
});
assert.equal(inIntra.totalTaxPaisa, 10_000);
assert.equal(inIntra.components.length, 2);
assert.equal(inIntra.components[0].label, 'CGST');
assert.equal(inIntra.components[0].amountPaisa, 5_000);
assert.equal(inIntra.components[1].label, 'SGST');
assert.equal(inIntra.components[1].amountPaisa, 5_000);

const inInter = calculateTaxBreakdown({
  amountPaisa: 200_000,
  ratePercent: 5,
  mode: 'exclusive',
  countryCode: 'IN',
  interState: true,
});
assert.equal(inInter.components.length, 1);
assert.equal(inInter.components[0].label, 'IGST');
assert.equal(inInter.components[0].amountPaisa, 10_000);

// Inclusive tax extraction sanity check
const inInclusive = calculateTaxBreakdown({
  amountPaisa: 105_000, // ₹1050 incl. 5% GST
  ratePercent: 5,
  mode: 'inclusive',
  countryCode: 'IN',
});
assert.equal(inInclusive.taxableBasePaisa, 100_000);
assert.equal(inInclusive.totalTaxPaisa, 5_000);
assert.equal(inInclusive.grossTotalPaisa, 105_000);

// Exempt tax check
const exemptTax = calculateTaxBreakdown({
  amountPaisa: 50_000,
  ratePercent: 15,
  mode: 'exempt',
  countryCode: 'SA',
});
assert.equal(exemptTax.totalTaxPaisa, 0);
assert.equal(exemptTax.components.length, 0);

// Scenario C: Pakistan Sales Tax / PKR / Urdu RTL
assert.equal(COUNTRY_CONFIGS.PK.invoiceTemplate, 'pk_sales');
assert.equal(isRtlLang('ur'), true);
assert.equal(isRtlLang('ar'), true);
assert.equal(isRtlLang('en'), false);
assert.equal(isRtlLang('bn'), false);
assert.equal(isRtlLang('hi'), false);
const pkCheckout = getPaymentMethodsForCountry('PK', 'customer_checkout').map((m) => m.id);
assert.ok(pkCheckout.includes('jazzcash'));
assert.ok(pkCheckout.includes('easypaisa'));

// Scenario D: UAE VAT / AED / Arabic RTL
const aeTax = calculateTaxBreakdown({
  amountPaisa: 100_000,
  ratePercent: 5,
  mode: 'exclusive',
  countryCode: 'AE',
});
assert.equal(aeTax.totalTaxPaisa, 5_000);
assert.equal(COUNTRY_CONFIGS.AE.tax.taxIdLabel, 'TRN (Tax Reg No)');
assert.equal(tr('dashboard', 'ar'), 'لوحة التحكم');

// Scenario E: International multi-currency purchase FX conversion (USD -> BDT)
const origUsdPaisa = 50_000; // $500.00
const usdToBdt = getReferenceExchangeRate('USD', 'BDT');
assert.ok(usdToBdt > 0);
const convertedBdtPaisa = convertMinorUnits(origUsdPaisa, 'USD', 'BDT', usdToBdt).convertedAmountMinor;
assert.equal(convertedBdtPaisa, Math.round(50_000 * usdToBdt));
assert.ok(formatMoney(convertedBdtPaisa, 'BDT', 'en').includes('৳'));
assert.ok(formatMoney(origUsdPaisa, 'USD', 'en').includes('$'));

// Extended units: cm, mm, yard, feet, inch, meter
assert.equal(unitToScaledMeters(100, 'cm'), METER_SCALE);
assert.equal(unitToScaledMeters(1000, 'mm'), METER_SCALE);
assert.equal(unitToScaledMeters(1, 'meter'), METER_SCALE);
assert.equal(unitToScaledMeters(1, 'yard'), 9144);
assert.equal(unitToScaledMeters(1, 'feet'), 3048);
assert.equal(unitToScaledMeters(12, 'inch'), 3048);

console.log('✓ All international ERP tests passed (BD, IN, PK, AE, FX, RTL, units).');
