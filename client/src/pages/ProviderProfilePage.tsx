import { ArrowLeft, CheckCircle2, Clock, MapPin, ShieldAlert, Timer } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BookingCalendar, SlotItem } from '../components/BookingCalendar';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';

interface ServiceItem {
  _id: string;
  name: string;
  description: string;
  durationMinutes: number;
  bufferMinutes: number;
  price: number;
}

interface ProviderDetail {
  _id: string;
  displayName: string;
  category: string;
  bio: string;
  location: string;
  photoUrl?: string;
  timezone: string;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  cancelCutoffHours: number;
  rescheduleCutoffHours: number;
}

export function ProviderProfilePage() {
  const { providerId } = useParams<{ providerId: string }>();
  const { user, timezone, setTimezone } = useAuth();
  const navigate = useNavigate();

  const [provider, setProvider] = useState<ProviderDetail | null>(null);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);
  const [heldBooking, setHeldBooking] = useState<{
    _id: string;
    holdExpiresAt: string;
    startTimeUtc: string;
  } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!providerId) return;
    setLoading(true);
    api
      .get(`/providers/${providerId}`)
      .then((res) => {
        setProvider(res.data.provider);
        const srvs: ServiceItem[] = res.data.services || [];
        setServices(srvs);
        if (srvs.length > 0) setSelectedServiceId(srvs[0]._id);
      })
      .catch((err) => setError(extractErrorMessage(err, 'Provider not found')))
      .finally(() => setLoading(false));
  }, [providerId]);

  // Countdown timer for active temporary slot hold
  useEffect(() => {
    if (!heldBooking?.holdExpiresAt) return;
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(heldBooking.holdExpiresAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(diff);
      if (diff === 0) {
        setHeldBooking(null);
        setSelectedSlot(null);
        setError('Temporary slot hold expired. Please select a slot again.');
      }
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [heldBooking]);

  const selectedService = services.find((s) => s._id === selectedServiceId) || null;

  const handleHoldSlot = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role !== 'CUSTOMER') {
      setError('Please sign in with a Customer account to book an appointment.');
      return;
    }
    if (!selectedSlot || !providerId || !selectedServiceId) return;

    setSubmitting(true);
    setError('');
    try {
      const { data } = await api.post('/bookings/hold', {
        providerId,
        serviceId: selectedServiceId,
        startTimeUtc: selectedSlot.startTimeUtc,
        customerTimezone: timezone,
        notes,
      });
      setHeldBooking(data.booking);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not hold this slot. It may have just been booked.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmBooking = async () => {
    if (!heldBooking) return;
    setSubmitting(true);
    setError('');
    try {
      const { data } = await api.post(`/bookings/${heldBooking._id}/confirm`, { notes });
      navigate(`/bookings/${data.booking._id}/confirmation`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not confirm booking'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-slate-500">Loading provider...</div>;
  }

  if (!provider) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <p className="text-rose-600 font-semibold mb-4">{error || 'Provider not found'}</p>
        <Link to="/" className="text-indigo-600 hover:underline text-sm font-medium">
          Return to directory
        </Link>
      </div>
    );
  }

  const formattedHoldTime = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Providers
      </Link>

      {/* Provider Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm mb-8 flex flex-col md:flex-row gap-6 items-start">
        <img
          src={
            provider.photoUrl ||
            `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(provider.displayName)}`
          }
          alt={provider.displayName}
          className="w-24 h-24 rounded-2xl object-cover border border-slate-200 shrink-0"
        />
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="px-3 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
              {provider.category}
            </span>
            <span className="text-xs text-slate-500">
              Free cancel/reschedule up to {provider.cancelCutoffHours}h before
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2">
            {provider.displayName}
          </h1>
          <p className="text-slate-600 text-sm mb-4 max-w-3xl">{provider.bio}</p>
          <div className="flex flex-wrap gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400" /> {provider.location}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-400" /> Provider timezone: {provider.timezone}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Services List */}
        <div className="lg:col-span-4 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">1. Choose a Service</h2>
          {services.length === 0 ? (
            <div className="p-6 bg-white rounded-2xl border border-slate-200 text-sm text-slate-500">
              This provider has no active services yet.
            </div>
          ) : (
            <div className="space-y-3">
              {services.map((srv) => {
                const active = srv._id === selectedServiceId;
                return (
                  <button
                    key={srv._id}
                    type="button"
                    onClick={() => {
                      setSelectedServiceId(srv._id);
                      setSelectedSlot(null);
                      setHeldBooking(null);
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition ${
                      active
                        ? 'bg-indigo-50/70 border-indigo-600 ring-1 ring-indigo-600'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className="font-semibold text-slate-900">{srv.name}</span>
                      <span className="font-bold text-indigo-700">${srv.price}</span>
                    </div>
                    {srv.description && (
                      <p className="text-xs text-slate-600 mb-2">{srv.description}</p>
                    )}
                    <div className="text-xs text-slate-500">
                      Duration: <strong>{srv.durationMinutes} min</strong>
                      {srv.bufferMinutes > 0 && ` (+${srv.bufferMinutes}m buffer)`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Selection & Hold Confirmation Box */}
          {selectedService && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <h3 className="font-bold text-slate-900 text-base">3. Reserve & Confirm</h3>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {!selectedSlot && !heldBooking && (
                <p className="text-xs text-slate-500">
                  Pick any open time slot from the calendar to hold it for 5 minutes.
                </p>
              )}

              {selectedSlot && !heldBooking && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="font-semibold text-slate-800">{selectedService.name}</div>
                    <div className="text-slate-600">
                      {DateTime.fromISO(selectedSlot.startTimeUtc, { zone: timezone }).toFormat(
                        'EEE, MMM dd yyyy · HH:mm',
                      )}{' '}
                      ({timezone})
                    </div>
                    <div className="text-slate-500">Price: ${selectedService.price}</div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Notes for provider (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Any symptoms, goals, or meeting link notes..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleHoldSlot}
                    className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition"
                  >
                    {submitting ? 'Acquiring Lock...' : 'Hold Slot (5 min)'}
                  </button>
                </div>
              )}

              {heldBooking && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1.5">
                        <Timer className="w-4 h-4" /> Slot Held Temporarily
                      </span>
                      <span className="font-mono text-sm">{formattedHoldTime}</span>
                    </div>
                    <p>
                      Complete confirmation before the timer expires, or the hold will auto-release.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmBooking}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {submitting ? 'Confirming...' : 'Confirm Appointment'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Interactive Day/Week Calendar */}
        <div className="lg:col-span-8 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">2. Pick an Available Slot</h2>
          {selectedServiceId ? (
            <BookingCalendar
              providerId={provider._id}
              serviceId={selectedServiceId}
              timezone={timezone}
              onTimezoneChange={setTimezone}
              selectedSlotUtc={selectedSlot?.startTimeUtc || null}
              onSelectSlot={(slot) => {
                setHeldBooking(null);
                setError('');
                setSelectedSlot(slot);
              }}
            />
          ) : (
            <div className="p-8 bg-white rounded-2xl border border-slate-200 text-sm text-slate-500">
              Select a service to view availability.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
