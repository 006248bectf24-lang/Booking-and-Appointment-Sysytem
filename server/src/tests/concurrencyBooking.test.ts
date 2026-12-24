import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { processDueReminders } from '../jobs/scheduler';
import { AvailabilityRule } from '../models/AvailabilityRule';
import { Booking } from '../models/Booking';
import { EmailLog } from '../models/EmailLog';
import { ProviderProfile } from '../models/ProviderProfile';
import { Service } from '../models/Service';
import { SlotLock } from '../models/SlotLock';
import { User } from '../models/User';
import { releaseExpiredHolds } from '../services/bookingService';

describe('Concurrency Booking, Holds, Atomic Reschedule & Reminders (Integration)', () => {
  let replSet: MongoMemoryReplSet;
  let app: ReturnType<typeof createApp>;

  let providerId: string;
  let serviceId: string;
  let customerTokens: string[] = [];
  let targetSlotUtc: string;
  let secondSlotUtc: string;
  let thirdSlotUtc: string;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const uri = replSet.getUri();
    process.env.MONGODB_URI = uri;
    await connectDatabase(uri);
    app = createApp();
  });

  afterAll(async () => {
    await disconnectDatabase();
    await replSet.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      EmailLog.deleteMany({}),
      SlotLock.deleteMany({}),
      Booking.deleteMany({}),
      Service.deleteMany({}),
      AvailabilityRule.deleteMany({}),
      ProviderProfile.deleteMany({}),
      User.deleteMany({}),
    ]);

    const passwordHash = await bcrypt.hash('TestPass123!', 8);

    const providerUser = await User.create({
      name: 'Concurrency Clinic',
      email: 'clinic@test.dev',
      passwordHash,
      role: 'PROVIDER',
      timezone: 'UTC',
    });

    const provider = await ProviderProfile.create({
      userId: providerUser._id,
      displayName: 'Concurrency Clinic',
      category: 'Clinic',
      bio: 'Test clinic',
      location: 'Online',
      timezone: 'UTC',
      approvalStatus: 'APPROVED',
      minNoticeMinutes: 0,
      maxAdvanceDays: 60,
      cancelCutoffHours: 1,
      rescheduleCutoffHours: 1,
    });
    providerId = String(provider._id);

    const service = await Service.create({
      providerId: provider._id,
      name: 'Standard Checkup',
      durationMinutes: 30,
      bufferMinutes: 0,
      price: 50,
      isActive: true,
    });
    serviceId = String(service._id);

    // Next Monday + 7 days so it's always well in the future
    const futureDay = DateTime.utc().plus({ days: 7 }).startOf('day');
    const dayOfWeek = futureDay.weekday % 7;

    await AvailabilityRule.create({
      providerId: provider._id,
      weeklySchedule: [
        {
          dayOfWeek,
          isAvailable: true,
          ranges: [{ startTime: '09:00', endTime: '12:00' }],
          breaks: [],
        },
      ],
      exceptions: [],
    });

    targetSlotUtc = futureDay.set({ hour: 9, minute: 0 }).toISO()!;
    secondSlotUtc = futureDay.set({ hour: 9, minute: 30 }).toISO()!;
    thirdSlotUtc = futureDay.set({ hour: 10, minute: 0 }).toISO()!;

    // Create 20 distinct customers and log them in
    customerTokens = [];
    for (let i = 0; i < 20; i += 1) {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: `Customer ${i}`,
          email: `cust${i}@test.dev`,
          password: 'Password123!',
          role: 'CUSTOMER',
          timezone: 'UTC',
        });
      customerTokens.push(res.body.token);
    }
  });

  it('prevents double booking across 20 parallel requests for the exact same slot', async () => {
    const responses = await Promise.all(
      customerTokens.map((token) =>
        request(app)
          .post('/api/bookings/hold')
          .set('Authorization', `Bearer ${token}`)
          .send({
            providerId,
            serviceId,
            startTimeUtc: targetSlotUtc,
            customerTimezone: 'UTC',
          }),
      ),
    );

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(19);

    const bookingCount = await Booking.countDocuments({
      providerId,
      startTimeUtc: new Date(targetSlotUtc),
      status: { $in: ['PENDING', 'CONFIRMED'] },
    });
    const lockCount = await SlotLock.countDocuments({
      providerId,
      startTimeUtc: new Date(targetSlotUtc),
    });

    expect(bookingCount).toBe(1);
    expect(lockCount).toBe(1);
  });

  it('releases expired holds automatically and makes the slot bookable again', async () => {
    const holdRes = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${customerTokens[0]}`)
      .send({
        providerId,
        serviceId,
        startTimeUtc: targetSlotUtc,
        customerTimezone: 'UTC',
      });
    expect(holdRes.status).toBe(201);

    // Backdate holdExpiresAt to simulate hold timeout
    await Booking.updateOne(
      { _id: holdRes.body.booking._id },
      { $set: { holdExpiresAt: new Date(Date.now() - 60_000) } },
    );

    const released = await releaseExpiredHolds();
    expect(released).toBe(1);

    const updated = await Booking.findById(holdRes.body.booking._id).lean();
    expect(updated?.status).toBe('CANCELLED');

    // Another customer can now acquire the slot
    const retryRes = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${customerTokens[1]}`)
      .send({
        providerId,
        serviceId,
        startTimeUtc: targetSlotUtc,
        customerTimezone: 'UTC',
      });
    expect(retryRes.status).toBe(201);
  });

  it('performs atomic reschedule without losing old slot when new slot is unavailable', async () => {
    // Customer 0 books targetSlotUtc
    const h1 = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${customerTokens[0]}`)
      .send({ providerId, serviceId, startTimeUtc: targetSlotUtc });
    const c1 = await request(app)
      .post(`/api/bookings/${h1.body.booking._id}/confirm`)
      .set('Authorization', `Bearer ${customerTokens[0]}`);
    expect(c1.status).toBe(200);

    // Customer 1 books secondSlotUtc
    const h2 = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${customerTokens[1]}`)
      .send({ providerId, serviceId, startTimeUtc: secondSlotUtc });
    await request(app)
      .post(`/api/bookings/${h2.body.booking._id}/confirm`)
      .set('Authorization', `Bearer ${customerTokens[1]}`);

    // Customer 0 tries to reschedule onto occupied secondSlotUtc -> must fail 409 & keep targetSlotUtc!
    const failedResched = await request(app)
      .post(`/api/bookings/${h1.body.booking._id}/reschedule`)
      .set('Authorization', `Bearer ${customerTokens[0]}`)
      .send({ newStartTimeUtc: secondSlotUtc });
    expect(failedResched.status).toBe(409);

    const originalAfterFail = await Booking.findById(h1.body.booking._id).lean();
    expect(new Date(originalAfterFail!.startTimeUtc).toISOString()).toBe(
      new Date(targetSlotUtc).toISOString(),
    );
    expect(originalAfterFail?.status).toBe('CONFIRMED');

    // Customer 0 reschedules onto open thirdSlotUtc -> succeeds and releases targetSlotUtc
    const okResched = await request(app)
      .post(`/api/bookings/${h1.body.booking._id}/reschedule`)
      .set('Authorization', `Bearer ${customerTokens[0]}`)
      .send({ newStartTimeUtc: thirdSlotUtc });
    expect(okResched.status).toBe(200);
    expect(new Date(okResched.body.booking.startTimeUtc).toISOString()).toBe(
      new Date(thirdSlotUtc).toISOString(),
    );

    const oldLock = await SlotLock.findOne({
      providerId,
      startTimeUtc: new Date(targetSlotUtc),
    }).lean();
    expect(oldLock).toBeNull();
  });

  it('dispatches 24h and 1h reminder emails without duplicates and exports .ics', async () => {
    const h1 = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${customerTokens[0]}`)
      .send({ providerId, serviceId, startTimeUtc: targetSlotUtc });
    const bookingId = h1.body.booking._id;
    await request(app)
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${customerTokens[0]}`);

    // Verify .ics endpoint
    const icsRes = await request(app)
      .get(`/api/bookings/${bookingId}/ics`)
      .set('Authorization', `Bearer ${customerTokens[0]}`);
    expect(icsRes.status).toBe(200);
    expect(icsRes.text).toContain('BEGIN:VCALENDAR');
    expect(icsRes.text).toContain('BEGIN:VEVENT');

    // Simulate clock 24h before appointment
    const t24 = new Date(new Date(targetSlotUtc).getTime() - 24 * 3_600_000);
    const run1 = await processDueReminders(t24);
    const run2 = await processDueReminders(t24);
    expect(run1.sent24h).toBe(1);
    expect(run2.sent24h).toBe(0);

    // Simulate clock 1h before appointment
    const t1 = new Date(new Date(targetSlotUtc).getTime() - 60 * 60_000);
    const run3 = await processDueReminders(t1);
    const run4 = await processDueReminders(t1);
    expect(run3.sent1h).toBe(1);
    expect(run4.sent1h).toBe(0);

    const logs24 = await EmailLog.countDocuments({ bookingId, type: 'REMINDER_24H' });
    const logs1 = await EmailLog.countDocuments({ bookingId, type: 'REMINDER_1H' });
    expect(logs24).toBe(1);
    expect(logs1).toBe(1);
  });
});
