import mongoose, { ClientSession, Types } from 'mongoose';
import { DateTime } from 'luxon';
import { env } from '../config/env';
import { supportsTransactions } from '../config/db';
import { AvailabilityRule } from '../models/AvailabilityRule';
import { Booking, IBooking } from '../models/Booking';
import { ProviderProfile } from '../models/ProviderProfile';
import { Service } from '../models/Service';
import { SlotLock } from '../models/SlotLock';
import { User, UserRole } from '../models/User';
import { AppError } from '../utils/errors';
import { computeAvailableSlots } from './slotGenerator';
import {
  ActorRole,
  assertCustomerCutoffPolicy,
  validateBookingTransition,
} from './bookingStateMachine';
import { sendEmail } from './emailService';
import { generateIcsContent } from './calendarService';

/**
 * Releases expired PENDING holds and their corresponding SlotLock records.
 */
export async function releaseExpiredHolds(providerId?: Types.ObjectId): Promise<number> {
  const now = new Date();
  const filter: Record<string, unknown> = {
    status: 'PENDING',
    holdExpiresAt: { $ne: null, $lte: now },
  };
  if (providerId) {
    filter.providerId = providerId;
  }

  const expiredBookings = await Booking.find(filter).select('_id').lean();
  if (expiredBookings.length === 0) {
    // Also clean any orphaned expired locks
    await SlotLock.deleteMany({
      ...(providerId ? { providerId } : {}),
      expiresAt: { $ne: null, $lte: now },
    });
    return 0;
  }

  const expiredIds = expiredBookings.map((b) => b._id);
  await Booking.updateMany(
    { _id: { $in: expiredIds }, status: 'PENDING' },
    {
      $set: { status: 'CANCELLED', holdExpiresAt: null },
      $push: {
        statusHistory: {
          from: 'PENDING',
          to: 'CANCELLED',
          actorId: null,
          actorRole: 'SYSTEM',
          reason: 'Temporary hold expired automatically',
          timestamp: now,
        },
      },
    },
  );

  await SlotLock.deleteMany({ bookingId: { $in: expiredIds } });
  return expiredIds.length;
}

/**
 * Runs an operation inside a MongoDB ACID transaction when replica set is available,
 * automatically retrying on transient write conflicts. Falls back to direct execution
 * on standalone MongoDB instances (where SlotLock unique index still prevents double booking).
 */
async function withOptionalTransaction<T>(
  fn: (session: ClientSession | null) => Promise<T>,
): Promise<T> {
  const hasTx = await supportsTransactions();
  if (!hasTx) {
    return fn(null);
  }

  const maxAttempts = 4;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await fn(session);
      });
      return result;
    } catch (err: any) {
      const isTransient =
        err?.hasErrorLabel?.('TransientTransactionError') ||
        err?.code === 112 ||
        err?.codeName === 'WriteConflict';

      if (isTransient && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 15 * attempt));
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }

  throw new AppError('Could not complete booking due to high concurrency. Please try again.', 409, 'CONCURRENCY_CONFLICT');
}

function getBookingRangeQuery(providerId: Types.ObjectId, start: Date, bufferEnd: Date, excludeBookingId?: Types.ObjectId) {
  const now = new Date();
  return {
    providerId,
    ...(excludeBookingId ? { _id: { $ne: excludeBookingId } } : {}),
    startTimeUtc: { $lt: bufferEnd },
    bufferEndTimeUtc: { $gt: start },
    $or: [
      { status: 'CONFIRMED' },
      { status: 'PENDING', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: now } }] },
    ],
  };
}

/**
 * Verifies the requested slot startTimeUtc matches a genuinely available generated slot
 * according to the provider's schedule, breaks, exceptions, notice, and advance limits.
 */
async function assertSlotMatchesSchedule(
  providerId: Types.ObjectId,
  serviceId: Types.ObjectId,
  startTimeUtc: Date,
  excludeBookingId?: Types.ObjectId,
) {
  const [provider, service, availability] = await Promise.all([
    ProviderProfile.findById(providerId).lean(),
    Service.findOne({ _id: serviceId, providerId, isActive: true }).lean(),
    AvailabilityRule.findOne({ providerId }).lean(),
  ]);

  if (!provider || provider.approvalStatus !== 'APPROVED') {
    throw new AppError('Provider not found or not approved for bookings.', 404, 'PROVIDER_NOT_FOUND');
  }
  if (!service) {
    throw new AppError('Service not found or inactive.', 404, 'SERVICE_NOT_FOUND');
  }
  if (!availability) {
    throw new AppError('Provider has not configured availability.', 400, 'NO_AVAILABILITY');
  }

  const slotInProviderTz = DateTime.fromJSDate(startTimeUtc, { zone: provider.timezone });
  const dateIso = slotInProviderTz.toISODate()!;

  const busyQuery: Record<string, unknown> = {
    providerId,
    ...(excludeBookingId ? { _id: { $ne: excludeBookingId } } : {}),
    startTimeUtc: { $lt: DateTime.fromJSDate(startTimeUtc).plus({ days: 2 }).toJSDate() },
    bufferEndTimeUtc: { $gt: DateTime.fromJSDate(startTimeUtc).minus({ days: 2 }).toJSDate() },
    $or: [
      { status: 'CONFIRMED' },
      { status: 'PENDING', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: new Date() } }] },
    ],
  };

  const existingBookings = await Booking.find(busyQuery)
    .select('startTimeUtc bufferEndTimeUtc status')
    .lean();

  const generated = computeAvailableSlots({
    providerTimezone: provider.timezone,
    customerTimezone: provider.timezone,
    rangeStartDate: dateIso,
    rangeEndDate: dateIso,
    durationMinutes: service.durationMinutes,
    bufferMinutes: service.bufferMinutes,
    minNoticeMinutes: provider.minNoticeMinutes,
    maxAdvanceDays: provider.maxAdvanceDays,
    weeklySchedule: availability.weeklySchedule,
    exceptions: availability.exceptions,
    busyIntervals: existingBookings.map((b) => ({
      startTimeUtc: new Date(b.startTimeUtc),
      bufferEndTimeUtc: new Date(b.bufferEndTimeUtc),
      reason: b.status === 'PENDING' ? 'HELD' : 'BOOKED',
    })),
  });

  const targetIso = startTimeUtc.toISOString();
  const matched = generated.find((s) => s.startTimeUtc === targetIso && s.isAvailable);
  if (!matched) {
    throw new AppError(
      'Selected time slot is unavailable or outside provider working hours.',
      409,
      'SLOT_UNAVAILABLE',
    );
  }

  return { provider, service };
}

export async function createSlotHold(params: {
  customerId: string;
  providerId: string;
  serviceId: string;
  startTimeUtc: string;
  customerTimezone?: string;
  notes?: string;
}): Promise<IBooking> {
  const providerObjId = new Types.ObjectId(params.providerId);
  const serviceObjId = new Types.ObjectId(params.serviceId);
  const customerObjId = new Types.ObjectId(params.customerId);
  const start = new Date(params.startTimeUtc);

  if (Number.isNaN(start.getTime())) {
    throw new AppError('Invalid startTimeUtc format.', 400, 'INVALID_DATETIME');
  }

  // Release any expired holds for this provider before checking availability
  await releaseExpiredHolds(providerObjId);

  const { service } = await assertSlotMatchesSchedule(providerObjId, serviceObjId, start);

  const end = new Date(start.getTime() + service.durationMinutes * 60_000);
  const bufferEnd = new Date(end.getTime() + service.bufferMinutes * 60_000);
  const holdExpiresAt = new Date(Date.now() + env.holdDurationMinutes * 60_000);

  try {
    return await withOptionalTransaction(async (session) => {
      // Serialize concurrent reservation attempts for the same provider
      await ProviderProfile.findOneAndUpdate(
        { _id: providerObjId },
        { $inc: { lockVersion: 1 } },
        { session: session || undefined },
      );

      const overlapping = await Booking.findOne(
        getBookingRangeQuery(providerObjId, start, bufferEnd),
      )
        .session(session)
        .lean();

      if (overlapping) {
        throw new AppError(
          'This slot was just reserved by another customer. Please choose another time.',
          409,
          'SLOT_ALREADY_BOOKED',
        );
      }

      const [booking] = await Booking.create(
        [
          {
            providerId: providerObjId,
            customerId: customerObjId,
            serviceId: serviceObjId,
            startTimeUtc: start,
            endTimeUtc: end,
            bufferEndTimeUtc: bufferEnd,
            status: 'PENDING',
            holdExpiresAt,
            customerTimezone: params.customerTimezone || 'UTC',
            notes: params.notes || '',
            serviceNameSnapshot: service.name,
            durationSnapshot: service.durationMinutes,
            bufferSnapshot: service.bufferMinutes,
            priceSnapshot: service.price,
            statusHistory: [
              {
                from: null,
                to: 'PENDING',
                actorId: customerObjId,
                actorRole: 'CUSTOMER',
                reason: 'Temporary slot hold created',
                timestamp: new Date(),
              },
            ],
          },
        ],
        { session: session || undefined },
      );

      await SlotLock.create(
        [
          {
            providerId: providerObjId,
            bookingId: booking._id,
            startTimeUtc: start,
            bufferEndTimeUtc: bufferEnd,
            expiresAt: holdExpiresAt,
          },
        ],
        { session: session || undefined },
      );

      return booking;
    });
  } catch (err: any) {
    if (err instanceof AppError) throw err;
    if (err?.code === 11000) {
      throw new AppError(
        'This slot was just reserved by another customer. Please choose another time.',
        409,
        'SLOT_ALREADY_LOCKED',
      );
    }
    throw err;
  }
}

async function dispatchBookingEmail(
  booking: IBooking,
  type: 'BOOKING_CONFIRMED' | 'BOOKING_CANCELLED' | 'BOOKING_RESCHEDULED',
  extraText = '',
): Promise<void> {
  const [customer, provider] = await Promise.all([
    User.findById(booking.customerId).lean(),
    ProviderProfile.findById(booking.providerId).populate('userId', 'email').lean(),
  ]);
  if (!customer || !provider) return;

  const tz = booking.customerTimezone || customer.timezone || 'UTC';
  const localTime = DateTime.fromJSDate(booking.startTimeUtc, { zone: tz }).toFormat(
    'EEE, MMM dd yyyy HH:mm ZZZZ',
  );

  const subjectMap = {
    BOOKING_CONFIRMED: `Booking Confirmed: ${booking.serviceNameSnapshot} with ${provider.displayName}`,
    BOOKING_CANCELLED: `Booking Cancelled: ${booking.serviceNameSnapshot} with ${provider.displayName}`,
    BOOKING_RESCHEDULED: `Booking Rescheduled: ${booking.serviceNameSnapshot} with ${provider.displayName}`,
  };

  const bodyText = [
    `Hello ${customer.name},`,
    '',
    `Your appointment for "${booking.serviceNameSnapshot}" with ${provider.displayName} is ${type.replace('BOOKING_', '').toLowerCase()}.`,
    `Time (${tz}): ${localTime}`,
    `Location: ${provider.location}`,
    extraText,
  ]
    .filter(Boolean)
    .join('\n');

  let icsAttachment: { filename: string; content: string } | undefined;
  if (type !== 'BOOKING_CANCELLED') {
    const providerUser = provider.userId as unknown as { email?: string } | undefined;
    const icsContent = await generateIcsContent({
      bookingId: String(booking._id),
      serviceName: booking.serviceNameSnapshot,
      providerName: provider.displayName,
      providerEmail: providerUser?.email,
      customerName: customer.name,
      customerEmail: customer.email,
      location: provider.location,
      notes: booking.notes,
      startTimeUtc: booking.startTimeUtc,
      endTimeUtc: booking.endTimeUtc,
    });
    icsAttachment = { filename: `appointment-${booking._id}.ics`, content: icsContent };
  }

  await sendEmail({
    to: customer.email,
    subject: subjectMap[type],
    text: bodyText,
    type,
    bookingId: booking._id as Types.ObjectId,
    icsAttachment,
  });
}

async function authorizeBookingActor(
  booking: IBooking,
  actorId: string,
  actorRole: UserRole,
) {
  if (actorRole === 'ADMIN') return;
  if (actorRole === 'CUSTOMER') {
    if (String(booking.customerId) !== actorId) {
      throw new AppError('You do not have permission to manage this booking.', 403, 'FORBIDDEN');
    }
    return;
  }
  if (actorRole === 'PROVIDER') {
    const provider = await ProviderProfile.findOne({ userId: actorId }).lean();
    if (!provider || String(provider._id) !== String(booking.providerId)) {
      throw new AppError('You do not have permission to manage this booking.', 403, 'FORBIDDEN');
    }
    return;
  }
  throw new AppError('Forbidden.', 403, 'FORBIDDEN');
}

export async function confirmBookingHold(params: {
  bookingId: string;
  actorId: string;
  actorRole: UserRole;
  notes?: string;
}): Promise<IBooking> {
  const booking = await Booking.findById(params.bookingId);
  if (!booking) {
    throw new AppError('Booking not found.', 404, 'BOOKING_NOT_FOUND');
  }

  await authorizeBookingActor(booking, params.actorId, params.actorRole);
  validateBookingTransition(booking.status, 'CONFIRMED', params.actorRole);

  const now = new Date();
  if (booking.holdExpiresAt && booking.holdExpiresAt <= now) {
    booking.status = 'CANCELLED';
    booking.holdExpiresAt = null;
    booking.statusHistory.push({
      from: 'PENDING',
      to: 'CANCELLED',
      actorId: null,
      actorRole: 'SYSTEM',
      reason: 'Hold expired before confirmation',
      timestamp: now,
    });
    await booking.save();
    await SlotLock.deleteMany({ bookingId: booking._id });
    throw new AppError(
      'Your temporary hold expired. Please select a new time slot.',
      409,
      'HOLD_EXPIRED',
    );
  }

  booking.status = 'CONFIRMED';
  booking.holdExpiresAt = null;
  if (params.notes !== undefined) {
    booking.notes = params.notes;
  }
  booking.statusHistory.push({
    from: 'PENDING',
    to: 'CONFIRMED',
    actorId: new Types.ObjectId(params.actorId),
    actorRole: params.actorRole,
    reason: 'Booking confirmed',
    timestamp: now,
  });

  await booking.save();
  await SlotLock.updateOne({ bookingId: booking._id }, { $set: { expiresAt: null } });

  await dispatchBookingEmail(booking, 'BOOKING_CONFIRMED');
  return booking;
}

export async function transitionBooking(params: {
  bookingId: string;
  nextStatus: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
  actorId: string;
  actorRole: ActorRole;
  reason?: string;
}): Promise<IBooking> {
  const booking = await Booking.findById(params.bookingId);
  if (!booking) {
    throw new AppError('Booking not found.', 404, 'BOOKING_NOT_FOUND');
  }

  if (params.actorRole !== 'SYSTEM') {
    await authorizeBookingActor(booking, params.actorId, params.actorRole);
  }

  validateBookingTransition(booking.status, params.nextStatus, params.actorRole);

  if (params.nextStatus === 'CANCELLED' && booking.status === 'CONFIRMED') {
    const provider = await ProviderProfile.findById(booking.providerId).lean();
    assertCustomerCutoffPolicy(
      'cancel',
      booking.startTimeUtc,
      provider?.cancelCutoffHours ?? 24,
      params.actorRole,
    );
  }

  const prevStatus = booking.status;
  booking.status = params.nextStatus;
  booking.holdExpiresAt = null;
  booking.statusHistory.push({
    from: prevStatus,
    to: params.nextStatus,
    actorId: params.actorId ? new Types.ObjectId(params.actorId) : null,
    actorRole: params.actorRole,
    reason: params.reason || `Status updated to ${params.nextStatus}`,
    timestamp: new Date(),
  });

  await booking.save();

  if (params.nextStatus === 'CANCELLED') {
    await SlotLock.deleteMany({ bookingId: booking._id });
    await dispatchBookingEmail(booking, 'BOOKING_CANCELLED', params.reason ? `Reason: ${params.reason}` : '');
  } else if (params.nextStatus === 'CONFIRMED') {
    await SlotLock.updateOne({ bookingId: booking._id }, { $set: { expiresAt: null } });
    await dispatchBookingEmail(booking, 'BOOKING_CONFIRMED');
  }

  return booking;
}

/**
 * Atomic reschedule: secures the new slot lock and validates overlaps BEFORE releasing the old slot.
 * If acquiring the new slot fails, the transaction rolls back and the customer keeps their original slot.
 */
export async function rescheduleBooking(params: {
  bookingId: string;
  newStartTimeUtc: string;
  actorId: string;
  actorRole: UserRole;
  customerTimezone?: string;
  reason?: string;
}): Promise<IBooking> {
  const booking = await Booking.findById(params.bookingId);
  if (!booking) {
    throw new AppError('Booking not found.', 404, 'BOOKING_NOT_FOUND');
  }

  await authorizeBookingActor(booking, params.actorId, params.actorRole);

  if (booking.status !== 'CONFIRMED') {
    throw new AppError('Only confirmed bookings can be rescheduled.', 400, 'INVALID_STATE');
  }

  const provider = await ProviderProfile.findById(booking.providerId).lean();
  if (!provider) {
    throw new AppError('Provider not found.', 404, 'PROVIDER_NOT_FOUND');
  }

  assertCustomerCutoffPolicy(
    'reschedule',
    booking.startTimeUtc,
    provider.rescheduleCutoffHours,
    params.actorRole,
  );

  const newStart = new Date(params.newStartTimeUtc);
  if (Number.isNaN(newStart.getTime())) {
    throw new AppError('Invalid newStartTimeUtc.', 400, 'INVALID_DATETIME');
  }
  if (newStart.getTime() === booking.startTimeUtc.getTime()) {
    throw new AppError('New slot must differ from current booking time.', 400, 'SAME_SLOT');
  }

  await releaseExpiredHolds(booking.providerId);
  const { service } = await assertSlotMatchesSchedule(
    booking.providerId,
    booking.serviceId,
    newStart,
    booking._id as Types.ObjectId,
  );

  const newEnd = new Date(newStart.getTime() + service.durationMinutes * 60_000);
  const newBufferEnd = new Date(newEnd.getTime() + service.bufferMinutes * 60_000);
  const oldStart = booking.startTimeUtc;

  try {
    const updated = await withOptionalTransaction(async (session) => {
      await ProviderProfile.findOneAndUpdate(
        { _id: booking.providerId },
        { $inc: { lockVersion: 1 } },
        { session: session || undefined },
      );

      const overlapping = await Booking.findOne(
        getBookingRangeQuery(
          booking.providerId,
          newStart,
          newBufferEnd,
          booking._id as Types.ObjectId,
        ),
      )
        .session(session)
        .lean();

      if (overlapping) {
        throw new AppError(
          'Requested reschedule slot is no longer available. Your original booking remains intact.',
          409,
          'SLOT_UNAVAILABLE',
        );
      }

      // Step 1: Secure the new SlotLock BEFORE removing the old one
      await SlotLock.create(
        [
          {
            providerId: booking.providerId,
            bookingId: booking._id,
            startTimeUtc: newStart,
            bufferEndTimeUtc: newBufferEnd,
            expiresAt: null,
          },
        ],
        { session: session || undefined },
      );

      // Step 2: Release the old SlotLock
      await SlotLock.deleteOne(
        { bookingId: booking._id, startTimeUtc: oldStart },
        { session: session || undefined },
      );

      // Step 3: Update booking timestamps and log history
      const freshBooking = await Booking.findById(booking._id).session(session);
      if (!freshBooking) {
        throw new AppError('Booking not found.', 404, 'BOOKING_NOT_FOUND');
      }

      freshBooking.startTimeUtc = newStart;
      freshBooking.endTimeUtc = newEnd;
      freshBooking.bufferEndTimeUtc = newBufferEnd;
      freshBooking.reminder24hSentAt = null;
      freshBooking.reminder1hSentAt = null;
      if (params.customerTimezone) {
        freshBooking.customerTimezone = params.customerTimezone;
      }
      freshBooking.statusHistory.push({
        from: 'CONFIRMED',
        to: 'CONFIRMED',
        actorId: new Types.ObjectId(params.actorId),
        actorRole: params.actorRole,
        reason:
          params.reason ||
          `Rescheduled from ${oldStart.toISOString()} to ${newStart.toISOString()}`,
        timestamp: new Date(),
      });

      await freshBooking.save({ session: session || undefined });
      return freshBooking;
    });

    await dispatchBookingEmail(
      updated,
      'BOOKING_RESCHEDULED',
      `Previous time: ${oldStart.toISOString()}`,
    );
    return updated;
  } catch (err: any) {
    if (err instanceof AppError) throw err;
    if (err?.code === 11000) {
      throw new AppError(
        'Requested reschedule slot is no longer available. Your original booking remains intact.',
        409,
        'SLOT_ALREADY_LOCKED',
      );
    }
    throw err;
  }
}
