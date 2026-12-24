import cron from 'node-cron';
import { DateTime } from 'luxon';
import { Booking } from '../models/Booking';
import { ProviderProfile } from '../models/ProviderProfile';
import { User } from '../models/User';
import { releaseExpiredHolds } from '../services/bookingService';
import { sendEmail } from '../services/emailService';
import { Types } from 'mongoose';

/**
 * Sends 24-hour and 1-hour appointment reminder emails without duplicates.
 * Uses atomic conditional updates (reminder24hSentAt / reminder1hSentAt === null)
 * plus a unique partial index in EmailLog so concurrent job runs cannot double-send.
 */
export async function processDueReminders(nowUtc: Date = new Date()): Promise<{
  sent24h: number;
  sent1h: number;
}> {
  let sent24h = 0;
  let sent1h = 0;

  // 24h window: appointments starting between 23h and 24.5h from now
  const win24Start = new Date(nowUtc.getTime() + 23 * 3_600_000);
  const win24End = new Date(nowUtc.getTime() + 24.5 * 3_600_000);

  const due24h = await Booking.find({
    status: 'CONFIRMED',
    reminder24hSentAt: null,
    startTimeUtc: { $gte: win24Start, $lte: win24End },
  }).lean();

  for (const b of due24h) {
    const claimed = await Booking.findOneAndUpdate(
      { _id: b._id, reminder24hSentAt: null, status: 'CONFIRMED' },
      { $set: { reminder24hSentAt: nowUtc } },
      { new: true },
    ).lean();
    if (!claimed) continue;

    const [customer, provider] = await Promise.all([
      User.findById(b.customerId).lean(),
      ProviderProfile.findById(b.providerId).lean(),
    ]);
    if (!customer || !provider) continue;

    const tz = b.customerTimezone || customer.timezone || 'UTC';
    const localTime = DateTime.fromJSDate(new Date(b.startTimeUtc), { zone: tz }).toFormat(
      'EEE, MMM dd yyyy HH:mm ZZZZ',
    );

    await sendEmail({
      to: customer.email,
      subject: `24-Hour Reminder: ${b.serviceNameSnapshot} with ${provider.displayName}`,
      text: `Hi ${customer.name},\n\nReminder: you have an appointment for "${b.serviceNameSnapshot}" with ${provider.displayName} tomorrow at ${localTime}.\nLocation: ${provider.location}`,
      type: 'REMINDER_24H',
      bookingId: b._id as Types.ObjectId,
    });
    sent24h += 1;
  }

  // 1h window: appointments starting between 15m and 75m from now
  const win1Start = new Date(nowUtc.getTime() + 15 * 60_000);
  const win1End = new Date(nowUtc.getTime() + 75 * 60_000);

  const due1h = await Booking.find({
    status: 'CONFIRMED',
    reminder1hSentAt: null,
    startTimeUtc: { $gte: win1Start, $lte: win1End },
  }).lean();

  for (const b of due1h) {
    const claimed = await Booking.findOneAndUpdate(
      { _id: b._id, reminder1hSentAt: null, status: 'CONFIRMED' },
      { $set: { reminder1hSentAt: nowUtc } },
      { new: true },
    ).lean();
    if (!claimed) continue;

    const [customer, provider] = await Promise.all([
      User.findById(b.customerId).lean(),
      ProviderProfile.findById(b.providerId).lean(),
    ]);
    if (!customer || !provider) continue;

    const tz = b.customerTimezone || customer.timezone || 'UTC';
    const localTime = DateTime.fromJSDate(new Date(b.startTimeUtc), { zone: tz }).toFormat(
      'HH:mm ZZZZ',
    );

    await sendEmail({
      to: customer.email,
      subject: `1-Hour Reminder: ${b.serviceNameSnapshot} with ${provider.displayName}`,
      text: `Hi ${customer.name},\n\nYour appointment for "${b.serviceNameSnapshot}" with ${provider.displayName} starts soon at ${localTime}.\nLocation: ${provider.location}`,
      type: 'REMINDER_1H',
      bookingId: b._id as Types.ObjectId,
    });
    sent1h += 1;
  }

  return { sent24h, sent1h };
}

export async function runMaintenanceJobs(): Promise<{
  releasedHolds: number;
  sent24h: number;
  sent1h: number;
}> {
  const releasedHolds = await releaseExpiredHolds();
  const { sent24h, sent1h } = await processDueReminders();
  return { releasedHolds, sent24h, sent1h };
}

let scheduledTask: cron.ScheduledTask | null = null;

export function startBackgroundScheduler(): void {
  if (scheduledTask) return;

  // Runs every minute to release expired holds and dispatch due 24h / 1h reminders
  scheduledTask = cron.schedule('* * * * *', async () => {
    try {
      await runMaintenanceJobs();
    } catch (err) {
      console.error('[Scheduler] Background job error:', err);
    }
  });
}

export function stopBackgroundScheduler(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}
