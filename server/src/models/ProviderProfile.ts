import mongoose, { Schema, Document, Types } from 'mongoose';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface IProviderProfile extends Document {
  userId: Types.ObjectId;
  displayName: string;
  category: string;
  bio: string;
  location: string;
  photoUrl?: string;
  timezone: string;
  approvalStatus: ApprovalStatus;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  cancelCutoffHours: number;
  rescheduleCutoffHours: number;
  lockVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const providerProfileSchema = new Schema<IProviderProfile>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    displayName: { type: String, required: true, trim: true, maxlength: 120 },
    category: {
      type: String,
      required: true,
      trim: true,
      default: 'Consultation',
      index: true,
    },
    bio: { type: String, default: '', maxlength: 1500 },
    location: { type: String, default: 'Remote / Online', maxlength: 200 },
    photoUrl: { type: String, default: '' },
    timezone: { type: String, required: true, default: 'UTC' },
    approvalStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      default: 'PENDING',
      index: true,
    },
    minNoticeMinutes: { type: Number, default: 60, min: 0, max: 10080 },
    maxAdvanceDays: { type: Number, default: 30, min: 1, max: 365 },
    cancelCutoffHours: { type: Number, default: 24, min: 0, max: 720 },
    rescheduleCutoffHours: { type: Number, default: 24, min: 0, max: 720 },
    // Optimistic/transaction lock counter incremented on slot reservations to serialize overlaps
    lockVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const ProviderProfile = mongoose.model<IProviderProfile>(
  'ProviderProfile',
  providerProfileSchema,
);
