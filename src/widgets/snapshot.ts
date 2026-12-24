// What the home-screen widgets show. A widget cannot run the app, so the app
// writes this summary to the phone after every change and the native widgets
// (ios/App/SlateWidgets, android/.../widget) only read it. Everything is
// worked out here (recurrences, translations, colours); the widgets add the
// time of day. The format is described in docs/widgets.md.

import { addDays, addMonths, endOfMonth, startOfMonth } from 'date-fns';
import type { SlateData } from '../data/schema';
import type { Dictionary } from '../i18n/dictionaries';
import { INTL_TAGS, type Locale } from '../i18n/config';
import { weekdayNames } from '../i18n/format';
import { dayContents, daysFrom, weekStart } from '../lib/days';
import { keyFromDate } from '../lib/recurrence';
import { deviceEventsForDay, paidShiftMinutes, shiftDurationMinutes, type DeviceEvent, type ShiftIcon } from '../lib/types';

/** Whole months written after the current one. After that a widget asks to open the app. */
export const MONTHS_AHEAD = 6;

export interface WidgetItem {
  /** s = shift (solid colour), b = block (tint), e = phone event (outline). */
  k: 's' | 'b' | 'e';
  /** Name. */
  n: string;
  /** Colour, #RRGGBB. */
  c: string;
  /** Start and end on this day, in minutes from midnight (0 to 1440). Missing on an all-day event. */
  a?: number;
  b?: number;
  /** Shifts only: definition id, icon, whole length in minutes. */
  id?: string;
  ic?: ShiftIcon;
  t?: number;
  /** Paid minutes, on the day the shift starts. */
  p?: number;
  /** The shift began the day before; `b` is when it ends. */
  cont?: true;
}

export interface WidgetSnapshot {
  v: 1;
  /** BCP 47 tag for dates and decimals. */
  locale: string;
  theme: 'dark' | 'light' | 'system';
  accent: { dark: string; light: string };
  /** First and last day covered, 'yyyy-MM-dd'. */
  from: string;
  to: string;
  /** Days with something on them. */
  days: Record<string, WidgetItem[]>;
  /** Monday first: "M", "T"… and "Mon", "Tue"… */
  weekdayLetters: string[];
  weekdays: string[];
  text: Record<string, string>;
}

/** The first and last day a snapshot written now covers. */
export function snapshotRange(now: Date): { from: Date; to: Date } {
  const week = weekStart(now);
  const month = startOfMonth(now);
  return { from: week < month ? week : month, to: endOfMonth(addMonths(now, MONTHS_AHEAD)) };
}

export function widgetSnapshot(
  data: SlateData,
  events: DeviceEvent[],
  now: Date,
  locale: Locale,
  d: Dictionary,
  accent: { dark: string; light: string },
): WidgetSnapshot {
  const { from, to } = snapshotRange(now);
  const first = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const list: Date[] = daysFrom(first, 400);
  const lastKey = keyFromDate(to);
  const contents = dayContents(data, list.slice(0, list.findIndex((x) => keyFromDate(x) === lastKey) + 1));

  const days: WidgetSnapshot['days'] = {};
  for (const day of contents) {
    const { allDay, timed } = deviceEventsForDay(events, day.key);
    const items: WidgetItem[] = [
      ...day.shifts.map(({ placed, start, end, continued }): WidgetItem => {
        const s = placed.shift;
        const base = { k: 's' as const, n: s.title, c: s.color, a: start, b: end, id: s.id, ic: s.icon, t: shiftDurationMinutes(s) };
        return continued ? { ...base, cont: true } : { ...base, p: paidShiftMinutes(s) };
      }),
      ...day.blocks.map((b): WidgetItem => {
        const start = b.start_hour * 60 + b.start_minute;
        return { k: 'b', n: b.title || d.categories[b.category], c: b.color, a: start, b: Math.min(start + b.duration_minutes, 1440) };
      }),
      ...timed.map(({ event, start, end }): WidgetItem => ({ k: 'e', n: event.title || d.calendar.deviceEvent, c: event.color, a: start, b: end })),
    ].sort((x, y) => x.a! - y.a! || y.b! - x.b!);
    const whole = allDay.map((e): WidgetItem => ({ k: 'e', n: e.title || d.calendar.deviceEvent, c: e.color }));
    if (items.length || whole.length) days[day.key] = [...items, ...whole];
  }

  const w = d.widgets;
  const names = weekdayNames(locale);
  return {
    v: 1,
    locale: INTL_TAGS[locale],
    theme: data.settings.theme,
    accent,
    from: keyFromDate(first),
    to: lastKey,
    days,
    weekdayLetters: names.map((n) => n.slice(0, 1).toUpperCase()),
    weekdays: names,
    text: {
      now: d.calendar.now, today: d.calendar.today, tomorrow: d.calendar.tomorrow, dayOff: d.calendar.dayOff,
      range: d.calendar.range, untilLeft: d.calendar.untilLeft, allDay: d.calendar.allDay, nothing: d.calendar.nothingPlanned,
      until: w.until, days: w.days, more: w.more, off: d.rotation.off, paidWeek: w.paidWeek, paidWeekShort: w.paidWeekShort,
      others: w.others, sum: w.sum, sumOne: w.sumOne, noShifts: w.noShifts, placeOne: w.placeOne, open: w.open, done: w.done,
    },
  };
}

/** The last day phone events are read for: they change outside Slate, so far ahead is not worth it. */
export const eventsEnd = (now: Date) => addDays(now, 45);
