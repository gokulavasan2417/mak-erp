// MAK Tours & Travels ERP - Booking SLA & Unassigned Allocation Alert Service
// Monitors bookings and generates priority alerts when:
// 1. Booking placed > 24 hours ago AND neither vehicle nor driver has been assigned.
// 2. Trip travelDate / pickupDate is within 24 hours AND vehicle or driver is unassigned.

import { Booking } from '../models/Booking.js';
import { Notification } from '../models/Notification.js';

export function parseTripDateTime(dateStr, timeStr = '') {
  if (!dateStr) return null;

  // Try standard ISO or string date
  let d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    if (timeStr) {
      const match = String(timeStr).match(/(\d+):(\d+)\s*(AM|PM)?/i);
      if (match) {
        let hours = parseInt(match[1], 10);
        const mins = parseInt(match[2], 10);
        const meridiem = match[3] ? match[3].toUpperCase() : null;
        if (meridiem === 'PM' && hours < 12) hours += 12;
        if (meridiem === 'AM' && hours === 12) hours = 0;
        d.setHours(hours, mins, 0, 0);
      }
    }
    return d;
  }

  // Handle DD-MM-YYYY or DD/MM/YYYY formats
  const parts = String(dateStr).split(/[-/]/);
  if (parts.length === 3) {
    let day = parseInt(parts[0], 10);
    let month = parseInt(parts[1], 10) - 1;
    let year = parseInt(parts[2], 10);
    if (year < 100) year += 2000;
    d = new Date(year, month, day);
    if (!isNaN(d.getTime())) {
      if (timeStr) {
        const match = String(timeStr).match(/(\d+):(\d+)\s*(AM|PM)?/i);
        if (match) {
          let hours = parseInt(match[1], 10);
          const mins = parseInt(match[2], 10);
          const meridiem = match[3] ? match[3].toUpperCase() : null;
          if (meridiem === 'PM' && hours < 12) hours += 12;
          if (meridiem === 'AM' && hours === 12) hours = 0;
          d.setHours(hours, mins, 0, 0);
        }
      }
      return d;
    }
  }

  return null;
}

export function isBookingAssigned(b) {
  const hasVehicle = Boolean(
    b.assignedVehicleReg ||
    b.vehicleId ||
    b.assignedVehicle?.regNo ||
    b.assignedVehicle?.id ||
    b.assignedVehicleId
  );

  const hasDriver = Boolean(
    b.driverId ||
    b.driverName ||
    b.assignedDriverId ||
    b.assignedDriverName ||
    b.assignedDriver?.id ||
    b.assignedDriver?.name
  );

  return hasVehicle && hasDriver;
}

export async function checkUnassignedBookingsSLA() {
  try {
    const now = Date.now();
    const twentyFourHoursMs = 24 * 60 * 60 * 1000;

    // Fetch active bookings that are not completed, cancelled, or rejected
    const activeBookings = await Booking.find({
      status: { $nin: ['Cancelled', 'Completed', 'Rejected'] },
      bookingStatus: { $nin: ['Cancelled', 'Completed', 'Rejected'] }
    }).lean();

    for (const b of activeBookings) {
      if (isBookingAssigned(b)) continue;

      const bookingId = b.bookingNumber || b.refId || b.id || b._id?.toString();
      const customer = b.customerName || b.fullName || b.name || 'Customer';
      const tenantId = b.tenantId || 'mak-tours';
      const bookingCreatedAt = b.createdAt ? new Date(b.createdAt).getTime() : null;

      // Condition 1: Booking was placed > 24 hours ago and still unassigned
      if (bookingCreatedAt && (now - bookingCreatedAt) >= twentyFourHoursMs) {
        const existingNotif = await Notification.findOne({
          bookingId,
          category: 'Unassigned Booking Alert',
          priority: 'High',
          title: { $regex: /24h SLA/i }
        });

        if (!existingNotif) {
          const hoursPending = Math.floor((now - bookingCreatedAt) / (60 * 60 * 1000));
          await Notification.create({
            tenantId,
            id: `NOTIF-SLA-${Date.now().toString().slice(-4)}-${Math.floor(Math.random() * 1000)}`,
            portal: 'admin',
            title: `CRITICAL: Booking #${bookingId} Unassigned (>24h SLA Breached)`,
            message: `Booking #${bookingId} for ${customer} was created ${hoursPending} hours ago and still has NO vehicle or driver assigned. Immediate allocation required!`,
            description: `Trip Route: ${b.fromLocation || 'Pickup'} -> ${b.toLocation || 'Drop'} • Travel Date: ${b.travelDate || b.pickupDate || 'TBD'}`,
            category: 'Unassigned Booking Alert',
            priority: 'High',
            bookingId,
            actionUrl: `/admin/bookings/${b.id || bookingId}`,
            actionLink: `/admin/bookings/${b.id || bookingId}`,
            isRead: false,
            unread: true,
            time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
            timestamp: new Date().toISOString()
          });
          console.log(`[BookingSLA Service] Pushed >24h unassigned priority notification for Booking #${bookingId}`);
        }
      }

      // Condition 2: Trip travelDate / pickupDate is within 24 hours from now and unassigned
      const tripDateStr = b.travelDate || b.pickupDate;
      const tripTimeStr = b.pickupTime || '';
      const tripDate = parseTripDateTime(tripDateStr, tripTimeStr);

      if (tripDate) {
        const timeUntilTrip = tripDate.getTime() - now;
        // Trip is in the future or starting right now, and within 24 hours
        if (timeUntilTrip > 0 && timeUntilTrip <= twentyFourHoursMs) {
          const existingNotif = await Notification.findOne({
            bookingId,
            category: 'Unassigned Booking Alert',
            priority: 'High',
            title: { $regex: /Starts in <24h/i }
          });

          if (!existingNotif) {
            const hoursUntil = Math.max(1, Math.round(timeUntilTrip / (60 * 60 * 1000)));
            await Notification.create({
              tenantId,
              id: `NOTIF-DEPART-${Date.now().toString().slice(-4)}-${Math.floor(Math.random() * 1000)}`,
              portal: 'admin',
              title: `URGENT: Booking #${bookingId} Starts in <24h (No Driver/Vehicle)`,
              message: `Booking #${bookingId} for ${customer} departs in ~${hoursUntil} hours (${b.travelDate || b.pickupDate} ${tripTimeStr}) but vehicle/driver allocation is missing!`,
              description: `Route: ${b.fromLocation || 'Pickup'} to ${b.toLocation || 'Destination'} • Passengers: ${b.passengers || 1}`,
              category: 'Unassigned Booking Alert',
              priority: 'High',
              bookingId,
              actionUrl: `/admin/bookings/${b.id || bookingId}`,
              actionLink: `/admin/bookings/${b.id || bookingId}`,
              isRead: false,
              unread: true,
              time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
              timestamp: new Date().toISOString()
            });
            console.log(`[BookingSLA Service] Pushed <24h trip start priority notification for Booking #${bookingId}`);
          }
        }
      }
    }
  } catch (err) {
    console.warn('[BookingSLA Service] Error checking booking SLA notifications:', err.message);
  }
}

let checkIntervalId = null;

export function startBookingSlaMonitoring(intervalMinutes = 15) {
  if (checkIntervalId) clearInterval(checkIntervalId);

  // Run immediate initial check after 5 seconds
  setTimeout(() => {
    checkUnassignedBookingsSLA();
  }, 5000);

  // Set recurring interval
  checkIntervalId = setInterval(() => {
    checkUnassignedBookingsSLA();
  }, intervalMinutes * 60 * 1000);

  console.log(`[BookingSLA Service] Started unassigned booking SLA monitoring every ${intervalMinutes} minutes.`);
}
