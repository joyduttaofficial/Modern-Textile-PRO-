import assert from 'node:assert/strict';
import {
  computeLineTotalPaisa,
  computeRollStatus,
  computeVatPaisa,
  formatMoney,
  METER_SCALE,
  parseDecimalToScaled,
  toPaisa,
  unitToScaledMeters,
} from '../src/lib/math.ts';

// 1. Exact decimal parsing without floating-point drift (0.1 + 0.2 check)
const a = parseDecimalToScaled('0.1', 2);
const b = parseDecimalToScaled('0.2', 2);
assert.equal(a + b, 30, '0.1 + 0.2 must equal exact 30 paisa');

// 2. Unit conversion accuracy (Meter base: 1m = 10,000 scaled)
assert.equal(unitToScaledMeters('1', 'meter'), 10_000);
assert.equal(unitToScaledMeters('1', 'yard'), 9_144);
assert.equal(unitToScaledMeters('10', 'feet'), 30_480);
assert.equal(unitToScaledMeters('36', 'inch'), 9_144); // 36 inches = 1 yard = 0.9144 m!

// 3. Roll cutting sequence from specification (100m - 20 - 15 - 30 - 5 = 30m)
let roll = 100 * METER_SCALE;
roll -= unitToScaledMeters('20', 'meter');
assert.equal(roll, 80 * METER_SCALE);
roll -= unitToScaledMeters('15', 'meter');
assert.equal(roll, 65 * METER_SCALE);
roll -= unitToScaledMeters('30', 'meter');
assert.equal(roll, 35 * METER_SCALE);
roll -= unitToScaledMeters('5', 'meter');
assert.equal(roll, 30 * METER_SCALE);

// 4. POS billing math (5m @ ৳180 = ৳900, discount ৳50 = ৳850)
const lineTotal = computeLineTotalPaisa(unitToScaledMeters('5', 'meter'), toPaisa('180'));
assert.equal(lineTotal, 90_000); // 900.00 BDT in paisa
const grand = lineTotal - toPaisa('50');
assert.equal(grand, 85_000);
assert.equal(formatMoney(grand, 'BDT', 'en'), '৳850');

// 5. Fractional cut & VAT math (2.75m @ ৳125.50/m)
const fracTotal = computeLineTotalPaisa(unitToScaledMeters('2.75', 'meter'), toPaisa('125.50'));
assert.equal(fracTotal, 34_513); // 345.125 rounded half-up to 345.13
assert.equal(computeVatPaisa(100_000, 7.5), 7_500); // 7.5% VAT on ৳1000 = ৳75

// 6. Roll status transitions
assert.equal(computeRollStatus(100_000, 100_000, 10_000), 'full');
assert.equal(computeRollStatus(35_000, 100_000, 10_000), 'partially_sold');
assert.equal(computeRollStatus(8_000, 100_000, 10_000), 'low');
assert.equal(computeRollStatus(0, 100_000, 10_000), 'empty');

// 7. Bengali numeral formatting
assert.equal(formatMoney(125_000, 'BDT', 'bn'), '৳১,২৫০');

console.log('ALL FABRICOS MATH & UNIT CONVERSION TESTS PASSED');
