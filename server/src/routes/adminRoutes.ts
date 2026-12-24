import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { Booking } from '../models/Booking';
import { EmailLog } from '../models/EmailLog';
import { ProviderProfile } from '../models/ProviderProfile';
import { User } from '../models/User';
import { AppError } from '../utils/errors';

const router = Router();

router.use(requireAuth, requireRole('ADMIN'));

router.get('/stats', async (_req, res, next) => {
  try {
    const [
      totalUsers,
      totalProviders,
      pendingProviders,
      approvedProviders,
      totalBookings,
      confirmedBookings,
      cancelledBookings,
      completedBookings,
    ] = await Promise.all([
      User.countDocuments(),
      ProviderProfile.countDocuments(),
      ProviderProfile.countDocuments({ approvalStatus: 'PENDING' }),
      ProviderProfile.countDocuments({ approvalStatus: 'APPROVED' }),
      Booking.countDocuments(),
      Booking.countDocuments({ status: 'CONFIRMED' }),
      Booking.countDocuments({ status: 'CANCELLED' }),
      Booking.countDocuments({ status: 'COMPLETED' }),
    ]);

    res.json({
      success: true,
      stats: {
        totalUsers,
        totalProviders,
        pendingProviders,
        approvedProviders,
        totalBookings,
        confirmedBookings,
        cancelledBookings,
        completedBookings,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const role = String(req.query.role || '');
    const filter: Record<string, unknown> = {};
    if (role && role !== 'ALL') filter.role = role;

    const users = await User.find(filter)
      .select('-passwordHash -resetPasswordTokenHash')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, users });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:userId', async (req, res, next) => {
  try {
    const data = z
      .object({
        isActive: z.boolean().optional(),
        role: z.enum(['CUSTOMER', 'PROVIDER', 'ADMIN']).optional(),
      })
      .parse(req.body);

    const user = await User.findByIdAndUpdate(
      req.params.userId,
      { $set: data },
      { new: true },
    )
      .select('-passwordHash -resetPasswordTokenHash')
      .lean();

    if (!user) {
      throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }
    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
});

router.get('/providers', async (_req, res, next) => {
  try {
    const providers = await ProviderProfile.find()
      .populate('userId', 'name email timezone isActive')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, providers });
  } catch (err) {
    next(err);
  }
});

router.patch('/providers/:providerId/approval', async (req, res, next) => {
  try {
    const { approvalStatus } = z
      .object({ approvalStatus: z.enum(['PENDING', 'APPROVED', 'REJECTED']) })
      .parse(req.body);

    const provider = await ProviderProfile.findByIdAndUpdate(
      req.params.providerId,
      { $set: { approvalStatus } },
      { new: true },
    )
      .populate('userId', 'name email')
      .lean();

    if (!provider) {
      throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
    }
    res.json({ success: true, provider });
  } catch (err) {
    next(err);
  }
});

router.get('/bookings', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.status && req.query.status !== 'ALL') {
      filter.status = String(req.query.status);
    }

    const bookings = await Booking.find(filter)
      .populate('customerId', 'name email')
      .populate('providerId', 'displayName category')
      .sort({ startTimeUtc: -1 })
      .limit(100)
      .lean();

    res.json({ success: true, bookings });
  } catch (err) {
    next(err);
  }
});

router.get('/emails', async (_req, res, next) => {
  try {
    const emails = await EmailLog.find().sort({ sentAt: -1 }).limit(50).lean();
    res.json({ success: true, emails });
  } catch (err) {
    next(err);
  }
});

export default router;
