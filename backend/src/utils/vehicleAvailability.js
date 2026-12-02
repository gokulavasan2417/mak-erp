import { Booking } from '../models/Booking.js';
import { Vehicle } from '../models/Vehicle.js';
import { buildTenantQuery } from '../middleware/tenantMiddleware.js';

const NON_BLOCKING_STATUSES = new Set([
  'cancelled',
  'completed',
  'trip completed',
  'rejected',
  'declined',
  'reassigned',
]);

const UNAVAILABLE_VEHICLE_STATUSES = new Set([
  'maintenance',
  'under maintenance',
  'unavailable',
  'breakdown',
  'inactive',
  'pending approval',
  'rejected',
]);

/**
 * Normalize any date string/Date (YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, ISO) to YYYY-MM-DD.
 */
export function normalizeYmd(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? '' : val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (!s) return '';
  const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${String(ymd[2]).padStart(2, '0')}-${String(ymd[3]).padStart(2, '0')}`;
  }
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}

/**
 * Standard inclusive date overlap: existingStart <= requestedEnd AND existingEnd >= requestedStart.
 */
export function datesOverlap(reqStart, reqEnd, exStart, exEnd) {
  const rs = normalizeYmd(reqStart);
  const re = normalizeYmd(reqEnd || reqStart) || rs;
  const es = normalizeYmd(exStart);
  const ee = normalizeYmd(exEnd || exStart) || es;
  if (!rs || !es) return false;
  return es <= re && ee >= rs;
}

export function getVehicleIdentifiers(v) {
  if (!v) return [];
  return [v.id, v._id?.toString(), v.regNo, v.numberPlate]
    .filter(Boolean)
    .map((x) => String(x).trim().toUpperCase());
}

export function bookingUsesVehicle(booking, vehicleIdSet) {
  if (!booking || !vehicleIdSet || vehicleIdSet.size === 0) return false;
  const bKeys = [
    booking.vehicleId,
    booking.vehicleReserved,
    booking.assignedVehicle?.id,
    booking.assignedVehicle?._id?.toString(),
    booking.assignedVehicle?.regNo,
    booking.assignedVehicle?.numberPlate,
  ]
    .filter(Boolean)
    .map((x) => String(x).trim().toUpperCase());
  return bKeys.some((k) => vehicleIdSet.has(k));
}

export function isBookingBlocking(b) {
  if (!b) return false;
  const statuses = [b.bookingStatus, b.status, b.tripStatus]
    .filter(Boolean)
    .map((s) => String(s).trim().toLowerCase());
  if (statuses.some((s) => NON_BLOCKING_STATUSES.has(s))) return false;
  return Boolean(
    b.vehicleId ||
      b.assignedVehicle?.id ||
      b.assignedVehicle?.regNo ||
      b.assignedVehicle?.numberPlate
  );
}

/**
 * Find any active overlapping booking for a given vehicle within the tenant.
 */
export async function findOverlappingBookingForVehicle({
  tenantId,
  tenantQuery,
  vehicle,
  startDate,
  endDate,
  excludeBookingId = null,
}) {
  const reqStart = normalizeYmd(startDate);
  const reqEnd = normalizeYmd(endDate || startDate) || reqStart;
  if (!reqStart || !vehicle) return null;

  const vKeys = new Set(getVehicleIdentifiers(vehicle));
  if (vKeys.size === 0) return null;

  const tQuery = tenantQuery || buildTenantQuery(tenantId);
  const candidates = await Booking.find({
    ...tQuery,
    ...(excludeBookingId ? { _id: { $ne: excludeBookingId } } : {}),
  })
    .select(
      '_id id refId bookingNumber vehicleId vehicleReserved assignedVehicle travelDate pickupDate journeyDate returnDate bookingStatus status tripStatus'
    )
    .lean();

  for (const b of candidates) {
    if (!isBookingBlocking(b)) continue;
    if (!bookingUsesVehicle(b, vKeys)) continue;
    const exStart = b.travelDate || b.pickupDate || b.journeyDate;
    const exEnd = b.returnDate || exStart;
    if (datesOverlap(reqStart, reqEnd, exStart, exEnd)) {
      return b;
    }
  }
  return null;
}

/**
 * Return all eligible vehicles and their date-wise availability for [startDate, endDate].
 */
export async function getVehicleAvailabilityForDates({
  tenantId,
  tenantQuery,
  startDate,
  endDate,
  excludeBookingId = null,
}) {
  const tQuery = tenantQuery || buildTenantQuery(tenantId);
  const [vehicles, bookings] = await Promise.all([
    Vehicle.find({ ...tQuery, isDeleted: { $ne: true } }).lean(),
    Booking.find({
      ...tQuery,
      ...(excludeBookingId ? { _id: { $ne: excludeBookingId } } : {}),
    })
      .select(
        '_id id refId bookingNumber vehicleId vehicleReserved assignedVehicle travelDate pickupDate journeyDate returnDate bookingStatus status tripStatus'
      )
      .lean(),
  ]);

  const blockingBookings = bookings.filter(isBookingBlocking);
  const reqStart = normalizeYmd(startDate);
  const reqEnd = normalizeYmd(endDate || startDate) || reqStart;

  const results = vehicles.map((v) => {
    const vStat = String(v.status || '').trim().toLowerCase();
    const appStat = String(v.approvalStatus || '').trim().toLowerCase();
    if (v.isActive === false || UNAVAILABLE_VEHICLE_STATUSES.has(vStat) || appStat === 'pending approval' || appStat === 'rejected') {
      return {
        ...v,
        id: v.id || v._id.toString(),
        dateAvailable: false,
        unavailableReason: `Vehicle status is "${v.status}"`,
      };
    }

    if (reqStart) {
      const vKeys = new Set(getVehicleIdentifiers(v));
      const conflict = blockingBookings.find((b) => {
        if (!bookingUsesVehicle(b, vKeys)) return false;
        const exStart = b.travelDate || b.pickupDate || b.journeyDate;
        const exEnd = b.returnDate || exStart;
        return datesOverlap(reqStart, reqEnd, exStart, exEnd);
      });
      if (conflict) {
        return {
          ...v,
          id: v.id || v._id.toString(),
          dateAvailable: false,
          unavailableReason: `Booked on #${conflict.bookingNumber || conflict.refId || conflict.id} (${normalizeYmd(conflict.travelDate || conflict.pickupDate)} to ${normalizeYmd(conflict.returnDate || conflict.travelDate || conflict.pickupDate)})`,
          conflictingBookingId: conflict.bookingNumber || conflict.refId || conflict.id,
        };
      }
    }

    return {
      ...v,
      id: v.id || v._id.toString(),
      dateAvailable: true,
      unavailableReason: null,
    };
  });

  return results;
}
