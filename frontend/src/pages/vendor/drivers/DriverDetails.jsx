// MAK Tours & Travels ERP - Vendor Driver Details Page
import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  UserCheck,
  ArrowLeft,
  Edit,
  Phone,
  Mail,
  Car,
  Star,
  ShieldCheck,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  MapPin,
  Trash2
} from 'lucide-react';
import { Card, CardHeader, CardBody } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { Modal } from '../../../components/ui/Modal';
import { useVendorData } from '../../../context/VendorDataContext';

export function DriverDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { drivers, vehicles, deleteDriver } = useVendorData();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [dlImgFailed, setDlImgFailed] = useState(false);

  const driver = drivers.find((d) => d.id === id || d._id === id || d.driverBadgeId === id) || drivers[0];
  const assignedVehicle = vehicles.find((v) => v.id === driver?.assignedVehicleId);

  const handleConfirmDelete = async () => {
    if (!driver || isDeleting) return;
    setIsDeleting(true);
    try {
      const ok = await deleteDriver(driver.id || driver._id || driver.driverBadgeId);
      if (ok !== false) {
        setShowDeleteModal(false);
        navigate('/vendor/drivers');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  if (!driver) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center' }}>
        <h2>Driver not found</h2>
        <Button onClick={() => navigate('/vendor/drivers')}>Back to Roster</Button>
      </div>
    );
  }

  const isLicenseExpiringSoon = (expiryDateStr) => {
    if (!expiryDateStr) return false;
    const diff = (new Date(expiryDateStr) - new Date()) / (1000 * 60 * 60 * 24);
    return diff >= 0 && diff <= 30;
  };

  const isLicenseExpiring = isLicenseExpiringSoon(driver.licenseExpiry);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '1000px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <button
            onClick={() => navigate('/vendor/drivers')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: 'none',
              border: 'none',
              color: '#64748b',
              fontSize: '0.85rem',
              cursor: 'pointer',
              marginBottom: '0.4rem',
              padding: 0
            }}
          >
            <ArrowLeft size={16} /> Back to Drivers
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              {driver.name}
            </h1>
            <StatusBadge status={driver.status} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.625rem', alignItems: 'center' }}>
          <Button
            variant="primary"
            style={{ backgroundColor: '#2C3480' }}
            onClick={() => navigate(`/vendor/drivers/${driver.id}/edit`)}
          >
            <Edit size={15} style={{ marginRight: '0.35rem' }} /> Edit Profile
          </Button>
          <Button
            variant="outline"
            onClick={() => setShowDeleteModal(true)}
            style={{ color: '#dc2626', borderColor: '#fecaca', backgroundColor: '#fef2f2' }}
          >
            <Trash2 size={15} style={{ marginRight: '0.35rem' }} /> Remove Driver
          </Button>
        </div>
      </div>

      {/* Main Profile Card */}
      <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '1.5rem', backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem' }}>
        {/* Avatar & Rating Column */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', borderRight: '1px solid #f1f5f9', paddingRight: '1.5rem' }}>
          {(() => {
            const photoSrc = driver.photoUrl || driver.avatar || driver.photo || '';
            if (photoSrc && !avatarImgFailed) {
              return (
                <img
                  src={photoSrc}
                  alt={driver.name}
                  onError={() => setAvatarImgFailed(true)}
                  style={{
                    width: '90px',
                    height: '90px',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '2px solid #C7CEFA',
                    marginBottom: '0.75rem'
                  }}
                />
              );
            }
            return (
              <div
                style={{
                  width: '90px',
                  height: '90px',
                  borderRadius: '50%',
                  backgroundColor: '#EEF0FD',
                  color: '#2C3480',
                  fontWeight: 800,
                  fontSize: '2rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '0.75rem'
                }}
              >
                {(driver.name || 'D').split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
              </div>
            );
          })()}

          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.25rem' }}>
            {driver.name}
          </h3>
          <span style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.35rem' }}>
            Driver ID: {driver.id || driver._id}
          </span>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.2rem' }}>
            📞 {driver.phone || driver.mobile || 'No phone'}
          </span>
          {driver.email && (
            <span style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.6rem', wordBreak: 'break-all' }}>
              {driver.email}
            </span>
          )}

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', backgroundColor: '#fef9c3', color: '#a16207', padding: '0.3rem 0.65rem', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 800, marginBottom: '1rem' }}>
            <Star size={15} fill="#a16207" /> {driver.rating ?? 5.0} Star Customer Rating
          </div>

          <a
            href={`tel:${driver.phone || driver.mobile || ''}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem',
              width: '100%',
              padding: '0.55rem',
              backgroundColor: '#2C3480',
              color: '#ffffff',
              borderRadius: '8px',
              fontSize: '0.85rem',
              fontWeight: 700,
              textDecoration: 'none'
            }}
          >
            <Phone size={14} /> Call Driver
          </a>
        </div>

        {/* Details Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.875rem' }}>
            <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>DRIVING LICENSE</span>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', fontFamily: 'monospace', marginTop: '0.2rem' }}>
                {driver.licenseNumber}
              </div>
              <span style={{ fontSize: '0.75rem', color: '#475569' }}>{driver.licenseType || 'Commercial Transport (HMV/LMV)'}</span>
            </div>

            <div style={{ backgroundColor: isLicenseExpiring ? '#FEF2F2' : '#f8fafc', padding: '0.85rem', borderRadius: '10px', border: `1px solid ${isLicenseExpiring ? '#FECACA' : '#e2e8f0'}` }}>
              <span style={{ fontSize: '0.7rem', color: isLicenseExpiring ? '#DC2626' : '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                DL VALIDITY EXPIRY
              </span>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: isLicenseExpiring ? '#DC2626' : '#0f172a', marginTop: '0.2rem' }}>
                {driver.licenseExpiry || 'Not specified'}
              </div>
              <span style={{ fontSize: '0.75rem', color: isLicenseExpiring ? '#DC2626' : '#16a34a', fontWeight: 600 }}>
                {isLicenseExpiring ? '⚠️ Expiring within 30 days' : 'Active Commercial License'}
              </span>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>COMPLETED TRIPS</span>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {Number(driver.completedTrips ?? driver.totalCompletedTrips ?? driver.totalTripsCompleted ?? 0)} Trips
              </div>
              <span style={{ fontSize: '0.75rem', color: '#16a34a' }}>Zero accident history</span>
            </div>
          </div>

          {/* Assigned Vehicle */}
          <div style={{ padding: '1rem', borderRadius: '10px', backgroundColor: '#EEF0FD', border: '1px solid #C7CEFA', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <span style={{ fontSize: '0.7rem', color: '#2C3480', fontWeight: 700, textTransform: 'uppercase' }}>DEDICATED FLEET VEHICLE</span>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                {assignedVehicle ? `${assignedVehicle.brand} ${assignedVehicle.model} (${assignedVehicle.regNo})` : driver.assignedVehicleReg || 'Pool Driver'}
              </div>
              {assignedVehicle && (
                <span style={{ fontSize: '0.75rem', color: '#475569' }}>Category: {assignedVehicle.category} &bull; Capacity: {assignedVehicle.seatingCapacity} Seater</span>
              )}
            </div>

            {assignedVehicle && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/vendor/vehicles/${assignedVehicle.id}`)}
              >
                View Vehicle →
              </Button>
            )}
          </div>

          {/* Contact, Identity & Address details */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', fontSize: '0.85rem' }}>
            <div>
              <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem', fontWeight: 700 }}>ALTERNATE / EMERGENCY CONTACT</span>
              <span style={{ fontWeight: 600, color: '#1e293b' }}>
                {driver.emergencyContact || driver.altPhone || driver.alternateMobile || driver.phone || driver.mobile || 'Not provided'}
              </span>
            </div>
            <div>
              <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem', fontWeight: 700 }}>IDENTITY PROOF (AADHAAR / VOTER ID)</span>
              <span style={{ fontWeight: 600, color: '#1e293b', fontFamily: 'monospace' }}>
                {driver.idProofNumber || 'Not provided'}
              </span>
            </div>
            <div>
              <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem', fontWeight: 700 }}>RESIDENTIAL ADDRESS</span>
              <span style={{ fontWeight: 600, color: '#1e293b' }}>{driver.address || 'Not provided'}</span>
            </div>
          </div>

          {/* Driving License Photo Preview */}
          {(() => {
            const dlUrl = driver.licensePhotoUrl || driver.documents?.drivingLicenseUrl || '';
            return (
              <div style={{ padding: '1rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                    DRIVING LICENSE PHOTO
                  </span>
                  {dlUrl && (
                    <a
                      href={dlUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: '0.75rem', fontWeight: 700, color: '#2C3480', textDecoration: 'none' }}
                    >
                      Open Full Image ↗
                    </a>
                  )}
                </div>
                {dlUrl && !dlImgFailed ? (
                  <img
                    src={dlUrl}
                    alt="Driving License"
                    onError={() => setDlImgFailed(true)}
                    style={{
                      width: '100%',
                      maxWidth: '420px',
                      maxHeight: '220px',
                      objectFit: 'contain',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff'
                    }}
                  />
                ) : (
                  <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                    No driving license photo uploaded yet. Click <strong>Edit Profile</strong> to upload.
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Delete Driver Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => !isDeleting && setShowDeleteModal(false)}
        title="Remove Driver from Roster"
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', width: '100%' }}>
            <Button variant="outline" onClick={() => setShowDeleteModal(false)} disabled={isDeleting}>
              Cancel
            </Button>
            <Button
              variant="primary"
              style={{ backgroundColor: '#dc2626', borderColor: '#dc2626', color: '#ffffff' }}
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? 'Removing...' : 'Confirm Remove'}
            </Button>
          </div>
        }
      >
        <p style={{ fontSize: '0.875rem', color: '#475569', margin: 0 }}>
          Are you sure you want to remove <strong>{driver.name} ({driver.phone})</strong> from your driver roster and Vendor App?
        </p>
      </Modal>
    </div>
  );
}

export default DriverDetails;
