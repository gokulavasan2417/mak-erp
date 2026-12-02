import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveBookingFinancials } from '../utils/fieldHelper.js';
import { computeVendorSettlement } from '../utils/vendorSettlement.js';
import { Booking } from '../models/Booking.js';

test('resolveBookingFinancials resolves partial advance when amountPaid/onlinePaidAmount default to 0', () => {
  const sample = {
    bookingNumber: 'MAK-2026-018',
    totalAmount: 7780,
    advancePaid: 5000,
    amountPaid: 0,
    advancePayment: 0,
    onlinePaidAmount: 0,
    balanceDue: 2780,
    balanceAmount: 2780,
    paymentStatus: 'Partially Paid',
  };

  const fin = resolveBookingFinancials(sample);
  assert.equal(fin.totalAmount, 7780);
  assert.equal(fin.paidAmount, 5000);
  assert.equal(fin.balanceDue, 2780);
  assert.equal(fin.onlinePaidAmount, 5000);
  assert.equal(fin.isSettled, false);
});

test('computeVendorSettlement uses advancePaid when onlinePaidAmount is 0 schema default', () => {
  const sample = {
    bookingNumber: 'MAK-2026-018',
    assignedVendorId: 'VND-003',
    vendorPayoutPercent: 85,
    totalAmount: 7780,
    advancePaid: 5000,
    amountPaid: 0,
    onlinePaidAmount: 0,
    balanceDue: 2780,
  };

  const stl = computeVendorSettlement(sample);
  assert.equal(stl.isVendorVehicle, true);
  assert.equal(stl.totalFare, 7780);
  assert.equal(stl.onlinePaidAmount, 5000);
  assert.equal(stl.cashToCollectByVendor, 2780);
  assert.equal(stl.adminCommission, 1167);
  assert.equal(stl.vendorShare, 6613);
  assert.equal(stl.adminOwesVendor, 3833);
  assert.equal(stl.vendorOwesAdmin, 0);
  assert.equal(stl.settlementDirection, 'ADMIN_TO_VENDOR');
});

test('Booking model initializes consistent financial aliases', async () => {
  const doc = new Booking({
    tenantId: 'mak-tours',
    bookingType: 'Round Trip',
    totalAmount: 7780,
    advancePaid: 5000,
  });
  await doc.validate();
  assert.equal(doc.totalAmount, 7780);
  assert.equal(doc.advancePaid, 5000);
});
