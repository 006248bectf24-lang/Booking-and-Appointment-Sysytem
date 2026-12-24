import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { Booking } from '../models/Booking';
import { ProviderProfile } from '../models/ProviderProfile';
import { User } from '../models/User';
import {
  confirmBookingHold,
  createSlotHold,
  releaseExpiredHolds,
  rescheduleBooking,
  transitionBooking,
} from '../services/bookingService';
import { buildGoogleCalendarUrl, generateIcsContent } from '../services/calendarService';
import { AppError } from '../utils/errors';

const router = Router();

const holdSchema = z.object({
  providerId: z.string().min(1),
  serviceId: z.string().min(1),
  startTimeUtc: z.string().min(1),
  customerTimezone: z.string().default('UTC'),
  notes: z.string().max(1000).optional(),
});

router.post('/hold', requireAuth, requireRole('CUSTOMER'), async (req, res, next) => {
  try {
    const data = holdSchema.parse(req.body);
    const booking = await createSlotHold({
      customerId: req.user!.id,
      providerId: data.providerId,
      serviceId: data.serviceId,
      startTimeUtc: data.startTimeUtc,
      customerTimezone: data.customerTimezone || req.user!.timezone,
      notes: data.notes,
    });

    res.status(201).json({ success: true, booking });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/confirm', requireAuth, async (req, res, next) => {
  try {
    const { notes } = z.object({ notes: z.string().max(1000).optional() }).parse(req.body || {});
    const booking = await confirmBookingHold({
      bookingId: String(req.params.id),
      actorId: req.user!.id,
      actorRole: req.user!.role,
      notes,
    });
    res.json({ success: true, booking });
  } catch (err) {
    next(err);
  }
});

router.get('/my', requireAuth, async (req, res, next) => {
  try {
    await releaseExpiredHolds();
    const bookings = await Booking.find({ customerId: req.user!.id })
      .populate('providerId', 'displayName category location photoUrl timezone cancelCutoffHours rescheduleCutoffHours')
      .sort({ startTimeUtc: -1 })
      .lean();

    const enriched = bookings.map((b) => {
      const provider = b.providerId as unknown as { displayName?: string; location?: string };
      return {
        ...b,
        googleCalendarUrl: buildGoogleCalendarUrl({
          bookingId: String(b._id),
          serviceName: b.serviceNameSnapshot,
          providerName: provider?.displayName || 'Provider',
          customerName: req.user!.name,
          location: provider?.location || 'Online',
          notes: b.notes,
          startTimeUtc: new Date(b.startTimeUtc),
          endTimeUtc: new Date(b.endTimeUtc),
        }),
      };
    });

    res.json({ success: true, bookings: enriched });
  } catch (err) {
    next(err);
  }
});

router.get('/provider', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const provider = await ProviderProfile.findOne({ userId: req.user!.id }).lean();
    if (!provider) {
      throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
    }

    await releaseExpiredHolds(provider._id);

    const filter: Record<string, unknown> = { providerId: provider._id };
    if (req.query.status && req.query.status !== 'ALL') {
      filter.status = String(req.query.status);
    }

    const bookings = await Booking.find(filter)
      .populate('customerId', 'name email timezone')
      .sort({ startTimeUtc: -1 })
      .lean();

    res.json({ success: true, bookings });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('providerId', 'displayName category location photoUrl timezone userId cancelCutoffHours rescheduleCutoffHours')
      .populate('customerId', 'name email timezone')
      .lean();

    if (!booking) {
      throw new AppError('Booking not found.', 404, 'BOOKING_NOT_FOUND');
    }

    const provider = booking.providerId as unknown as { _id: unknown; userId?: unknown; displayName?: string; location?: string };
    const customer = booking.customerId as unknown as { _id: unknown; name?: string };

    const isOwner = String(customer?._id) === req.user!.id;
    const isProvider = String(provider?.userId) === req.user!.id;
    if (!isOwner && !isProvider && req.user!.role !== 'ADMIN') {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }

    res.json({
      success: true,
      booking: {
        ...booking,
        googleCalendarUrl: buildGoogleCalendarUrl({
          bookingId: String(booking._id),
          serviceName: booking.serviceNameSnapshot,
          providerName: provider?.displayName || 'Provider',
          customerName: customer?.name || 'Customer',
          location: provider?.location || 'Online',
          notes: booking.notes,
          startTimeUtc: new Date(booking.startTimeUtc),
          endTimeUtc: new Date(booking.endTimeUtc),
        }),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/ics', requireAuth, async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id).lean();
    if (!booking) {
      throw new AppError('Booking not found.', 404, 'BOOKING_NOT_FOUND');
    }

    const [customer, provider] = await Promise.all([
      User.findById(booking.customerId).lean(),
      ProviderProfile.findById(booking.providerId).populate('userId', 'email').lean(),
    ]);

    if (!provider || !customer) {
      throw new AppError('Related booking records missing.', 404, 'NOT_FOUND');
    }

    const providerUser = provider.userId as unknown as { _id?: unknown; email?: string };
    const isAllowed =
      req.user!.role === 'ADMIN' ||
      String(booking.customerId) === req.user!.id ||
      String(providerUser?._id) === req.user!.id;

    if (!isAllowed) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }

    const icsContent = await generateIcsContent({
      bookingId: String(booking._id),
      serviceName: booking.serviceNameSnapshot,
      providerName: provider.displayName,
      providerEmail: providerUser?.email,
      customerName: customer.name,
      customerEmail: customer.email,
      location: provider.location,
      notes: booking.notes,
      startTimeUtc: new Date(booking.startTimeUtc),
      endTimeUtc: new Date(booking.endTimeUtc),
    });

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="appointment-${booking._id}.ics"`,
    );
    res.send(icsContent);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().max(500).optional() }).parse(req.body || {});
    const booking = await transitionBooking({
      bookingId: String(req.params.id),
      nextStatus: 'CANCELLED',
      actorId: req.user!.id,
      actorRole: req.user!.role,
      reason,
    });
    res.json({ success: true, booking });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reschedule', requireAuth, async (req, res, next) => {
  try {
    const data = z
      .object({
        newStartTimeUtc: z.string().min(1),
        customerTimezone: z.string().optional(),
        reason: z.string().max(500).optional(),
      })
      .parse(req.body);

    const booking = await rescheduleBooking({
      bookingId: String(req.params.id),
      newStartTimeUtc: data.newStartTimeUtc,
      actorId: req.user!.id,
      actorRole: req.user!.role,
      customerTimezone: data.customerTimezone,
      reason: data.reason,
    });

    res.json({ success: true, booking });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/status', requireAuth, requireRole('PROVIDER', 'ADMIN'), async (req, res, next) => {
  try {
    const data = z
      .object({
        status: z.enum(['CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW']),
        reason: z.string().max(500).optional(),
      })
      .parse(req.body);

    const booking = await transitionBooking({
      bookingId: String(req.params.id),
      nextStatus: data.status,
      actorId: req.user!.id,
      actorRole: req.user!.role,
      reason: data.reason,
    });

    res.json({ success: true, booking });
  } catch (err) {
    next(err);
  }
});

export default router;
