// Helper to match active, approved vehicles belonging to a specific vendor partner
export function getVendorAttachedVehicles(vendor, vehicles = []) {
  if (!vendor || !Array.isArray(vehicles)) return [];

  const vendorKeys = new Set(
    [
      vendor.id,
      vendor.vendorId,
      vendor._id,
      vendor.externalVendorId,
      vendor.vendorCode
    ]
      .filter(Boolean)
      .map((k) => String(k).trim().toUpperCase())
  );

  // Alias for default Apex Fleet Solutions partner
  if (vendorKeys.has('VND-001') || vendorKeys.has('MAK-VND-001') || vendorKeys.has('VND-101')) {
    vendorKeys.add('VND-001');
    vendorKeys.add('VND-101');
    vendorKeys.add('MAK-VND-001');
  }

  const vendorNames = new Set(
    [vendor.businessName, vendor.companyName, vendor.name]
      .filter(Boolean)
      .map((n) => String(n).trim().toLowerCase())
  );

  return vehicles.filter((veh) => {
    if (!veh) return false;
    if (
      veh.isDeleted === true ||
      veh.status === 'Inactive' ||
      veh.status === 'Pending Approval' ||
      veh.approvalStatus === 'Pending Approval' ||
      veh.status === 'Rejected' ||
      veh.approvalStatus === 'Rejected'
    ) {
      return false;
    }

    const vId = veh.vendorId ? String(veh.vendorId).trim().toUpperCase() : '';
    const vCode = veh.vendorCode ? String(veh.vendorCode).trim().toUpperCase() : '';
    const vName = veh.vendorName ? String(veh.vendorName).trim().toLowerCase() : '';

    if (vId && vendorKeys.has(vId)) return true;
    if (vCode && vendorKeys.has(vCode)) return true;
    if (vName && vendorNames.has(vName)) return true;

    return false;
  });
}
