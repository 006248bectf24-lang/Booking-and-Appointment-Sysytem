import mongoose, { Schema, Document, Types } from 'mongoose';

/**
 * Dedicated slot lock collection enforcing double-booking prevention at the database level.
 * The unique index on (providerId, startTimeUtc) guarantees at most one active hold or
 * confirmed booking can occupy a slot start time even under extreme concurrent requests.
 */
export interface ISlotLock extends Document {
  providerId: Types.ObjectId;
  bookingId: Types.ObjectId;
  startTimeUtc: Date;
  bufferEndTimeUtc: Date;
  expiresAt: Date | null;
  createdAt: Date;
}

const slotLockSchema = new Schema<ISlotLock>(
  {
    providerId: { type: Schema.Types.ObjectId, ref: 'ProviderProfile', required: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    startTimeUtc: { type: Date, required: true },
    bufferEndTimeUtc: { type: Date, required: true },
    expiresAt: { type: Date, default: null, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

slotLockSchema.index({ providerId: 1, startTimeUtc: 1 }, { unique: true });

export const SlotLock = mongoose.model<ISlotLock>('SlotLock', slotLockSchema);
