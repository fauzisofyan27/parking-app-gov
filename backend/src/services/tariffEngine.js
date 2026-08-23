/**
 * Tariff engine for the government (multi-site) parking variant.
 *
 * A tariff scheme's `rules` JSON shape (Rupiah, integer):
 * {
 *   perHour:  3000,   // charged for the first hour (and used as the per-hour base)
 *   upTo6h:   6000,    // flat price if duration <= 6 hours
 *   upTo12h:  9000,    // flat price if duration <= 12 hours
 *   upTo24h:  12000,   // flat price if duration <= 24 hours (1 day)
 *   extraDay: 12000    // added per additional full day beyond the first 24h
 * }
 *
 * This mirrors the example scheme requested for the private variant, kept
 * configurable per site here since government sites may each set their own.
 */

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * @param {Date|string} entryTime
 * @param {Date|string} exitTime
 * @param {object} rules - see shape above
 * @returns {number} amount due in Rupiah (integer)
 */
export function calculateFare(entryTime, exitTime, rules) {
  const entry = new Date(entryTime);
  const exit = new Date(exitTime);

  if (Number.isNaN(entry.getTime()) || Number.isNaN(exit.getTime())) {
    throw new Error('Invalid entryTime or exitTime');
  }
  if (exit <= entry) {
    throw new Error('exitTime must be after entryTime');
  }

  const { perHour, upTo6h, upTo12h, upTo24h, extraDay } = rules;
  for (const [key, val] of Object.entries({ perHour, upTo6h, upTo12h, upTo24h, extraDay })) {
    if (typeof val !== 'number' || val < 0) {
      throw new Error(`Tariff rule "${key}" must be a non-negative number`);
    }
  }

  const durationMs = exit.getTime() - entry.getTime();

  // Within the first 24 hours: tiered flat pricing.
  if (durationMs <= DAY_MS) {
    if (durationMs <= HOUR_MS) return perHour;
    if (durationMs <= 6 * HOUR_MS) return upTo6h;
    if (durationMs <= 12 * HOUR_MS) return upTo12h;
    return upTo24h;
  }

  // Beyond 24 hours: base day rate + one extraDay charge per additional
  // full-or-partial day.
  const extraMs = durationMs - DAY_MS;
  const extraDays = Math.ceil(extraMs / DAY_MS);
  return upTo24h + extraDays * extraDay;
}

/**
 * Platform billing: flat fee per closed transaction, charged monthly.
 * @param {number} transactionCount
 * @param {number} feePerTransaction - default Rp200
 */
export function calculatePlatformInvoiceAmount(transactionCount, feePerTransaction = 200) {
  if (!Number.isInteger(transactionCount) || transactionCount < 0) {
    throw new Error('transactionCount must be a non-negative integer');
  }
  return transactionCount * feePerTransaction;
}
