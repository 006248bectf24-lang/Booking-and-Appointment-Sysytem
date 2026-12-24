import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { requireAuth, signAuthToken } from '../middleware/auth';
import { AvailabilityRule } from '../models/AvailabilityRule';
import { ProviderProfile } from '../models/ProviderProfile';
import { User } from '../models/User';
import { sendEmail } from '../services/emailService';
import { AppError } from '../utils/errors';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  role: z.enum(['CUSTOMER', 'PROVIDER']).default('CUSTOMER'),
  timezone: z.string().min(1).default('UTC'),
  providerDetails: z
    .object({
      displayName: z.string().min(2).max(120).optional(),
      category: z.string().min(2).max(80).optional(),
      bio: z.string().max(1500).optional(),
      location: z.string().max(200).optional(),
    })
    .optional(),
});

router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const existing = await User.findOne({ email: data.email.toLowerCase() }).lean();
    if (existing) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await User.create({
      name: data.name,
      email: data.email.toLowerCase(),
      passwordHash,
      role: data.role,
      timezone: data.timezone,
    });

    let providerProfile = null;
    if (data.role === 'PROVIDER') {
      providerProfile = await ProviderProfile.create({
        userId: user._id,
        displayName: data.providerDetails?.displayName || data.name,
        category: data.providerDetails?.category || 'Consultation',
        bio: data.providerDetails?.bio || '',
        location: data.providerDetails?.location || 'Online',
        timezone: data.timezone,
        approvalStatus: 'PENDING',
      });

      await AvailabilityRule.create({
        providerId: providerProfile._id,
        weeklySchedule: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
          dayOfWeek,
          isAvailable: true,
          ranges: [{ startTime: '09:00', endTime: '17:00' }],
          breaks: [{ startTime: '12:00', endTime: '13:00', label: 'Lunch' }],
        })),
        exceptions: [],
      });
    }

    const token = signAuthToken({
      id: String(user._id),
      email: user.email,
      role: user.role,
    });

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        timezone: user.timezone,
        avatarUrl: user.avatarUrl,
      },
      providerProfile,
    });
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email.toLowerCase() });
    if (!user || !user.isActive) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const providerProfile =
      user.role === 'PROVIDER'
        ? await ProviderProfile.findOne({ userId: user._id }).lean()
        : null;

    const token = signAuthToken({
      id: String(user._id),
      email: user.email,
      role: user.role,
    });

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        timezone: user.timezone,
        avatarUrl: user.avatarUrl,
      },
      providerProfile,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await User.findOne({ email: email.toLowerCase() });

    let devResetToken: string | undefined;
    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      user.resetPasswordTokenHash = tokenHash;
      user.resetPasswordExpiresAt = new Date(Date.now() + 60 * 60_000);
      await user.save();

      const resetLink = `${env.clientUrl}/reset-password?token=${rawToken}`;
      await sendEmail({
        to: user.email,
        subject: 'AppointFlow Password Reset',
        text: `Hi ${user.name},\n\nUse this link to reset your password (expires in 1 hour):\n${resetLink}\n\nToken: ${rawToken}`,
        type: 'PASSWORD_RESET',
      });

      if (env.nodeEnv !== 'production') {
        devResetToken = rawToken;
      }
    }

    res.json({
      success: true,
      message: 'If an account exists for that email, a password reset link has been sent.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, newPassword } = z
      .object({
        token: z.string().min(10),
        newPassword: z.string().min(6).max(100),
      })
      .parse(req.body);

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      throw new AppError('Reset token is invalid or has expired.', 400, 'INVALID_RESET_TOKEN');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    await user.save();

    res.json({ success: true, message: 'Password has been reset successfully.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user!.id).select('-passwordHash').lean();
    const providerProfile =
      user?.role === 'PROVIDER'
        ? await ProviderProfile.findOne({ userId: user._id }).lean()
        : null;

    res.json({
      success: true,
      user: user
        ? {
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            timezone: user.timezone,
            avatarUrl: user.avatarUrl,
          }
        : null,
      providerProfile,
    });
  } catch (err) {
    next(err);
  }
});

const updateProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  avatarUrl: z.string().max(500).optional(),
  timezone: z.string().min(1).optional(),
});

router.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const data = updateProfileSchema.parse(req.body);
    const user = await User.findByIdAndUpdate(
      req.user!.id,
      { $set: data },
      { new: true, runValidators: true },
    )
      .select('-passwordHash')
      .lean();

    res.json({
      success: true,
      user: user
        ? {
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            timezone: user.timezone,
            avatarUrl: user.avatarUrl,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
