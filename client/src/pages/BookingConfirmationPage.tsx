import { Calendar, CheckCircle2, Download, ExternalLink, MapPin } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api, downloadBookingIcs, extractErrorMessage } from '../services/api';

export function BookingConfirmationPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const { timezone } = useAuth();
  const [booking, setBooking] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bookingId) return;
    api
      .get(`/bookings/${bookingId}`)
      .then((res) => setBooking(res.data.booking))
      .catch((err) => setError(extractErrorMessage(err, 'Could not load booking')));
  }, [bookingId]);

  if (error) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center">
        <p className="text-rose-600 mb-4">{error}</p>
        <Link to="/my-bookings" className="text-indigo-600 underline text-sm">
          Go to My Bookings
        </Link>
      </div>
    );
  }

  if (!booking) {
    return <div className="max-w-xl mx-auto px-4 py-12 text-slate-500">Loading confirmation...</div>;
  }

  const displayTz = booking.customerTimezone || timezone;
  const startLocal = DateTime.fromISO(booking.startTimeUtc, { zone: displayTz });
  const endLocal = DateTime.fromISO(booking.endTimeUtc, { zone: displayTz });

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">Appointment Confirmed!</h1>
        <p className="text-sm text-slate-600 mb-6">
          A confirmation email with your calendar invite has been dispatched, and automatic
          reminders are scheduled 24h and 1h before your session.
        </p>

        <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 text-left space-y-3 mb-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-400">Status</span>
            <StatusBadge status={booking.status} />
          </div>
          <div>
            <div className="text-xs text-slate-400">Service</div>
            <div className="font-semibold text-slate-900">
              {booking.serviceNameSnapshot} ({booking.durationSnapshot} min · ${booking.priceSnapshot})
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Provider</div>
            <div className="font-semibold text-slate-900">{booking.providerId?.displayName}</div>
          </div>
          <div className="flex items-start gap-2 text-sm text-slate-700">
            <Calendar className="w-4 h-4 text-indigo-600 mt-0.5" />
            <div>
              <div className="font-semibold">
                {startLocal.toFormat('EEEE, MMMM dd, yyyy · HH:mm')} – {endLocal.toFormat('HH:mm')}
              </div>
              <div className="text-xs text-slate-500">
                Timezone: {displayTz} (UTC: {DateTime.fromISO(booking.startTimeUtc).toUTC().toFormat('HH:mm')}Z)
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <MapPin className="w-4 h-4 text-slate-400" />
            <span>{booking.providerId?.location}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
          <button
            type="button"
            onClick={() => downloadBookingIcs(booking._id)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition"
          >
            <Download className="w-4 h-4" /> Download .ics File
          </button>
          <a
            href={booking.googleCalendarUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-sm font-semibold text-indigo-700 transition"
          >
            <ExternalLink className="w-4 h-4" /> Add to Google Calendar
          </a>
        </div>

        <div className="flex items-center justify-center gap-4 text-sm">
          <Link
            to="/my-bookings"
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition"
          >
            View My Bookings
          </Link>
          <Link to="/" className="text-slate-600 hover:text-slate-900 font-medium">
            Browse More Providers
          </Link>
        </div>
      </div>
    </div>
  );
}
