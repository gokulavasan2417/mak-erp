// MAK Tours & Travels ERP - Dedicated Driver Operations Controller
// Collection: drivers (Separate collection for Drivers) + vendordrivers (MAK VENDOR App sync)
import { Driver } from '../models/Driver.js';
import { VendorDriver } from '../models/VendorDriver.js';
import { Vendor } from '../models/Vendor.js';
import { buildTenantQuery, mergeTenantFilter } from '../middleware/tenantMiddleware.js';

const clean10Mobile = (val) => String(val || '').replace(/\D/g, '').slice(-10);

async function resolveVendorDoc(req, data = {}, tenantId = 'mak-tours') {
  const lookupIds = [
    data.vendorObjectId,
    data.vendorId,
    req.user?.vendorId,
    req.user?.id
  ].filter(Boolean);

  const orClauses = [];
  lookupIds.forEach((lid) => {
    const s = String(lid).trim();
    orClauses.push({ vendorId: s }, { id: s }, { externalVendorId: s });
    if (s.match(/^[0-9a-fA-F]{24}$/)) {
      orClauses.push({ _id: s });
    }
  });
  if (req.user?.email) {
    orClauses.push({ email: String(req.user.email).toLowerCase().trim() });
  }
  if (orClauses.length === 0) return null;

  return Vendor.findOne({
    ...buildTenantQuery(tenantId),
    $or: orClauses
  }).lean();
}

function normalizeDocumentsField(docs, licensePhotoUrl = '') {
  if (!docs || Array.isArray(docs)) {
    return {
      drivingLicenseUrl: licensePhotoUrl || (Array.isArray(docs) ? docs[0]?.url || '' : ''),
      aadharUrl: '',
      policeVerificationUrl: '',
      medicalCertUrl: ''
    };
  }
  if (typeof docs === 'object') {
    return {
      drivingLicenseUrl: docs.drivingLicenseUrl || licensePhotoUrl || '',
      aadharUrl: docs.aadharUrl || '',
      policeVerificationUrl: docs.policeVerificationUrl || '',
      medicalCertUrl: docs.medicalCertUrl || ''
    };
  }
  return { drivingLicenseUrl: licensePhotoUrl || '' };
}

export const driverController = {
  getAll: async (req, res, next) => {
    try {
      const { status, dutyStatus } = req.query;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const query = req.isSuperAdmin && !req.tenantId ? {} : { ...tenantQuery };

      if (dutyStatus && dutyStatus !== 'All') query.dutyStatus = dutyStatus;
      if (status && status !== 'All') query.status = status;

      const [list, vendorDriversList, vendorsList] = await Promise.all([
        Driver.find(query).sort({ createdAt: -1 }).lean(),
        VendorDriver.find({ isActive: true }).sort({ createdAt: -1 }).lean(),
        Vendor.find(req.isSuperAdmin && !req.tenantId ? {} : tenantQuery).lean()
      ]);

      const vendorByObjId = new Map();
      vendorsList.forEach((v) => {
        if (v._id) vendorByObjId.set(v._id.toString(), v);
      });

      const seenVendorDriverIds = new Set();
      const seenVendorMobileKeys = new Set();

      const formatted = list.map((d) => {
        if (d.vendorDriverMongoId) seenVendorDriverIds.add(String(d.vendorDriverMongoId));
        if (d.vendorObjectId && d.phone) {
          seenVendorMobileKeys.add(`${d.vendorObjectId.toString()}:${clean10Mobile(d.phone)}`);
        }
        return {
          ...d,
          id: d.id || d.driverBadgeId || d._id.toString(),
          badgeId: d.driverBadgeId || d.badgeNumber || d.id || '',
          name: d.name || d.fullName || '',
          altPhone: d.altPhone || d.alternateMobile || '',
          photoUrl: d.photoUrl || d.avatar || '',
          licensePhotoUrl: d.licensePhotoUrl || d.documents?.drivingLicenseUrl || ''
        };
      });

      // Merge any drivers created directly in the MAK VENDOR App (vendordrivers collection)
      vendorDriversList.forEach((vd) => {
        const vdId = vd._id.toString();
        const vObjId = vd.vendorId ? vd.vendorId.toString() : '';
        const mobileKey = `${vObjId}:${clean10Mobile(vd.mobile)}`;
        if (seenVendorDriverIds.has(vdId) || (vObjId && seenVendorMobileKeys.has(mobileKey))) {
          return;
        }
        const venDoc = vendorByObjId.get(vObjId);
        const mappedDuty = vd.isAvailable ? 'Available' : 'Off Duty';
        if (dutyStatus && dutyStatus !== 'All' && mappedDuty !== dutyStatus) return;

        formatted.push({
          _id: vd._id,
          id: vdId,
          vendorDriverMongoId: vdId,
          driverBadgeId: `VDRV-${vdId.slice(-5).toUpperCase()}`,
          badgeId: `VDRV-${vdId.slice(-5).toUpperCase()}`,
          fullName: vd.name,
          name: vd.name,
          phone: vd.mobile,
          mobile: vd.mobile,
          altPhone: vd.alternateMobile || '',
          alternateMobile: vd.alternateMobile || '',
          licenseNumber: vd.licenseNumber || '',
          licenseExpiry: vd.licenseExpiry ? new Date(vd.licenseExpiry).toISOString().split('T')[0] : '',
          idProofNumber: vd.idProofNumber || '',
          photoUrl: vd.photoUrl || '',
          avatar: vd.photoUrl || '',
          licensePhotoUrl: vd.licensePhotoUrl || '',
          rating: vd.rating ?? 5.0,
          totalTripsCompleted: vd.totalCompletedTrips || 0,
          tripsCompleted: vd.totalCompletedTrips || 0,
          dutyStatus: mappedDuty,
          status: vd.isAvailable ? 'Available' : 'On Leave',
          ownership: 'Vendor Attached',
          vendorId: venDoc?.vendorId || venDoc?.id || vObjId,
          vendorObjectId: vObjId,
          vendorName: venDoc?.companyName || venDoc?.name || 'Partner Vendor',
          company: venDoc?.companyName || venDoc?.name || 'Partner Vendor',
          createdAt: vd.createdAt,
          updatedAt: vd.updatedAt
        });
      });

      return res.status(200).json({ status: 'success', count: formatted.length, data: formatted });
    } catch (err) {
      next(err);
    }
  },

  getById: async (req, res, next) => {
    try {
      const { id } = req.params;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const specificFilter = {
        $or: [{ id }, { driverBadgeId: id }, { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const driver = await Driver.findOne(findQuery).lean();

      if (!driver) {
        return res.status(404).json({ status: 'error', message: 'Driver not found' });
      }

      return res.status(200).json({
        status: 'success',
        data: {
          ...driver,
          id: driver.id || driver.driverBadgeId || driver._id.toString(),
          badgeId: driver.driverBadgeId || driver.badgeNumber || driver.id || '',
          name: driver.name || driver.fullName || ''
        }
      });
    } catch (err) {
      next(err);
    }
  },

  create: async (req, res, next) => {
    try {
      const data = { ...req.body };
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || data.tenantId || 'mak-tours';
      const count = await Driver.countDocuments({ tenantId });
      const seq = (count + 1).toString().padStart(3, '0');
      const badgeId = data.driverBadgeId || `DRV-${seq}`;

      const isVendorUser = String(req.user?.role || '').toLowerCase() === 'vendor';
      const isVendor = Boolean(
        isVendorUser ||
        data.vendorId ||
        data.ownership === 'Vendor Attached' ||
        data.ownership === 'Vendor Owned'
      );

      const cleanMobile = clean10Mobile(data.mobile || data.phone);
      const alternateMobile = data.alternateMobile || data.altPhone || '';
      const licensePhotoUrl = data.licensePhotoUrl || '';
      const photoUrl = data.photoUrl || data.avatar || '';
      const normalizedDocs = normalizeDocumentsField(data.documents, licensePhotoUrl);

      let vendorDriverMongoId = data.vendorDriverMongoId || '';
      let resolvedVendorId = data.vendorId || '';
      let resolvedVendorObjectId = null;
      let resolvedVendorName = data.vendorName || data.company || '';

      if (isVendor) {
        const venDoc = await resolveVendorDoc(req, data, tenantId);
        if (venDoc) {
          resolvedVendorId = venDoc.vendorId || venDoc.id || venDoc._id.toString();
          resolvedVendorObjectId = venDoc._id;
          resolvedVendorName = venDoc.companyName || venDoc.name || resolvedVendorName || 'Partner Vendor';

          // Mirror to shared `vendordrivers` collection so MAK VENDOR App sees it immediately
          if (cleanMobile && (data.name || data.fullName) && data.licenseNumber) {
            const vdPayload = {
              vendorId: venDoc._id,
              name: (data.name || data.fullName).trim(),
              mobile: cleanMobile,
              alternateMobile: alternateMobile.trim(),
              licenseNumber: String(data.licenseNumber).trim().toUpperCase(),
              licenseExpiry: data.licenseExpiry ? new Date(data.licenseExpiry) : undefined,
              idProofNumber: String(data.idProofNumber || '').trim(),
              photoUrl,
              licensePhotoUrl,
              isAvailable: (data.status || data.dutyStatus) !== 'On Leave' && (data.dutyStatus !== 'Off Duty'),
              isActive: true,
              approvalStatus: 'APPROVED'
            };
            const existingVd = await VendorDriver.findOne({ vendorId: venDoc._id, mobile: cleanMobile });
            if (existingVd) {
              Object.assign(existingVd, vdPayload);
              await existingVd.save();
              vendorDriverMongoId = existingVd._id.toString();
            } else {
              const createdVd = await VendorDriver.create(vdPayload);
              vendorDriverMongoId = createdVd._id.toString();
            }
          }
        }
      }

      const newDriver = await Driver.create({
        ...data,
        tenantId,
        driverBadgeId: badgeId,
        id: badgeId,
        fullName: (data.fullName || data.name || '').trim(),
        name: (data.name || data.fullName || '').trim(),
        phone: data.phone || data.mobile || cleanMobile,
        alternateMobile,
        avatar: photoUrl,
        photoUrl,
        licensePhotoUrl,
        idProofNumber: data.idProofNumber || '',
        licenseNumber: data.licenseNumber ? String(data.licenseNumber).trim().toUpperCase() : '',
        documents: normalizedDocs,
        ownership: isVendor ? 'Vendor Attached' : (data.ownership || 'MAK Owned'),
        vendorId: resolvedVendorId,
        vendorObjectId: resolvedVendorObjectId,
        vendorName: resolvedVendorName,
        vendorDriverMongoId,
        dutyStatus: data.dutyStatus || (data.status === 'On Leave' ? 'Leave' : 'Available')
      });

      const responseObj = {
        ...newDriver.toObject(),
        id: newDriver.id || newDriver.driverBadgeId || newDriver._id.toString(),
        altPhone: newDriver.alternateMobile || ''
      };

      return res.status(201).json({ status: 'success', data: responseObj });
    } catch (err) {
      next(err);
    }
  },

  update: async (req, res, next) => {
    try {
      const { id } = req.params;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const specificFilter = {
        $or: [
          { id },
          { driverBadgeId: id },
          { vendorDriverMongoId: id },
          ...(id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: id }] : [])
        ]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const updateBody = { ...req.body };
      if (updateBody.altPhone !== undefined && updateBody.alternateMobile === undefined) {
        updateBody.alternateMobile = updateBody.altPhone;
      }
      if (updateBody.documents) {
        updateBody.documents = normalizeDocumentsField(updateBody.documents, updateBody.licensePhotoUrl);
      }

      const updated = await Driver.findOneAndUpdate(
        findQuery,
        { $set: updateBody },
        { returnDocument: 'after', runValidators: true }
      );

      // Sync updates to `vendordrivers` collection as well
      const vdUpdates = {};
      if (updateBody.name || updateBody.fullName) vdUpdates.name = (updateBody.name || updateBody.fullName).trim();
      if (updateBody.phone || updateBody.mobile) vdUpdates.mobile = clean10Mobile(updateBody.phone || updateBody.mobile);
      if (updateBody.alternateMobile !== undefined) vdUpdates.alternateMobile = updateBody.alternateMobile;
      if (updateBody.licenseNumber) vdUpdates.licenseNumber = String(updateBody.licenseNumber).trim().toUpperCase();
      if (updateBody.licenseExpiry) vdUpdates.licenseExpiry = new Date(updateBody.licenseExpiry);
      if (updateBody.idProofNumber !== undefined) vdUpdates.idProofNumber = updateBody.idProofNumber;
      if (updateBody.photoUrl !== undefined) vdUpdates.photoUrl = updateBody.photoUrl;
      if (updateBody.licensePhotoUrl !== undefined) vdUpdates.licensePhotoUrl = updateBody.licensePhotoUrl;
      if (updateBody.status !== undefined) vdUpdates.isAvailable = updateBody.status !== 'On Leave' && updateBody.status !== 'Inactive';

      let updatedVd = null;
      const targetVdId = updated?.vendorDriverMongoId || (id.match(/^[0-9a-fA-F]{24}$/) ? id : null);
      if (targetVdId && Object.keys(vdUpdates).length > 0) {
        updatedVd = await VendorDriver.findByIdAndUpdate(targetVdId, { $set: vdUpdates }, { new: true });
      }

      if (!updated && !updatedVd) {
        return res.status(404).json({ status: 'error', message: 'Driver not found' });
      }

      return res.status(200).json({ status: 'success', data: updated || updatedVd });
    } catch (err) {
      next(err);
    }
  },

  delete: async (req, res, next) => {
    try {
      const { id } = req.params;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const specificFilter = {
        $or: [
          { id },
          { driverBadgeId: id },
          { vendorDriverMongoId: id },
          ...(id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: id }] : [])
        ]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const deleted = await Driver.findOneAndDelete(findQuery);

      const targetVdId = deleted?.vendorDriverMongoId || (id.match(/^[0-9a-fA-F]{24}$/) ? id : null);
      let deletedVd = null;
      if (targetVdId) {
        deletedVd = await VendorDriver.findByIdAndUpdate(
          targetVdId,
          { $set: { isActive: false, isAvailable: false } },
          { new: true }
        );
      }

      if (!deleted && !deletedVd) {
        return res.status(404).json({ status: 'error', message: 'Driver not found' });
      }

      return res.status(200).json({ status: 'success', message: 'Driver deleted successfully' });
    } catch (err) {
      next(err);
    }
  },

  updateDutyStatus: async (req, res, next) => {
    try {
      const { id } = req.params;
      const { dutyStatus } = req.body;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const specificFilter = {
        $or: [{ id }, { driverBadgeId: id }, { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const updated = await Driver.findOneAndUpdate(
        findQuery,
        { $set: { dutyStatus } },
        { returnDocument: 'after' }
      );

      if (!updated) {
        return res.status(404).json({ status: 'error', message: 'Driver not found' });
      }

      return res.status(200).json({ status: 'success', data: updated });
    } catch (err) {
      next(err);
    }
  },

  getAvailability: async (req, res, next) => {
    try {
      const { id } = req.params;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const specificFilter = {
        $or: [{ id }, { driverBadgeId: id }, { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const driver = await Driver.findOne(findQuery).lean();

      if (!driver) {
        return res.status(404).json({ status: 'error', message: 'Driver not found' });
      }

      return res.status(200).json({
        status: 'success',
        data: {
          driverId: driver.driverBadgeId || driver.id,
          dutyStatus: driver.dutyStatus || 'Available'
        }
      });
    } catch (err) {
      next(err);
    }
  },

  updateAvailability: async (req, res, next) => {
    try {
      const { id } = req.params;
      const { dutyStatus } = req.body;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const specificFilter = {
        $or: [{ id }, { driverBadgeId: id }, { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const updated = await Driver.findOneAndUpdate(
        findQuery,
        { $set: { dutyStatus } },
        { returnDocument: 'after' }
      );

      if (!updated) {
        return res.status(404).json({ status: 'error', message: 'Driver not found' });
      }

      return res.status(200).json({ status: 'success', data: updated });
    } catch (err) {
      next(err);
    }
  },

  getApplications: async (req, res, next) => {
    try {
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const query = req.isSuperAdmin && !req.tenantId ? {} : { ...tenantQuery };

      // Return drivers with application/verification statuses or all candidates
      const applications = await Driver.find({
        ...query,
        status: { $in: ['Pending Verification', 'Under Review', 'Documents Required', 'Rejected', 'Active'] }
      }).sort({ createdAt: -1 }).lean();

      const formatted = applications.map((d) => ({
        id: d.id || d.driverBadgeId || d._id.toString(),
        applicationId: d.id || d.driverBadgeId || d._id.toString(),
        fullName: d.fullName || d.name || '',
        phone: d.phone || '',
        email: d.email || '',
        experience: d.experienceYears ? `${d.experienceYears} Years` : '3 Years',
        experienceYears: d.experienceYears || 3,
        vehiclePreference: 'Sedan / SUV',
        licenseNumber: d.licenseNumber || '',
        licenseExpiry: d.licenseExpiry || '',
        badgeNumber: d.badgeNumber || d.driverBadgeId || '',
        rating: d.rating || 5.0,
        status: d.status === 'Active' ? 'Approved' : (d.status || 'Under Review'),
        appliedDate: d.createdAt ? new Date(d.createdAt).toISOString().substring(0, 10) : '2026-11-20',
        city: d.city || 'Chennai',
        state: d.state || 'Tamil Nadu',
        policeVerified: d.policeVerified ?? true,
        medicalFitnessValid: d.medicalFitnessValid ?? true,
        documents: d.documents || {}
      }));

      return res.status(200).json({ status: 'success', count: formatted.length, data: formatted });
    } catch (err) {
      next(err);
    }
  },

  updateApplicationStatus: async (req, res, next) => {
    try {
      const { id } = req.params;
      const { status, rejectionReason, remarks } = req.body;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const specificFilter = {
        $or: [{ id }, { driverBadgeId: id }, { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const normStatus = (status || '').toUpperCase() === 'APPROVED' ? 'Active' : (status || 'Under Review');
      const updateFields = {
        status: normStatus,
        dutyStatus: normStatus === 'Active' ? 'Available' : 'Resting'
      };
      if (rejectionReason || remarks) {
        updateFields.adminRemarks = rejectionReason || remarks;
      }

      const updated = await Driver.findOneAndUpdate(
        findQuery,
        { $set: updateFields },
        { returnDocument: 'after' }
      );

      return res.status(200).json({
        status: 'success',
        message: `Driver application ${id} updated to ${status}`,
        data: updated
      });
    } catch (err) {
      next(err);
    }
  },

  updateApplicationDocument: async (req, res, next) => {
    try {
      const { id, docId } = req.params;
      const { status, rejectionReason } = req.body;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const specificFilter = {
        $or: [{ id }, { driverBadgeId: id }, { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const updateKey = `documents.${docId}Status`;
      const updated = await Driver.findOneAndUpdate(
        findQuery,
        { $set: { [updateKey]: status, lastDocumentRemark: rejectionReason || '' } },
        { returnDocument: 'after' }
      );

      return res.status(200).json({
        status: 'success',
        message: `Document ${docId} on application ${id} updated to ${status}`,
        data: updated
      });
    } catch (err) {
      next(err);
    }
  }
};

export default driverController;
