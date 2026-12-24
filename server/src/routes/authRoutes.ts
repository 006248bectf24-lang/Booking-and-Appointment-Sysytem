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
import { strongPasswordSchema, verifyEmailDomainHasMx } from '../utils/passwordValidation';

const router = Router();

const registerSchema = z
  .object({
    name: z.string().min(2).max(100),
    email: z.string().email('Please enter a valid email address (e.g. yourname@gmail.com).'),
    password: strongPasswordSchema,
    confirmPassword: z.string().optional(),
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
  })
  .refine((d) => d.confirmPassword === undefined || d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const hasMx = await verifyEmailDomainHasMx(data.email);
    if (!hasMx) {
      throw new AppError(
        'Email domain does not appear to accept emails. Please use a valid email account (e.g. @gmail.com).',
        400,
        'INVALID_EMAIL_DOMAIN',
      );
    }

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
        subject: 'AppointFlow — Reset Your Password',
        text: `Hi ${user.name},\n\nWe received a request to reset your AppointFlow password.\n\nClick the link below to choose a new password (expires in 1 hour):\n${resetLink}\n\nOr paste this reset token:\n${rawToken}\n\nIf you did not request this, you can safely ignore this email.`,
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e7e5e4;border-radius:16px;">
            <h2 style="color:#0f766e;margin-top:0;">AppointFlow Password Reset</h2>
            <p>Hi <strong>${user.name}</strong>,</p>
            <p>Click the button below to reset your password. This link expires in 1 hour.</p>
            <p style="margin:24px 0;">
              <a href="${resetLink}" style="background:#0f766e;color:#ffffff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold;display:inline-block;">Reset Password</a>
            </p>
            <p style="font-size:12px;color:#64748b;">Or copy this token: <code>${rawToken}</code></p>
          </div>
        `,
        type: 'PASSWORD_RESET',
      });

      if (env.nodeEnv !== 'production' && !env.smtpHost) {
        devResetToken = rawToken;
      }
    }

    res.json({
      success: true,
      emailConfigured: Boolean(env.smtpHost && env.smtpUser),
      message:
        'If an account exists for that email, a password reset link has been sent to your inbox.',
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
        newPassword: strongPasswordSchema,
        confirmPassword: z.string().optional(),
      })
      .refine((d) => d.confirmPassword === undefined || d.newPassword === d.confirmPassword, {
        message: 'Passwords do not match.',
        path: ['confirmPassword'],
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
