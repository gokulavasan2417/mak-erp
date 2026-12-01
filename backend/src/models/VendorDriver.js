// MAK Tours & Travels ERP - Shared VendorDriver Model (matches MAK VENDOR App collection: vendordrivers)
import mongoose from 'mongoose';

const VendorDriverSchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: true,
      index: true
    },
    name: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true, index: true },
    alternateMobile: { type: String, default: '' },
    licenseNumber: { type: String, required: true, uppercase: true, trim: true },
    licenseExpiry: { type: Date },
    licensePhotoUrl: { type: String, default: '' },
    photoUrl: { type: String, default: '' },
    rating: { type: Number, default: 5.0 },
    isAvailable: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    approvalStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      default: 'APPROVED',
      index: true
    },
    rejectionReason: { type: String },
    idProofNumber: { type: String, trim: true, default: '' },
    idProofUrl: { type: String, default: '' },
    currentVehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'VendorVehicle' },
    currentTripId: { type: String },
    totalCompletedTrips: { type: Number, default: 0 }
  },
  {
    timestamps: true,
    collection: 'vendordrivers'
  }
);

VendorDriverSchema.index({ vendorId: 1, mobile: 1 }, { unique: true });

export const VendorDriver = mongoose.models.VendorDriver || mongoose.model('VendorDriver', VendorDriverSchema);
export default VendorDriver;
