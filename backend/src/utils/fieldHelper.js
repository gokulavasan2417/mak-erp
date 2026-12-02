// MAK Tours & Travels ERP - Request Field Whitelisting & Protection Utility

const DEFAULT_PROTECTED_FIELDS = [
  'tenantId',
  '_id',
  'createdAt',
  'updatedAt',
  '__v'
];

/**
 * Remove protected / server-managed fields from user input.
 * Ensures clients cannot overwrite tenantId, database IDs, or audit timestamps.
 *
 * @param {Object} data - Input object (e.g. req.body)
 * @param {Array<string>} extraProtected - Optional additional fields to strip
 * @returns {Object} Cleaned object
 */
export function stripProtectedFields(data, extraProtected = []) {
  if (!data || typeof data !== 'object') return {};
  const protectedSet = new Set([...DEFAULT_PROTECTED_FIELDS, ...extraProtected]);
  const cleaned = {};

  for (const [key, value] of Object.entries(data)) {
    if (!protectedSet.has(key)) {
      cleaned[key] = value;
    }
  }

  return cleaned;
}

/**
 * Pick ONLY allowed fields from input data.
 * Guarantees that arbitrary attributes cannot be injected into database documents.
 *
 * @param {Object} data - Input object
 * @param {Array<string>} allowedFields - Whitelist of permitted field names
 * @returns {Object} Object with only allowed keys
 */
export function whitelistFields(data, allowedFields = []) {
  if (!data || typeof data !== 'object') return {};
  const allowedSet = new Set(allowedFields);
  const result = {};

  for (const key of allowedSet) {
    if (key in data && !DEFAULT_PROTECTED_FIELDS.includes(key)) {
      result[key] = data[key];
    }
  }

  return result;
}


/**
 * Canonical financial normalizer for a Booking record.
 * Eliminates divergence across totalAmount/pricing/fare, advancePaid/amountPaid/advancePayment,
 * and balanceDue/balanceAmount.
 */
export function resolveBookingFinancials(b) {
  if (!b || typeof b !== 'object') {
    return { totalAmount: 0, paidAmount: 0, balanceDue: 0, onlinePaidAmount: 0, isSettled: false };
  }
  const totalAmount = Math.max(
    0,
    Number(b.totalAmount || b.pricing || b.totalFare || b.fare || 0) || 0
  );
  const rawPaid = Math.max(
    0,
    Number(b.advancePaid || 0) || 0,
    Number(b.amountPaid || 0) || 0,
    Number(b.advancePayment || 0) || 0
  );
  const payStat = String(b.paymentStatus || '').trim().toLowerCase();
  const explicitBal = b.balanceDue ?? b.balanceAmount;
  let paidAmount = totalAmount > 0 ? Math.min(totalAmount, rawPaid) : rawPaid;

  if (
    paidAmount === 0 &&
    totalAmount > 0 &&
    (payStat === 'paid' || payStat === 'settled') &&
    explicitBal === 0
  ) {
    paidAmount = totalAmount;
  }

  const balanceDue = Math.max(0, totalAmount - paidAmount);
  const explicitOnline = Math.max(0, Number(b.onlinePaidAmount || 0) || 0);
  const onlinePaidAmount = explicitOnline > 0 ? Math.min(totalAmount, explicitOnline) : paidAmount;
  const isSettled = (totalAmount > 0 && balanceDue <= 0) || payStat === 'paid' || payStat === 'settled';

  return { totalAmount, paidAmount, balanceDue, onlinePaidAmount, isSettled };
}

export default {
  stripProtectedFields,
  whitelistFields,
  resolveBookingFinancials
};
