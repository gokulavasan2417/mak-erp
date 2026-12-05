// MAK Tours & Travels ERP - Integration Controller
// Handles REST APIs for MAK TAXI Vendor App Integration
import {
  verifyInboundApiKey,
  verifyHmacSignature,
  syncVendorFromTaxiApp,
  registerVendorFromTaxiApp,
  dispatchOutstationTripToVendor,
  allocateDriverAndVehicleFromTaxiApp,
  INTEGRATION_CONFIG
} from '../services/makTaxiIntegrationService.js';
import { Booking } from '../models/Booking.js';
import { Vendor } from '../models/Vendor.js';
import { Vehicle } from '../models/Vehicle.js';
import { Driver } from '../models/Driver.js';
import { Notification } from '../models/Notification.js';
import { buildTenantQuery } from '../middleware/tenantMiddleware.js';

export const integrationController = {
  /**
   * Status / Health check for MAK TAXI integration
   * GET /api/integrations/mak-taxi/status
   */
  getStatus: async (req, res, next) => {
    try {
      const tenantId = req.tenantId || req.user?.tenantId || 'mak-tours';
      const vendorCount = await Vendor.countDocuments({
        ...buildTenantQuery(tenantId),
        source: 'MAK_TAXI_APP'
      });
      const dispatchedTripsCount = await Booking.countDocuments({
        ...buildTenantQuery(tenantId),
        makTaxiDispatchStatus: { $in: ['sent', 'delivered'] }
      });

      return res.status(200).json({
        status: 'success',
        integration: 'MAK TAXI Vendor App',
        active: true,
        authenticated: true,
        config: {
          webhookUrlConfigured: Boolean(INTEGRATION_CONFIG.webhookUrl),
          webhookUrl: INTEGRATION_CONFIG.webhookUrl ? INTEGRATION_CONFIG.webhookUrl.replace(/\/\/.*@/, '//***@') : 'Not Set (Payloads Queued in DB)',
          apiKeyConfigured: Boolean(INTEGRATION_CONFIG.apiKey),
          authMethodsSupported: ['X-API-Key', 'X-MAK-TAXI-API-KEY', 'Bearer Token', 'HMAC-SHA256 Signature']
        },
        stats: {
          syncedVendorsCount: vendorCount,
          dispatchedTripsCount
        },
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * 1. Inbound: Vendor Registration Sync
   * POST /api/integrations/mak-taxi/vendors/sync
   */
  registerVendorFromApp: async (req, res, next) => {
    try {
      if (!verifyInboundApiKey(req)) {
        return res.status(401).json({
          status: 'error',
          code: 'UNAUTHORIZED',
          message: 'Invalid or missing internal API secret / API key.'
        });
      }
      const tenantId = req.headers['x-tenant-id'] || req.body?.tenantId || req.tenantId || 'mak-tours';
      const result = await registerVendorFromTaxiApp(req.body, tenantId);
      return res.status(result.action === 'created' ? 201 : 200).json({
        status: 'success',
        action: result.action,
        data: result.vendor,
        message: result.message
      });
    } catch (err) {
      if (err.message && err.message.includes('Missing required field')) {
        return res.status(400).json({ status: 'error', code: 'BAD_REQUEST', message: err.message });
      }
      next(err);
    }
  },

  /**
   * GET /api/integrations/vendors/:vendorId/erp-sync-data
   * Authoritative read endpoint for Vendor Backend when mak_tours & maktaxi are separate DBs.
   */
  getVendorErpSyncData: async (req, res, next) => {
    try {
      if (!verifyInboundApiKey(req)) {
        return res.status(401).json({ status: 'error', code: 'UNAUTHORIZED', message: 'Invalid internal API key/secret.' });
      }
      const rawVendorId = String(req.params.vendorId || '').trim();
      const tenantId = req.headers['x-tenant-id'] || req.query.tenantId || req.tenantId || 'mak-tours';
      const tQuery = buildTenantQuery(tenantId);

      const vendor = await Vendor.findOne({
        ...tQuery,
        $or: [
          { vendorId: rawVendorId },
          { id: rawVendorId },
          { externalVendorId: rawVendorId },
          ...(rawVendorId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: rawVendorId }] : []),
        ],
      }).lean();

      const aliasSet = new Set([rawVendorId].filter(Boolean));
      if (vendor) {
        [vendor.vendorId, vendor.id, vendor.externalVendorId, vendor._id?.toString()]
          .filter(Boolean)
          .forEach((x) => aliasSet.add(String(x)));
      }
      if (aliasSet.has('VND-001') || aliasSet.has('MAK-VND-001') || aliasSet.has('VND-101')) {
        aliasSet.add('VND-001');
        aliasSet.add('VND-101');
        aliasSet.add('MAK-VND-001');
      }
      const aliases = Array.from(aliasSet);
      const nameList = [vendor?.companyName, vendor?.name, req.query.vendorName].filter(Boolean);
      const nameRegexes = nameList.map((n) => new RegExp('^' + String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'));

      const vehOr = [{ vendorId: { $in: aliases } }, { vendorCode: { $in: aliases } }];
      nameRegexes.forEach((rx) => vehOr.push({ vendorName: rx }));

      const drvOr = [{ vendorId: { $in: aliases } }];
      if (vendor?._id) drvOr.push({ vendorObjectId: vendor._id });
      nameRegexes.forEach((rx) => drvOr.push({ company: rx }, { vendorName: rx }));

      const bkOr = [
        { assignedVendorId: { $in: aliases } },
        { vendorId: { $in: aliases } },
        { 'assignedVehicle.vendorId': { $in: aliases } },
      ];
      nameRegexes.forEach((rx) => bkOr.push({ assignedVendorName: rx }, { 'assignedVehicle.vendorName': rx }));

      const [vehicles, drivers, bookings] = await Promise.all([
        Vehicle.find({ ...tQuery, isDeleted: { $ne: true }, $or: vehOr }).sort({ createdAt: -1 }).lean(),
        Driver.find({ ...tQuery, status: { $ne: 'Inactive' }, $or: drvOr }).sort({ createdAt: -1 }).lean(),
        Booking.find({ ...tQuery, $or: bkOr }).sort({ createdAt: -1 }).lean(),
      ]);

      return res.status(200).json({
        status: 'success',
        data: { vendorId: rawVendorId, vehicles, drivers, bookings },
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/integrations/bookings/:bookingId/vendor-action
   * Executes vendor lifecycle actions (ACCEPT, REJECT, ASSIGN_DRIVER, START_TRIP, COMPLETE_TRIP) on mak_tours.
   */
  handleVendorTripAction: async (req, res, next) => {
    try {
      if (!verifyInboundApiKey(req)) {
        return res.status(401).json({ status: 'error', code: 'UNAUTHORIZED', message: 'Invalid internal API key/secret.' });
      }
      const rawBookingId = String(req.params.bookingId || '').trim();
      const { action, vendorId, vendorName, reason, driver } = req.body || {};
      const tenantId = req.headers['x-tenant-id'] || req.body?.tenantId || req.tenantId || 'mak-tours';
      const tQuery = buildTenantQuery(tenantId);

      const idOr = [{ bookingNumber: rawBookingId }, { id: rawBookingId }, { refId: rawBookingId }];
      if (rawBookingId.startsWith('BK-')) {
        const alt = rawBookingId.replace('BK-', 'MAK-');
        idOr.push({ bookingNumber: alt }, { id: alt }, { refId: alt });
      } else if (rawBookingId.startsWith('MAK-')) {
        const alt = rawBookingId.replace('MAK-', 'BK-');
        idOr.push({ bookingNumber: alt }, { id: alt }, { refId: alt });
      }
      if (/^[0-9a-fA-F]{24}$/.test(rawBookingId)) idOr.push({ _id: rawBookingId });

      const booking = await Booking.findOne({ ...tQuery, $or: idOr });
      if (!booking) {
        return res.status(404).json({ status: 'error', message: 'Booking not found in mak_tours' });
      }

      const vendorDoc = vendorId
        ? await Vendor.findOne({
            ...tQuery,
            $or: [
              { vendorId: String(vendorId) },
              { id: String(vendorId) },
              ...(String(vendorId).match(/^[0-9a-fA-F]{24}$/) ? [{ _id: vendorId }] : []),
            ],
          }).lean()
        : null;

      const aliases = new Set(
        [vendorId, vendorDoc?.vendorId, vendorDoc?.id, vendorDoc?._id?.toString()]
          .filter(Boolean)
          .map((x) => String(x).toUpperCase())
      );
      const bkVendor = String(booking.assignedVendorId || booking.vendorId || booking.assignedVehicle?.vendorId || '').toUpperCase();
      if (aliases.size > 0 && bkVendor && !aliases.has(bkVendor)) {
        return res.status(403).json({ status: 'error', message: 'Booking is not assigned to this vendor' });
      }

      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const vDisplay = vendorName || vendorDoc?.companyName || vendorDoc?.name || booking.assignedVendorName || 'Partner Vendor';

      if (action === 'ACCEPT') {
        booking.driverAssignmentStatus = 'Accepted';
        booking.tripStatus = 'Confirmed';
        booking.vendorAppAssignmentStatus = 'Awaiting Driver Allocation';
      } else if (action === 'REJECT') {
        const prevVehId = booking.vehicleId || booking.assignedVehicle?.regNo || booking.assignedVehicle?.id;
        booking.driverAssignmentStatus = 'Unassigned';
        booking.tripStatus = 'Upcoming';
        booking.vendorAppAssignmentStatus = 'Rejected by Vendor';
        booking.assignedVendorId = '';
        booking.assignedVendorName = '';
        booking.vehicleId = '';
        booking.vehicleName = '';
        booking.assignedVehicle = null;
        booking.assignmentTimeline = [
          ...(booking.assignmentTimeline || []),
          {
            id: `TL-REJ-${Date.now()}`,
            timestamp: nowTime,
            event: `Vendor ${vDisplay} declined assignment: ${String(reason || 'Declined').trim()}`,
            actor: `Vendor: ${vDisplay}`,
            status: 'Rejected',
          },
        ];
        if (prevVehId) {
          await Vehicle.findOneAndUpdate(
            { ...tQuery, $or: [{ regNo: prevVehId }, { numberPlate: prevVehId }, { id: prevVehId }] },
            { $set: { status: 'Available' } }
          ).catch(() => {});
        }
      } else if (action === 'ASSIGN_DRIVER') {
        if (!driver || !driver.name) {
          return res.status(400).json({ status: 'error', message: 'Driver details required' });
        }
        // Preserve Admin-assigned vehicle (Vendor cannot change vehicle)
        const drvIdStr = String(driver.id || driver._id || '');
        booking.driverId = drvIdStr;
        booking.driverName = driver.name;
        booking.driverPhone = driver.phone || '';
        booking.assignedDriverId = drvIdStr;
        booking.assignedDriverName = driver.name;
        booking.assignedDriverPhone = driver.phone || '';
        booking.assignedDriver = {
          id: drvIdStr,
          name: driver.name,
          fullName: driver.name,
          phone: driver.phone || '',
          licenseNumber: driver.licenseNumber || '',
          rating: driver.rating ?? 5.0,
          photo: driver.photo || '',
          status: 'Pending Admin Confirmation',
          ownership: 'Vendor Attached',
          vendorId: vendorDoc?.vendorId || String(vendorId || ''),
        };
        booking.driverAssignmentStatus = 'Pending Admin Confirmation';
        booking.tripStatus = 'Awaiting Admin Confirmation';
        booking.vendorAppAssignmentStatus = 'Vendor Confirmed - Awaiting Admin';
        booking.makTaxiAllocatedAt = new Date();
        booking.assignmentTimeline = [
          ...(booking.assignmentTimeline || []),
          {
            id: `TL-VND-CONF-${Date.now()}`,
            timestamp: nowTime,
            event: `Vendor ${vDisplay} selected driver ${driver.name} (${driver.phone || ''}) for ${booking.vehicleName || booking.vehicleId || 'assigned vehicle'}. Awaiting Admin final confirmation.`,
            actor: `Vendor: ${vDisplay}`,
            status: 'Pending Admin Confirmation',
          },
        ];

        await Notification.create({
          tenantId: booking.tenantId || tenantId,
          id: `NOTIF-${Date.now()}`,
          portal: 'admin',
          title: `Vendor Confirmed Driver - Booking #${booking.bookingNumber || rawBookingId}`,
          message: `${vDisplay} assigned driver ${driver.name} (${driver.phone || ''}) to ${booking.vehicleName || booking.vehicleId || 'trip'}. Please confirm the booking.`,
          category: 'Dispatch',
          priority: 'High',
          bookingId: booking.bookingNumber || booking.id || rawBookingId,
          actionUrl: `/admin/bookings/${booking.id || booking.bookingNumber || rawBookingId}`,
          isRead: false,
          unread: true,
          time: 'Just now',
          timestamp: new Date().toISOString(),
        }).catch(() => {});
      } else if (action === 'START_TRIP') {
        booking.tripStatus = 'In Progress';
        booking.status = 'In Progress';
        booking.startedAt = new Date();
      } else if (action === 'COMPLETE_TRIP') {
        booking.bookingStatus = 'Completed';
        booking.status = 'Completed';
        booking.tripStatus = 'Completed';
        booking.completedAt = new Date();
        const vId = booking.vehicleId || booking.assignedVehicle?.regNo || booking.assignedVehicle?.id;
        if (vId) {
          await Vehicle.findOneAndUpdate(
            { ...tQuery, $or: [{ regNo: vId }, { numberPlate: vId }, { id: vId }] },
            { $set: { status: 'Available' } }
          ).catch(() => {});
        }
        const dId = booking.driverId || booking.assignedDriverId || booking.assignedDriver?.id;
        if (dId) {
          await Driver.findOneAndUpdate(
            { ...tQuery, $or: [{ id: dId }, { driverBadgeId: dId }] },
            { $set: { dutyStatus: 'Available' } }
          ).catch(() => {});
        }
      } else {
        return res.status(400).json({ status: 'error', message: `Unsupported vendor action: ${action}` });
      }

      await booking.save();
      return res.status(200).json({ status: 'success', data: booking });
    } catch (err) {
      next(err);
    }
  },

  syncVendor: async (req, res, next) => {
    try {
      if (!verifyInboundApiKey(req)) {
        return res.status(401).json({
          status: 'error',
          code: 'UNAUTHORIZED',
          message: 'Invalid or missing API key. Provide header X-API-Key or X-MAK-TAXI-API-KEY or Bearer token.'
        });
      }

      // Check optional HMAC signature if provided
      const sigHeader = req.headers['x-signature-sha256'] || req.headers['x-mak-taxi-signature'];
      if (sigHeader && !verifyHmacSignature(req.body, sigHeader)) {
        return res.status(403).json({
          status: 'error',
          code: 'INVALID_SIGNATURE',
          message: 'HMAC signature verification failed'
        });
      }

      const tenantId = req.headers['x-tenant-id'] || req.body.tenantId || req.tenantId || 'mak-tours';
      const result = await syncVendorFromTaxiApp(req.body, tenantId);

      return res.status(result.action === 'created' ? 201 : 200).json({
        status: 'success',
        action: result.action,
        data: result.vendor,
        message: result.message
      });
    } catch (err) {
      if (err.message && err.message.includes('Missing required field')) {
        return res.status(400).json({ status: 'error', code: 'BAD_REQUEST', message: err.message });
      }
      next(err);
    }
  },

  /**
   * 2. Outbound Trigger / Manual Retry: Dispatch Outstation Trip to MAK TAXI Vendor
   * POST /api/integrations/mak-taxi/trips/:id/dispatch
   */
  dispatchTrip: async (req, res, next) => {
    try {
      const { id } = req.params;
      const { vendorId, vendorPayoutPercent, webhookUrl } = req.body;
      const tenantId = req.tenantId || req.user?.tenantId || 'mak-tours';

      const orClauses = [{ id }, { refId: id }, { bookingNumber: id }, { bookingId: id }];
      if (typeof id === 'string' && id.match(/^[0-9a-fA-F]{24}$/)) {
        orClauses.push({ _id: id });
      }

      const booking = await Booking.findOne({
        ...buildTenantQuery(tenantId),
        $or: orClauses
      });

      if (!booking) {
        return res.status(404).json({
          status: 'error',
          code: 'BOOKING_NOT_FOUND',
          message: `Booking #${id} not found`
        });
      }

      // Resolve vendor
      const targetVendorId = vendorId || booking.assignedVendorId || (booking.assignedVehicle && booking.assignedVehicle.vendorId);
      if (!targetVendorId) {
        return res.status(400).json({
          status: 'error',
          code: 'NO_VENDOR_SPECIFIED',
          message: 'No vendor specified or assigned to this booking. Provide vendorId in request body.'
        });
      }

      const vendor = await Vendor.findOne({
        ...buildTenantQuery(tenantId),
        $or: [
          { vendorId: targetVendorId },
          { externalVendorId: targetVendorId },
          { id: targetVendorId },
          { _id: String(targetVendorId).match(/^[0-9a-fA-F]{24}$/) ? targetVendorId : null }
        ]
      });

      if (!vendor) {
        return res.status(404).json({
          status: 'error',
          code: 'VENDOR_NOT_FOUND',
          message: `Vendor #${targetVendorId} not found`
        });
      }

      const result = await dispatchOutstationTripToVendor(booking, vendor, {
        vendorPayoutPercent,
        webhookUrl
      });

      return res.status(200).json({
        status: 'success',
        dispatched: result.dispatched,
        dispatchStatus: result.status,
        message: result.message,
        data: {
          bookingId: booking.bookingNumber || booking.refId || booking.id,
          vendor: {
            vendorId: vendor.vendorId || vendor.id,
            companyName: vendor.companyName
          },
          payload: result.payload,
          responseData: result.responseData
        }
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * 3. Inbound: Driver and Vehicle Allocation Sync
   * POST /api/integrations/mak-taxi/trips/:id/allocate
   * POST /api/integrations/mak-taxi/trips/allocate
   */
  allocateDriverVehicle: async (req, res, next) => {
    try {
      if (!verifyInboundApiKey(req)) {
        return res.status(401).json({
          status: 'error',
          code: 'UNAUTHORIZED',
          message: 'Invalid or missing API key. Provide header X-API-Key or X-MAK-TAXI-API-KEY or Bearer token.'
        });
      }

      // Check optional HMAC signature if provided
      const sigHeader = req.headers['x-signature-sha256'] || req.headers['x-mak-taxi-signature'];
      if (sigHeader && !verifyHmacSignature(req.body, sigHeader)) {
        return res.status(403).json({
          status: 'error',
          code: 'INVALID_SIGNATURE',
          message: 'HMAC signature verification failed'
        });
      }

      const bookingIdentifier = req.params.id || req.body.bookingId || req.body.bookingNumber || req.body.id;
      if (!bookingIdentifier) {
        return res.status(400).json({
          status: 'error',
          code: 'MISSING_BOOKING_ID',
          message: 'Booking ID is required (in URL path or body.bookingId)'
        });
      }

      const tenantId = req.headers['x-tenant-id'] || req.body.tenantId || req.tenantId || 'mak-tours';
      const result = await allocateDriverAndVehicleFromTaxiApp(bookingIdentifier, req.body, tenantId);

      return res.status(200).json({
        status: 'success',
        data: result.booking,
        allocatedVehicle: result.allocatedVehicle,
        allocatedDriver: result.allocatedDriver,
        message: result.message
      });
    } catch (err) {
      if (err.message && (err.message.includes('not found') || err.message.includes('Missing required'))) {
        return res.status(err.message.includes('not found') ? 404 : 400).json({
          status: 'error',
          code: err.message.includes('not found') ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: err.message
        });
      }
      next(err);
    }
  },

  /**
   * Test Webhook Connection
   * POST /api/integrations/mak-taxi/test-webhook
   */
  testWebhook: async (req, res, next) => {
    try {
      const { targetUrl } = req.body;
      const urlToTest = targetUrl || INTEGRATION_CONFIG.webhookUrl;

      if (!urlToTest) {
        return res.status(400).json({
          status: 'error',
          code: 'NO_WEBHOOK_URL',
          message: 'No webhook URL provided in body.targetUrl and MAK_TAXI_WEBHOOK_URL is not set in environment.'
        });
      }

      const testPayload = {
        event: 'test.ping',
        timestamp: new Date().toISOString(),
        message: 'Ping from MAK Journey ERP Integration Service',
        testBooking: {
          bookingNumber: 'BK-TEST-PING',
          tripType: 'Outstation',
          pickupLocation: 'Chennai',
          destination: 'Pondicherry'
        }
      };

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(urlToTest, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': INTEGRATION_CONFIG.apiKey,
          'X-MAK-ERP-Signature': 'test-signature'
        },
        body: JSON.stringify(testPayload),
        signal: controller.signal
      });

      clearTimeout(timeout);

      const text = await response.text();

      return res.status(200).json({
        status: 'success',
        targetUrl: urlToTest,
        httpStatus: response.status,
        reachable: response.ok,
        responseSample: text.substring(0, 300)
      });
    } catch (err) {
      return res.status(200).json({
        status: 'error',
        reachable: false,
        error: err.message,
        message: `Could not connect to webhook target: ${err.message}`
      });
    }
  }
};

export default integrationController;
