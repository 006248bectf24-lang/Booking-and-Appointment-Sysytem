import mongoose, { Schema, Document, Types } from 'mongoose';
import { UserRole } from './User';

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';

export interface StatusHistoryEntry {
  from: BookingStatus | null;
  to: BookingStatus;
  actorId: Types.ObjectId | null;
  actorRole: UserRole | 'SYSTEM';
  reason?: string;
  timestamp: Date;
}

export interface IBooking extends Document {
  providerId: Types.ObjectId;
  customerId: Types.ObjectId;
  serviceId: Types.ObjectId;
  startTimeUtc: Date;
  endTimeUtc: Date;
  bufferEndTimeUtc: Date;
  status: BookingStatus;
  holdExpiresAt: Date | null;
  customerTimezone: string;
  notes: string;
  serviceNameSnapshot: string;
  durationSnapshot: number;
  bufferSnapshot: number;
  priceSnapshot: number;
  statusHistory: StatusHistoryEntry[];
  reminder24hSentAt: Date | null;
  reminder1hSentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const statusHistorySchema = new Schema<StatusHistoryEntry>(
  {
    from: {
      type: String,
      enum: ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW', null],
      default: null,
    },
    to: {
      type: String,
      enum: ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'],
      required: true,
    },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorRole: {
      type: String,
      enum: ['CUSTOMER', 'PROVIDER', 'ADMIN', 'SYSTEM'],
      required: true,
    },
    reason: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false },
);

const bookingSchema = new Schema<IBooking>(
  {
    providerId: {
      type: Schema.Types.ObjectId,
      ref: 'ProviderProfile',
      required: true,
      index: true,
    },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
    startTimeUtc: { type: Date, required: true, index: true },
    endTimeUtc: { type: Date, required: true },
    bufferEndTimeUtc: { type: Date, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'],
      default: 'PENDING',
      required: true,
      index: true,
    },
    // Set during the temporary hold window; cleared once confirmed or cancelled
    holdExpiresAt: { type: Date, default: null, index: true },
    customerTimezone: { type: String, default: 'UTC' },
    notes: { type: String, default: '', maxlength: 1000 },
    serviceNameSnapshot: { type: String, required: true },
    durationSnapshot: { type: Number, required: true },
    bufferSnapshot: { type: Number, default: 0 },
    priceSnapshot: { type: Number, required: true },
    statusHistory: { type: [statusHistorySchema], default: [] },
    reminder24hSentAt: { type: Date, default: null },
    reminder1hSentAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Compound index for fast range queries in slot generation and reminder sweeps
bookingSchema.index({ providerId: 1, startTimeUtc: 1, bufferEndTimeUtc: 1 });
bookingSchema.index({ status: 1, startTimeUtc: 1 });

export const Booking = mongoose.model<IBooking>('Booking', bookingSchema);
