import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { EmailLog, EmailType } from '../models/EmailLog';
import { Types } from 'mongoose';

let cachedTransporter: nodemailer.Transporter | null = null;

async function getTransporter(): Promise<nodemailer.Transporter | null> {
  if (cachedTransporter) return cachedTransporter;

  if (env.smtpHost && env.smtpUser && env.smtpPass) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
    return cachedTransporter;
  }

  return null;
}

export interface SendEmailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
  type: EmailType;
  bookingId?: Types.ObjectId | string | null;
  icsAttachment?: { filename: string; content: string };
}

/**
 * Dispatches transactional emails via SMTP if configured, otherwise logs locally
 * into EmailLog so notifications remain testable and auditable without external SMTP keys.
 */
export async function sendEmail(opts: SendEmailOptions): Promise<void> {
  const transporter = await getTransporter();
  let status: 'SENT' | 'LOGGED_LOCAL' | 'FAILED' = 'LOGGED_LOCAL';
  let previewUrl = '';

  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: env.smtpFrom,
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
        html: opts.html || `<pre style="font-family:sans-serif">${opts.text}</pre>`,
        attachments: opts.icsAttachment
          ? [
              {
                filename: opts.icsAttachment.filename,
                content: opts.icsAttachment.content,
                contentType: 'text/calendar; charset=utf-8; method=PUBLISH',
              },
            ]
          : undefined,
      });
      status = 'SENT';
      previewUrl = nodemailer.getTestMessageUrl(info) || '';
    } catch (err) {
      console.error('[EmailService] Failed to send SMTP email:', err);
      status = 'FAILED';
    }
  } else if (env.nodeEnv !== 'test') {
    console.log(`[EmailService:LOCAL] To=${opts.to} | Type=${opts.type} | Subject=${opts.subject}`);
  }

  try {
    await EmailLog.create({
      to: opts.to,
      subject: opts.subject,
      type: opts.type,
      bookingId: opts.bookingId || null,
      status,
      previewUrl,
      bodyText: opts.text,
      sentAt: new Date(),
    });
  } catch (err: any) {
    // Ignore duplicate reminder log key errors (idempotency guard)
    if (err?.code !== 11000) {
      console.error('[EmailService] Failed to persist EmailLog:', err);
    }
  }
}
