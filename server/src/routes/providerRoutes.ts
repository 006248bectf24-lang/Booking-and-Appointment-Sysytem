import { Router } from 'express';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { AvailabilityRule } from '../models/AvailabilityRule';
import { Booking } from '../models/Booking';
import { ProviderProfile } from '../models/ProviderProfile';
import { Service } from '../models/Service';
import { validateAvailabilityPayload } from '../services/availabilityValidation';
import { releaseExpiredHolds } from '../services/bookingService';
import { computeAvailableSlots } from '../services/slotGenerator';
import { AppError } from '../utils/errors';

const router = Router();

/**
 * Public provider directory (only APPROVED providers).
 * Uses two lean queries instead of N+1 per-provider lookups.
 */
router.get('/', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();

    const filter: Record<string, unknown> = { approvalStatus: 'APPROVED' };
    if (category && category !== 'ALL') {
      filter.category = category;
    }
    if (search) {
      filter.$or = [
        { displayName: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
        { bio: { $regex: search, $options: 'i' } },
        { location: { $regex: search, $options: 'i' } },
      ];
    }

    const providers = await ProviderProfile.find(filter).sort({ displayName: 1 }).lean();
    const providerIds = providers.map((p) => p._id);

    const services = await Service.find({
      providerId: { $in: providerIds },
      isActive: true,
    }).lean();

    const servicesByProvider = new Map<string, typeof services>();
    for (const s of services) {
      const key = String(s.providerId);
      const list = servicesByProvider.get(key) || [];
      list.push(s);
      servicesByProvider.set(key, list);
    }

    const result = providers.map((p) => ({
      ...p,
      services: servicesByProvider.get(String(p._id)) || [],
    }));

    res.json({ success: true, providers: result });
  } catch (err) {
    next(err);
  }
});

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await ProviderProfile.distinct('category', {
      approvalStatus: 'APPROVED',
    });
    res.json({ success: true, categories: categories.sort() });
  } catch (err) {
    next(err);
  }
});

// ---------------- Provider Authenticated Routes ----------------

router.get('/me/dashboard', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const provider = await ProviderProfile.findOne({ userId: req.user!.id }).lean();
    if (!provider) {
      throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
    }

    await releaseExpiredHolds(provider._id);

    const now = new Date();
    const todayStart = DateTime.fromJSDate(now, { zone: provider.timezone }).startOf('day').toJSDate();
    const todayEnd = DateTime.fromJSDate(now, { zone: provider.timezone }).endOf('day').toJSDate();
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);

    const [services, availability, upcomingBookings, todaysBookings, recentBookings] =
      await Promise.all([
        Service.find({ providerId: provider._id }).sort({ createdAt: -1 }).lean(),
        AvailabilityRule.findOne({ providerId: provider._id }).lean(),
        Booking.find({
          providerId: provider._id,
          startTimeUtc: { $gte: now },
          status: { $in: ['PENDING', 'CONFIRMED'] },
        })
          .populate('customerId', 'name email timezone')
          .sort({ startTimeUtc: 1 })
          .limit(30)
          .lean(),
        Booking.find({
          providerId: provider._id,
          startTimeUtc: { $gte: todayStart, $lte: todayEnd },
          status: { $ne: 'CANCELLED' },
        })
          .populate('customerId', 'name email timezone')
          .sort({ startTimeUtc: 1 })
          .lean(),
        Booking.find({
          providerId: provider._id,
          createdAt: { $gte: thirtyDaysAgo },
        })
          .select('status createdAt startTimeUtc')
          .lean(),
      ]);

    const bookingsThisWeek = recentBookings.filter(
      (b) => new Date(b.createdAt).getTime() >= weekAgo.getTime(),
    ).length;
    const total30d = recentBookings.length;
    const cancelled30d = recentBookings.filter((b) => b.status === 'CANCELLED').length;
    const cancellationRate = total30d > 0 ? Math.round((cancelled30d / total30d) * 100) : 0;

    res.json({
      success: true,
      provider,
      services,
      availability,
      upcomingBookings,
      todaysBookings,
      stats: {
        bookingsPerWeek: bookingsThisWeek,
        cancellationRate,
        totalLast30Days: total30d,
        todaysCount: todaysBookings.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

const providerProfileUpdateSchema = z.object({
  displayName: z.string().min(2).max(120).optional(),
  category: z.string().min(2).max(80).optional(),
  bio: z.string().max(1500).optional(),
  location: z.string().max(200).optional(),
  photoUrl: z.string().max(500).optional(),
  timezone: z.string().min(1).optional(),
  minNoticeMinutes: z.number().int().min(0).max(10080).optional(),
  maxAdvanceDays: z.number().int().min(1).max(365).optional(),
  cancelCutoffHours: z.number().int().min(0).max(720).optional(),
  rescheduleCutoffHours: z.number().int().min(0).max(720).optional(),
});

router.put('/me/profile', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const data = providerProfileUpdateSchema.parse(req.body);
    const provider = await ProviderProfile.findOneAndUpdate(
      { userId: req.user!.id },
      { $set: data },
      { new: true, runValidators: true },
    ).lean();

    if (!provider) {
      throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
    }
    res.json({ success: true, provider });
  } catch (err) {
    next(err);
  }
});

const serviceSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(1000).default(''),
  durationMinutes: z.number().int().min(5).max(480),
  bufferMinutes: z.number().int().min(0).max(120).default(0),
  price: z.number().min(0),
  isActive: z.boolean().default(true),
});

router.post('/me/services', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const data = serviceSchema.parse(req.body);
    const provider = await ProviderProfile.findOne({ userId: req.user!.id }).lean();
    if (!provider) {
      throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
    }

    const service = await Service.create({
      ...data,
      providerId: provider._id,
    });
    res.status(201).json({ success: true, service });
  } catch (err) {
    next(err);
  }
});

router.put('/me/services/:serviceId', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const data = serviceSchema.partial().parse(req.body);
    const provider = await ProviderProfile.findOne({ userId: req.user!.id }).lean();
    if (!provider) {
      throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
    }

    const service = await Service.findOneAndUpdate(
      { _id: req.params.serviceId, providerId: provider._id },
      { $set: data },
      { new: true, runValidators: true },
    ).lean();

    if (!service) {
      throw new AppError('Service not found or access denied.', 404, 'SERVICE_NOT_FOUND');
    }
    res.json({ success: true, service });
  } catch (err) {
    next(err);
  }
});

router.delete('/me/services/:serviceId', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const provider = await ProviderProfile.findOne({ userId: req.user!.id }).lean();
    if (!provider) {
      throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
    }

    const service = await Service.findOneAndDelete({
      _id: req.params.serviceId,
      providerId: provider._id,
    }).lean();

    if (!service) {
      throw new AppError('Service not found or access denied.', 404, 'SERVICE_NOT_FOUND');
    }
    res.json({ success: true, message: 'Service deleted.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me/availability', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const provider = await ProviderProfile.findOne({ userId: req.user!.id }).lean();
    if (!provider) {
      throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
    }
    const availability = await AvailabilityRule.findOne({ providerId: provider._id }).lean();
    res.json({ success: true, availability });
  } catch (err) {
    next(err);
  }
});

const timeRangeZod = z.object({
  startTime: z.string(),
  endTime: z.string(),
  label: z.string().optional(),
});

const availabilityUpdateSchema = z.object({
  weeklySchedule: z.array(
    z.object({
      dayOfWeek: z.number().int().min(0).max(6),
      isAvailable: z.boolean(),
      ranges: z.array(timeRangeZod),
      breaks: z.array(timeRangeZod).default([]),
    }),
  ),
  exceptions: z
    .array(
      z.object({
        date: z.string(),
        type: z.enum(['DAY_OFF', 'CUSTOM_HOURS']),
        ranges: z.array(timeRangeZod).default([]),
        breaks: z.array(timeRangeZod).default([]),
        reason: z.string().optional(),
      }),
    )
    .default([]),
});

router.put('/me/availability', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const data = availabilityUpdateSchema.parse(req.body);
    validateAvailabilityPayload(data.weeklySchedule, data.exceptions);

    const provider = await ProviderProfile.findOne({ userId: req.user!.id }).lean();
    if (!provider) {
      throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
    }

    const availability = await AvailabilityRule.findOneAndUpdate(
      { providerId: provider._id },
      { $set: { weeklySchedule: data.weeklySchedule, exceptions: data.exceptions } },
      { new: true, upsert: true },
    ).lean();

    res.json({ success: true, availability });
  } catch (err) {
    next(err);
  }
});

// ---------------- Public Provider Detail & Slot Query ----------------

router.get('/:providerId', async (req, res, next) => {
  try {
    const provider = await ProviderProfile.findOne({
      _id: req.params.providerId,
      approvalStatus: 'APPROVED',
    }).lean();

    if (!provider) {
      throw new AppError('Provider not found.', 404, 'PROVIDER_NOT_FOUND');
    }

    const [services, availability] = await Promise.all([
      Service.find({ providerId: provider._id, isActive: true }).sort({ price: 1 }).lean(),
      AvailabilityRule.findOne({ providerId: provider._id }).lean(),
    ]);

    res.json({ success: true, provider, services, availability });
  } catch (err) {
    next(err);
  }
});

router.get('/:providerId/slots', async (req, res, next) => {
  try {
    const serviceId = String(req.query.serviceId || '');
    const startDate = String(req.query.startDate || '');
    const endDate = String(req.query.endDate || startDate);
    const customerTimezone = String(req.query.timezone || 'UTC');
    const includeUnavailable = req.query.includeUnavailable === 'true';

    if (!serviceId || !startDate) {
      throw new AppError('serviceId and startDate are required.', 400, 'MISSING_PARAMS');
    }

    const provider = await ProviderProfile.findOne({
      _id: req.params.providerId,
      approvalStatus: 'APPROVED',
    }).lean();
    if (!provider) {
      throw new AppError('Provider not found.', 404, 'PROVIDER_NOT_FOUND');
    }

    // Release expired holds so slot calendar reflects real-time availability
    await releaseExpiredHolds(provider._id);

    const [service, availability] = await Promise.all([
      Service.findOne({ _id: serviceId, providerId: provider._id, isActive: true }).lean(),
      AvailabilityRule.findOne({ providerId: provider._id }).lean(),
    ]);

    if (!service) {
      throw new AppError('Service not found.', 404, 'SERVICE_NOT_FOUND');
    }
    if (!availability) {
      return res.json({ success: true, slots: [], timezone: customerTimezone });
    }

    const rangeStartUtc = DateTime.fromISO(startDate, { zone: customerTimezone })
      .minus({ days: 1 })
      .toJSDate();
    const rangeEndUtc = DateTime.fromISO(endDate, { zone: customerTimezone })
      .plus({ days: 2 })
      .toJSDate();

    const now = new Date();
    const bookings = await Booking.find({
      providerId: provider._id,
      startTimeUtc: { $lt: rangeEndUtc },
      bufferEndTimeUtc: { $gt: rangeStartUtc },
      $or: [
        { status: 'CONFIRMED' },
        { status: 'PENDING', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: now } }] },
      ],
    })
      .select('startTimeUtc bufferEndTimeUtc status')
      .lean();

    const slots = computeAvailableSlots({
      providerTimezone: provider.timezone,
      customerTimezone,
      rangeStartDate: startDate,
      rangeEndDate: endDate,
      durationMinutes: service.durationMinutes,
      bufferMinutes: service.bufferMinutes,
      minNoticeMinutes: provider.minNoticeMinutes,
      maxAdvanceDays: provider.maxAdvanceDays,
      weeklySchedule: availability.weeklySchedule,
      exceptions: availability.exceptions,
      busyIntervals: bookings.map((b) => ({
        startTimeUtc: new Date(b.startTimeUtc),
        bufferEndTimeUtc: new Date(b.bufferEndTimeUtc),
        reason: b.status === 'PENDING' ? 'HELD' : 'BOOKED',
      })),
      includeUnavailable,
    });

    res.json({
      success: true,
      timezone: customerTimezone,
      providerTimezone: provider.timezone,
      slots,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
