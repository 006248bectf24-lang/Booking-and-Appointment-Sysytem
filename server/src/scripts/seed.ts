import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { env } from '../config/env';
import { AvailabilityRule } from '../models/AvailabilityRule';
import { Booking } from '../models/Booking';
import { ProviderProfile } from '../models/ProviderProfile';
import { Service } from '../models/Service';
import { SlotLock } from '../models/SlotLock';
import { User } from '../models/User';

async function seed() {
  await connectDatabase(env.mongodbUri);
  console.log('[Seed] Connected to MongoDB');

  await Promise.all([
    SlotLock.deleteMany({}),
    Booking.deleteMany({}),
    Service.deleteMany({}),
    AvailabilityRule.deleteMany({}),
    ProviderProfile.deleteMany({}),
    User.deleteMany({}),
  ]);

  const [adminHash, providerHash, customerHash] = await Promise.all([
    bcrypt.hash(env.adminPassword, 10),
    bcrypt.hash('Provider123!', 10),
    bcrypt.hash('Customer123!', 10),
  ]);

  const admin = await User.create({
    name: 'Admin',
    email: env.adminEmail,
    passwordHash: adminHash,
    role: 'ADMIN',
    timezone: 'Asia/Karachi',
    avatarUrl: 'https://api.dicebear.com/9.x/initials/svg?seed=AD',
  });

  const customer = await User.create({
    name: 'Ayesha Khan',
    email: 'customer@appointflow.dev',
    passwordHash: customerHash,
    role: 'CUSTOMER',
    timezone: 'Asia/Karachi',
    avatarUrl: 'https://api.dicebear.com/9.x/initials/svg?seed=AK',
  });

  // Approved Provider 1: Clinic / Health (Asia/Karachi)
  const saraUser = await User.create({
    name: 'Dr. Sara Ahmed',
    email: 'dr.sara@appointflow.dev',
    passwordHash: providerHash,
    role: 'PROVIDER',
    timezone: 'Asia/Karachi',
    avatarUrl: 'https://api.dicebear.com/9.x/initials/svg?seed=SA',
  });

  const saraProfile = await ProviderProfile.create({
    userId: saraUser._id,
    displayName: 'Dr. Sara Ahmed — Skin & Wellness Clinic',
    category: 'Clinic',
    bio: 'Board-certified dermatologist offering clinical skin consultations, laser follow-ups, and personalized treatment plans.',
    location: 'Blue Area Clinic, Islamabad / Video Call',
    photoUrl: '/images/provider-clinic.jpg',
    timezone: 'Asia/Karachi',
    approvalStatus: 'APPROVED',
    minNoticeMinutes: 60,
    maxAdvanceDays: 45,
    cancelCutoffHours: 24,
    rescheduleCutoffHours: 24,
  });

  const [saraConsult, saraFollowUp] = await Service.create([
    {
      providerId: saraProfile._id,
      name: 'Initial Dermatology Consultation',
      description: 'Comprehensive 30-minute consultation with treatment roadmap.',
      durationMinutes: 30,
      bufferMinutes: 15,
      price: 45,
      isActive: true,
    },
    {
      providerId: saraProfile._id,
      name: 'Full Skin Assessment & Plan',
      description: 'Extended 45-minute clinical evaluation and diagnostic review.',
      durationMinutes: 45,
      bufferMinutes: 15,
      price: 75,
      isActive: true,
    },
  ]);

  const holidayDate = DateTime.now().setZone('Asia/Karachi').plus({ days: 10 }).toISODate()!;
  await AvailabilityRule.create({
    providerId: saraProfile._id,
    weeklySchedule: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
      dayOfWeek,
      isAvailable: true,
      ranges: [
        { startTime: '09:00', endTime: '13:00' },
        { startTime: '14:00', endTime: '18:00' },
      ],
      breaks: [{ startTime: '11:00', endTime: '11:30', label: 'Tea Break' }],
    })),
    exceptions: [
      {
        date: holidayDate,
        type: 'DAY_OFF',
        ranges: [],
        breaks: [],
        reason: 'Medical Conference Day Off',
      },
    ],
  });

  // Approved Provider 2: Tutor / Consulting (America/New_York - demonstrates multi-timezone + DST)
  const alexUser = await User.create({
    name: 'Alex Rivera',
    email: 'alex.mentor@appointflow.dev',
    passwordHash: providerHash,
    role: 'PROVIDER',
    timezone: 'America/New_York',
    avatarUrl: 'https://api.dicebear.com/9.x/initials/svg?seed=AR',
  });

  const alexProfile = await ProviderProfile.create({
    userId: alexUser._id,
    displayName: 'Alex Rivera — System Design & Career Tutor',
    category: 'Tutor',
    bio: 'Senior Full Stack Architect helping engineers master distributed systems, interview prep, and architecture reviews.',
    location: 'Google Meet (Global Remote)',
    photoUrl: '/images/provider-tutor.jpg',
    timezone: 'America/New_York',
    approvalStatus: 'APPROVED',
    minNoticeMinutes: 120,
    maxAdvanceDays: 60,
    cancelCutoffHours: 12,
    rescheduleCutoffHours: 12,
  });

  const [alexMock] = await Service.create([
    {
      providerId: alexProfile._id,
      name: '1-on-1 System Design Coaching',
      description: 'Deep-dive architecture mock session with written feedback.',
      durationMinutes: 60,
      bufferMinutes: 15,
      price: 90,
      isActive: true,
    },
    {
      providerId: alexProfile._id,
      name: 'Resume & Portfolio Review',
      description: 'Focused 30-minute portfolio and GitHub review.',
      durationMinutes: 30,
      bufferMinutes: 10,
      price: 40,
      isActive: true,
    },
  ]);

  await AvailabilityRule.create({
    providerId: alexProfile._id,
    weeklySchedule: [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      isAvailable: true,
      ranges: [
        { startTime: '09:00', endTime: '12:00' },
        { startTime: '13:30', endTime: '17:30' },
      ],
      breaks: [],
    })),
    exceptions: [],
  });

  // Approved Provider 3: Luxury Salon (Asia/Karachi)
  const mayaUser = await User.create({
    name: 'Maya Wellness Studio',
    email: 'maya.salon@appointflow.dev',
    passwordHash: providerHash,
    role: 'PROVIDER',
    timezone: 'Asia/Karachi',
  });

  const mayaProfile = await ProviderProfile.create({
    userId: mayaUser._id,
    displayName: 'Maya Wellness & Hair Atelier',
    category: 'Salon',
    bio: 'Boutique hair styling, organic scalp therapy, and restorative spa sessions in a serene studio setting.',
    location: 'F-6 Markaz, Islamabad',
    photoUrl: '/images/provider-salon.jpg',
    timezone: 'Asia/Karachi',
    approvalStatus: 'APPROVED',
    minNoticeMinutes: 60,
    maxAdvanceDays: 30,
    cancelCutoffHours: 12,
    rescheduleCutoffHours: 12,
  });

  await Service.create([
    {
      providerId: mayaProfile._id,
      name: 'Signature Hair & Scalp Ritual',
      description: '60-minute luxury styling and nourishing botanical treatment.',
      durationMinutes: 60,
      bufferMinutes: 15,
      price: 65,
      isActive: true,
    },
  ]);

  await AvailabilityRule.create({
    providerId: mayaProfile._id,
    weeklySchedule: [2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      isAvailable: true,
      ranges: [{ startTime: '10:00', endTime: '19:00' }],
      breaks: [{ startTime: '14:00', endTime: '15:00', label: 'Midday Break' }],
    })),
    exceptions: [],
  });

  // Pending Provider 4 (for Admin approval workflow)
  const pendingUser = await User.create({
    name: 'Lina Style Studio',
    email: 'pending.salon@appointflow.dev',
    passwordHash: providerHash,
    role: 'PROVIDER',
    timezone: 'Asia/Karachi',
  });

  await ProviderProfile.create({
    userId: pendingUser._id,
    displayName: 'Lina Style & Hair Studio',
    category: 'Salon',
    bio: 'Modern hair styling and grooming studio awaiting admin directory approval.',
    location: 'F-7 Markaz, Islamabad',
    photoUrl: '/images/provider-salon.jpg',
    timezone: 'Asia/Karachi',
    approvalStatus: 'PENDING',
  });

  // Sample Bookings
  // 1) Confirmed upcoming booking in 2 days at 10:00 Asia/Karachi
  let upcomingDay = DateTime.now().setZone('Asia/Karachi').plus({ days: 2 }).set({
    hour: 10,
    minute: 0,
    second: 0,
    millisecond: 0,
  });
  if (upcomingDay.weekday > 5) {
    upcomingDay = upcomingDay.plus({ days: 8 - upcomingDay.weekday });
  }
  const upcomingStart = upcomingDay.toUTC().toJSDate();
  const upcomingEnd = upcomingDay.plus({ minutes: 30 }).toUTC().toJSDate();
  const upcomingBufferEnd = upcomingDay.plus({ minutes: 45 }).toUTC().toJSDate();

  const b1 = await Booking.create({
    providerId: saraProfile._id,
    customerId: customer._id,
    serviceId: saraConsult._id,
    startTimeUtc: upcomingStart,
    endTimeUtc: upcomingEnd,
    bufferEndTimeUtc: upcomingBufferEnd,
    status: 'CONFIRMED',
    holdExpiresAt: null,
    customerTimezone: 'Asia/Karachi',
    notes: 'First visit for routine skin checkup.',
    serviceNameSnapshot: saraConsult.name,
    durationSnapshot: saraConsult.durationMinutes,
    bufferSnapshot: saraConsult.bufferMinutes,
    priceSnapshot: saraConsult.price,
    statusHistory: [
      {
        from: null,
        to: 'PENDING',
        actorId: customer._id,
        actorRole: 'CUSTOMER',
        reason: 'Temporary slot hold created',
        timestamp: new Date(),
      },
      {
        from: 'PENDING',
        to: 'CONFIRMED',
        actorId: customer._id,
        actorRole: 'CUSTOMER',
        reason: 'Booking confirmed',
        timestamp: new Date(),
      },
    ],
  });

  await SlotLock.create({
    providerId: saraProfile._id,
    bookingId: b1._id,
    startTimeUtc: upcomingStart,
    bufferEndTimeUtc: upcomingBufferEnd,
    expiresAt: null,
  });

  // 2) Past completed booking
  const pastStart = DateTime.now().setZone('Asia/Karachi').minus({ days: 4 }).set({
    hour: 15,
    minute: 0,
    second: 0,
    millisecond: 0,
  });
  await Booking.create({
    providerId: saraProfile._id,
    customerId: customer._id,
    serviceId: saraFollowUp._id,
    startTimeUtc: pastStart.toUTC().toJSDate(),
    endTimeUtc: pastStart.plus({ minutes: 45 }).toUTC().toJSDate(),
    bufferEndTimeUtc: pastStart.plus({ minutes: 60 }).toUTC().toJSDate(),
    status: 'COMPLETED',
    holdExpiresAt: null,
    customerTimezone: 'Asia/Karachi',
    notes: 'Completed consultation.',
    serviceNameSnapshot: saraFollowUp.name,
    durationSnapshot: saraFollowUp.durationMinutes,
    bufferSnapshot: saraFollowUp.bufferMinutes,
    priceSnapshot: saraFollowUp.price,
    statusHistory: [
      {
        from: 'CONFIRMED',
        to: 'COMPLETED',
        actorId: saraUser._id,
        actorRole: 'PROVIDER',
        reason: 'Session completed',
        timestamp: pastStart.plus({ hours: 1 }).toUTC().toJSDate(),
      },
    ],
  });

  // 3) Cancelled booking with Alex
  const cancelledStart = DateTime.now().setZone('America/New_York').plus({ days: 5 }).set({
    hour: 10,
    minute: 0,
    second: 0,
    millisecond: 0,
  });
  await Booking.create({
    providerId: alexProfile._id,
    customerId: customer._id,
    serviceId: alexMock._id,
    startTimeUtc: cancelledStart.toUTC().toJSDate(),
    endTimeUtc: cancelledStart.plus({ minutes: 60 }).toUTC().toJSDate(),
    bufferEndTimeUtc: cancelledStart.plus({ minutes: 75 }).toUTC().toJSDate(),
    status: 'CANCELLED',
    holdExpiresAt: null,
    customerTimezone: 'Asia/Karachi',
    notes: 'Need to move to next week.',
    serviceNameSnapshot: alexMock.name,
    durationSnapshot: alexMock.durationMinutes,
    bufferSnapshot: alexMock.bufferMinutes,
    priceSnapshot: alexMock.price,
    statusHistory: [
      {
        from: 'CONFIRMED',
        to: 'CANCELLED',
        actorId: customer._id,
        actorRole: 'CUSTOMER',
        reason: 'Schedule conflict',
        timestamp: new Date(),
      },
    ],
  });

  console.log('[Seed] Seeded demo data successfully!');
  console.log(`  Admin:    ${admin.email} (password from ADMIN_PASSWORD)`);
  console.log(`  Provider: ${saraUser.email} / Provider123!`);
  console.log(`  Provider: ${alexUser.email} / Provider123!`);
  console.log(`  Pending:  ${pendingUser.email} / Provider123!`);
  console.log(`  Customer: ${customer.email} / Customer123!`);

  await disconnectDatabase();
}

seed().catch(async (err) => {
  console.error('[Seed] Error:', err);
  await disconnectDatabase();
  process.exit(1);
});