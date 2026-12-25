// What is on one day, in time order: shifts, blocks and phone events. Used by
// the week and month views, the agenda and the day sheet.

import { useI18n } from '../i18n/I18n';
import type { Dictionary } from '../i18n/dictionaries/it';
import { capitalize, fill, formatDate } from '../i18n/format';
import type { Locale } from '../i18n/config';
import { keyFromDate } from '../lib/recurrence';
import type { DeviceEvent, ShiftIcon } from '../lib/types';
import { blockEndTime, deviceEventsForDay, formatTime } from '../lib/types';
import type { DayContent } from '../lib/days';
import type { CalendarActions } from './CalendarScreen';
import { BlockTile, EventTile, ShiftTile } from '../ui/page';

export type DayItemKind = 'shift' | 'block' | 'device';

export interface DayItem {
  k: string;
  kind: DayItemKind;
  /** Minutes from midnight on this day; -1 for all-day events. */
  start: number;
  end: number;
  color: string;
  icon?: ShiftIcon;
  title: string;
  /** "06:00 – 14:00", or "All day". */
  time: string;
  /** The end of an overnight shift that started the day before. */
  continued?: boolean;
  /** A phone event that began on an earlier day. */
  earlier?: boolean;
  open: () => void;
}

const span = (sh: number, sm: number, eh: number, em: number) => `${formatTime(sh, sm)} – ${formatTime(eh, em)}`;

/** Sorted by time, all-day events first; with `byKind`, shifts come first, then blocks, then phone events. */
export function dayItems(t: Dictionary, date: Date, day: DayContent | undefined, deviceEvents: DeviceEvent[], actions: CalendarActions, byKind = false): DayItem[] {
  const dev = deviceEventsForDay(deviceEvents, keyFromDate(date));
  const items: DayItem[] = [
    ...(day?.shifts ?? []).map((s): DayItem => {
      const sh = s.placed.shift;
      return {
        k: 's' + s.placed.id + (s.continued ? '+' : ''), kind: 'shift', start: s.start, end: s.end, color: sh.color, icon: sh.icon, title: sh.title, continued: s.continued,
        time: s.continued ? fill(t.calendar.toTime, { time: formatTime(sh.end_hour, sh.end_minute) }) : span(sh.start_hour, sh.start_minute, sh.end_hour, sh.end_minute),
        open: () => actions.onShift(s.placed),
      };
    }),
    ...(day?.blocks ?? []).map((b): DayItem => {
      const e = blockEndTime(b);
      const start = b.start_hour * 60 + b.start_minute;
      return {
        k: 'b' + b.id, kind: 'block', start, end: Math.min(1440, start + b.duration_minutes), color: b.color, title: b.title,
        time: span(b.start_hour, b.start_minute, e.hour, e.minute),
        open: () => actions.onBlock(b, date),
      };
    }),
    ...dev.allDay.map((e): DayItem => ({
      k: 'a' + e.id, kind: 'device', start: -1, end: -1, color: e.color, title: e.title, time: t.calendar.allDay, open: () => actions.onDeviceEvent(e),
    })),
    ...dev.timed.map((g): DayItem => ({
      k: 'd' + g.event.id, kind: 'device', start: g.start, end: g.end, color: g.event.color, title: g.event.title, earlier: g.event.startDate !== keyFromDate(date),
      time: span(g.event.start_hour, g.event.start_minute, g.event.end_hour, g.event.end_minute),
      open: () => actions.onDeviceEvent(g.event),
    })),
  ];
  const rank: Record<DayItemKind, number> = { shift: 0, block: 1, device: 2 };
  return items.sort((a, b) => (byKind ? rank[a.kind] - rank[b.kind] : 0) || a.start - b.start);
}

/** What a screen reader says for a day: the date, then everything on it. */
export function dayLabel(t: Dictionary, locale: Locale, date: Date, items: DayItem[], today: boolean): string {
  const parts = [capitalize(formatDate(locale, date, 'fullDay')) + (today ? `, ${t.calendar.today}` : '')];
  if (items.length === 0) parts.push(t.calendar.nothingPlanned);
  for (const it of items) parts.push(`${it.title}, ${it.time}`);
  return parts.join('. ');
}

export function DayList({ items }: { items: DayItem[] }) {
  const { t } = useI18n();
  if (items.length === 0) return <p className="card dlist__none">{t.calendar.emptyDay}</p>;
  return (
    <ul className="card dlist">
      {items.map((it) => (
        <li key={it.k}>
          <button type="button" className="dlist__row" onClick={it.open}>
            {it.kind === 'shift' ? <ShiftTile icon={it.icon!} color={it.color} /> : it.kind === 'block' ? <BlockTile color={it.color} /> : <EventTile />}
            <span className={`dlist__name${it.kind === 'shift' ? ' b' : ''}`}>{it.title}</span>
            <span className="dlist__time">{it.time}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
