// The card at the top of a day: the shift that is running (with how much is
// left), the one to come, or a day off with the next shift.

import { useMemo } from 'react';
import { addDays, differenceInCalendarDays } from 'date-fns';
import { useData } from '../app/store';
import { placedShifts } from '../data/repository';
import { useI18n } from '../i18n/I18n';
import { fill, formatDate } from '../i18n/format';
import { SHIFT_ICON_NAME } from '../lib/shiftIcons';
import { formatDuration, formatTime, paidShiftMinutes, shiftDurationMinutes, type PlacedShift } from '../lib/types';
import type { DayContent } from '../lib/days';
import { keyFromDate, dateFromKey } from '../lib/recurrence';
import { Icon } from '../ui/icons';
import { ShiftTile } from '../ui/page';

const startOf = (p: PlacedShift) => p.shift.start_hour * 60 + p.shift.start_minute;

export function DayHero({ date, day, now, onShift }: { date: Date; day: DayContent; now: Date; onShift: (p: PlacedShift) => void }) {
  const { t, locale } = useI18n();
  const data = useData();
  const daysAway = differenceInCalendarDays(date, now);
  const minute = now.getHours() * 60 + now.getMinutes();
  const own = useMemo(() => day.shifts.filter((s) => !s.continued).map((s) => s.placed).sort((a, b) => startOf(a) - startOf(b)), [day]);

  const running = daysAway === 0 ? day.shifts.find((s) => s.start <= minute && minute < s.end) : undefined;
  if (running) {
    const p = running.placed;
    const total = shiftDurationMinutes(p.shift);
    const done = running.continued ? total - (running.end - minute) : minute - running.start;
    const c = 2 * Math.PI * 27;
    return (
      <button type="button" className="hero hero--now press" onClick={() => onShift(p)}>
        <span className="hero__t">
          <small>{t.calendar.now}</small>
          <b>{p.shift.title}</b>
          <span>{fill(t.calendar.untilLeft, { time: formatTime(p.shift.end_hour, p.shift.end_minute), left: formatDuration(total - done) })}</span>
        </span>
        <span className="ring">
          <svg width="62" height="62" viewBox="0 0 62 62" aria-hidden="true">
            <circle cx="31" cy="31" r="27" className="ring__bg" />
            <circle cx="31" cy="31" r="27" className="ring__fg" strokeDasharray={`${(c * done) / total} ${c}`} transform="rotate(-90 31 31)" />
          </svg>
          <Icon name={SHIFT_ICON_NAME[p.shift.icon]} />
        </span>
      </button>
    );
  }

  const shown = daysAway === 0 ? (own.find((p) => startOf(p) > minute) ?? own[own.length - 1]) : own[0];
  if (shown) {
    const s = shown.shift;
    const eyebrow =
      daysAway === 0
        ? startOf(shown) > minute
          ? fill(t.calendar.startsIn, { left: formatDuration(startOf(shown) - minute) })
          : t.calendar.finished
        : daysAway < 0
          ? daysAway === -1 && startOf(shown) + shiftDurationMinutes(s) - 1440 > minute
            ? t.calendar.now
            : t.calendar.finished
          : daysAway === 1
            ? t.calendar.tomorrow
            : fill(t.calendar.inDays, { n: daysAway });
    return (
      <button type="button" className="hero press" onClick={() => onShift(shown)}>
        <span className="hero__t">
          <small>{eyebrow}</small>
          <b>{s.title}</b>
          <span>
            {fill(t.calendar.range, { start: formatTime(s.start_hour, s.start_minute), end: formatTime(s.end_hour, s.end_minute) })}, {fill(t.calendar.paid, { hours: formatDuration(paidShiftMinutes(s)) })}
          </span>
        </span>
        <ShiftTile icon={s.icon} color={s.color} size={56} />
      </button>
    );
  }

  if (data.shifts.length === 0) return null;
  const next = placedShifts(data, keyFromDate(addDays(date, 1)), keyFromDate(addDays(date, 60))).sort((a, b) => (a.shift_date < b.shift_date ? -1 : a.shift_date > b.shift_date ? 1 : startOf(a) - startOf(b)))[0];
  return (
    <div className="hero">
      <span className="hero__t">
        <small>{t.calendar.noShift}</small>
        <b>{t.calendar.dayOff}</b>
        {next && (
          <span>{fill(t.calendar.nextShift, { title: next.shift.title, day: formatDate(locale, dateFromKey(next.shift_date), 'shortDay'), time: formatTime(next.shift.start_hour, next.shift.start_minute) })}</span>
        )}
      </span>
    </div>
  );
}
