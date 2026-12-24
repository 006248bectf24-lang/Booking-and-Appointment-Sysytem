import { ArrowLeft, CheckCircle2, Clock, MapPin, ShieldAlert, Sparkles, Timer } from 'lucide-react';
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

function getFallbackPhoto(category: string): string {
  const cat = category.toLowerCase();
  if (cat.includes('clinic') || cat.includes('health')) return '/images/provider-clinic.jpg';
  if (cat.includes('salon') || cat.includes('beauty')) return '/images/provider-salon.jpg';
  if (cat.includes('tutor') || cat.includes('coach')) return '/images/provider-tutor.jpg';
  return '/images/hero-lounge.jpg';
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
    return <div className="max-w-7xl mx-auto px-4 py-12 text-slate-500">Loading specialist...</div>;
  }

  if (!provider) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <p className="text-rose-600 font-semibold mb-4">{error || 'Provider not found'}</p>
        <Link to="/" className="text-teal-700 hover:underline text-sm font-medium">
          Return to directory
        </Link>
      </div>
    );
  }

  const formattedHoldTime = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;
  const holdProgressPct = Math.min(100, Math.round((secondsLeft / 300) * 100));
  const photo = provider.photoUrl || getFallbackPhoto(provider.category);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-teal-800 mb-6 transition"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Directory
      </Link>

      {/* Editorial Provider Header Banner */}
      <div className="bg-white rounded-3xl border border-stone-200 overflow-hidden shadow-sm mb-8">
        <div className="h-32 sm:h-40 bg-gradient-to-r from-teal-900 via-teal-800 to-emerald-800 relative">
          <img
            src="/images/hero-lounge.jpg"
            alt=""
            className="w-full h-full object-cover opacity-25 mix-blend-overlay"
          />
        </div>
        <div className="px-6 sm:px-8 pb-7 -mt-12 relative flex flex-col md:flex-row gap-6 items-start md:items-end">
          <img
            src={photo}
            alt={provider.displayName}
            className="w-28 h-28 rounded-3xl object-cover object-top border-4 border-white shadow-lg bg-white shrink-0"
          />
          <div className="flex-1 pt-2">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-3 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200">
                {provider.category}
              </span>
              <span className="text-xs font-medium text-amber-800 bg-amber-50 px-3 py-0.5 rounded-full border border-amber-200">
                Free cancel/reschedule up to {provider.cancelCutoffHours}h before
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2">
              {provider.displayName}
            </h1>
            <p className="text-slate-600 text-sm mb-3 max-w-3xl leading-relaxed">{provider.bio}</p>
            <div className="flex flex-wrap gap-4 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-teal-700" /> {provider.location}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-600" /> Provider schedule: {provider.timezone}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Services & Hold Confirmation */}
        <div className="lg:col-span-4 space-y-5">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-teal-900 text-white text-xs font-bold flex items-center justify-center">
              1
            </span>
            <h2 className="text-lg font-bold text-slate-900">Choose a Service</h2>
          </div>

          {services.length === 0 ? (
            <div className="p-6 bg-white rounded-2xl border border-stone-200 text-sm text-slate-500">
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
                    className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                      active
                        ? 'bg-teal-50/70 border-teal-700 ring-2 ring-teal-700/20 shadow-xs'
                        : 'bg-white border-stone-200 hover:border-teal-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className="font-bold text-slate-900">{srv.name}</span>
                      <span className="font-extrabold text-teal-800 text-base">${srv.price}</span>
                    </div>
                    {srv.description && (
                      <p className="text-xs text-slate-600 mb-2 leading-relaxed">
                        {srv.description}
                      </p>
                    )}
                    <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-600 bg-stone-100 px-2.5 py-1 rounded-lg">
                      <Clock className="w-3 h-3 text-teal-700" />
                      {srv.durationMinutes} min
                      {srv.bufferMinutes > 0 && ` (+${srv.bufferMinutes}m buffer)`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Selection & Hold Confirmation Card */}
          {selectedService && (
            <div className="bg-white rounded-3xl border border-stone-200 p-5 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-teal-900 text-white text-xs font-bold flex items-center justify-center">
                  3
                </span>
                <h3 className="font-bold text-slate-900 text-base">Reserve &amp; Confirm</h3>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {!selectedSlot && !heldBooking && (
                <p className="text-xs text-slate-500 leading-relaxed">
                  Select any open time slot on the calendar to place an atomic 5-minute temporary
                  hold.
                </p>
              )}

              {selectedSlot && !heldBooking && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-2xl bg-teal-50/70 border border-teal-200 text-xs space-y-1">
                    <div className="font-bold text-teal-950">{selectedService.name}</div>
                    <div className="text-teal-800 font-semibold">
                      {DateTime.fromISO(selectedSlot.startTimeUtc, { zone: timezone }).toFormat(
                        'EEE, MMM dd yyyy · HH:mm',
                      )}{' '}
                      ({timezone})
                    </div>
                    <div className="text-teal-700">Total: ${selectedService.price}</div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Notes for provider (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Any goals, symptoms, or preferred meeting notes..."
                      className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleHoldSlot}
                    className="w-full py-3 px-4 rounded-2xl bg-teal-900 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    {submitting ? 'Acquiring Atomic Lock...' : 'Hold Slot (5 min)'}
                  </button>
                </div>
              )}

              {heldBooking && (
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-2">
                    <div className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1.5">
                        <Timer className="w-4 h-4 text-amber-700 animate-pulse" /> Slot Held for You
                      </span>
                      <span className="font-mono text-sm font-extrabold text-amber-900">
                        {formattedHoldTime}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-amber-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-600 transition-all duration-1000"
                        style={{ width: `${holdProgressPct}%` }}
                      />
                    </div>
                    <p className="text-amber-800">
                      Confirm now to lock this appointment and send your calendar invite.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmBooking}
                    className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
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
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-teal-900 text-white text-xs font-bold flex items-center justify-center">
              2
            </span>
            <h2 className="text-lg font-bold text-slate-900">Pick an Available Slot</h2>
          </div>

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
            <div className="p-8 bg-white rounded-3xl border border-stone-200 text-sm text-slate-500">
              Select a service to view availability.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
