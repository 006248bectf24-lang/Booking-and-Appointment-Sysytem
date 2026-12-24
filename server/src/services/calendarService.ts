import { createEvent, EventAttributes } from 'ics';
import { DateTime } from 'luxon';

export interface CalendarEventInput {
  bookingId: string;
  serviceName: string;
  providerName: string;
  providerEmail?: string;
  customerName: string;
  customerEmail?: string;
  location: string;
  notes?: string;
  startTimeUtc: Date;
  endTimeUtc: Date;
}

export function generateIcsContent(input: CalendarEventInput): Promise<string> {
  const start = DateTime.fromJSDate(input.startTimeUtc, { zone: 'utc' });
  const end = DateTime.fromJSDate(input.endTimeUtc, { zone: 'utc' });

  const event: EventAttributes = {
    uid: `${input.bookingId}@appointflow.local`,
    start: [start.year, start.month, start.day, start.hour, start.minute],
    startInputType: 'utc',
    startOutputType: 'utc',
    end: [end.year, end.month, end.day, end.hour, end.minute],
    endInputType: 'utc',
    endOutputType: 'utc',
    title: `${input.serviceName} with ${input.providerName}`,
    description: [
      `Appointment: ${input.serviceName}`,
      `Provider: ${input.providerName}`,
      `Customer: ${input.customerName}`,
      input.notes ? `Notes: ${input.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    location: input.location || 'Online',
    status: 'CONFIRMED',
    organizer: input.providerEmail
      ? { name: input.providerName, email: input.providerEmail }
      : undefined,
    attendees: input.customerEmail
      ? [{ name: input.customerName, email: input.customerEmail, rsvp: true }]
      : undefined,
  };

  return new Promise((resolve, reject) => {
    createEvent(event, (error, value) => {
      if (error || !value) {
        reject(error || new Error('Failed to generate ICS file'));
        return;
      }
      resolve(value);
    });
  });
}

export function buildGoogleCalendarUrl(input: CalendarEventInput): string {
  const fmt = (d: Date) =>
    DateTime.fromJSDate(d, { zone: 'utc' }).toFormat("yyyyMMdd'T'HHmmss'Z'");
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${input.serviceName} with ${input.providerName}`,
    dates: `${fmt(input.startTimeUtc)}/${fmt(input.endTimeUtc)}`,
    details: `Service: ${input.serviceName}\nProvider: ${input.providerName}${input.notes ? `\nNotes: ${input.notes}` : ''}`,
    location: input.location || 'Online',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
