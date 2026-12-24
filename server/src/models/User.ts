import mongoose, { Schema, Document } from 'mongoose';

export type UserRole = 'CUSTOMER' | 'PROVIDER' | 'ADMIN';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  timezone: string;
  avatarUrl?: string;
  isActive: boolean;
  resetPasswordTokenHash?: string | null;
  resetPasswordExpiresAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['CUSTOMER', 'PROVIDER', 'ADMIN'],
      default: 'CUSTOMER',
      required: true,
    },
    timezone: { type: String, default: 'UTC', required: true },
    avatarUrl: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    resetPasswordTokenHash: { type: String, default: null },
    resetPasswordExpiresAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const User = mongoose.model<IUser>('User', userSchema);
