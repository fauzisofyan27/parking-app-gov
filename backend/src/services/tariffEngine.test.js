import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFare, calculatePlatformInvoiceAmount } from './tariffEngine.js';

const RULES = { perHour: 3000, upTo6h: 6000, upTo12h: 9000, upTo24h: 12000, extraDay: 12000 };

function hoursAgo(h) {
  return new Date(Date.now() - h * 60 * 60 * 1000);
}

test('charges perHour rate for stays up to 1 hour', () => {
  const entry = hoursAgo(0.5);
  const exit = new Date();
  assert.equal(calculateFare(entry, exit, RULES), 3000);
});

test('charges upTo6h flat rate for a 3 hour stay', () => {
  const entry = hoursAgo(3);
  const exit = new Date();
  assert.equal(calculateFare(entry, exit, RULES), 6000);
});

test('charges upTo12h flat rate for a 10 hour stay', () => {
  const entry = hoursAgo(10);
  const exit = new Date();
  assert.equal(calculateFare(entry, exit, RULES), 9000);
});

test('charges upTo24h flat rate for a 20 hour stay', () => {
  const entry = hoursAgo(20);
  const exit = new Date();
  assert.equal(calculateFare(entry, exit, RULES), 12000);
});

test('adds one extraDay charge for a 30 hour stay', () => {
  const entry = hoursAgo(30);
  const exit = new Date();
  assert.equal(calculateFare(entry, exit, RULES), 12000 + 12000);
});

test('adds two extraDay charges for a 49 hour stay', () => {
  const entry = hoursAgo(49);
  const exit = new Date();
  assert.equal(calculateFare(entry, exit, RULES), 12000 + 2 * 12000);
});

test('rejects exitTime before entryTime', () => {
  const entry = new Date();
  const exit = hoursAgo(1);
  assert.throws(() => calculateFare(entry, exit, RULES));
});

test('rejects an incomplete rules object', () => {
  const entry = hoursAgo(1);
  const exit = new Date();
  assert.throws(() => calculateFare(entry, exit, { perHour: 3000 }));
});

test('platform invoice: 500 transactions at default Rp200 fee', () => {
  assert.equal(calculatePlatformInvoiceAmount(500), 100000);
});

test('platform invoice: rejects negative transaction counts', () => {
  assert.throws(() => calculatePlatformInvoiceAmount(-1));
});
