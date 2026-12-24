// The month, in one of two styles (Settings › Views):
// - compact: a board of days, each filled with its shift's colour. A filled dot
//   is a block, a ring is a phone event. Tapping a day lists it underneath;
//   tapping it again opens the day.
// - detailed: every day names what is on it. Tapping opens the day's sheet.

import { useMemo } from 'react';
import { isSameDay, isSameMonth } from 'date-fns';
import type { DeviceEvent, Shift } from '../lib/types';
import type { DayContent } from '../lib/days';
import { useSettings } from '../app/store';
import { SHIFT_ICON_NAME, textOn } from '../lib/shiftIcons';
import { useI18n } from '../i18n/I18n';
import { capitalize, formatDate, weekdayNames } from '../i18n/format';
import { Icon } from '../ui/icons';
import { ShiftTile } from '../ui/page';
import type { CalendarActions } from './CalendarScreen';
import { DayList, dayItems, dayLabel } from './DayList';

interface Props {
  anchor: Date;
  contents: DayContent[];
  deviceEvents: DeviceEvent[];
  now: Date;
  actions: CalendarActions;
  selected: Date;
  onSelect: (d: Date) => void;
}

export function MonthView(props: Props) {
  const { monthStyle } = useSettings();
  return monthStyle === 'detailed' ? <DetailedMonth {...props} /> : <CompactMonth {...props} />;
}

function WeekdayRow({ now, anchor }: { now: Date; anchor: Date }) {
  const { locale } = useI18n();
  const labels = weekdayNames(locale);
  const today = isSameMonth(now, anchor) ? (now.getDay() + 6) % 7 : -1;
  return (
    <>
      {labels.map((l, i) => (
        <span key={i} className={`mwd${i === today ? ' today' : ''}`} aria-hidden="true">
          {l.slice(0, 1).toUpperCase()}
        </span>
      ))}
    </>
  );
}

function CompactMonth({ anchor, contents, deviceEvents, now, actions, selected, onSelect }: Props) {
  const { t, locale } = useI18n();
  const filled = useSettings().monthCompactShift === 'fill';
  const selectedDay = contents.find((c) => isSameDay(c.date, selected));

  // How many of each shift the month has, for the legend.
  const counts = useMemo(() => {
    const m = new Map<string, { shift: Shift; n: number }>();
    for (const c of contents) {
      if (!isSameMonth(c.date, anchor)) continue;
      for (const s of c.shifts) {
        if (s.continued) continue;
        const e = m.get(s.placed.shift.id) ?? { shift: s.placed.shift, n: 0 };
        e.n++;
        m.set(s.placed.shift.id, e);
      }
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [contents, anchor]);

  return (
    <>
      <div className="card board">
        <div className="board__grid">
          <WeekdayRow now={now} anchor={anchor} />
          {contents.map((c) => {
            if (!isSameMonth(c.date, anchor)) return <span key={c.key} className="mcell mcell--out" aria-hidden="true"><b>{c.date.getDate()}</b></span>;
            const items = dayItems(t, c.date, c, deviceEvents, actions, true);
            const shifts = c.shifts.filter((s) => !s.continued).map((s) => s.placed.shift);
            const main = shifts[0];
            const sel = isSameDay(c.date, selected);
            const today = isSameDay(c.date, now);
            return (
              <button
                key={c.key}
                type="button"
                className={`mcell${sel ? ' sel' : ''}${today ? ' today' : ''}`}
                style={main && filled ? { background: main.color, color: textOn(main.color) } : undefined}
                onClick={() => (sel ? actions.onGoToDay(c.date) : onSelect(c.date))}
                aria-label={dayLabel(t, locale, c.date, items, today)}
                aria-pressed={sel}
                aria-current={today ? 'date' : undefined}
              >
                <b>{c.date.getDate()}</b>
                <span className="mcell__m">
                  {filled ? shifts.slice(0, 2).map((s) => <Icon key={s.id} name={SHIFT_ICON_NAME[s.icon]} />) : shifts.slice(0, 2).map((s) => <i key={s.id} className="dot dot--shift" style={{ background: s.color }} />)}
                  {items.some((it) => it.kind === 'block') && <i className="dot" />}
                  {items.some((it) => it.kind === 'device') && <i className="dot dot--ring" />}
                </span>
              </button>
            );
          })}
        </div>
        <ul className="legend">
          {counts.map(({ shift, n }) => (
            <li key={shift.id}>
              <ShiftTile icon={shift.icon} color={shift.color} size={22} />
              {shift.title} {n}
            </li>
          ))}
          <li><i className="dot" />{t.common.event}</li>
          <li><i className="dot dot--ring" />{t.calendar.phoneEvent}</li>
        </ul>
      </div>
      <section className="group" aria-live="polite">
        <div className="h2">
          <h2>{capitalize(formatDate(locale, selected, 'weekdayDay'))}</h2>
          <button type="button" className="link" onClick={() => actions.onGoToDay(selected)}>
            {t.calendar.openDay}
          </button>
        </div>
        <DayList items={dayItems(t, selected, selectedDay, deviceEvents, actions)} />
      </section>
    </>
  );
}

const FIT = 3; // names that fit in a day

function DetailedMonth({ anchor, contents, deviceEvents, now, actions }: Props) {
  const { t, locale } = useI18n();
  const short = useSettings().monthDetailedShift === 'short';
  return (
    <div className="card board board--names">
      <div className="board__grid">
        <WeekdayRow now={now} anchor={anchor} />
        {contents.map((c) => {
          if (!isSameMonth(c.date, anchor)) return <span key={c.key} className="ncell ncell--out" aria-hidden="true"><b>{c.date.getDate()}</b></span>;
          const items = dayItems(t, c.date, c, deviceEvents, actions, true);
          const named = items.filter((it) => !it.continued);
          const shown = named.length > FIT ? named.slice(0, FIT - 1) : named;
          const today = isSameDay(c.date, now);
          return (
            <button key={c.key} type="button" className={`ncell${today ? ' today' : ''}`} onClick={() => actions.onOpenDay(c.date)} aria-label={dayLabel(t, locale, c.date, items, today)} aria-current={today ? 'date' : undefined}>
              <b>{c.date.getDate()}</b>
              {shown.map((it) => (
                <span key={it.k} className={`chip chip--${it.kind}`} style={{ ['--c' as string]: it.color, ...(it.kind === 'shift' ? { color: textOn(it.color) } : {}) }}>
                  {short && it.kind === 'shift' ? [...it.title].slice(0, 3).join('') : it.title}
                </span>
              ))}
              {named.length > shown.length && <small>+{named.length - shown.length}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
