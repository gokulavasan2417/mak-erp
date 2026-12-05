// MAK Tours & Travels ERP - Dedicated Vendor / Partner Controller
// Collection: vendors (Separate collection for Vendors)
import crypto from 'crypto';
import { Vendor } from '../models/Vendor.js';
import { Vehicle } from '../models/Vehicle.js';
import { User } from '../models/User.js';
import { Driver } from '../models/Driver.js';
import { VendorDriver } from '../models/VendorDriver.js';
import { buildTenantQuery, mergeTenantFilter } from '../middleware/tenantMiddleware.js';
import { notifyVendorStatusToTaxiApp, syncVendorToVendorBackend, deleteVendorFromVendorBackend } from '../services/makTaxiIntegrationService.js';

function hashVendorPassword(plainPassword) {
  const str = String(plainPassword || '');
  if (str.startsWith('scrypt$')) return str;
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(str, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export const vendorController = {
  getAll: async (req, res, next) => {
    try {
      const { status } = req.query;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const query = req.isSuperAdmin && !req.tenantId ? {} : { ...tenantQuery };

      if (status && status !== 'All') query.status = status;

      const list = await Vendor.find(query).sort({ createdAt: -1 }).lean();

      const formatted = list.map((v) => ({
        ...v,
        id: v.id || v.vendorId || v._id.toString(),
        name: v.companyName || v.name || ''
      }));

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
        $or: [{ id }, { vendorId: id }, { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const vendor = await Vendor.findOne(findQuery).lean();

      if (!vendor) {
        return res.status(404).json({ status: 'error', message: 'Vendor not found' });
      }

      return res.status(200).json({
        status: 'success',
        data: {
          ...vendor,
          id: vendor.id || vendor.vendorId || vendor._id.toString(),
          name: vendor.companyName || vendor.name || ''
        }
      });
    } catch (err) {
      next(err);
    }
  },

  create: async (req, res, next) => {
    try {
      const data = req.body;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || data.tenantId || 'mak-tours';
      const count = await Vendor.countDocuments({ tenantId });
      const seq = (count + 1).toString().padStart(3, '0');
      const vendorId = data.vendorId || `VND-${seq}`;
      const cleanEmail = data.email ? String(data.email).trim().toLowerCase() : '';
      const rawPhone = String(data.phone || data.mobile || '').trim();
      const clean10 = rawPhone.replace(/\D/g, '').slice(-10);
      const companyName = data.companyName || data.businessName || data.name;
      const ownerName = data.ownerName || data.contactPerson || companyName;
      const hashedPassword = hashVendorPassword(data.password || 'Vendor@123');
      const upperStatus = String(data.status || 'Active').trim().toUpperCase();
      const isApproved = upperStatus === 'ACTIVE' || upperStatus === 'APPROVED';

      let createdUser = null;
      if (cleanEmail) {
        createdUser = await User.findOne({ email: cleanEmail });
        if (!createdUser) {
          createdUser = await User.create({
            tenantId,
            fullName: ownerName,
            name: ownerName,
            email: cleanEmail,
            mobileNumber: clean10 || rawPhone,
            phone: clean10 || rawPhone,
            password: hashedPassword,
            role: 'vendor',
            portal: 'vendor',
            company: companyName,
            vendorId,
            isActive: isApproved,
            status: isApproved ? 'Active' : data.status || 'Pending Verification',
          });
        } else {
          await User.updateOne(
            { _id: createdUser._id },
            { $set: { vendorId, company: companyName, isActive: isApproved, status: isApproved ? 'Active' : createdUser.status } }
          );
        }
      }

      const newVendor = await Vendor.create({
        tenantId,
        ...data,
        userId: createdUser?._id,
        vendorId,
        id: vendorId,
        externalVendorId: vendorId,
        companyName,
        businessName: companyName,
        name: companyName,
        ownerName,
        contactPerson: ownerName,
        phone: clean10 || rawPhone,
        mobile: clean10 || rawPhone,
        email: cleanEmail,
        password: hashedPassword,
        approvedAt: isApproved ? new Date() : null,
        approvedBy: isApproved ? (req.user?.name || req.user?.email || 'Admin') : '',
      });

      syncVendorToVendorBackend(newVendor).catch((e) => {
        console.warn('[VendorController] Non-blocking vendor create sync error:', e.message);
      });

      return res.status(201).json({ status: 'success', data: newVendor });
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
        $or: [{ id }, { vendorId: id }, ...(id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: id }] : [])]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const updatePayload = { ...req.body };
      if (updatePayload.companyName && !updatePayload.businessName) updatePayload.businessName = updatePayload.companyName;
      if (updatePayload.businessName && !updatePayload.companyName) updatePayload.companyName = updatePayload.businessName;
      if (updatePayload.ownerName && !updatePayload.contactPerson) updatePayload.contactPerson = updatePayload.ownerName;
      if (updatePayload.contactPerson && !updatePayload.ownerName) updatePayload.ownerName = updatePayload.contactPerson;
      if (updatePayload.phone && !updatePayload.mobile) updatePayload.mobile = String(updatePayload.phone).replace(/\D/g, '').slice(-10) || updatePayload.phone;
      if (updatePayload.mobile && !updatePayload.phone) updatePayload.phone = String(updatePayload.mobile).replace(/\D/g, '').slice(-10) || updatePayload.mobile;
      if (updatePayload.email) updatePayload.email = String(updatePayload.email).trim().toLowerCase();

      if (updatePayload.status) {
        const upper = String(updatePayload.status).trim().toUpperCase();
        if (upper === 'APPROVED' || upper === 'ACTIVE') {
          updatePayload.status = 'Active';
          updatePayload.appRegistrationStatus = 'Approved';
          updatePayload.approvedAt = new Date();
          updatePayload.approvedBy = req.user?.name || req.user?.email || 'Admin';
          updatePayload.rejectionReason = '';
        } else if (upper === 'REJECTED' || upper === 'INACTIVE') {
          updatePayload.status = 'REJECTED';
          updatePayload.appRegistrationStatus = 'Rejected';
        } else if (upper === 'SUSPENDED') {
          updatePayload.status = 'Suspended';
        }
      }

      const updated = await Vendor.findOneAndUpdate(
        findQuery,
        { $set: updatePayload },
        { returnDocument: 'after', runValidators: true }
      );

      if (!updated) {
        return res.status(404).json({ status: 'error', message: 'Vendor not found' });
      }

      const userSet = {};
      if (updatePayload.status) {
        const isActive = updated.status === 'Active' || updated.status === 'APPROVED';
        userSet.status = isActive ? 'Active' : updated.status;
        userSet.isActive = isActive;
      }
      if (updatePayload.companyName || updatePayload.businessName) {
        userSet.company = updated.companyName || updated.businessName;
      }
      if (updatePayload.ownerName || updatePayload.contactPerson) {
        userSet.fullName = updated.ownerName || updated.contactPerson;
        userSet.name = updated.ownerName || updated.contactPerson;
      }
      if (updatePayload.email) userSet.email = updated.email;
      if (updatePayload.phone || updatePayload.mobile) {
        userSet.phone = updated.phone || updated.mobile;
        userSet.mobileNumber = updated.mobile || updated.phone;
      }

      if (Object.keys(userSet).length > 0) {
        await User.updateMany(
          {
            role: 'vendor',
            $or: [
              ...(updated.userId ? [{ _id: updated.userId }] : []),
              ...(updated.vendorId ? [{ vendorId: updated.vendorId }] : []),
              ...(updated.email ? [{ email: String(updated.email).toLowerCase().trim() }] : [])
            ]
          },
          { $set: userSet }
        ).catch(() => {});
      }

      if (req.body.status) {
        syncVendorToVendorBackend(updated, req.body.rejectionReason).catch((e) => {
          console.warn('[VendorController] Non-blocking vendor internal sync error:', e.message);
        });
        notifyVendorStatusToTaxiApp(updated, updated.status, req.body.rejectionReason).catch((e) => {
          console.warn('[VendorController] Non-blocking vendor status sync error:', e.message);
        });
      }

      return res.status(200).json({ status: 'success', data: updated });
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
        $or: [{ id }, { vendorId: id }, ...(id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: id }] : [])]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const vendor = await Vendor.findOne(findQuery).lean();

      if (!vendor) {
        return res.status(404).json({ status: 'error', message: 'Vendor not found' });
      }

      const vendorIds = [
        vendor.id,
        vendor.vendorId,
        vendor.externalVendorId,
        vendor._id?.toString()
      ].filter(Boolean);

      // Completely remove vendor and linked login/fleet/driver records from MongoDB
      await Promise.all([
        Vendor.deleteOne({ _id: vendor._id }),
        User.deleteMany({
          role: 'vendor',
          $or: [
            ...(vendor.email ? [{ email: String(vendor.email).toLowerCase().trim() }] : []),
            ...vendorIds.map((vid) => ({ vendorId: vid }))
          ]
        }),
        Vehicle.deleteMany({
          $or: vendorIds.map((vid) => ({ vendorId: vid }))
        }),
        VendorDriver.deleteMany({ vendorId: vendor._id }),
        Driver.deleteMany({
          $or: [
            { vendorObjectId: vendor._id },
            ...vendorIds.map((vid) => ({ vendorId: vid }))
          ]
        })
      ]);

      deleteVendorFromVendorBackend(vendor).catch((err) => {
        console.warn('[VendorController] deleteVendorFromVendorBackend error:', err.message);
      });

      return res.status(200).json({ status: 'success', message: 'Vendor and linked records permanently removed from database' });
    } catch (err) {
      next(err);
    }
  },

  getVehicles: async (req, res, next) => {
    try {
      const { id } = req.params;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const specificFilter = {
        $or: [{ id }, { vendorId: id }, { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const vendor = await Vendor.findOne(findQuery).lean();

      if (!vendor) {
        return res.status(404).json({ status: 'error', message: 'Vendor not found' });
      }

      return res.status(200).json({ status: 'success', count: vendor.vehiclesAssigned?.length || 0, data: vendor.vehiclesAssigned || [] });
    } catch (err) {
      next(err);
    }
  },

  addVehicle: async (req, res, next) => {
    try {
      const { id } = req.params;
      const { vehicleRegNo, vehicleId } = req.body;
      const tenantId = req.tenantId || req.user?.tenantId || req.headers['x-tenant-id'] || 'mak-tours';
      const tenantQuery = req.tenantQuery || buildTenantQuery(tenantId);
      const specificFilter = {
        $or: [{ id }, { vendorId: id }, { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }]
      };
      const findQuery = (!req.isSuperAdmin || req.tenantId)
        ? mergeTenantFilter(tenantQuery, specificFilter)
        : specificFilter;

      const vendor = await Vendor.findOne(findQuery);

      if (!vendor) {
        return res.status(404).json({ status: 'error', message: 'Vendor not found' });
      }

      const plate = vehicleRegNo || vehicleId;

      if (plate) {
        // Enforce vehicle belongs to same tenant
        const targetVehicle = await Vehicle.findOne(
          mergeTenantFilter(buildTenantQuery(vendor.tenantId || tenantId), {
            $or: [
              { regNo: plate },
              { id: plate },
              { numberPlate: plate },
              { _id: plate.match(/^[0-9a-fA-F]{24}$/) ? plate : null }
            ]
          })
        );

        if (!targetVehicle) {
          return res.status(400).json({
            status: 'error',
            code: 'CROSS_TENANT_RELATIONSHIP_FORBIDDEN',
            message: 'Vehicle does not belong to this company or was not found in company fleet'
          });
        }

        const canonicalReg = targetVehicle.regNo || targetVehicle.id;
        if (!vendor.vehiclesAssigned.includes(canonicalReg)) {
          vendor.vehiclesAssigned.push(canonicalReg);
          vendor.fleetCount = vendor.vehiclesAssigned.length;
          vendor.totalVehiclesAttached = vendor.vehiclesAssigned.length;
          await vendor.save();
        }

        // Link vehicle to vendor
        targetVehicle.vendorId = vendor.vendorId || vendor.id;
        targetVehicle.vendorName = vendor.companyName || vendor.name;
        targetVehicle.ownership = 'Attached';
        await targetVehicle.save();
      }

      return res.status(200).json({ status: 'success', data: vendor });
    } catch (err) {
      next(err);
    }
  }
};

export default vendorController;
