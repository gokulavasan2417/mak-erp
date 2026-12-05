// MAK Tours & Travels ERP - Dedicated Vendor / Partner Model
// Collection: vendors (Separate collection for Vendors)
import mongoose from 'mongoose';

const vendorSchema = new mongoose.Schema(
  {
    tenantId: { type: String, default: 'mak-tours', index: true, lowercase: true, trim: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    vendorId: { type: String, sparse: true, index: true },
    id: { type: String, index: true },
    companyName: { type: String, required: true },
    businessName: { type: String },
    name: { type: String },
    ownerName: { type: String, default: '' },
    contactPerson: { type: String, default: '' },
    phone: { type: String, required: true },
    mobile: { type: String },
    alternateMobile: { type: String, default: '' },
    email: { type: String, default: '' },
    password: { type: String, default: 'Vendor@123' },
    role: { type: String, default: 'vendor' },
    businessType: { type: String, default: 'TRAVELS_OPERATOR' },
    district: { type: String, default: '' },
    profilePhoto: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    gstin: { type: String, default: '' },
    panNumber: { type: String, default: '' },
    address: { type: String, default: '' },
    city: { type: String, default: 'Chennai' },
    state: { type: String, default: 'Tamil Nadu' },
    pincode: { type: String, default: '' },
    contractPayoutPercent: { type: Number, default: 85 },
    commissionRate: { type: Number, default: 15 },
    fleetCount: { type: Number, default: 0 },
    totalVehiclesAttached: { type: Number, default: 0 },
    vehiclesAssigned: { type: [String], default: [] },
    driversCount: { type: Number, default: 0 },
    rating: { type: Number, default: 5.0 },
    bankDetails: {
      accountHolderName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      ifscCode: { type: String, default: '' },
      bankName: { type: String, default: '' },
      branch: { type: String, default: '' },
      upiId: { type: String, default: '' }
    },
    documents: {
      gstCertUrl: { type: String, default: '' },
      panCardUrl: { type: String, default: '' },
      contractAgreementUrl: { type: String, default: '' }
    },
    avatar: { type: String, default: '' },
    source: { type: String, default: 'ERP', enum: ['ERP', 'MAK_TAXI_APP', 'MANUAL', 'EXTERNAL'] },
    externalVendorId: { type: String, sparse: true, index: true },
    appRegistrationStatus: { type: String, default: 'Approved', enum: ['Approved', 'Pending', 'Rejected', 'APPROVED', 'PENDING', 'REJECTED'] },
    syncedFromAppAt: { type: Date, default: null },
    lastSyncedAt: { type: Date, default: null },
    status: {
      type: String,
      default: 'Active',
      enum: [
        'Active',
        'Pending Verification',
        'Pending Approval',
        'Suspended',
        'Inactive',
        'Approved',
        'Rejected',
        'PENDING',
        'UNDER_REVIEW',
        'APPROVED',
        'REJECTED',
        'SUSPENDED'
      ]
    },
    rejectionReason: { type: String, default: '' },
    approvalRemarks: { type: String, default: '' },
    approvedAt: { type: Date, default: null },
    approvedBy: { type: String, default: '' },
    resubmittedAt: { type: Date, default: null },
    pushToken: { type: String, default: '' },
    fcmToken: { type: String, default: '' },
    devicePlatform: { type: String, default: 'ANDROID' },
    vehicleCategories: { type: [String], default: [] },
    erpSyncStatus: { type: String, default: 'SYNCED' },
    financials: { type: mongoose.Schema.Types.Mixed, default: undefined }
  },
  {
    timestamps: true,
    collection: 'vendors' // Dedicated Vendors collection
  }
);

vendorSchema.pre('save', function (next) {
  if (!this.businessName && this.companyName) {
    this.businessName = this.companyName;
  }
  if (!this.companyName && this.businessName) {
    this.companyName = this.businessName;
  }
  if (!this.name && (this.companyName || this.businessName)) {
    this.name = this.companyName || this.businessName;
  }
  if (!this.contactPerson && this.ownerName) {
    this.contactPerson = this.ownerName;
  }
  if (!this.ownerName && this.contactPerson) {
    this.ownerName = this.contactPerson;
  }
  if (!this.id && this.vendorId) {
    this.id = this.vendorId;
  }
  if (!this.mobile && this.phone) {
    this.mobile = this.phone;
  }
  if (!this.phone && this.mobile) {
    this.phone = this.mobile;
  }
  if (typeof next === 'function') next();
});

vendorSchema.index({ tenantId: 1, vendorId: 1 }, { unique: true, sparse: true });
vendorSchema.index({ tenantId: 1, phone: 1 });

export const Vendor = mongoose.models.Vendor || mongoose.model('Vendor', vendorSchema);
export default Vendor;
