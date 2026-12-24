import { describe, expect, it } from 'vitest';
import { validateAvailabilityPayload } from '../services/availabilityValidation';
import { computeAvailableSlots } from '../services/slotGenerator';

describe('Slot Generator & Availability Validation', () => {
  const baseWeekly = [
    {
      dayOfWeek: 1, // Monday
      isAvailable: true,
      ranges: [
        { startTime: '09:00', endTime: '12:00' },
        { startTime: '13:00', endTime: '16:00' },
      ],
      breaks: [{ startTime: '10:30', endTime: '11:00', label: 'Coffee Break' }],
    },
  ];

  it('generates slots accounting for duration, buffer time, and breaks', () => {
    // 2026-12-28 is a Monday
    const slots = computeAvailableSlots({
      providerTimezone: 'UTC',
      customerTimezone: 'UTC',
      rangeStartDate: '2026-12-28',
      rangeEndDate: '2026-12-28',
      durationMinutes: 30,
      bufferMinutes: 15, // step = 45 min
      minNoticeMinutes: 0,
      maxAdvanceDays: 60,
      weeklySchedule: baseWeekly,
      exceptions: [],
      busyIntervals: [],
      nowUtc: new Date('2026-12-27T00:00:00Z'),
      includeUnavailable: true,
    });

    const availableTimes = slots.filter((s) => s.isAvailable).map((s) => s.startTimeLocal);
    // Morning 09:00-12:00 with 45m steps:
    // 09:00 (09:00-09:30) OK
    // 09:45 (09:45-10:15) OK
    // 10:30 (10:30-11:00) -> overlaps Coffee Break 10:30-11:00 -> excluded
    // 11:15 (11:15-11:45) OK
    // Afternoon 13:00-16:00 with 45m steps: 13:00, 13:45, 14:30, 15:15
    expect(availableTimes).toEqual([
      '09:00',
      '09:45',
      '11:15',
      '13:00',
      '13:45',
      '14:30',
      '15:15',
    ]);

    const breakSlot = slots.find((s) => s.startTimeLocal === '10:30');
    expect(breakSlot?.isAvailable).toBe(false);
    expect(breakSlot?.unavailableReason).toBe('BREAK');
  });

  it('excludes existing bookings (including buffer) and active holds', () => {
    const slots = computeAvailableSlots({
      providerTimezone: 'UTC',
      customerTimezone: 'UTC',
      rangeStartDate: '2026-12-28',
      rangeEndDate: '2026-12-28',
      durationMinutes: 30,
      bufferMinutes: 15,
      minNoticeMinutes: 0,
      maxAdvanceDays: 60,
      weeklySchedule: baseWeekly,
      exceptions: [],
      busyIntervals: [
        {
          startTimeUtc: new Date('2026-12-28T09:00:00Z'),
          bufferEndTimeUtc: new Date('2026-12-28T09:45:00Z'),
          reason: 'BOOKED',
        },
        {
          startTimeUtc: new Date('2026-12-28T13:00:00Z'),
          bufferEndTimeUtc: new Date('2026-12-28T13:45:00Z'),
          reason: 'HELD',
        },
      ],
      nowUtc: new Date('2026-12-27T00:00:00Z'),
      includeUnavailable: true,
    });

    expect(slots.find((s) => s.startTimeLocal === '09:00')?.unavailableReason).toBe('BOOKED');
    expect(slots.find((s) => s.startTimeLocal === '13:00')?.unavailableReason).toBe('HELD');
    expect(slots.find((s) => s.startTimeLocal === '09:45')?.isAvailable).toBe(true);
  });

  it('applies DAY_OFF and CUSTOM_HOURS date exceptions', () => {
    const dayOffSlots = computeAvailableSlots({
      providerTimezone: 'UTC',
      customerTimezone: 'UTC',
      rangeStartDate: '2026-12-28',
      rangeEndDate: '2026-12-28',
      durationMinutes: 30,
      bufferMinutes: 0,
      minNoticeMinutes: 0,
      maxAdvanceDays: 60,
      weeklySchedule: baseWeekly,
      exceptions: [
        { date: '2026-12-28', type: 'DAY_OFF', ranges: [], breaks: [], reason: 'Holiday' },
      ],
      busyIntervals: [],
      nowUtc: new Date('2026-12-27T00:00:00Z'),
    });
    expect(dayOffSlots).toHaveLength(0);

    const customSlots = computeAvailableSlots({
      providerTimezone: 'UTC',
      customerTimezone: 'UTC',
      rangeStartDate: '2026-12-28',
      rangeEndDate: '2026-12-28',
      durationMinutes: 30,
      bufferMinutes: 0,
      minNoticeMinutes: 0,
      maxAdvanceDays: 60,
      weeklySchedule: baseWeekly,
      exceptions: [
        {
          date: '2026-12-28',
          type: 'CUSTOM_HOURS',
          ranges: [{ startTime: '18:00', endTime: '19:00' }],
          breaks: [],
        },
      ],
      busyIntervals: [],
      nowUtc: new Date('2026-12-27T00:00:00Z'),
    });
    expect(customSlots.map((s) => s.startTimeLocal)).toEqual(['18:00', '18:30']);
  });

  it('converts slots accurately into customer timezone', () => {
    // 2026-12-28 09:00 UTC == 14:00 Asia/Karachi (+05:00)
    const slots = computeAvailableSlots({
      providerTimezone: 'UTC',
      customerTimezone: 'Asia/Karachi',
      rangeStartDate: '2026-12-28',
      rangeEndDate: '2026-12-28',
      durationMinutes: 60,
      bufferMinutes: 0,
      minNoticeMinutes: 0,
      maxAdvanceDays: 60,
      weeklySchedule: [
        {
          dayOfWeek: 1,
          isAvailable: true,
          ranges: [{ startTime: '09:00', endTime: '11:00' }],
          breaks: [],
        },
      ],
      exceptions: [],
      busyIntervals: [],
      nowUtc: new Date('2026-12-27T00:00:00Z'),
    });

    expect(slots.map((s) => s.startTimeLocal)).toEqual(['14:00', '15:00']);
    expect(slots[0].startTimeUtc).toBe('2026-12-28T09:00:00.000Z');
  });

  it('handles Daylight Saving Time (DST) spring-forward cleanly in America/New_York', () => {
    // 2026-03-08 (Sunday): America/New_York jumps from 01:59 EST (-05:00) to 03:00 EDT (-04:00)
    const slots = computeAvailableSlots({
      providerTimezone: 'America/New_York',
      customerTimezone: 'America/New_York',
      rangeStartDate: '2026-03-08',
      rangeEndDate: '2026-03-08',
      durationMinutes: 60,
      bufferMinutes: 0,
      minNoticeMinutes: 0,
      maxAdvanceDays: 60,
      weeklySchedule: [
        {
          dayOfWeek: 0, // Sunday
          isAvailable: true,
          ranges: [{ startTime: '01:00', endTime: '05:00' }], // only 3 real elapsed hours!
          breaks: [],
        },
      ],
      exceptions: [],
      busyIntervals: [],
      nowUtc: new Date('2026-03-01T00:00:00Z'),
    });

    // Real elapsed hours: 01:00 EST (06:00Z), 03:00 EDT (07:00Z), 04:00 EDT (08:00Z)
    expect(slots.map((s) => s.startTimeLocal)).toEqual(['01:00', '03:00', '04:00']);
    expect(slots.map((s) => s.startTimeUtc)).toEqual([
      '2026-03-08T06:00:00.000Z',
      '2026-03-08T07:00:00.000Z',
      '2026-03-08T08:00:00.000Z',
    ]);
  });

  it('handles Daylight Saving Time (DST) fall-back without duplicate UTC slots', () => {
    // 2026-11-01 (Sunday): America/New_York repeats 01:00-02:00 (05:00Z..07:00Z)
    const slots = computeAvailableSlots({
      providerTimezone: 'America/New_York',
      customerTimezone: 'UTC',
      rangeStartDate: '2026-11-01',
      rangeEndDate: '2026-11-01',
      durationMinutes: 60,
      bufferMinutes: 0,
      minNoticeMinutes: 0,
      maxAdvanceDays: 60,
      weeklySchedule: [
        {
          dayOfWeek: 0,
          isAvailable: true,
          ranges: [{ startTime: '00:00', endTime: '03:00' }],
          breaks: [],
        },
      ],
      exceptions: [],
      busyIntervals: [],
      nowUtc: new Date('2026-10-25T00:00:00Z'),
    });

    const uniqueUtc = new Set(slots.map((s) => s.startTimeUtc));
    expect(uniqueUtc.size).toBe(slots.length);
    expect(slots.length).toBeGreaterThanOrEqual(3);
  });

  it('rejects overlapping or invalid time ranges on server validation', () => {
    expect(() =>
      validateAvailabilityPayload(
        [
          {
            dayOfWeek: 1,
            isAvailable: true,
            ranges: [
              { startTime: '09:00', endTime: '13:00' },
              { startTime: '12:30', endTime: '16:00' },
            ],
            breaks: [],
          },
        ],
        [],
      ),
    ).toThrow(/Overlapping/);

    expect(() =>
      validateAvailabilityPayload(
        [
          {
            dayOfWeek: 1,
            isAvailable: true,
            ranges: [{ startTime: '14:00', endTime: '12:00' }],
            breaks: [],
          },
        ],
        [],
      ),
    ).toThrow(/Invalid/);
  });
});
