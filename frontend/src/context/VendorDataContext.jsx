// MAK Tours & Travels ERP - Vendor Data Context
// Connected to shared TripContext data and scoped to the authenticated Vendor Partner
import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import {
  initialVendorProfile,
  initialVendorVehicles,
  initialVendorDrivers,
  initialBookingRequests,
  initialVendorBookings,
  initialVendorTrips,
  initialVendorPricing,
  initialVendorInvoices,
  initialVendorPayments,
  initialVendorTickets,
  initialVendorNotifications,
  initialVendorAnnouncements
} from '../data/vendorPortalData';
import { useToast } from './ToastContext';
import { useTripContext } from './TripContext';
import { computeVendorSettlement } from '../utils/vendorSettlement';
import { useAuth } from '../hooks/useAuth';
import { loadStoredJson, saveStoredJson } from '../utils/storage';
import { generateId } from '../utils/idGenerator';
import { vehicleService } from '../services/vehicleService';
import { driverService } from '../services/driverService';

export const VendorDataContext = createContext();

export function VendorDataProvider({ children }) {
  const toast = useToast();
  const tripCtx = useTripContext();
  const { currentUser } = useAuth();

  // Active authenticated vendor ID (strictly isolated per logged-in vendor; never default non-demo vendors to VND-001)
  const isDemoEmail = ['vendor@apexfleet.in', 'vendor@maktours.com'].includes(String(currentUser?.email || '').toLowerCase().trim());
  const activeVendorId =
    currentUser?.vendorId ||
    currentUser?.id ||
    (currentUser?.email?.includes('royal') ? 'VND-002' : isDemoEmail ? 'VND-001' : 'UNBOUND_VENDOR');
  const isDemoApexVendor = activeVendorId === 'VND-001' || isDemoEmail;

  const buildProfileFromUser = (user, vId) => {
    if (isDemoApexVendor && !user?.companyName && !user?.company) {
      return { ...initialVendorProfile, id: vId, vendorId: vId };
    }
    return {
      ...initialVendorProfile,
      id: vId,
      vendorId: vId,
      vendorCode: vId,
      businessName: user?.companyName || user?.company || user?.name || 'Partner Vendor',
      companyName: user?.companyName || user?.company || user?.name || 'Partner Vendor',
      ownerName: user?.name || user?.fullName || 'Vendor Admin',
      contactPerson: user?.name || user?.fullName || 'Vendor Admin',
      email: user?.email || '',
      phone: user?.phone || user?.mobileNumber || '',
      gstin: user?.gstin || 'Not registered',
      city: user?.city || 'Chennai',
      state: user?.state || 'Tamil Nadu',
      status: user?.status || 'Active'
    };
  };

  // Vendor Profile (scoped per vendorId so Vendor A never leaks into Vendor B)
  const [profile, setProfile] = useState(() => {
    const stored = loadStoredJson(`mak_vendor_profile_${activeVendorId}`, null);
    if (stored && stored.id === activeVendorId) return stored;
    return buildProfileFromUser(currentUser, activeVendorId);
  });

  const [localVehicles, setLocalVehicles] = useState([]);
  const [localDrivers, setLocalDrivers] = useState(() =>
    loadStoredJson(`mak_vendor_drivers_${activeVendorId}`, isDemoApexVendor ? initialVendorDrivers : [])
  );
  const [localRequests, setLocalRequests] = useState(() =>
    loadStoredJson(`mak_vendor_requests_${activeVendorId}`, isDemoApexVendor ? initialBookingRequests : [])
  );
  const [pricing, setPricing] = useState(() =>
    loadStoredJson(`mak_vendor_pricing_${activeVendorId}`, isDemoApexVendor ? initialVendorPricing : [])
  );
  const [invoices, setInvoices] = useState(() =>
    loadStoredJson(`mak_vendor_invoices_${activeVendorId}`, isDemoApexVendor ? initialVendorInvoices : [])
  );
  const [payments, setPayments] = useState(() =>
    loadStoredJson(`mak_vendor_payments_${activeVendorId}`, isDemoApexVendor ? initialVendorPayments : [])
  );
  const [tickets, setTickets] = useState(() =>
    loadStoredJson(`mak_vendor_tickets_${activeVendorId}`, isDemoApexVendor ? initialVendorTickets : [])
  );
  const [notifications, setNotifications] = useState(() =>
    loadStoredJson(`mak_vendor_notifications_${activeVendorId}`, isDemoApexVendor ? initialVendorNotifications : [])
  );
  const [recentActivities, setRecentActivities] = useState(() =>
    loadStoredJson(`mak_vendor_activity_${activeVendorId}`, [])
  );

  // Reset vendor-scoped state whenever the logged-in vendor changes
  useEffect(() => {
    const storedProfile = loadStoredJson(`mak_vendor_profile_${activeVendorId}`, null);
    setProfile(storedProfile && storedProfile.id === activeVendorId ? storedProfile : buildProfileFromUser(currentUser, activeVendorId));
    setLocalDrivers(loadStoredJson(`mak_vendor_drivers_${activeVendorId}`, isDemoApexVendor ? initialVendorDrivers : []));
    setLocalRequests(loadStoredJson(`mak_vendor_requests_${activeVendorId}`, isDemoApexVendor ? initialBookingRequests : []));
    setPricing(loadStoredJson(`mak_vendor_pricing_${activeVendorId}`, isDemoApexVendor ? initialVendorPricing : []));
    setInvoices(loadStoredJson(`mak_vendor_invoices_${activeVendorId}`, isDemoApexVendor ? initialVendorInvoices : []));
    setPayments(loadStoredJson(`mak_vendor_payments_${activeVendorId}`, isDemoApexVendor ? initialVendorPayments : []));
    setTickets(loadStoredJson(`mak_vendor_tickets_${activeVendorId}`, isDemoApexVendor ? initialVendorTickets : []));
    setNotifications(loadStoredJson(`mak_vendor_notifications_${activeVendorId}`, isDemoApexVendor ? initialVendorNotifications : []));
    setRecentActivities(loadStoredJson(`mak_vendor_activity_${activeVendorId}`, []));
  }, [activeVendorId, currentUser?.email]);

  useEffect(() => { saveStoredJson(`mak_vendor_profile_${activeVendorId}`, profile); }, [profile, activeVendorId]);
  useEffect(() => { saveStoredJson(`mak_vendor_drivers_${activeVendorId}`, localDrivers); }, [localDrivers, activeVendorId]);
  useEffect(() => { saveStoredJson(`mak_vendor_requests_${activeVendorId}`, localRequests); }, [localRequests, activeVendorId]);
  useEffect(() => { saveStoredJson(`mak_vendor_pricing_${activeVendorId}`, pricing); }, [pricing, activeVendorId]);
  useEffect(() => { saveStoredJson(`mak_vendor_invoices_${activeVendorId}`, invoices); }, [invoices, activeVendorId]);
  useEffect(() => { saveStoredJson(`mak_vendor_payments_${activeVendorId}`, payments); }, [payments, activeVendorId]);
  useEffect(() => { saveStoredJson(`mak_vendor_tickets_${activeVendorId}`, tickets); }, [tickets, activeVendorId]);
  useEffect(() => { saveStoredJson(`mak_vendor_notifications_${activeVendorId}`, notifications); }, [notifications, activeVendorId]);
  useEffect(() => { saveStoredJson(`mak_vendor_activity_${activeVendorId}`, recentActivities); }, [recentActivities, activeVendorId]);

  const logActivity = (action, details) => {
    const newAct = {
      id: Date.now(),
      action,
      details,
      timestamp: 'Just now'
    };
    setRecentActivities((prev) => [newAct, ...prev.slice(0, 19)]);
  };

  // 1. Shared Fleet Vehicles (Strictly isolated to the active authenticated vendor)
  const vehicles = useMemo(() => {
    if (!tripCtx || !tripCtx.vehicles) return [];
    const cleanActiveId = String(activeVendorId || '').toUpperCase();
    const cleanBusinessName = String(profile.businessName || '').trim().toLowerCase();
    return tripCtx.vehicles.filter((v) => {
      if (!v || v.isDeleted === true || v.status === 'Inactive') return false;
      const vId = String(v.vendorId || '').trim().toUpperCase();
      const vCode = String(v.vendorCode || '').trim().toUpperCase();
      const vName = String(v.vendorName || '').trim().toLowerCase();
      return (
        (cleanActiveId && vId === cleanActiveId) ||
        (cleanActiveId && vCode === cleanActiveId) ||
        (isDemoApexVendor && (vId === 'VND-101' || vCode === 'MAK-VND-001' || v.id === 'VEH-023')) ||
        (cleanBusinessName && cleanBusinessName !== 'partner vendor' && vName === cleanBusinessName)
      );
    });
  }, [tripCtx?.vehicles, activeVendorId, isDemoApexVendor, profile.businessName]);

  // 2. Shared Drivers (Strictly isolated to the active authenticated vendor)
  const drivers = useMemo(() => {
    if (!tripCtx || !tripCtx.drivers) return isDemoApexVendor ? localDrivers : [];
    const cleanActiveId = String(activeVendorId || '').toUpperCase();
    const cleanBusinessName = String(profile.businessName || '').trim().toLowerCase();
    const vendorDrivers = tripCtx.drivers.filter((d) => {
      if (!d || d.isDeleted === true || d.status === 'Inactive') return false;
      const dVendorId = String(d.vendorId || '').trim().toUpperCase();
      const dVendorObjId = String(d.vendorObjectId || '').trim().toUpperCase();
      const dCompany = String(d.company || d.vendorName || '').trim().toLowerCase();
      return (
        (cleanActiveId && (dVendorId === cleanActiveId || dVendorObjId === cleanActiveId)) ||
        (isDemoApexVendor && (dVendorId === 'VND-101' || dVendorId === 'VND-001')) ||
        (cleanBusinessName && cleanBusinessName !== 'partner vendor' && dCompany === cleanBusinessName)
      );
    });
    if (vendorDrivers.length > 0) return vendorDrivers;
    return isDemoApexVendor ? localDrivers : [];
  }, [tripCtx?.drivers, activeVendorId, isDemoApexVendor, profile.businessName, localDrivers]);

  // 3. Shared Bookings & Trips (Strictly isolated to the active authenticated vendor)
  const bookings = useMemo(() => {
    if (!tripCtx || !tripCtx.bookings) return isDemoApexVendor ? initialVendorBookings : [];
    const vehicleIds = new Set(vehicles.map((v) => v.id));
    const cleanActiveId = String(activeVendorId || '').toUpperCase();
    const vendorBookings = tripCtx.bookings
      .filter((b) => {
        const bVndId = String(b.assignedVendorId || b.vendorId || '').toUpperCase();
        return (
          (cleanActiveId && bVndId === cleanActiveId) ||
          vehicleIds.has(b.vehicleId) ||
          vehicleIds.has(b.assignedVehicle?.id)
        );
      })
      .map((b) => {
        const stl = computeVendorSettlement({ ...b, assignedVendorId: b.assignedVendorId || activeVendorId });
        const total = stl.totalFare;
        const payoutPct = stl.payoutPercent || 85;
        const vendorPayable = stl.vendorShare;
        const adminCommission = stl.adminCommission;
        const dAssign = b.driverAssignmentStatus || '';
        let displayStatus = b.bookingStatus || 'Pending';
        if (dAssign === 'Awaiting Vendor Allocation') displayStatus = 'Pending Vendor Driver';
        else if (dAssign === 'Pending Admin Confirmation') displayStatus = 'Awaiting Admin Confirm';

        return {
          id: b.id,
          bookingId: b.id,
          bookingNumber: b.bookingNumber || b.id,
          customerName: b.customerName || b.fullName || 'Customer',
          customerPhone: b.customerPhone || b.mobileNumber || b.phone || '',
          bookingCategory: b.bookingCategory,
          travelDate: b.journeyDate,
          journeyTime: b.journeyTime || '',
          travelEndDate: b.returnDate,
          pickupLocation: b.pickupLocation,
          dropLocation: b.destination,
          passengerCount: b.passengerCount || 1,
          vehicleId: b.vehicleId,
          vehicleName: b.vehicleName || 'Not Assigned',
          driverId: b.driverId,
          driverName:
            b.driverName ||
            (dAssign === 'Awaiting Vendor Allocation' ? 'Pending Driver Selection' : 'Pending Assignment'),
          driverAssignmentStatus: dAssign,
          vendorAppAssignmentStatus: b.vendorAppAssignmentStatus || '',
          displayStatus,
          bookingAmount: total,
          vendorPayoutPercent: payoutPct,
          commissionPercent: stl.commissionPercent,
          adminCommission,
          vendorPayable,
          onlinePaidAmount: stl.onlinePaidAmount,
          cashToCollectByVendor: stl.cashToCollectByVendor,
          adminOwesVendor: stl.adminOwesVendor,
          vendorOwesAdmin: stl.vendorOwesAdmin,
          settlementDirection: stl.settlementDirection,
          paidAmount: stl.onlinePaidAmount,
          remainingAmount: stl.cashToCollectByVendor,
          paymentStatus: stl.settlementStatus,
          bookingStatus: b.bookingStatus,
          tripStatus: b.tripStatus,
          refundStatus: b.refundStatus || '',
          refundAmount: b.refundAmount || 0,
          isCancelled: String(b.bookingStatus || '').toLowerCase() === 'cancelled' || String(b.tripStatus || '').toLowerCase() === 'cancelled',
          assignedAt: b.createdAt
        };
      });

    const getBookingPriority = (b) => {
      const bStat = String(b.bookingStatus || '').toLowerCase();
      const tStat = String(b.tripStatus || '').toLowerCase();
      const dAssign = String(b.driverAssignmentStatus || '').toLowerCase();
      const dName = String(b.driverName || '').toLowerCase();
      const hasDriver =
        Boolean(b.driverId) ||
        (Boolean(dName) &&
          !['pending assignment', 'pending driver selection', 'unassigned', 'not assigned'].includes(dName));

      if (bStat === 'cancelled' || tStat === 'cancelled' || bStat === 'rejected') return 4;
      if (bStat === 'completed' || tStat === 'completed') return 3;
      if (!hasDriver || dAssign.includes('awaiting vendor')) return 1;
      return 2;
    };

    vendorBookings.sort((a, b) => {
      const pa = getBookingPriority(a);
      const pb = getBookingPriority(b);
      if (pa !== pb) return pa - pb;
      const ta = new Date(a.travelDate || a.assignedAt || 0).getTime();
      const tb = new Date(b.travelDate || b.assignedAt || 0).getTime();
      return tb - ta;
    });

    if (vendorBookings.length > 0) return vendorBookings;
    return isDemoApexVendor ? initialVendorBookings : [];
  }, [tripCtx, vehicles, activeVendorId, isDemoApexVendor]);

  const trips = useMemo(() => {
    return bookings.map((b) => ({
      id: `TRP-${b.id}`,
      bookingId: b.id,
      tripCategory: b.bookingCategory,
      customerName: b.customerName || b.fullName || 'Valued Guest',
      customerPhone: b.customerPhone || b.mobileNumber || b.phone || '',
      pickupLocation: b.pickupLocation,
      dropLocation: b.dropLocation,
      pickupDate: b.travelDate,
      returnDate: b.travelEndDate,
      vehicleId: b.vehicleId,
      vehicleName: b.vehicleName,
      driverName: b.driverName,
      status: b.tripStatus === 'Completed' ? 'Completed' : b.tripStatus === 'In Progress' ? 'In Progress' : 'Scheduled',
      payoutAmount: b.vendorPayable
    }));
  }, [bookings]);

  // 4. Booking Requests: bookings awaiting driver/vehicle allocation from this vendor
  const bookingRequests = useMemo(() => {
    if (!tripCtx || !tripCtx.bookings) return localRequests;
    const vehicleIds = new Set(vehicles.map((v) => v.id));
    const cleanActiveId = String(activeVendorId || '').toUpperCase();

    const openBookings = tripCtx.bookings
      .filter((b) => {
        if (['Cancelled', 'Completed'].includes(b.bookingStatus)) return false;
        const bVenId = String(b.assignedVendorId || b.vendorId || b.assignedVehicle?.vendorId || '').toUpperCase();
        const belongsToVendor =
          bVenId === cleanActiveId ||
          (cleanActiveId === 'VND-001' && bVenId === 'VND-101') ||
          vehicleIds.has(b.vehicleId) ||
          vehicleIds.has(b.assignedVehicle?.id);
        const awaitingVendor =
          b.driverAssignmentStatus === 'Awaiting Vendor Allocation' ||
          b.tripStatus === 'Dispatched to Vendor' ||
          b.vendorAppAssignmentStatus === 'Dispatched to App';

        return (awaitingVendor && belongsToVendor) || (b.bookingStatus === 'Pending' && (!b.vehicleId || belongsToVendor));
      })
      .map((b) => {
        const total = Number(b.totalAmount || b.pricing || b.totalFare || 0);
        const payable = Number(b.vendorPayableAmount || Math.round(total * ((b.vendorPayoutPercent || 85) / 100)));
        return {
          id: `REQ-${b.id}`,
          bookingId: b.id,
          bookingNumber: b.bookingNumber || b.id,
          customerName: b.customerName || b.fullName || 'Valued Guest',
          phone: b.customerPhone || b.mobileNumber || b.phone || '',
          bookingCategory: b.bookingCategory,
          travelDate: b.journeyDate || b.travelDate,
          travelEndDate: b.returnDate,
          pickupTime: b.journeyTime || b.pickupTime || '07:00 AM',
          pickupLocation: b.pickupLocation,
          dropLocation: b.destination,
          passengerCount: b.passengerCount || 4,
          requiredCategory: b.vehicleCategory || b.assignedVehicle?.category || 'SUV',
          vehicleId: b.vehicleId || b.assignedVehicle?.id || '',
          vehicleName: b.vehicleName || '',
          assignedVehicle: b.assignedVehicle || null,
          driverAssignmentStatus: b.driverAssignmentStatus,
          bookingAmount: total,
          adminCommission: Math.max(0, total - payable),
          vendorPayable: payable,
          paymentStatus: b.paymentStatus || 'Verified',
          status: 'Pending',
          receivedAt: 'Dispatched by Admin'
        };
      });

    if (openBookings.length > 0) return openBookings;
    return isDemoApexVendor ? localRequests : [];
  }, [tripCtx, activeVendorId, isDemoApexVendor, vehicles, localRequests]);

  // --- ACTIONS (Write to shared state & local) ---
  const addVehicle = async (vehicleData) => {
    const newId = generateId('VEH', { useYear: false });
    const vendorDisplayName = profile.businessName || profile.companyName || currentUser?.name || 'Partner Vendor';
    const vendorDisplayCode = activeVendorId;
    const vendorPhone = profile.phone || currentUser?.phone || '';
    const vendorCity = profile.city || 'Chennai';
    const vName = vehicleData.name || `${vehicleData.brand || ''} ${vehicleData.model || ''}`.trim() || vehicleData.regNo || 'Vendor Attached Vehicle';

    const newVehicle = {
      ...vehicleData,
      id: newId,
      name: vName,
      vendorId: activeVendorId,
      vendorName: vendorDisplayName,
      vendorCode: vendorDisplayCode,
      vendorContact: vendorPhone,
      vendorCity: vendorCity,
      ownership: 'Vendor Attached',
      ownershipType: 'Vendor Owned',
      status: 'Pending Approval',
      approvalStatus: 'Pending Approval',
      isActive: false,
      ratePerKm: vehicleData.perKmRate || 18,
      minKmPerDay: vehicleData.minKmPerDay || 250,
      driverAllowance: vehicleData.driverBata || 450,
      seating: vehicleData.seatingCapacity ? `${vehicleData.seatingCapacity} Seater` : '7 Seater',
      image: (vehicleData.images && vehicleData.images[0]) || vehicleData.image || '',
      images: Array.isArray(vehicleData.images) && vehicleData.images.length > 0 ? vehicleData.images : (vehicleData.image ? [vehicleData.image] : [])
    };

    // 1. Write to backend API (MongoDB)
    try {
      const res = await vehicleService.create(newVehicle);
      if (res?.data) {
        Object.assign(newVehicle, res.data);
      }
    } catch (err) {
      console.error('Failed to save vendor vehicle to database:', err);
      toast.error(err?.response?.data?.message || 'Failed to save vehicle to database. Please try again.');
      return null;
    }

    // 2. Write to authoritative shared TripContext (skip duplicate backend POST)
    if (tripCtx && tripCtx.addVehicle) {
      tripCtx.addVehicle(newVehicle, { skipBackendSync: true });
    }

    // 3. Notify Admin in-app to review & approve
    if (tripCtx && tripCtx.pushAdminNotification) {
      tripCtx.pushAdminNotification(
        'New Vendor Vehicle Pending Approval',
        `${vendorDisplayName} added ${newVehicle.brand} ${newVehicle.model} (${newVehicle.regNo}). Please review and approve to add to fleet.`,
        { type: 'fleet', priority: 'High', actionUrl: '/admin/fleet?tab=approvals' }
      );
    }

    // 4. Update local Vendor state & storage (avoiding duplicates)
    setLocalVehicles((prev) => [
      newVehicle,
      ...prev.filter((v) => v.id !== newVehicle.id && (v.regNo || '').replace(/\s+/g, '').toUpperCase() !== (newVehicle.regNo || '').replace(/\s+/g, '').toUpperCase())
    ]);
    logActivity('Vehicle Submitted for Approval', `${newVehicle.brand} ${newVehicle.model} (${newVehicle.regNo}) submitted under ${vendorDisplayName}`);
    toast.success(`Vehicle ${newVehicle.regNo} saved & sent to Admin for approval!`);
    return newVehicle;
  };

  const updateVehicle = (id, updatedData) => {
    const payload = {
      ...updatedData
    };
    if (Array.isArray(updatedData.images) && updatedData.images.length > 0) {
      payload.image = updatedData.images[0];
    }
    if (tripCtx && tripCtx.updateVehicle) {
      tripCtx.updateVehicle(id, payload);
    }
    setLocalVehicles((prev) =>
      prev.map((v) => (v.id === id ? { ...v, ...payload } : v))
    );
    logActivity('Vehicle Updated', `Updated vehicle #${id}`);
    toast.success('Vehicle details updated successfully');
  };

  const deleteVehicle = async (id) => {
    let result = false;
    if (tripCtx && tripCtx.deleteVehicle) {
      result = await tripCtx.deleteVehicle(id, { vendorId: activeVendorId });
    }
    if (result) {
      setLocalVehicles((prev) => {
        const filtered = prev.filter((x) => x.id !== id && x._id !== id && x.regNo !== id);
        // mak_vendor_vehicles_v7 is deprecated - no longer written to avoid status flicker
        return filtered;
      });
      logActivity('Vehicle Removed', `Removed vehicle #${id}`);
    }
    return result;
  };

  const setVehicleMaintenance = (id, isMaintenance, reason = 'Periodic service') => {
    const newStatus = isMaintenance ? 'Maintenance' : 'Available';
    if (tripCtx && tripCtx.updateVehicleStatus) {
      tripCtx.updateVehicleStatus(id, newStatus);
    }
    setLocalVehicles((prev) =>
      prev.map((v) => (v.id === id ? { ...v, status: newStatus, maintenanceReason: isMaintenance ? reason : null } : v))
    );
    logActivity(
      isMaintenance ? 'Vehicle to Maintenance' : 'Maintenance Completed',
      `Vehicle #${id} marked as ${newStatus}`
    );
    toast.success(`Vehicle status updated to ${newStatus}`);
  };

  const addDriver = async (driverData) => {
    const newId = generateId('DRV', { useYear: false });
    const cleanMobile = String(driverData.mobile || driverData.phone || '').replace(/\D/g, '').slice(-10);
    const vendorDisplayName = profile.businessName || profile.companyName || currentUser?.name || 'Partner Vendor';

    const newDriver = {
      id: newId,
      vendorId: profile.vendorId || activeVendorId || 'VND-001',
      vendorName: vendorDisplayName,
      company: vendorDisplayName,
      ownership: 'Vendor Attached',
      status: driverData.status || 'Available',
      dutyStatus: driverData.status === 'On Leave' ? 'Leave' : 'Available',
      rating: 5.0,
      tripsCompleted: 0,
      ...driverData,
      name: (driverData.name || driverData.fullName || '').trim(),
      fullName: (driverData.fullName || driverData.name || '').trim(),
      phone: driverData.phone || cleanMobile,
      mobile: cleanMobile || driverData.mobile || driverData.phone,
      altPhone: driverData.altPhone || driverData.alternateMobile || '',
      alternateMobile: driverData.alternateMobile || driverData.altPhone || '',
      documents: {
        drivingLicenseUrl: driverData.licensePhotoUrl || ''
      }
    };

    try {
      const res = await driverService.create(newDriver);
      if (res?.data) {
        Object.assign(newDriver, res.data);
      }
    } catch (err) {
      console.error('Failed to save vendor driver to database:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save driver to database. Please try again.');
      return null;
    }

    if (tripCtx && tripCtx.addDriver) {
      await tripCtx.addDriver(newDriver, { skipBackendSync: true });
    }
    setLocalDrivers((prev) => [newDriver, ...prev]);
    logActivity('Driver Added', `Driver ${newDriver.name} onboarded & synced to Vendor App`);
    toast.success('Driver saved & synced with Vendor App!');
    return newDriver;
  };

  const updateDriver = async (id, updatedData) => {
    const payload = {
      ...updatedData,
      altPhone: updatedData.altPhone ?? updatedData.alternateMobile ?? '',
      alternateMobile: updatedData.alternateMobile ?? updatedData.altPhone ?? '',
      mobile: updatedData.mobile || (updatedData.phone ? String(updatedData.phone).replace(/\D/g, '').slice(-10) : undefined)
    };
    if (tripCtx && tripCtx.updateDriver) {
      tripCtx.updateDriver(id, payload);
    }
    setLocalDrivers((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...payload } : d))
    );
    logActivity('Driver Updated', `Updated profile for #${id}`);
    toast.success('Driver details updated');
  };

  const deleteDriver = async (id) => {
    let ok = true;
    if (tripCtx && tripCtx.deleteDriver) {
      ok = await tripCtx.deleteDriver(id);
    }
    if (ok !== false) {
      setLocalDrivers((prev) =>
        prev.filter((d) => d.id !== id && d._id !== id && d.driverBadgeId !== id && d.vendorDriverMongoId !== id)
      );
      logActivity('Driver Removed', `Removed driver #${id}`);
      toast.success('Driver record removed');
    }
    return ok;
  };

  const allocateBookingDriver = async (bookingId, driverId, vehicleId) => {
    const vehKey = String(vehicleId || '').trim().toUpperCase();
    const assignedVeh = vehicles.find((v) =>
      [v.id, v._id, v.regNo, v.numberPlate].filter(Boolean).some((x) => String(x).trim().toUpperCase() === vehKey)
    );
    const drvKey = String(driverId || '').trim();
    const assignedDrv = drivers.find((d) =>
      [d.id, d.driverId, d._id, d.driverBadgeId].filter(Boolean).some((x) => String(x).trim() === drvKey)
    );
    if (!assignedDrv) {
      toast.error('Please select a driver to assign');
      return false;
    }

    if (tripCtx && tripCtx.allocateDriverAndVehicleByVendor) {
      const ok = await tripCtx.allocateDriverAndVehicleByVendor(
        bookingId,
        assignedDrv.id || assignedDrv._id || assignedDrv.driverId,
        assignedVeh?.id || assignedVeh?.regNo || vehicleId,
        {
          driverObj: assignedDrv,
          driverName: assignedDrv.name || assignedDrv.fullName,
          driverPhone: assignedDrv.phone,
          licenseNumber: assignedDrv.licenseNumber,
        }
      );
      if (ok !== false) {
        logActivity('Driver Assigned', `Assigned driver ${assignedDrv.name || assignedDrv.fullName} to #${bookingId}`);
      }
      return ok;
    }
    return false;
  };

  const acceptBookingRequest = async (requestId, vehicleId, driverId) => {
    const req = bookingRequests.find((r) => r.id === requestId);
    if (!req) return;

    const vehKey = String(req.vehicleId || vehicleId || '').trim().toUpperCase();
    const assignedVeh =
      req.assignedVehicle ||
      vehicles.find((v) =>
        [v.id, v._id, v.regNo, v.numberPlate].filter(Boolean).some((x) => String(x).trim().toUpperCase() === vehKey)
      );
    if (!assignedVeh && !req.vehicleId) {
      toast.error('Admin must assign a vehicle before you can allocate a driver.');
      return false;
    }
    const assignedDrv = drivers.find((d) => String(d.id || d._id || d.driverId) === String(driverId));
    if (!assignedDrv) {
      toast.error('Please select an eligible driver.');
      return false;
    }

    if (tripCtx && tripCtx.allocateDriverAndVehicleByVendor && assignedDrv) {
      await tripCtx.allocateDriverAndVehicleByVendor(
        req.bookingId,
        assignedDrv.id,
        assignedVeh?.id || req.vehicleId,
        {
          driverObj: assignedDrv,
          driverName: assignedDrv.name || assignedDrv.fullName,
          driverPhone: assignedDrv.phone,
          licenseNumber: assignedDrv.licenseNumber
        }
      );
    } else if (tripCtx && tripCtx.assignVehicle && assignedVeh) {
      tripCtx.assignVehicle(req.bookingId, assignedVeh.id, `${assignedVeh.brand} ${assignedVeh.model} (${assignedVeh.regNo})`);
    }

    setLocalRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'Confirmed', assignedDriverName: assignedDrv?.name } : r))
    );

    const drvLabel = assignedDrv ? (assignedDrv.name || assignedDrv.fullName) : 'Vendor Driver';
    const vehLabel = assignedVeh ? assignedVeh.regNo : (req.vehicleName || 'Fleet Vehicle');
    logActivity('Driver Assigned & Confirmed', `Confirmed booking #${req.bookingNumber || req.bookingId} with driver ${drvLabel} & vehicle ${vehLabel}`);
    toast.success(`Driver ${drvLabel} assigned & confirmed! Details sent to Admin.`);
  };

  const rejectBookingRequest = (requestId, reason, explanation = '') => {
    setLocalRequests((prev) =>
      prev.map((r) =>
        r.id === requestId ? { ...r, status: 'Rejected', rejectionReason: reason, rejectionExplanation: explanation } : r
      )
    );
    logActivity('Booking Rejected', `Rejected request #${requestId} (${reason})`);
    toast.warning(`Booking request declined`);
  };

  const updateProfile = (updates) => {
    setProfile((prev) => ({ ...prev, ...updates }));
    toast.success('Vendor profile updated');
  };

  const updateVehiclePricing = (vehicleId, pricingUpdates) => {
    setPricing((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.vehicleId === vehicleId ? { ...v, ...pricingUpdates } : v))
    }));
    toast.success('Vehicle pricing configuration updated');
  };

  const updateTripPricing = (tripType, pricingUpdates) => {
    setPricing((prev) => ({
      ...prev,
      tripTypes: prev.tripTypes.map((t) => (t.tripType === tripType ? { ...t, ...pricingUpdates } : t))
    }));
    toast.success('Trip type pricing rule updated');
  };

  const addInvoice = (invoiceData) => {
    const newInvoice = {
      id: generateId('INV', { useYear: true }),
      invoiceNumber: `APX/26-27/${Date.now().toString().slice(-4)}`,
      vendorId: activeVendorId,
      status: 'Pending',
      issueDate: new Date().toISOString().substring(0, 10),
      dueDate: new Date(Date.now() + 10 * 86400000).toISOString().substring(0, 10),
      balanceDue: invoiceData.netPayable || invoiceData.grossAmount || 0,
      paidAmount: 0,
      pdfUrl: '#',
      ...invoiceData
    };
    setInvoices((prev) => [newInvoice, ...prev]);
    logActivity('Invoice Uploaded', `Invoice ${newInvoice.invoiceNumber} submitted for audit`);
    toast.success('Invoice uploaded and queued for finance audit');
    return newInvoice;
  };

  const createSupportTicket = (ticketData) => {
    const newId = generateId('TCK', { useYear: false });
    const newTicket = {
      id: newId,
      ticketNumber: `#SUP-${Date.now().toString().slice(-4)}`,
      vendorId: activeVendorId,
      status: 'Open',
      createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      messages: [{ sender: profile.ownerName, senderRole: 'Vendor', time: 'Just now', content: ticketData.description }],
      ...ticketData
    };
    setTickets((prev) => [newTicket, ...prev]);
    logActivity('Support Ticket Created', `Raised ticket ${newTicket.ticketNumber}`);
    toast.success(`Support ticket ${newTicket.ticketNumber} created`);
    return newTicket;
  };

  const replySupportTicket = (ticketId, content) => {
    const msg = { sender: profile.ownerName, senderRole: 'Vendor', time: 'Just now', content };
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, status: 'Waiting for Admin', updatedAt: 'Just now', messages: [...t.messages, msg] } : t))
    );
    toast.success('Reply submitted to Admin desk');
  };

  const markNotificationAsRead = (id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const markAllNotificationsAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    toast.success('All notifications marked as read');
  };

  // KPIs
  const totalVehiclesCount = vehicles.length;
  const availableVehiclesCount = vehicles.filter((v) => v.status === 'Available').length;
  const reservedVehiclesCount = vehicles.filter((v) => v.status === 'Reserved').length;
  const onTripVehiclesCount = vehicles.filter((v) => v.status === 'On Trip').length;
  const maintenanceVehiclesCount = vehicles.filter((v) => v.status === 'Maintenance').length;
  const totalDriversCount = drivers.length;
  const pendingRequestsCount = bookingRequests.filter((r) => r.status === 'Pending').length;
  const confirmedBookingsCount = bookings.filter((b) => b.bookingStatus === 'Confirmed').length;
  const completedTripsCount = trips.filter((t) => t.status === 'Completed').length;
  const pendingPaymentsAmount = bookings.filter((b) => !b.isCancelled).reduce((sum, b) => sum + (b.remainingAmount || 0), 0);
  const totalRevenueAmount = bookings.filter((b) => !b.isCancelled).reduce((sum, b) => sum + (b.vendorPayable || 0), 0);
  const totalOutstandingAmount = invoices
    .filter((inv) => inv.status === 'Pending')
    .reduce((sum, inv) => sum + (inv.balanceDue || 0), 0);

  const value = {
    profile,
    updateProfile,
    vehicles,
    addVehicle,
    updateVehicle,
    deleteVehicle,
    setVehicleMaintenance,
    drivers,
    addDriver,
    updateDriver,
    deleteDriver,
    bookingRequests,
    allocateBookingDriver,
    acceptBookingRequest,
    rejectBookingRequest,
    bookings,
    trips,
    pricing,
    updateVehiclePricing,
    updateTripPricing,
    invoices,
    addInvoice,
    payments,
    tickets,
    createSupportTicket,
    replySupportTicket,
    notifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    announcements: initialVendorAnnouncements,
    recentActivities,
    kpis: {
      totalVehicles: totalVehiclesCount,
      availableVehicles: availableVehiclesCount,
      reservedVehicles: reservedVehiclesCount,
      onTripVehicles: onTripVehiclesCount,
      vehiclesOnTrip: onTripVehiclesCount,
      vehiclesUnderMaintenance: maintenanceVehiclesCount,
      totalDrivers: 0,
      pendingRequests: pendingRequestsCount,
      confirmedBookings: confirmedBookingsCount,
      completedTrips: completedTripsCount,
      pendingPayments: pendingPaymentsAmount,
      totalRevenue: totalRevenueAmount,
      totalOutstanding: totalOutstandingAmount
    }
  };

  return (
    <VendorDataContext.Provider value={value}>
      {children}
    </VendorDataContext.Provider>
  );
}

export const useVendorData = () => {
  const context = useContext(VendorDataContext);
  if (!context) {
    throw new Error('useVendorData must be used within a VendorDataProvider');
  }
  return context;
};

export default VendorDataContext;
