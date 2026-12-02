import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

import app from '../app.js';
import { User } from '../models/User.js';
import { Vendor } from '../models/Vendor.js';
import { Vehicle } from '../models/Vehicle.js';
import { Booking } from '../models/Booking.js';
import { Company } from '../models/Company.js';
import { signToken } from '../utils/jwtUtils.js';
import { datesOverlap, getVehicleAvailabilityForDates } from '../utils/vehicleAvailability.js';

let mongod;
let server;
let baseUrl;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  for (const key in mongoose.connection.collections) {
    await mongoose.connection.collections[key].deleteMany({});
  }
});

async function seedActors() {
  await Company.create({
    tenantId: 'mak-tours',
    name: 'MAK Tours',
    slug: 'mak-tours',
    email: 'admin@maktours.com',
    status: 'Active',
  });
  const admin = await User.create({
    tenantId: 'mak-tours',
    name: 'Admin User',
    fullName: 'Admin User',
    email: 'admin@maktours.com',
    password: 'Password@123',
    role: 'company_admin',
    portal: 'admin',
    status: 'Active',
  });
  const vendor = await Vendor.create({
    tenantId: 'mak-tours',
    vendorId: 'VND-003',
    name: 'Aravind Cars',
    companyName: 'Aravind Cars',
    email: 'vendor@aravind.in',
    phone: '9840000003',
    password: 'Password@123',
    status: 'Active',
  });
  const veh = await Vehicle.create({
    tenantId: 'mak-tours',
    id: 'VEH-1707',
    brand: 'Toyota',
    model: 'Innova',
    name: 'Toyota Innova',
    regNo: 'TN 59 1707',
    numberPlate: 'TN 59 1707',
    vendorId: 'VND-003',
    vendorName: 'Aravind Cars',
    ownership: 'Vendor Attached',
    status: 'Available',
    approvalStatus: 'Approved',
  });
  const otherVeh = await Vehicle.create({
    tenantId: 'mak-tours',
    id: 'VEH-1803',
    brand: 'Maruti',
    model: 'Dzire',
    name: 'Maruti Dzire',
    regNo: 'TN 59 GH 1803',
    numberPlate: 'TN 59 GH 1803',
    vendorId: 'VND-003',
    vendorName: 'Aravind Cars',
    ownership: 'Vendor Attached',
    status: 'Available',
    approvalStatus: 'Approved',
  });

  const adminToken = signToken({
    id: admin._id.toString(),
    userId: admin._id.toString(),
    email: admin.email,
    role: 'company_admin',
    tenantId: 'mak-tours',
  });
  const vendorToken = signToken({
    id: vendor._id.toString(),
    userId: vendor._id.toString(),
    vendorId: 'VND-003',
    email: vendor.email,
    role: 'vendor',
    tenantId: 'mak-tours',
  });

  return { adminToken, vendorToken, veh, otherVeh };
}

describe('Vehicle Date-Based Availability & Admin/Vendor Permissions', () => {
  test('Scenarios A–D: Overlap math for 10-15 Dec booking', () => {
    assert.equal(datesOverlap('2026-12-12', '2026-12-16', '2026-12-10', '2026-12-15'), true, 'Scenario A: overlapping end');
    assert.equal(datesOverlap('2026-12-16', '2026-12-20', '2026-12-10', '2026-12-15'), false, 'Scenario B: next trip after return');
    assert.equal(datesOverlap('2026-12-10', '2026-12-12', '2026-12-10', '2026-12-15'), true, 'Scenario C: same departure');
    assert.equal(datesOverlap('2026-12-12', '2026-12-14', '2026-12-10', '2026-12-20'), true, 'Scenario D: inside existing trip');
  });

  test('Scenarios A–G + Admin assign + Vendor 403 vehicle lock + Vendor driver assign', async () => {
    const { adminToken, vendorToken, veh, otherVeh } = await seedActors();

    // Create Booking A (10-15 Dec) with TN 59 1707
    await Booking.create({
      tenantId: 'mak-tours',
      id: 'BK-A',
      refId: 'MAK-A',
      bookingNumber: 'MAK-A',
      bookingType: 'Round Trip',
      fullName: 'Customer A',
      mobileNumber: '9876543210',
      travelDate: '2026-12-10',
      pickupDate: '2026-12-10',
      returnDate: '2026-12-15',
      vehicleId: 'TN 59 1707',
      vehicleName: 'Toyota Innova (TN 59 1707)',
      assignedVendorId: 'VND-003',
      bookingStatus: 'Confirmed',
      status: 'Confirmed',
      tripStatus: 'Upcoming',
    });

    // Scenario A (12-16 Dec): TN 59 1707 unavailable, TN 59 GH 1803 available
    const availA = await getVehicleAvailabilityForDates({
      tenantId: 'mak-tours',
      startDate: '2026-12-12',
      endDate: '2026-12-16',
    });
    assert.equal(availA.find((v) => v.regNo === 'TN 59 1707').dateAvailable, false);
    assert.equal(availA.find((v) => v.regNo === 'TN 59 GH 1803').dateAvailable, true);

    // Scenario B (16-20 Dec): TN 59 1707 available again
    const availB = await getVehicleAvailabilityForDates({
      tenantId: 'mak-tours',
      startDate: '2026-12-16',
      endDate: '2026-12-20',
    });
    assert.equal(availB.find((v) => v.regNo === 'TN 59 1707').dateAvailable, true);

    // Create Booking B (12-16 Dec) unassigned
    await Booking.create({
      tenantId: 'mak-tours',
      id: 'BK-B',
      refId: 'MAK-B',
      bookingNumber: 'MAK-B',
      bookingType: 'Round Trip',
      fullName: 'Customer B',
      mobileNumber: '9876543211',
      travelDate: '2026-12-12',
      pickupDate: '2026-12-12',
      returnDate: '2026-12-16',
      bookingStatus: 'Pending',
      status: 'Pending',
    });

    // Admin tries to assign overlapping TN 59 1707 to BK-B -> 409 Conflict
    const overlapRes = await fetch(`${baseUrl}/api/bookings/BK-B/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ vehicleId: veh.id }),
    });
    assert.equal(overlapRes.status, 409);

    // Vendor tries to assign/change vehicle on BK-A -> 403 Forbidden
    const vendorChangeRes = await fetch(`${baseUrl}/api/bookings/BK-A/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${vendorToken}` },
      body: JSON.stringify({ vehicleId: otherVeh.id, driverId: 'DRV-V1', driverName: 'Aravind' }),
    });
    assert.equal(vendorChangeRes.status, 403);

    // Vendor assigns driver on BK-A keeping Admin-assigned TN 59 1707 -> 200 OK
    const vendorDriverRes = await fetch(`${baseUrl}/api/bookings/BK-A/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${vendorToken}` },
      body: JSON.stringify({ vehicleId: veh.regNo, driverId: 'DRV-V1', driverName: 'Aravind', driverPhone: '9344644807' }),
    });
    assert.equal(vendorDriverRes.status, 200);

    // Scenario E: Cancel BK-A -> TN 59 1707 becomes available for 12-16 Dec
    const cancelRes = await fetch(`${baseUrl}/api/bookings/BK-A/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: 'Customer cancelled' }),
    });
    assert.equal(cancelRes.status, 200);

    const availAfterCancel = await getVehicleAvailabilityForDates({
      tenantId: 'mak-tours',
      startDate: '2026-12-12',
      endDate: '2026-12-16',
    });
    assert.equal(availAfterCancel.find((v) => v.regNo === 'TN 59 1707').dateAvailable, true);

    // Admin assigns TN 59 1707 to BK-B -> 200 OK, then completes BK-B -> available again (Scenario F)
    const assignOkRes = await fetch(`${baseUrl}/api/bookings/BK-B/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ vehicleId: veh.id }),
    });
    assert.equal(assignOkRes.status, 200);

    const completeRes = await fetch(`${baseUrl}/api/bookings/BK-B/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Completed' }),
    });
    assert.equal(completeRes.status, 200);

    const availAfterComplete = await getVehicleAvailabilityForDates({
      tenantId: 'mak-tours',
      startDate: '2026-12-12',
      endDate: '2026-12-16',
    });
    assert.equal(availAfterComplete.find((v) => v.regNo === 'TN 59 1707').dateAvailable, true);
  });
});
