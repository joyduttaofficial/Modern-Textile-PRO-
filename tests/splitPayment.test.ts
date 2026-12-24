import assert from 'node:assert/strict';
import { calculateSplitPayment, splitEvenlyPaisa } from '../src/lib/splitPayment.ts';

// 1. Exact split (Cash + bKash)
const exact = calculateSplitPayment(250000, [
  { method: 'cash', amountPaisa: 100000 },
  { method: 'bkash', amountPaisa: 150000, reference: 'TRX8899' },
]);
assert.equal(exact.rawTenderedPaisa, 250000);
assert.equal(exact.recordedPaidPaisa, 250000);
assert.equal(exact.remainingDuePaisa, 0);
assert.equal(exact.changeReturnPaisa, 0);
assert.equal(exact.coveragePercent, 100);
assert.equal(exact.netByMethod.cash, 100000);
assert.equal(exact.netByMethod.bkash, 150000);
assert.deepEqual(exact.referenceNotes, ['bKash Ref: TRX8899']);

// 2. Partial split with remaining due
const partial = calculateSplitPayment(500050, [
  { method: 'cash', amountPaisa: 200000 },
  { method: 'bank', amountPaisa: 150025, reference: 'BEFTN-01' },
]);
assert.equal(partial.recordedPaidPaisa, 350025);
assert.equal(partial.remainingDuePaisa, 150025);
assert.equal(partial.changeReturnPaisa, 0);
assert.equal(partial.coveragePercent, 70);

// 3. Overpaid with physical cash change return (ledger net sums exactly to totalPaisa)
const over = calculateSplitPayment(250000, [
  { method: 'cash', amountPaisa: 200000 },
  { method: 'bkash', amountPaisa: 100000 },
]);
assert.equal(over.rawTenderedPaisa, 300000);
assert.equal(over.changeReturnPaisa, 50000);
assert.equal(over.recordedPaidPaisa, 250000);
assert.equal(over.remainingDuePaisa, 0);
assert.equal(over.netByMethod.cash, 150000);
assert.equal(over.netByMethod.bkash, 100000);
assert.equal(
  (over.netByMethod.cash || 0) +
    (over.netByMethod.bkash || 0) +
    (over.netByMethod.nagad || 0) +
    (over.netByMethod.bank || 0),
  250000
);

// 4. Duplicate cash rows aggregate cleanly
const dup = calculateSplitPayment(10000, [
  { method: 'cash', amountPaisa: 4000 },
  { method: 'cash', amountPaisa: 3500 },
]);
assert.equal(dup.rawByMethod.cash, 7500);
assert.equal(dup.remainingDuePaisa, 2500);

// 5. Even split with odd paisa places remainder on first method
assert.deepEqual(splitEvenlyPaisa(10001, 2), [5001, 5000]);
assert.deepEqual(splitEvenlyPaisa(10000, 2), [5000, 5000]);

console.log('ALL FABRICOS SPLIT PAYMENT TESTS PASSED');
