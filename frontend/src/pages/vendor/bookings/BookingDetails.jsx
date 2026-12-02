// MAK Tours & Travels ERP - Vendor Booking Manifest Details Page
import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Calendar,
  ArrowLeft,
  MapPin,
  Phone,
  Car,
  UserCheck,
  CheckCircle2,
  Clock,
  IndianRupee,
  FileText
} from 'lucide-react';
import { Card, CardHeader, CardBody } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { useVendorData } from '../../../context/VendorDataContext';
import { VendorNavTabs, VENDOR_BOOKING_TABS } from '../../../components/vendor/VendorNavTabs';
import { formatDateDMY } from '../../../utils/dateUtils';

export function BookingDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { bookings, drivers, allocateBookingDriver } = useVendorData();

  const booking = bookings.find((b) => b.id === id || b.bookingNumber === id || b._id === id) || bookings[0];
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [assigningDriver, setAssigningDriver] = useState(false);

  const getDriverKey = (d) => String(d?.id || d?._id || d?.driverId || '');
  const bStatLower = String(booking?.bookingStatus || '').toLowerCase();
  const tStatLower = String(booking?.tripStatus || '').toLowerCase();
  const isClosedTrip = ['completed', 'cancelled', 'rejected'].includes(bStatLower) || ['completed', 'cancelled'].includes(tStatLower);
  const availableDrivers = (drivers || []).filter((d) => d.status !== 'On Leave' && d.status !== 'Inactive');
  const selectableDrivers = availableDrivers.length > 0 ? availableDrivers : (drivers || []);
  const activeDriverId = selectedDriverId || booking?.driverId || getDriverKey(selectableDrivers[0]);

  const handleAssignDriver = async () => {
    if (!booking || !activeDriverId) return;
    setAssigningDriver(true);
    try {
      await allocateBookingDriver(booking.id, activeDriverId, booking.vehicleId);
    } finally {
      setAssigningDriver(false);
    }
  };

  if (!booking) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center' }}>
        <h2>Booking record not found</h2>
        <Button onClick={() => navigate('/vendor/bookings')}>Back to Bookings</Button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '1000px', margin: '0 auto' }}>
      <VendorNavTabs tabs={VENDOR_BOOKING_TABS} />
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <button
            onClick={() => navigate('/vendor/bookings')}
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
            <ArrowLeft size={16} /> Back to Bookings
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              Booking Manifest #{booking.bookingNumber || booking.id}
            </h1>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, backgroundColor: '#EEF0FD', color: '#2C3480', padding: '0.2rem 0.6rem', borderRadius: '6px' }}>
              {booking.bookingCategory}
            </span>
            <StatusBadge status={booking.displayStatus || booking.bookingStatus} />
          </div>
        </div>

        <Button
          variant="outline"
          onClick={() => navigate('/vendor/bookings')}
        >
          View All Bookings →
        </Button>
      </div>

      {/* Main Details Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
        {/* Left Card: Customer & Route */}
        <Card>
          <CardHeader title="Customer & Journey Coordinates" subtitle="Passenger contact and itinerary schedule" />
          <CardBody style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>CUSTOMER NAME</span>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>{booking.customerName}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#2C3480', fontSize: '0.85rem', marginTop: '0.2rem' }}>
                <Phone size={14} /> {booking.customerPhone}
              </div>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Calendar size={14} color="#2C3480" />
                <span>Start Date: <strong>{formatDateDMY(booking.travelDate)}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Clock size={14} color="#2C3480" />
                <span>Depart Time: <strong>{booking.journeyTime || 'Not specified'}</strong></span>
              </div>
              {booking.travelEndDate && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Calendar size={14} color="#2C3480" />
                  <span>Return Date: <strong>{formatDateDMY(booking.travelEndDate)}</strong></span>
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span>Passenger Count: <strong>{booking.passengerCount} Pax</strong></span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10B981', marginTop: '6px' }} />
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>PICKUP LOCATION</span>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{booking.pickupLocation}</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#EF4444', marginTop: '6px' }} />
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>DESTINATION</span>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{booking.dropLocation}</div>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Right Card: Financial Settlement */}
        <Card>
          <CardHeader title="Commercial Fare & Payment Settlement" subtitle={`B2B breakdown according to ${booking.commissionPercent ?? 15}% platform term`} />
          <CardBody style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {booking.isCancelled ? (() => {
              const paidAmt = Number(booking.onlinePaidAmount ?? booking.paidAmount ?? 0);
              const isRefunded = String(booking.refundStatus || '').toLowerCase() === 'refunded';
              return (
                <div style={{ backgroundColor: paidAmt > 0 && !isRefunded ? '#FEF2F2' : '#F8FAFC', padding: '1rem', borderRadius: '12px', border: '1px solid ' + (paidAmt > 0 && !isRefunded ? '#FECACA' : '#E2E8F0') }}>
                  <span style={{ fontSize: '0.75rem', color: paidAmt > 0 && !isRefunded ? '#991B1B' : '#475569', fontWeight: 700, textTransform: 'uppercase' }}>
                    Trip Cancelled &bull; Refund Status
                  </span>
                  <div style={{ fontSize: '1.65rem', fontWeight: 800, color: paidAmt > 0 && !isRefunded ? '#DC2626' : '#0f172a', marginTop: '0.2rem' }}>
                    ₹{paidAmt.toLocaleString('en-IN')}
                  </div>
                  <span style={{ fontSize: '0.78rem', color: paidAmt > 0 ? (isRefunded ? '#16a34a' : '#b91c1c') : '#64748b', fontWeight: 600 }}>
                    {paidAmt > 0
                      ? (isRefunded ? 'Amount refunded to customer ✓' : 'Amount received — refund to be processed to customer')
                      : 'No payment received (₹0 — no refund required)'}
                  </span>
                </div>
              );
            })() : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.65rem' }}>
                  <div style={{ backgroundColor: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', padding: '0.75rem' }}>
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#991B1B', textTransform: 'uppercase', display: 'block' }}>
                      Pay to Admin
                    </span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#DC2626', marginTop: '0.15rem' }}>
                      ₹{(booking.vendorOwesAdmin || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div style={{ backgroundColor: '#EEF0FD', border: '1px solid #C7CEFA', borderRadius: '10px', padding: '0.75rem' }}>
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#2C3480', textTransform: 'uppercase', display: 'block' }}>
                      Receive from Admin
                    </span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#2C3480', marginTop: '0.15rem' }}>
                      ₹{(booking.adminOwesVendor || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div style={{ backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '10px', padding: '0.75rem' }}>
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#92400E', textTransform: 'uppercase', display: 'block' }}>
                      Receive from Customer
                    </span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#B45309', marginTop: '0.15rem' }}>
                      ₹{(booking.cashToCollectByVendor ?? booking.remainingAmount ?? 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                {/* Breakdown Table */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ color: '#64748b' }}>Client Total Booking Fare:</span>
                    <span style={{ fontWeight: 700 }}>₹{(booking.bookingAmount || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ color: '#64748b' }}>Paid Online by Customer (to Admin):</span>
                    <span style={{ fontWeight: 700, color: '#16a34a' }}>₹{(booking.onlinePaidAmount ?? booking.paidAmount ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ color: '#64748b' }}>Cash to Receive from Customer:</span>
                    <span style={{ fontWeight: 700, color: '#d97706' }}>₹{(booking.cashToCollectByVendor ?? booking.remainingAmount ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ color: '#64748b' }}>Admin Platform Commission ({booking.commissionPercent ?? 15}%):</span>
                    <span style={{ fontWeight: 700, color: '#dc2626' }}>- ₹{(booking.adminCommission || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>Your Eligible Share ({booking.vendorPayoutPercent ?? 85}%):</span>
                    <span style={{ fontWeight: 800, color: '#0f172a' }}>
                      ₹{(booking.vendorPayable || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0' }}>
                    <span style={{ color: '#64748b' }}>Settlement Status:</span>
                    <strong style={{ color: booking.paymentStatus === 'Settled' ? '#16a34a' : '#d97706' }}>
                      {booking.paymentStatus === 'Settled' ? 'Settled ✓' : 'Pending Settlement'}
                    </strong>
                  </div>
                </div>
              </>
            )}

            {/* Assigned vehicle & driver box */}
            <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0', marginTop: 'auto' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>DISPATCH FLEET ALLOCATION</div>
              <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.2rem' }}>{booking.vehicleName}</div>
              <div style={{ fontSize: '0.8rem', color: '#2C3480', fontWeight: 600, marginTop: '0.2rem' }}>
                Driver: {booking.driverName || 'Pending Selection'}
              </div>
              {booking.driverAssignmentStatus === 'Pending Admin Confirmation' && (
                <div style={{ fontSize: '0.72rem', color: '#d97706', fontWeight: 600, marginTop: '0.25rem' }}>
                  ⏳ Driver confirmed by you — awaiting Admin final confirmation.
                </div>
              )}

              {!isClosedTrip && (
                <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>
                    {booking.driverId ? 'Reassign Driver' : 'Assign Driver to This Trip'}
                  </label>
                  {selectableDrivers.length === 0 ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.78rem', color: '#dc2626' }}>No available drivers found.</span>
                      <Button variant="outline" size="sm" onClick={() => navigate('/vendor/drivers/new')}>
                        + Add Driver
                      </Button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      <select
                        value={activeDriverId}
                        onChange={(e) => setSelectedDriverId(e.target.value)}
                        style={{
                          flex: '1 1 200px',
                          padding: '0.45rem 0.65rem',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#ffffff',
                          fontSize: '0.82rem',
                          color: '#0f172a',
                        }}
                      >
                        {selectableDrivers.map((d) => (
                          <option key={getDriverKey(d)} value={getDriverKey(d)}>
                            {d.name || d.fullName} ({d.phone || 'No phone'}) — {d.status || 'Available'}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="primary"
                        size="sm"
                        style={{ backgroundColor: '#2C3480', fontWeight: 700 }}
                        disabled={assigningDriver || !activeDriverId}
                        onClick={handleAssignDriver}
                      >
                        {assigningDriver ? 'Assigning...' : booking.driverId ? 'Update Driver' : 'Assign Driver'}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

export default BookingDetails;
