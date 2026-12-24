import mongoose, { Schema, Document, Types } from 'mongoose';

export type EmailType =
  | 'BOOKING_CONFIRMED'
  | 'BOOKING_CANCELLED'
  | 'BOOKING_RESCHEDULED'
  | 'REMINDER_24H'
  | 'REMINDER_1H'
  | 'PASSWORD_RESET';

export interface IEmailLog extends Document {
  to: string;
  subject: string;
  type: EmailType;
  bookingId?: Types.ObjectId | null;
  status: 'SENT' | 'LOGGED_LOCAL' | 'FAILED';
  previewUrl?: string;
  bodyText: string;
  sentAt: Date;
}

const emailLogSchema = new Schema<IEmailLog>(
  {
    to: { type: String, required: true, index: true },
    subject: { type: String, required: true },
    type: {
      type: String,
      enum: [
        'BOOKING_CONFIRMED',
        'BOOKING_CANCELLED',
        'BOOKING_RESCHEDULED',
        'REMINDER_24H',
        'REMINDER_1H',
        'PASSWORD_RESET',
      ],
      required: true,
    },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', default: null, index: true },
    status: { type: String, enum: ['SENT', 'LOGGED_LOCAL', 'FAILED'], required: true },
    previewUrl: { type: String, default: '' },
    bodyText: { type: String, required: true },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

// Prevent duplicate reminder logs for the same booking and reminder type
emailLogSchema.index(
  { bookingId: 1, type: 1 },
  {
    unique: true,
    partialFilterExpression: {
      bookingId: { $ne: null },
      type: { $in: ['REMINDER_24H', 'REMINDER_1H'] },
    },
  },
);

export const EmailLog = mongoose.model<IEmailLog>('EmailLog', emailLogSchema);
