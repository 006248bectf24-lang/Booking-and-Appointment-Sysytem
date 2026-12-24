import mongoose, { Schema, Document, Types } from 'mongoose';

export interface TimeRange {
  startTime: string; // "HH:mm" in provider's timezone
  endTime: string; // "HH:mm" in provider's timezone
  label?: string;
}

export interface WeeklyDayRule {
  dayOfWeek: number; // 0 (Sunday) through 6 (Saturday)
  isAvailable: boolean;
  ranges: TimeRange[];
  breaks: TimeRange[];
}

export interface DateException {
  date: string; // "YYYY-MM-DD" in provider's timezone
  type: 'DAY_OFF' | 'CUSTOM_HOURS';
  ranges: TimeRange[];
  breaks: TimeRange[];
  reason?: string;
}

export interface IAvailabilityRule extends Document {
  providerId: Types.ObjectId;
  weeklySchedule: WeeklyDayRule[];
  exceptions: DateException[];
  createdAt: Date;
  updatedAt: Date;
}

const timeRangeSchema = new Schema<TimeRange>(
  {
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    label: { type: String, default: '' },
  },
  { _id: false },
);

const weeklyDaySchema = new Schema<WeeklyDayRule>(
  {
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
    isAvailable: { type: Boolean, default: false },
    ranges: { type: [timeRangeSchema], default: [] },
    breaks: { type: [timeRangeSchema], default: [] },
  },
  { _id: false },
);

const exceptionSchema = new Schema<DateException>(
  {
    date: { type: String, required: true },
    type: { type: String, enum: ['DAY_OFF', 'CUSTOM_HOURS'], required: true },
    ranges: { type: [timeRangeSchema], default: [] },
    breaks: { type: [timeRangeSchema], default: [] },
    reason: { type: String, default: '' },
  },
  { _id: false },
);

const availabilityRuleSchema = new Schema<IAvailabilityRule>(
  {
    providerId: {
      type: Schema.Types.ObjectId,
      ref: 'ProviderProfile',
      required: true,
      unique: true,
      index: true,
    },
    weeklySchedule: { type: [weeklyDaySchema], default: [] },
    exceptions: { type: [exceptionSchema], default: [] },
  },
  { timestamps: true },
);

export const AvailabilityRule = mongoose.model<IAvailabilityRule>(
  'AvailabilityRule',
  availabilityRuleSchema,
);
