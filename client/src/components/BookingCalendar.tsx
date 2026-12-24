import { CalendarClock, ChevronLeft, ChevronRight, Globe } from 'lucide-react';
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
  HELD: 'Held',
  BREAK: 'Break',
  NOTICE_WINDOW: 'Soon',
  ADVANCE_LIMIT: 'Closed',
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
    const days: { dateIso: string; dayLabel: string; numLabel: string; isToday: boolean }[] = [];
    const todayIso = DateTime.now().setZone(timezone).toISODate()!;
    for (let i = 0; i < count; i += 1) {
      const d = base.plus({ days: i });
      const dateIso = d.toISODate()!;
      days.push({
        dateIso,
        dayLabel: d.toFormat('EEE'),
        numLabel: d.toFormat('MMM d'),
        isToday: dateIso === todayIso,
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
    <div className="bg-white rounded-3xl border border-stone-200/90 shadow-sm overflow-hidden">
      {/* Calendar Header Controls */}
      <div className="p-4 sm:p-5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-stone-50 to-teal-50/40">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftWindow(-1)}
            className="p-2 rounded-xl border border-stone-200 bg-white hover:bg-teal-50 hover:border-teal-300 text-slate-700 transition"
            title="Previous"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(DateTime.now().setZone(timezone).toISODate()!)}
            className="px-3.5 py-1.5 text-xs font-bold rounded-xl border border-stone-200 bg-white hover:bg-teal-50 hover:border-teal-300 text-slate-700 transition"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shiftWindow(1)}
            className="p-2 rounded-xl border border-stone-200 bg-white hover:bg-teal-50 hover:border-teal-300 text-slate-700 transition"
            title="Next"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="ml-2 text-sm font-bold text-slate-900">
            {visibleDays[0].numLabel}
            {visibleDays.length > 1 && ` – ${visibleDays[visibleDays.length - 1].numLabel}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-xl border border-stone-200 shadow-2xs">
            <Globe className="w-3.5 h-3.5 text-teal-700" />
            <select
              value={timezone}
              onChange={(e) => onTimezoneChange(e.target.value)}
              className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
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

          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition ${
                viewMode === 'day'
                  ? 'bg-teal-800 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Day
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition ${
                viewMode === 'week'
                  ? 'bg-teal-800 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Week
            </button>
          </div>
        </div>
      </div>

      {/* Timezone Metadata Banner */}
      <div className="px-5 py-2.5 bg-teal-900 text-teal-50 text-xs flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5">
          <CalendarClock className="w-3.5 h-3.5 text-amber-300" />
          Displayed in <strong className="text-white">{timezone}</strong> · Provider schedule:{' '}
          <span className="text-teal-200">{providerTimezone}</span>
        </span>
        <div className="flex items-center gap-4 text-[11px]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" /> Open Slot
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-300 inline-block" /> Selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-700 border border-teal-400 inline-block" />{' '}
            Unavailable
          </span>
        </div>
      </div>

      {error && (
        <div className="m-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm border border-rose-200">
          {error}
        </div>
      )}

      {/* Slots Grid */}
      {loading ? (
        <div className="p-12 text-center text-sm text-slate-500">
          Computing DST-safe slots in {timezone}...
        </div>
      ) : (
        <div
          className={`grid divide-y md:divide-y-0 md:divide-x divide-stone-200 ${
            viewMode === 'week' ? 'grid-cols-1 md:grid-cols-7' : 'grid-cols-1'
          }`}
        >
          {visibleDays.map((day) => {
            const daySlots = slotsByDate.get(day.dateIso) || [];
            const openCount = daySlots.filter((s) => s.isAvailable).length;
            return (
              <div key={day.dateIso} className="p-3 min-h-[240px] flex flex-col">
                <div
                  className={`text-center pb-2.5 mb-2.5 border-b border-stone-100 rounded-xl py-1.5 ${
                    day.isToday ? 'bg-teal-50/90 border border-teal-200/70' : ''
                  }`}
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                    {day.dayLabel}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900">{day.numLabel}</div>
                  <div className="text-[10px] text-slate-400 font-medium">
                    {openCount} open
                  </div>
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
                            className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-100/80 text-stone-400 text-xs font-medium line-through cursor-not-allowed flex items-center justify-between gap-1"
                          >
                            <span>{slot.startTimeLocal}</span>
                            <span className="text-[9px] font-bold uppercase no-underline text-stone-400">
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
                          className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                            isSelected
                              ? 'bg-gradient-to-r from-teal-700 to-emerald-700 text-white border-teal-800 shadow-md scale-[1.02]'
                              : 'bg-white text-teal-900 border-teal-200/90 hover:bg-teal-50 hover:border-teal-500 hover:shadow-xs'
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
