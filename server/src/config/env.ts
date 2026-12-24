import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/booking_system',
  jwtSecret: process.env.JWT_SECRET || 'dev-booking-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  holdDurationMinutes: Number(process.env.HOLD_DURATION_MINUTES) || 5,
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || 'AppointFlow <no-reply@appointflow.local>',
  cronSecret: process.env.CRON_SECRET || 'dev-cron-secret',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@appointflow.dev',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin123!',
};