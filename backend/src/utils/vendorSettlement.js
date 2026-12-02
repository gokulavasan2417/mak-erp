/**
 * Compute vendor payment & commission settlement for a booking.
 * Applies ONLY when a vendor-attached / vendor-owned vehicle is selected.
 *
 * Core rules:
 * - Admin Commission % is always calculated on the Total Booking Fare.
 * - Online payments go directly to Admin.
 * - Remaining balance is collected by the Vendor/Driver at departure.
 * - Net Settlement = Vendor Share - Cash Collected by Vendor (= Online Paid - Admin Commission):
 *     > 0 => Admin owes Vendor that balance
 *     < 0 => Vendor owes Admin that commission balance
 */
export function computeVendorSettlement(booking, payoutPctOverride = null) {
  if (!booking) {
    return {
      isVendorVehicle: false,
      totalFare: 0,
      payoutPercent: 0,
      commissionPercent: 0,
      onlinePaidAmount: 0,
      cashToCollectByVendor: 0,
      adminCommission: 0,
      vendorShare: 0,
      netSettlementAmount: 0,
      adminOwesVendor: 0,
      vendorOwesAdmin: 0,
      settlementDirection: 'NONE',
      settlementStatus: 'N/A',
    };
  }

  const isVendorVehicle = Boolean(
    booking.assignedVendorId ||
      booking.assignedVehicle?.isVendorVehicle ||
      booking.assignedVehicle?.vendorId ||
      booking.assignedVehicle?.ownership === 'Vendor Attached' ||
      booking.assignedVehicle?.ownership === 'Vendor Owned'
  );

  const totalFare = Math.max(
    0,
    Number(booking.totalAmount || booking.pricing || booking.totalFare || booking.fare || 0)
  );

  const explicitOnline = Number(booking.onlinePaidAmount || 0);
  const fallbackPaid = Math.max(
    Number(booking.advancePaid || 0),
    Number(booking.amountPaid || 0),
    Number(booking.advancePayment || 0)
  );
  let onlinePaidAmount = explicitOnline > 0 ? explicitOnline : fallbackPaid;

  const payOpt = String(booking.paymentOption || booking.paymentType || '').toLowerCase();
  const payStat = String(booking.paymentStatus || '').toLowerCase();
  const balAmt = Number(booking.balanceAmount ?? booking.balanceDue ?? 0);

  if (
    onlinePaidAmount === 0 &&
    totalFare > 0 &&
    (payOpt.includes('full') || payOpt.includes('100%') || payStat === 'paid' || payStat === 'settled') &&
    balAmt === 0
  ) {
    onlinePaidAmount = totalFare;
  }

  onlinePaidAmount = Math.min(totalFare, Math.max(0, onlinePaidAmount));
  const cashToCollectByVendor = Math.max(0, totalFare - onlinePaidAmount);

  if (!isVendorVehicle) {
    return {
      isVendorVehicle: false,
      totalFare,
      payoutPercent: 0,
      commissionPercent: 0,
      onlinePaidAmount,
      cashToCollectByVendor,
      adminCommission: 0,
      vendorShare: 0,
      netSettlementAmount: 0,
      adminOwesVendor: 0,
      vendorOwesAdmin: 0,
      settlementDirection: 'NONE',
      settlementStatus: 'N/A',
    };
  }

  const payoutPercent = Number(payoutPctOverride ?? booking.vendorPayoutPercent ?? 85);
  const commissionPercent = Math.max(0, 100 - payoutPercent);
  const adminCommission = Math.round(totalFare * (commissionPercent / 100));
  const vendorShare = Math.max(0, totalFare - adminCommission);

  const netSettlementAmount = vendorShare - cashToCollectByVendor;
  const adminOwesVendor = netSettlementAmount > 0 ? netSettlementAmount : 0;
  const vendorOwesAdmin = netSettlementAmount < 0 ? Math.abs(netSettlementAmount) : 0;
  const settlementDirection =
    netSettlementAmount > 0
      ? 'ADMIN_TO_VENDOR'
      : netSettlementAmount < 0
      ? 'VENDOR_TO_ADMIN'
      : 'SETTLED';

  const settlementStatus =
    booking.vendorSettlementStatus === 'Settled' || netSettlementAmount === 0
      ? 'Settled'
      : 'Pending';

  return {
    isVendorVehicle: true,
    totalFare,
    payoutPercent,
    commissionPercent,
    onlinePaidAmount,
    cashToCollectByVendor,
    adminCommission,
    vendorShare,
    netSettlementAmount,
    adminOwesVendor,
    vendorOwesAdmin,
    settlementDirection,
    settlementStatus,
  };
}
