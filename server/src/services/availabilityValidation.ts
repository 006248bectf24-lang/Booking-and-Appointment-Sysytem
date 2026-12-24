import { DateException, TimeRange, WeeklyDayRule } from '../models/AvailabilityRule';
import { AppError } from '../utils/errors';

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function parseTimeToMinutes(timeStr: string): number {
  const match = TIME_REGEX.exec(timeStr);
  if (!match) {
    throw new AppError(`Invalid time format "${timeStr}". Expected HH:mm (24-hour).`, 400, 'INVALID_TIME');
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Validates that each range has start < end and no two ranges overlap each other.
 */
export function validateNonOverlappingRanges(ranges: TimeRange[], label: string): void {
  const parsed = ranges.map((r) => {
    const start = parseTimeToMinutes(r.startTime);
    const end = parseTimeToMinutes(r.endTime);
    if (start >= end) {
      throw new AppError(
        `Invalid ${label} range ${r.startTime}-${r.endTime}: start time must be earlier than end time.`,
        400,
        'INVALID_RANGE',
      );
    }
    return { start, end, raw: r };
  });

  parsed.sort((a, b) => a.start - b.start);
  for (let i = 1; i < parsed.length; i += 1) {
    if (parsed[i].start < parsed[i - 1].end) {
      throw new AppError(
        `Overlapping ${label} ranges detected: ${parsed[i - 1].raw.startTime}-${parsed[i - 1].raw.endTime} and ${parsed[i].raw.startTime}-${parsed[i].raw.endTime}.`,
        400,
        'OVERLAPPING_RANGES',
      );
    }
  }
}

export function validateAvailabilityPayload(
  weeklySchedule: WeeklyDayRule[],
  exceptions: DateException[],
): void {
  const seenDays = new Set<number>();
  for (const day of weeklySchedule) {
    if (day.dayOfWeek < 0 || day.dayOfWeek > 6 || !Number.isInteger(day.dayOfWeek)) {
      throw new AppError(`Invalid dayOfWeek: ${day.dayOfWeek}`, 400, 'INVALID_DAY');
    }
    if (seenDays.has(day.dayOfWeek)) {
      throw new AppError(`Duplicate weekly schedule entry for day ${day.dayOfWeek}`, 400, 'DUPLICATE_DAY');
    }
    seenDays.add(day.dayOfWeek);

    validateNonOverlappingRanges(day.ranges || [], `day ${day.dayOfWeek} working`);
    validateNonOverlappingRanges(day.breaks || [], `day ${day.dayOfWeek} break`);
  }

  const seenDates = new Set<string>();
  for (const ex of exceptions) {
    if (!DATE_REGEX.test(ex.date)) {
      throw new AppError(`Invalid exception date "${ex.date}". Expected YYYY-MM-DD.`, 400, 'INVALID_DATE');
    }
    if (seenDates.has(ex.date)) {
      throw new AppError(`Duplicate exception for date ${ex.date}`, 400, 'DUPLICATE_DATE');
    }
    seenDates.add(ex.date);

    if (ex.type === 'CUSTOM_HOURS') {
      validateNonOverlappingRanges(ex.ranges || [], `exception ${ex.date} working`);
      validateNonOverlappingRanges(ex.breaks || [], `exception ${ex.date} break`);
    }
  }
}
