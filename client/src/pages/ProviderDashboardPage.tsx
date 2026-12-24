import { Plus, Trash2 } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { COMMON_TIMEZONES, DAYS_OF_WEEK } from '../data/timezones';
import { api, extractErrorMessage } from '../services/api';

interface TimeRange {
  startTime: string;
  endTime: string;
  label?: string;
}

interface WeeklyDay {
  dayOfWeek: number;
  isAvailable: boolean;
  ranges: TimeRange[];
  breaks: TimeRange[];
}

interface DateException {
  date: string;
  type: 'DAY_OFF' | 'CUSTOM_HOURS';
  ranges: TimeRange[];
  breaks: TimeRange[];
  reason?: string;
}

export function ProviderDashboardPage() {
  const [tab, setTab] = useState<'appointments' | 'services' | 'availability' | 'profile'>(
    'appointments',
  );
  const [dashboard, setDashboard] = useState<any>(null);
  const [allBookings, setAllBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Service form state
  const [serviceForm, setServiceForm] = useState({
    name: '',
    description: '',
    durationMinutes: 30,
    bufferMinutes: 10,
    price: 50,
  });

  // Weekly availability state
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklyDay[]>([]);
  const [exceptions, setExceptions] = useState<DateException[]>([]);
  const [newExDate, setNewExDate] = useState('');
  const [newExType, setNewExType] = useState<'DAY_OFF' | 'CUSTOM_HOURS'>('DAY_OFF');
  const [newExReason, setNewExReason] = useState('');
  const [newExStart, setNewExStart] = useState('10:00');
  const [newExEnd, setNewExEnd] = useState('14:00');

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    displayName: '',
    category: '',
    bio: '',
    location: '',
    photoUrl: '',
    timezone: 'UTC',
    minNoticeMinutes: 60,
    maxAdvanceDays: 30,
    cancelCutoffHours: 24,
    rescheduleCutoffHours: 24,
  });

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [dashRes, bookingsRes] = await Promise.all([
        api.get('/providers/me/dashboard'),
        api.get('/bookings/provider'),
      ]);
      const data = dashRes.data;
      setDashboard(data);
      setAllBookings(bookingsRes.data.bookings || []);

      const p = data.provider;
      setProfileForm({
        displayName: p.displayName || '',
        category: p.category || '',
        bio: p.bio || '',
        location: p.location || '',
        photoUrl: p.photoUrl || '',
        timezone: p.timezone || 'UTC',
        minNoticeMinutes: p.minNoticeMinutes ?? 60,
        maxAdvanceDays: p.maxAdvanceDays ?? 30,
        cancelCutoffHours: p.cancelCutoffHours ?? 24,
        rescheduleCutoffHours: p.rescheduleCutoffHours ?? 24,
      });

      const existingWeekly: WeeklyDay[] = data.availability?.weeklySchedule || [];
      const fullWeek = DAYS_OF_WEEK.map((d) => {
        const found = existingWeekly.find((w) => w.dayOfWeek === d.value);
        return (
          found || {
            dayOfWeek: d.value,
            isAvailable: false,
            ranges: [{ startTime: '09:00', endTime: '17:00' }],
            breaks: [],
          }
        );
      });
      setWeeklySchedule(fullWeek);
      setExceptions(data.availability?.exceptions || []);
    } catch (err) {
      setFeedback({ type: 'err', text: extractErrorMessage(err, 'Failed to load dashboard') });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleBookingStatus = async (
    bookingId: string,
    status: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW',
  ) => {
    setFeedback(null);
    try {
      await api.post(`/bookings/${bookingId}/status`, { status });
      setFeedback({ type: 'ok', text: `Booking marked as ${status}.` });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: extractErrorMessage(err, 'Action failed') });
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await api.post('/providers/me/services', {
        ...serviceForm,
        durationMinutes: Number(serviceForm.durationMinutes),
        bufferMinutes: Number(serviceForm.bufferMinutes),
        price: Number(serviceForm.price),
      });
      setServiceForm({ name: '', description: '', durationMinutes: 30, bufferMinutes: 10, price: 50 });
      setFeedback({ type: 'ok', text: 'Service added successfully.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: extractErrorMessage(err, 'Could not create service') });
    }
  };

  const handleDeleteService = async (id: string) => {
    setFeedback(null);
    try {
      await api.delete(`/providers/me/services/${id}`);
      setFeedback({ type: 'ok', text: 'Service removed.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: extractErrorMessage(err, 'Could not delete service') });
    }
  };

  const handleSaveAvailability = async () => {
    setFeedback(null);
    try {
      await api.put('/providers/me/availability', {
        weeklySchedule,
        exceptions,
      });
      setFeedback({ type: 'ok', text: 'Availability schedule saved!' });
      await loadDashboard();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractErrorMessage(err, 'Invalid or overlapping schedule range'),
      });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await api.put('/providers/me/profile', {
        ...profileForm,
        minNoticeMinutes: Number(profileForm.minNoticeMinutes),
        maxAdvanceDays: Number(profileForm.maxAdvanceDays),
        cancelCutoffHours: Number(profileForm.cancelCutoffHours),
        rescheduleCutoffHours: Number(profileForm.rescheduleCutoffHours),
      });
      setFeedback({ type: 'ok', text: 'Provider profile & policies updated.' });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'err', text: extractErrorMessage(err, 'Update failed') });
    }
  };

  const updateDay = (dayOfWeek: number, updater: (d: WeeklyDay) => WeeklyDay) => {
    setWeeklySchedule((prev) => prev.map((d) => (d.dayOfWeek === dayOfWeek ? updater(d) : d)));
  };

  const addException = () => {
    if (!newExDate) return;
    const entry: DateException = {
      date: newExDate,
      type: newExType,
      ranges: newExType === 'CUSTOM_HOURS' ? [{ startTime: newExStart, endTime: newExEnd }] : [],
      breaks: [],
      reason: newExReason,
    };
    setExceptions((prev) => [...prev.filter((e) => e.date !== newExDate), entry]);
    setNewExDate('');
    setNewExReason('');
  };

  if (loading && !dashboard) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-slate-500">Loading provider portal...</div>;
  }

  const provider = dashboard?.provider;
  const stats = dashboard?.stats || {};
  const tz = provider?.timezone || 'UTC';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Provider Dashboard</h1>
          <p className="text-sm text-slate-500">
            {provider?.displayName} · Schedule Timezone: <strong>{tz}</strong>
          </p>
        </div>
        <StatusBadge status={provider?.approvalStatus || 'PENDING'} />
      </div>

      {provider?.approvalStatus !== 'APPROVED' && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
          Your provider account status is <strong>{provider?.approvalStatus}</strong>. An Admin must
          approve your profile before customers can discover you in the public directory.
        </div>
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-stone-200 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Today&apos;s Appointments</div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1">{stats.todaysCount ?? 0}</div>
        </div>
        <div className="bg-gradient-to-br from-teal-900 to-emerald-800 text-white p-5 rounded-3xl shadow-sm">
          <div className="text-xs font-semibold text-teal-100">Bookings This Week</div>
          <div className="text-3xl font-extrabold mt-1">{stats.bookingsPerWeek ?? 0}</div>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-stone-200 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Cancellation Rate (30d)</div>
          <div className="text-3xl font-extrabold text-rose-600 mt-1">
            {stats.cancellationRate ?? 0}%
          </div>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-stone-200 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Total Bookings (30d)</div>
          <div className="text-3xl font-extrabold text-amber-700 mt-1">
            {stats.totalLast30Days ?? 0}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {(
          [
            ['appointments', 'Appointments'],
            ['services', 'Services'],
            ['availability', 'Availability & Breaks'],
            ['profile', 'Profile & Policies'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-5 py-2 rounded-full text-sm font-bold transition cursor-pointer ${
              tab === key
                ? 'bg-teal-900 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-stone-200 hover:border-teal-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Appointments */}
      {tab === 'appointments' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Today&apos;s Schedule ({tz})</h2>
            {(dashboard?.todaysBookings || []).length === 0 ? (
              <p className="text-sm text-slate-500">No appointments scheduled for today.</p>
            ) : (
              <div className="space-y-3">
                {dashboard.todaysBookings.map((b: any) => (
                  <div
                    key={b._id}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {DateTime.fromISO(b.startTimeUtc, { zone: tz }).toFormat('HH:mm')} –{' '}
                        {DateTime.fromISO(b.endTimeUtc, { zone: tz }).toFormat('HH:mm')} ·{' '}
                        {b.serviceNameSnapshot}
                      </div>
                      <div className="text-xs text-slate-600">
                        Customer: {b.customerId?.name} ({b.customerId?.email})
                      </div>
                    </div>
                    <StatusBadge status={b.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">All Appointments</h2>
            {allBookings.length === 0 ? (
              <p className="text-sm text-slate-500">No bookings yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-slate-400 border-b border-slate-200">
                    <tr>
                      <th className="py-3 pr-4">Date & Time ({tz})</th>
                      <th className="py-3 pr-4">Customer</th>
                      <th className="py-3 pr-4">Service</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allBookings.map((b) => (
                      <tr key={b._id}>
                        <td className="py-3 pr-4 font-medium text-slate-800 whitespace-nowrap">
                          {DateTime.fromISO(b.startTimeUtc, { zone: tz }).toFormat(
                            'MMM dd, yyyy HH:mm',
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">{b.customerId?.name}</div>
                          <div className="text-xs text-slate-500">{b.customerId?.email}</div>
                        </td>
                        <td className="py-3 pr-4 text-slate-700">{b.serviceNameSnapshot}</td>
                        <td className="py-3 pr-4">
                          <StatusBadge status={b.status} />
                        </td>
                        <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                          {b.status === 'PENDING' && (
                            <button
                              onClick={() => handleBookingStatus(b._id, 'CONFIRMED')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
                            >
                              Confirm
                            </button>
                          )}
                          {b.status === 'CONFIRMED' && (
                            <>
                              <button
                                onClick={() => handleBookingStatus(b._id, 'COMPLETED')}
                                className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100"
                              >
                                Complete
                              </button>
                              <button
                                onClick={() => handleBookingStatus(b._id, 'NO_SHOW')}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
                              >
                                No-Show
                              </button>
                            </>
                          )}
                          {(b.status === 'PENDING' || b.status === 'CONFIRMED') && (
                            <button
                              onClick={() => handleBookingStatus(b._id, 'CANCELLED')}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                            >
                              Decline/Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Services CRUD */}
      {tab === 'services' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateService}
            className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 h-fit"
          >
            <h2 className="text-lg font-bold text-slate-900">Add New Service</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Service Name</label>
              <input
                required
                value={serviceForm.name}
                onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
                placeholder="e.g. Follow-up Consultation"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={serviceForm.description}
                onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Duration (m)</label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={serviceForm.durationMinutes}
                  onChange={(e) =>
                    setServiceForm({ ...serviceForm, durationMinutes: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Buffer (m)</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={serviceForm.bufferMinutes}
                  onChange={(e) =>
                    setServiceForm({ ...serviceForm, bufferMinutes: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Price ($)</label>
                <input
                  type="number"
                  min={0}
                  value={serviceForm.price}
                  onChange={(e) => setServiceForm({ ...serviceForm, price: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              Create Service
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Your Services</h2>
            {(dashboard?.services || []).length === 0 ? (
              <p className="text-sm text-slate-500">No services created yet.</p>
            ) : (
              dashboard.services.map((srv: any) => (
                <div
                  key={srv._id}
                  className="p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-bold text-slate-900">{srv.name}</div>
                    <div className="text-xs text-slate-500">
                      {srv.durationMinutes} min · {srv.bufferMinutes} min buffer · ${srv.price}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteService(srv._id)}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                    title="Delete service"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Availability & Exceptions */}
      {tab === 'availability' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Weekly Recurring Hours</h2>
                <p className="text-xs text-slate-500">
                  Add multiple working ranges (e.g. 09:00–13:00 & 14:00–18:00) and daily breaks.
                  Overlapping ranges are rejected on the server.
                </p>
              </div>
              <button
                onClick={handleSaveAvailability}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
              >
                Save Schedule
              </button>
            </div>

            <div className="divide-y divide-slate-200">
              {weeklySchedule.map((day) => {
                const label = DAYS_OF_WEEK.find((d) => d.value === day.dayOfWeek)?.label;
                return (
                  <div key={day.dayOfWeek} className="py-4 flex flex-col md:flex-row gap-4">
                    <div className="w-40 flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={day.isAvailable}
                        onChange={(e) =>
                          updateDay(day.dayOfWeek, (d) => ({ ...d, isAvailable: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span className="font-semibold text-sm text-slate-800">{label}</span>
                    </div>

                    {day.isAvailable ? (
                      <div className="flex-1 space-y-3">
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-slate-500 uppercase">
                            Working Ranges
                          </div>
                          {day.ranges.map((r, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <input
                                type="time"
                                value={r.startTime}
                                onChange={(e) =>
                                  updateDay(day.dayOfWeek, (d) => ({
                                    ...d,
                                    ranges: d.ranges.map((item, i) =>
                                      i === idx ? { ...item, startTime: e.target.value } : item,
                                    ),
                                  }))
                                }
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm"
                              />
                              <span className="text-slate-400">to</span>
                              <input
                                type="time"
                                value={r.endTime}
                                onChange={(e) =>
                                  updateDay(day.dayOfWeek, (d) => ({
                                    ...d,
                                    ranges: d.ranges.map((item, i) =>
                                      i === idx ? { ...item, endTime: e.target.value } : item,
                                    ),
                                  }))
                                }
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm"
                              />
                              {day.ranges.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDay(day.dayOfWeek, (d) => ({
                                      ...d,
                                      ranges: d.ranges.filter((_, i) => i !== idx),
                                    }))
                                  }
                                  className="text-rose-500 text-xs hover:underline"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              updateDay(day.dayOfWeek, (d) => ({
                                ...d,
                                ranges: [...d.ranges, { startTime: '14:00', endTime: '18:00' }],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add range
                          </button>
                        </div>

                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-slate-500 uppercase">
                            Breaks
                          </div>
                          {day.breaks.map((b, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <input
                                type="time"
                                value={b.startTime}
                                onChange={(e) =>
                                  updateDay(day.dayOfWeek, (d) => ({
                                    ...d,
                                    breaks: d.breaks.map((item, i) =>
                                      i === idx ? { ...item, startTime: e.target.value } : item,
                                    ),
                                  }))
                                }
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm"
                              />
                              <span className="text-slate-400">to</span>
                              <input
                                type="time"
                                value={b.endTime}
                                onChange={(e) =>
                                  updateDay(day.dayOfWeek, (d) => ({
                                    ...d,
                                    breaks: d.breaks.map((item, i) =>
                                      i === idx ? { ...item, endTime: e.target.value } : item,
                                    ),
                                  }))
                                }
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateDay(day.dayOfWeek, (d) => ({
                                    ...d,
                                    breaks: d.breaks.filter((_, i) => i !== idx),
                                  }))
                                }
                                className="text-rose-500 text-xs hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              updateDay(day.dayOfWeek, (d) => ({
                                ...d,
                                breaks: [...d.breaks, { startTime: '12:00', endTime: '13:00' }],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:underline"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add break
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 italic self-center">Unavailable</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Date Exceptions / Holidays */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Holidays & Date Exceptions</h2>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  value={newExDate}
                  onChange={(e) => setNewExDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Type</label>
                <select
                  value={newExType}
                  onChange={(e) => setNewExType(e.target.value as 'DAY_OFF' | 'CUSTOM_HOURS')}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="DAY_OFF">Day Off / Holiday</option>
                  <option value="CUSTOM_HOURS">Custom Hours</option>
                </select>
              </div>
              {newExType === 'CUSTOM_HOURS' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Start</label>
                    <input
                      type="time"
                      value={newExStart}
                      onChange={(e) => setNewExStart(e.target.value)}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">End</label>
                    <input
                      type="time"
                      value={newExEnd}
                      onChange={(e) => setNewExEnd(e.target.value)}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}
              <div className="flex-1 min-w-[160px]">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Reason</label>
                <input
                  value={newExReason}
                  onChange={(e) => setNewExReason(e.target.value)}
                  placeholder="e.g. Public Holiday"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={addException}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold"
              >
                Add Exception
              </button>
            </div>

            {exceptions.length > 0 && (
              <div className="space-y-2 pt-2">
                {exceptions.map((ex) => (
                  <div
                    key={ex.date}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
                  >
                    <div>
                      <strong>{ex.date}</strong> · {ex.type}
                      {ex.ranges.length > 0 && ` (${ex.ranges[0].startTime}–${ex.ranges[0].endTime})`}
                      {ex.reason && ` — ${ex.reason}`}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setExceptions((prev) => prev.filter((item) => item.date !== ex.date))
                      }
                      className="text-rose-600 text-xs font-semibold hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleSaveAvailability}
                  className="mt-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Save Exceptions to Server
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Profile & Policies */}
      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-2xl border border-slate-200 p-6 max-w-3xl space-y-4"
        >
          <h2 className="text-lg font-bold text-slate-900">Provider Profile & Booking Policies</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Display Name</label>
              <input
                value={profileForm.displayName}
                onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <input
                value={profileForm.category}
                onChange={(e) => setProfileForm({ ...profileForm, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
              <input
                value={profileForm.location}
                onChange={(e) => setProfileForm({ ...profileForm, location: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Schedule Timezone
              </label>
              <select
                value={profileForm.timezone}
                onChange={(e) => setProfileForm({ ...profileForm, timezone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {COMMON_TIMEZONES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Bio</label>
            <textarea
              rows={3}
              value={profileForm.bio}
              onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Min Notice (min)
              </label>
              <input
                type="number"
                value={profileForm.minNoticeMinutes}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, minNoticeMinutes: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Max Advance (days)
              </label>
              <input
                type="number"
                value={profileForm.maxAdvanceDays}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, maxAdvanceDays: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cancel Cutoff (h)
              </label>
              <input
                type="number"
                value={profileForm.cancelCutoffHours}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, cancelCutoffHours: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reschedule Cutoff (h)
              </label>
              <input
                type="number"
                value={profileForm.rescheduleCutoffHours}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, rescheduleCutoffHours: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
          >
            Save Profile & Policies
          </button>
        </form>
      )}
    </div>
  );
}
