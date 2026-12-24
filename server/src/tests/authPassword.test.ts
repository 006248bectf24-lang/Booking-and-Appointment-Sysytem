import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { env } from '../config/env';
import { EmailLog } from '../models/EmailLog';
import { User } from '../models/User';
import { strongPasswordSchema } from '../utils/passwordValidation';

describe('Password Strength, Confirm Password & Forgot/Reset Password Flow', () => {
  let replSet: MongoMemoryReplSet;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    // Disable SMTP during automated test so devResetToken is returned without touching real .env
    env.smtpHost = '';
    env.smtpUser = '';
    env.smtpPass = '';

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
    await Promise.all([User.deleteMany({}), EmailLog.deleteMany({})]);
  });

  it('rejects weak or simple passwords and accepts strong passwords', () => {
    expect(strongPasswordSchema.safeParse('simple').success).toBe(false);
    expect(strongPasswordSchema.safeParse('12345678').success).toBe(false);
    expect(strongPasswordSchema.safeParse('Abcdefgh').success).toBe(false);
    expect(strongPasswordSchema.safeParse('Abcdef12').success).toBe(false);
    expect(strongPasswordSchema.safeParse('StrongPass@2026').success).toBe(true);
  });

  it('rejects registration with weak password or mismatched confirmPassword', async () => {
    const weakRes = await request(app).post('/api/auth/register').send({
      name: 'Weak User',
      email: 'weak@test.dev',
      password: 'password123',
      confirmPassword: 'password123',
      role: 'CUSTOMER',
    });
    expect(weakRes.status).toBe(400);
    expect(weakRes.body.code).toBe('VALIDATION_ERROR');

    const mismatchRes = await request(app).post('/api/auth/register').send({
      name: 'Mismatch User',
      email: 'mismatch@test.dev',
      password: 'StrongPass@2026',
      confirmPassword: 'DifferentPass@2026',
      role: 'CUSTOMER',
    });
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.message).toMatch(/do not match/i);
  });

  it('supports full register -> forgot-password -> reset-password -> login flow', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Real User',
      email: 'user@test.dev',
      password: 'InitialPass@2026',
      confirmPassword: 'InitialPass@2026',
      role: 'CUSTOMER',
    });
    expect(reg.status).toBe(201);

    const forgot = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'user@test.dev' });
    expect(forgot.status).toBe(200);
    expect(forgot.body.devResetToken).toBeTruthy();

    const logCount = await EmailLog.countDocuments({
      to: 'user@test.dev',
      type: 'PASSWORD_RESET',
    });
    expect(logCount).toBe(1);

    // Weak reset password must be rejected
    const weakReset = await request(app).post('/api/auth/reset-password').send({
      token: forgot.body.devResetToken,
      newPassword: 'simplepassword',
      confirmPassword: 'simplepassword',
    });
    expect(weakReset.status).toBe(400);

    // Valid strong reset password succeeds
    const validReset = await request(app).post('/api/auth/reset-password').send({
      token: forgot.body.devResetToken,
      newPassword: 'NewStrongPass#2026',
      confirmPassword: 'NewStrongPass#2026',
    });
    expect(validReset.status).toBe(200);

    // Old password fails, new password succeeds
    const oldLogin = await request(app).post('/api/auth/login').send({
      email: 'user@test.dev',
      password: 'InitialPass@2026',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email: 'user@test.dev',
      password: 'NewStrongPass#2026',
    });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.token).toBeTruthy();
  });
});