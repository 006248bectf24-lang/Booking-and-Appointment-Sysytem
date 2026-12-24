import { DateTime, Interval } from 'luxon';
import { DateException, TimeRange, WeeklyDayRule } from '../models/AvailabilityRule';

export interface BusyIntervalInput {
  startTimeUtc: Date;
  bufferEndTimeUtc: Date;
  reason?: 'BOOKED' | 'HELD';
}

export interface SlotGenerationInput {
  providerTimezone: string;
  customerTimezone: string;
  rangeStartDate: string; // "YYYY-MM-DD" in customerTimezone (or providerTimezone)
  rangeEndDate: string; // "YYYY-MM-DD"
  durationMinutes: number;
  bufferMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  weeklySchedule: WeeklyDayRule[];
  exceptions: DateException[];
  busyIntervals: BusyIntervalInput[];
  nowUtc?: Date;
  includeUnavailable?: boolean;
}

export interface GeneratedSlot {
  startTimeUtc: string;
  endTimeUtc: string;
  bufferEndTimeUtc: string;
  startTimeLocal: string;
  endTimeLocal: string;
  dateLocal: string;
  isAvailable: boolean;
  unavailableReason?: 'BOOKED' | 'HELD' | 'BREAK' | 'NOTICE_WINDOW' | 'ADVANCE_LIMIT';
}

/**
 * Converts a provider-local calendar date ("YYYY-MM-DD") and "HH:mm" time into a Luxon DateTime
 * in the provider's IANA timezone, accurately resolving Daylight Saving Time transitions.
 */
function toProviderDateTime(dateIso: string, hhmm: string, zone: string): DateTime {
  const [year, month, day] = dateIso.split('-').map(Number);
  const [hour, minute] = hhmm.split(':').map(Number);
  return DateTime.fromObject({ year, month, day, hour, minute, second: 0, millisecond: 0 }, { zone });
}

function buildIntervalsForDate(
  dateIso: string,
  ranges: TimeRange[],
  zone: string,
): Interval[] {
  const intervals: Interval[] = [];
  for (const r of ranges) {
    const start = toProviderDateTime(dateIso, r.startTime, zone);
    const end = toProviderDateTime(dateIso, r.endTime, zone);
    if (start.isValid && end.isValid && end.toMillis() > start.toMillis()) {
      intervals.push(Interval.fromDateTimes(start, end));
    }
  }
  return intervals;
}

/**
 * Pure slot-generation algorithm:
 * 1. Iterates each provider-local day overlapping the requested customer date window
 *    (padded by +/- 1 day to account for timezone offsets).
 * 2. Applies one-time exceptions (DAY_OFF / CUSTOM_HOURS) over the weekly schedule.
 * 3. Steps across each open working range in (duration + buffer) increments using real
 *    elapsed UTC milliseconds so DST spring-forward / fall-back never creates duplicate or invalid slots.
 * 4. Excludes breaks, active bookings, temporary holds, minimum notice, and advance-window limits.
 * 5. Formats output timestamps in both UTC (for storage/booking) and customerTimezone (for display).
 */
export function computeAvailableSlots(input: SlotGenerationInput): GeneratedSlot[] {
  const {
    providerTimezone,
    customerTimezone,
    rangeStartDate,
    rangeEndDate,
    durationMinutes,
    bufferMinutes,
    minNoticeMinutes,
    maxAdvanceDays,
    weeklySchedule,
    exceptions,
    busyIntervals,
    nowUtc = new Date(),
    includeUnavailable = false,
  } = input;

  const stepMinutes = durationMinutes + bufferMinutes;
  if (durationMinutes <= 0 || stepMinutes <= 0) {
    return [];
  }

  const nowDt = DateTime.fromJSDate(nowUtc, { zone: 'utc' });
  const minBookableMs = nowDt.plus({ minutes: minNoticeMinutes }).toMillis();
  const maxBookableMs = nowDt.plus({ days: maxAdvanceDays }).toMillis();

  // Compute the requested customer local range in UTC bounds
  const customerRangeStart = DateTime.fromISO(rangeStartDate, { zone: customerTimezone }).startOf('day');
  const customerRangeEnd = DateTime.fromISO(rangeEndDate, { zone: customerTimezone }).endOf('day');
  if (!customerRangeStart.isValid || !customerRangeEnd.isValid) {
    return [];
  }

  // Pad provider calendar scan by 1 day on each side to cover any timezone offset up to +/-24h
  const providerScanStart = customerRangeStart.setZone(providerTimezone).minus({ days: 1 }).startOf('day');
  const providerScanEnd = customerRangeEnd.setZone(providerTimezone).plus({ days: 1 }).startOf('day');

  const weeklyMap = new Map<number, WeeklyDayRule>();
  for (const rule of weeklySchedule) {
    weeklyMap.set(rule.dayOfWeek, rule);
  }

  const exceptionMap = new Map<string, DateException>();
  for (const ex of exceptions) {
    exceptionMap.set(ex.date, ex);
  }

  const normalizedBusy = busyIntervals.map((b) => ({
    startMs: b.startTimeUtc.getTime(),
    endMs: b.bufferEndTimeUtc.getTime(),
    reason: b.reason || ('BOOKED' as const),
  }));

  const slots: GeneratedSlot[] = [];
  const seenStartUtc = new Set<number>();

  let cursorDay = providerScanStart;
  while (cursorDay.toMillis() <= providerScanEnd.toMillis()) {
    const providerDateIso = cursorDay.toISODate()!;
    // Luxon weekday: 1 (Mon) .. 7 (Sun) -> convert to JS 0 (Sun) .. 6 (Sat)
    const jsDayOfWeek = cursorDay.weekday % 7;

    const exception = exceptionMap.get(providerDateIso);
    let workingRanges: TimeRange[] = [];
    let breakRanges: TimeRange[] = [];

    if (exception) {
      if (exception.type === 'CUSTOM_HOURS') {
        workingRanges = exception.ranges;
        breakRanges = exception.breaks;
      }
      // DAY_OFF leaves workingRanges empty
    } else {
      const rule = weeklyMap.get(jsDayOfWeek);
      if (rule && rule.isAvailable) {
        workingRanges = rule.ranges;
        breakRanges = rule.breaks;
      }
    }

    if (workingRanges.length > 0) {
      const workIntervals = buildIntervalsForDate(providerDateIso, workingRanges, providerTimezone);
      const breakIntervals = buildIntervalsForDate(providerDateIso, breakRanges, providerTimezone);

      for (const workInterval of workIntervals) {
        let slotStartMs = workInterval.start!.toMillis();
        const workEndMs = workInterval.end!.toMillis();

        // Service duration itself must finish within the open working range
        while (slotStartMs + durationMinutes * 60_000 <= workEndMs) {
          const slotEndMs = slotStartMs + durationMinutes * 60_000;
          const slotBufferEndMs = slotStartMs + stepMinutes * 60_000;

          if (!seenStartUtc.has(slotStartMs)) {
            seenStartUtc.add(slotStartMs);

            const customerStartDt = DateTime.fromMillis(slotStartMs, { zone: customerTimezone });
            // Only return slots whose local start falls within the requested customer date window
            if (
              customerStartDt.toMillis() >= customerRangeStart.toMillis() &&
              customerStartDt.toMillis() <= customerRangeEnd.toMillis()
            ) {
              const customerEndDt = DateTime.fromMillis(slotEndMs, { zone: customerTimezone });
              let unavailableReason: GeneratedSlot['unavailableReason'];

              // 1. Check break overlap against [slotStart, slotEnd)
              const overlapsBreak = breakIntervals.some((brk) => {
                const brkStart = brk.start!.toMillis();
                const brkEnd = brk.end!.toMillis();
                return slotStartMs < brkEnd && slotEndMs > brkStart;
              });
              if (overlapsBreak) {
                unavailableReason = 'BREAK';
              }

              // 2. Check notice & advance booking window
              if (!unavailableReason && slotStartMs < minBookableMs) {
                unavailableReason = 'NOTICE_WINDOW';
              }
              if (!unavailableReason && slotStartMs > maxBookableMs) {
                unavailableReason = 'ADVANCE_LIMIT';
              }

              // 3. Check existing bookings / active holds against [slotStart, slotBufferEnd)
              if (!unavailableReason) {
                const conflict = normalizedBusy.find(
                  (busy) => slotStartMs < busy.endMs && slotBufferEndMs > busy.startMs,
                );
                if (conflict) {
                  unavailableReason = conflict.reason;
                }
              }

              const isAvailable = !unavailableReason;
              if (isAvailable || includeUnavailable) {
                slots.push({
                  startTimeUtc: new Date(slotStartMs).toISOString(),
                  endTimeUtc: new Date(slotEndMs).toISOString(),
                  bufferEndTimeUtc: new Date(slotBufferEndMs).toISOString(),
                  startTimeLocal: customerStartDt.toFormat('HH:mm'),
                  endTimeLocal: customerEndDt.toFormat('HH:mm'),
                  dateLocal: customerStartDt.toISODate()!,
                  isAvailable,
                  ...(unavailableReason ? { unavailableReason } : {}),
                });
              }
            }
          }

          // Advance by real elapsed (duration + buffer) minutes so DST transitions stay monotonic
          slotStartMs += stepMinutes * 60_000;
        }
      }
    }

    cursorDay = cursorDay.plus({ days: 1 });
  }

  slots.sort((a, b) => Date.parse(a.startTimeUtc) - Date.parse(b.startTimeUtc));
  return slots;
}
