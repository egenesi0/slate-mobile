// One day: the shift card, all-day events, and a timeline that starts just
// before the first thing on the day. Things that overlap share the width.
// Tapping an empty hour adds there.

import type { CSSProperties, MouseEvent } from 'react';
import { isSameDay } from 'date-fns';
import type { DeviceEvent } from '../lib/types';
import { formatTime, layoutOverlaps } from '../lib/types';
import type { DayContent } from '../lib/days';
import { SHIFT_ICON_NAME, textOn } from '../lib/shiftIcons';
import { useI18n } from '../i18n/I18n';
import { formatDate } from '../i18n/format';
import { Icon } from '../ui/icons';
import type { CalendarActions } from './CalendarScreen';
import { dayItems, type DayItem } from './DayList';
import { DayHero } from './DayHero';
import { EmptyDay } from './EmptyDay';

const HOUR = 46;
const MIN_MINUTES = 40; // the least a card can be to hold its name

export function DayView({ date, day, deviceEvents, now, actions }: { date: Date; day: DayContent; deviceEvents: DeviceEvent[]; now: Date; actions: CalendarActions }) {
  const { t, locale } = useI18n();
  const items = dayItems(t, date, day, deviceEvents, actions);
  const allDay = items.filter((it) => it.start < 0);
  // An overnight shift is drawn to its real end, past midnight.
  const timed = items
    .filter((it) => it.start >= 0)
    .map((it) => {
      const seg = day.shifts.find((s) => !s.continued && it.k === 's' + s.placed.id);
      const sh = seg?.placed.shift;
      const end = sh && seg.end === 1440 ? 1440 + (sh.end_hour * 60 + sh.end_minute) : it.end;
      return { ...it, end };
    });
  const isToday = isSameDay(date, now);
  const minute = now.getHours() * 60 + now.getMinutes();

  if (items.length === 0) return <EmptyDay onAdd={() => actions.onSlot(date, 9)} />;

  const starts = timed.map((it) => it.start);
  if (isToday) starts.push(minute);
  const from = starts.length ? Math.max(0, Math.floor(Math.min(...starts) / 60) - 1) : 7;
  const to = Math.max(24, Math.ceil(Math.max(0, ...timed.map((it) => it.end)) / 60));
  const y = (m: number) => (m / 60 - from) * HOUR;
  const slots = layoutOverlaps(timed.map((it) => ({ key: it.k, start: it.start, end: Math.max(it.end, it.start + MIN_MINUTES) })));
  const nextDay = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);

  const addAt = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button')) return;
    const top = e.clientY - e.currentTarget.getBoundingClientRect().top;
    actions.onSlot(date, Math.min(23, Math.max(0, Math.floor(top / HOUR) + from)));
  };

  return (
    <>
      <DayHero date={date} day={day} now={now} onShift={actions.onShift} />
      {allDay.map((it) => (
        <button key={it.k} type="button" className="allday press" onClick={it.open}>
          <Icon name="calendar" />
          <b>{it.title}</b>
          <span>{it.time}</span>
        </button>
      ))}
      <div className="tl" style={{ height: (to - from) * HOUR + 20 }} onClick={addAt}>
        {Array.from({ length: to - from + 1 }, (_, i) => {
          const h = from + i;
          const midnight = h === 24 && to > 24;
          const underNow = isToday && Math.abs(h * 60 - minute) < 20;
          return (
            <div key={h} className={`tl__h${midnight ? ' tl__h--day' : ''}`} style={{ top: i * HOUR }}>
              {!underNow && <span>{midnight ? `${formatDate(locale, nextDay, 'weekdayShort')} ${nextDay.getDate()}` : formatTime(h % 24, 0)}</span>}
            </div>
          );
        })}
        <div className="tl__items">
          {timed.map((it) => {
            const slot = slots.get(it.k);
            const cols = slot?.cols ?? 1;
            const col = slot?.col ?? 0;
            const height = Math.max(y(it.end) - y(it.start) - 3, 27);
            const style: CSSProperties = {
              top: y(it.start) + 2,
              height,
              left: `${(col / cols) * 100}%`,
              width: `calc(${100 / cols}% - ${col < cols - 1 ? 4 : 0}px)`,
              ['--c' as string]: it.color,
            };
            return <TimelineItem key={it.k} item={it} style={style} oneLine={height < 50} narrow={cols > 1} />;
          })}
        </div>
        {isToday && (
          <div className="tl__now" style={{ top: y(minute) }}>
            <span>{formatTime(now.getHours(), now.getMinutes())}</span>
          </div>
        )}
      </div>
    </>
  );
}

function TimelineItem({ item, style, oneLine, narrow }: { item: DayItem; style: CSSProperties; oneLine: boolean; narrow: boolean }) {
  const time = narrow ? item.time.replace(/:00/g, '') : item.time;
  if (item.kind === 'shift') {
    return (
      <button type="button" className={`ti ti--shift${oneLine ? ' ti--one' : ''}`} style={style} onClick={item.open}>
        <span className="ti__lane" style={{ color: textOn(item.color) }}>
          <Icon name={SHIFT_ICON_NAME[item.icon!]} />
        </span>
        <span className="ti__body">
          <b className="syne">{item.title}</b>
          <span>{time}</span>
        </span>
      </button>
    );
  }
  return (
    <button type="button" className={`ti ti--${item.kind}${oneLine ? ' ti--one' : ''}`} style={style} onClick={item.open}>
      {item.kind === 'block' ? <i className="sq" /> : <Icon name="calendar" />}
      <span className="ti__body">
        <b>{item.title}</b>
        {!(oneLine && narrow) && <span>{time}</span>}
      </span>
    </button>
  );
}
