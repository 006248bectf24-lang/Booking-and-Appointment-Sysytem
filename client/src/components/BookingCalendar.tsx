import { ChevronLeft, ChevronRight, Clock, Globe } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useMemo, useState } from 'react';
import { COMMON_TIMEZONES } from '../data/timezones';
import { api, extractErrorMessage } from '../services/api';

export interface SlotItem {
  startTimeUtc: string;
  endTimeUtc: string;
  bufferEndTimeUtc: string;
  startTimeLocal: string;
  endTimeLocal: string;
  dateLocal: string;
  isAvailable: boolean;
  unavailableReason?: 'BOOKED' | 'HELD' | 'BREAK' | 'NOTICE_WINDOW' | 'ADVANCE_LIMIT';
}

interface BookingCalendarProps {
  providerId: string;
  serviceId: string;
  timezone: string;
  onTimezoneChange: (tz: string) => void;
  selectedSlotUtc: string | null;
  onSelectSlot: (slot: SlotItem) => void;
}

const REASON_LABELS: Record<string, string> = {
  BOOKED: 'Booked',
  HELD: 'On Hold',
  BREAK: 'Break',
  NOTICE_WINDOW: 'Too Soon',
  ADVANCE_LIMIT: 'Out of Window',
};

export function BookingCalendar({
  providerId,
  serviceId,
  timezone,
  onTimezoneChange,
  selectedSlotUtc,
  onSelectSlot,
}: BookingCalendarProps) {
  const [viewMode, setViewMode] = useState<'week' | 'day'>('week');
  const [anchorDate, setAnchorDate] = useState<string>(
    () => DateTime.now().setZone(timezone).toISODate()!,
  );
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [providerTimezone, setProviderTimezone] = useState<string>('UTC');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const { startDate, endDate, visibleDays } = useMemo(() => {
    const base = DateTime.fromISO(anchorDate, { zone: timezone });
    const count = viewMode === 'week' ? 7 : 1;
    const days: { dateIso: string; dayLabel: string; numLabel: string }[] = [];
    for (let i = 0; i < count; i += 1) {
      const d = base.plus({ days: i });
      days.push({
        dateIso: d.toISODate()!,
        dayLabel: d.toFormat('EEE'),
        numLabel: d.toFormat('MMM d'),
      });
    }
    return {
      startDate: days[0].dateIso,
      endDate: days[days.length - 1].dateIso,
      visibleDays: days,
    };
  }, [anchorDate, viewMode, timezone]);

  useEffect(() => {
    if (!providerId || !serviceId) return;
    let active = true;
    setLoading(true);
    setError('');
    api
      .get(`/providers/${providerId}/slots`, {
        params: {
          serviceId,
          startDate,
          endDate,
          timezone,
          includeUnavailable: true,
        },
      })
      .then((res) => {
        if (!active) return;
        setSlots(res.data.slots || []);
        setProviderTimezone(res.data.providerTimezone || 'UTC');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractErrorMessage(err, 'Failed to load calendar slots'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [providerId, serviceId, startDate, endDate, timezone]);

  const slotsByDate = useMemo(() => {
    const map = new Map<string, SlotItem[]>();
    for (const d of visibleDays) map.set(d.dateIso, []);
    for (const s of slots) {
      const list = map.get(s.dateLocal);
      if (list) list.push(s);
    }
    return map;
  }, [slots, visibleDays]);

  const shiftWindow = (dir: -1 | 1) => {
    const delta = viewMode === 'week' ? 7 * dir : dir;
    const next = DateTime.fromISO(anchorDate, { zone: timezone }).plus({ days: delta });
    setAnchorDate(next.toISODate()!);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Calendar Header Controls */}
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftWindow(-1)}
            className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
            title="Previous"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(DateTime.now().setZone(timezone).toISODate()!)}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shiftWindow(1)}
            className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
            title="Next"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="ml-2 text-sm font-semibold text-slate-800">
            {visibleDays[0].numLabel}
            {visibleDays.length > 1 && ` – ${visibleDays[visibleDays.length - 1].numLabel}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
            <Globe className="w-3.5 h-3.5 text-indigo-600" />
            <select
              value={timezone}
              onChange={(e) => onTimezoneChange(e.target.value)}
              className="text-xs font-medium text-slate-700 bg-transparent focus:outline-none"
            >
              {!COMMON_TIMEZONES.some((t) => t.value === timezone) && (
                <option value={timezone}>{timezone}</option>
              )}
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition ${
                viewMode === 'day' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Day
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition ${
                viewMode === 'week' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Week
            </button>
          </div>
        </div>
      </div>

      {/* Timezone Metadata Banner */}
      <div className="px-4 py-2 bg-indigo-50/50 border-b border-slate-100 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-indigo-600" />
          Showing times in <strong>{timezone}</strong> (Provider schedule: {providerTimezone})
        </span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 inline-block" /> Available
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300 inline-block" /> Unavailable
          </span>
        </div>
      </div>

      {error && (
        <div className="m-4 p-3 rounded-lg bg-rose-50 text-rose-700 text-sm border border-rose-200">
          {error}
        </div>
      )}

      {/* Slots Grid */}
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">Computing available slots...</div>
      ) : (
        <div
          className={`grid divide-y md:divide-y-0 md:divide-x divide-slate-200 ${
            viewMode === 'week' ? 'grid-cols-1 md:grid-cols-7' : 'grid-cols-1'
          }`}
        >
          {visibleDays.map((day) => {
            const daySlots = slotsByDate.get(day.dateIso) || [];
            return (
              <div key={day.dateIso} className="p-3 min-h-[220px] flex flex-col">
                <div className="text-center pb-2 mb-2 border-b border-slate-100">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {day.dayLabel}
                  </div>
                  <div className="text-sm font-bold text-slate-800">{day.numLabel}</div>
                </div>

                {daySlots.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-400 text-center py-6">
                    No open hours
                  </div>
                ) : (
                  <div
                    className={`gap-1.5 ${
                      viewMode === 'day'
                        ? 'grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6'
                        : 'flex flex-col'
                    }`}
                  >
                    {daySlots.map((slot) => {
                      const isSelected = selectedSlotUtc === slot.startTimeUtc;
                      if (!slot.isAvailable) {
                        return (
                          <button
                            key={slot.startTimeUtc}
                            type="button"
                            disabled
                            title={REASON_LABELS[slot.unavailableReason || ''] || 'Unavailable'}
                            className="px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-400 text-xs font-medium line-through cursor-not-allowed flex items-center justify-between gap-1"
                          >
                            <span>{slot.startTimeLocal}</span>
                            <span className="text-[10px] no-underline">
                              {REASON_LABELS[slot.unavailableReason || ''] || 'N/A'}
                            </span>
                          </button>
                        );
                      }

                      return (
                        <button
                          key={slot.startTimeUtc}
                          type="button"
                          onClick={() => onSelectSlot(slot)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition text-center ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                              : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50 hover:border-indigo-400'
                          }`}
                        >
                          {slot.startTimeLocal}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
