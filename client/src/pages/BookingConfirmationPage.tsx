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
        <Link to="/my-bookings" className="text-teal-700 underline text-sm">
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
      <div className="bg-white rounded-[2rem] border border-stone-200 shadow-lg overflow-hidden">
        <div className="bg-gradient-to-r from-teal-900 to-emerald-800 text-white p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-white/15 backdrop-blur text-emerald-300 flex items-center justify-center mx-auto mb-4 border border-white/20">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold mb-2">Appointment Confirmed!</h1>
          <p className="text-sm text-teal-100 max-w-md mx-auto">
            Confirmation email dispatched. Automatic 24-hour and 1-hour reminders are scheduled
            with duplicate protection.
          </p>
        </div>

        <div className="p-8 space-y-6">
          <div className="bg-stone-50 rounded-2xl border border-stone-200 p-5 text-left space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Booking Status
              </span>
              <StatusBadge status={booking.status} />
            </div>
            <div>
              <div className="text-xs text-slate-400">Service</div>
              <div className="font-bold text-slate-900">
                {booking.serviceNameSnapshot} ({booking.durationSnapshot} min · $
                {booking.priceSnapshot})
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Provider</div>
              <div className="font-bold text-slate-900">{booking.providerId?.displayName}</div>
            </div>
            <div className="flex items-start gap-2.5 text-sm text-slate-700 pt-1">
              <Calendar className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
              <div>
                <div className="font-bold text-slate-900">
                  {startLocal.toFormat('EEEE, MMMM dd, yyyy · HH:mm')} –{' '}
                  {endLocal.toFormat('HH:mm')}
                </div>
                <div className="text-xs text-slate-500">
                  Timezone: {displayTz} (UTC:{' '}
                  {DateTime.fromISO(booking.startTimeUtc).toUTC().toFormat('HH:mm')}Z)
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 text-sm text-slate-600">
              <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{booking.providerId?.location}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => downloadBookingIcs(booking._id)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl border border-stone-200 bg-white hover:bg-stone-50 text-sm font-bold text-slate-800 transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-teal-700" /> Download .ics File
            </button>
            <a
              href={booking.googleCalendarUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-sm font-bold text-teal-900 transition"
            >
              <ExternalLink className="w-4 h-4" /> Add to Google Calendar
            </a>
          </div>

          <div className="flex items-center justify-center gap-5 text-sm pt-2 border-t border-stone-100">
            <Link
              to="/my-bookings"
              className="px-6 py-2.5 rounded-full bg-teal-900 hover:bg-teal-800 text-white font-semibold transition"
            >
              View My Bookings
            </Link>
            <Link to="/" className="text-slate-600 hover:text-teal-800 font-semibold">
              Browse More Providers
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
