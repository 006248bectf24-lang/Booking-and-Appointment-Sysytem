import { Calendar, Download, ExternalLink, RefreshCw, XCircle } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingCalendar, SlotItem } from '../components/BookingCalendar';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api, downloadBookingIcs, extractErrorMessage } from '../services/api';

export function MyBookingsPage() {
  const { timezone, setTimezone } = useAuth();
  const [bookings, setBookings] = useState<any[]>([]);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<any | null>(null);
  const [newSlot, setNewSlot] = useState<SlotItem | null>(null);
  const [rescheduling, setRescheduling] = useState(false);

  const loadBookings = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/bookings/my');
      setBookings(data.bookings || []);
    } catch (err) {
      setFeedback({ type: 'err', text: extractErrorMessage(err, 'Failed to load bookings') });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const handleCancel = async (bookingId: string) => {
    setFeedback(null);
    try {
      await api.post(`/bookings/${bookingId}/cancel`, { reason: 'Cancelled by customer' });
      setFeedback({ type: 'ok', text: 'Booking cancelled and slot released.' });
      await loadBookings();
    } catch (err) {
      setFeedback({ type: 'err', text: extractErrorMessage(err, 'Unable to cancel booking') });
    }
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget || !newSlot) return;
    setRescheduling(true);
    setFeedback(null);
    try {
      await api.post(`/bookings/${rescheduleTarget._id}/reschedule`, {
        newStartTimeUtc: newSlot.startTimeUtc,
        customerTimezone: timezone,
        reason: 'Customer rescheduled',
      });
      setFeedback({ type: 'ok', text: 'Booking atomically rescheduled!' });
      setRescheduleTarget(null);
      setNewSlot(null);
      await loadBookings();
    } catch (err) {
      setFeedback({ type: 'err', text: extractErrorMessage(err, 'Reschedule failed') });
    } finally {
      setRescheduling(false);
    }
  };

  const nowMs = Date.now();
  const filtered = bookings.filter((b) => {
    const startMs = new Date(b.startTimeUtc).getTime();
    const isUpcoming =
      startMs >= nowMs && (b.status === 'CONFIRMED' || b.status === 'PENDING');
    return tab === 'upcoming' ? isUpcoming : !isUpcoming;
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Bookings</h1>
          <p className="text-sm text-slate-500">
            Manage your upcoming appointments, download calendar invites, or reschedule.
          </p>
        </div>
        <Link
          to="/"
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
        >
          + Book New Appointment
        </Link>
      </div>

      {feedback && (
        <div
          className={`mb-5 p-3.5 rounded-xl border text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 mb-6">
        <button
          onClick={() => setTab('upcoming')}
          className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition ${
            tab === 'upcoming' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Upcoming
        </button>
        <button
          onClick={() => setTab('past')}
          className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition ${
            tab === 'past' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Past & Cancelled
        </button>
      </div>

      {loading ? (
        <div className="p-8 text-center text-slate-500">Loading your appointments...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
          No {tab} appointments found.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => {
            const startLocal = DateTime.fromISO(b.startTimeUtc, { zone: timezone });
            const endLocal = DateTime.fromISO(b.endTimeUtc, { zone: timezone });
            return (
              <div
                key={b._id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={b.status} />
                    <span className="text-xs text-slate-400">#{String(b._id).slice(-6)}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    {b.serviceNameSnapshot}{' '}
                    <span className="font-normal text-slate-500">
                      with {b.providerId?.displayName || 'Provider'}
                    </span>
                  </h3>
                  <div className="flex items-center gap-2 text-sm text-slate-700">
                    <Calendar className="w-4 h-4 text-indigo-600" />
                    <span>
                      {startLocal.toFormat('EEE, MMM dd yyyy · HH:mm')} –{' '}
                      {endLocal.toFormat('HH:mm')} ({timezone})
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {b.status === 'CONFIRMED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => downloadBookingIcs(b._id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        <Download className="w-3.5 h-3.5" /> .ics
                      </button>
                      <a
                        href={b.googleCalendarUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-indigo-700"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Google Cal
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(b);
                          setNewSlot(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-700"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Reschedule
                      </button>
                    </>
                  )}
                  {(b.status === 'CONFIRMED' || b.status === 'PENDING') && (
                    <button
                      type="button"
                      onClick={() => handleCancel(b._id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Atomic Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Reschedule: {rescheduleTarget.serviceNameSnapshot}
                </h2>
                <p className="text-xs text-slate-500">
                  Atomic reschedule: your existing slot stays safe unless the new slot is locked.
                </p>
              </div>
              <button
                onClick={() => setRescheduleTarget(null)}
                className="text-sm font-semibold text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>

            <BookingCalendar
              providerId={rescheduleTarget.providerId?._id || rescheduleTarget.providerId}
              serviceId={rescheduleTarget.serviceId}
              timezone={timezone}
              onTimezoneChange={setTimezone}
              selectedSlotUtc={newSlot?.startTimeUtc || null}
              onSelectSlot={setNewSlot}
            />

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
              >
                Keep Current Slot
              </button>
              <button
                type="button"
                disabled={!newSlot || rescheduling}
                onClick={handleConfirmReschedule}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold"
              >
                {rescheduling ? 'Rescheduling...' : 'Confirm New Slot'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
