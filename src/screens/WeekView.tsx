// The week as a rota: days are rows, hours run across. Tapping a row opens the
// day. A caption under each bar says in words what the bars show.

import { isSameDay } from 'date-fns';
import type { CSSProperties } from 'react';
import type { DeviceEvent } from '../lib/types';
import { formatTime } from '../lib/types';
import { summarize, type DayContent } from '../lib/days';
import { SHIFT_ICON_NAME, textOn } from '../lib/shiftIcons';
import { useI18n } from '../i18n/I18n';
import { formatDate, formatHours } from '../i18n/format';
import { Icon } from '../ui/icons';
import type { CalendarActions } from './CalendarScreen';
import { dayItems, dayLabel, type DayItem } from './DayList';

const TICKS = [0, 6, 12, 18, 24];
const pct = (m: number) => `${(m / 1440) * 100}%`;
const short = (time: string) => time.replace(/:00/g, '');

export function WeekView({ contents, deviceEvents, now, actions }: { contents: DayContent[]; deviceEvents: DeviceEvent[]; now: Date; actions: CalendarActions }) {
  const { t, locale } = useI18n();
  const total = summarize(contents);
  const blocks = total.total - total.shifts;

  const caption = (items: DayItem[]) =>
    items
      .filter((it) => !it.continued)
      .map((it) => {
        if (it.kind !== 'shift') return it.start < 0 || it.earlier ? it.title : `${it.title} ${formatTime(Math.floor(it.start / 60), it.start % 60)}`;
        // the bar already carries the name when there is room for it
        return it.end - it.start < 240 ? `${it.title} ${short(it.time)}` : short(it.time);
      })
      .join(', ');

  return (
    <>
      <div className="rota">
        <div className="rota__ticks" aria-hidden="true">
          {TICKS.map((h) => (
            <span key={h} style={{ left: pct(h * 60) }}>
              {formatTime(h % 24, 0)}
            </span>
          ))}
        </div>
        <div className="card rota__card">
          {contents.map((c) => {
            const today = isSameDay(c.date, now);
            const items = dayItems(t, c.date, c, deviceEvents, actions, true);
            const shifts = items.filter((it) => it.kind === 'shift');
            const others = items.filter((it) => it.kind !== 'shift' && it.start >= 0);
            const text = caption(items);
            return (
              <button key={c.key} type="button" className={`rota__row${today ? ' today' : ''}`} onClick={() => actions.onGoToDay(c.date)} aria-label={dayLabel(t, locale, c.date, items, today)} aria-current={today ? 'date' : undefined}>
                <span className="rota__day">
                  <small>{formatDate(locale, c.date, 'weekdayShort').replace('.', '')}</small>
                  <b>{c.date.getDate()}</b>
                </span>
                <span className="rota__track">
                  {shifts.map((it) => {
                    const long = it.end - it.start >= 240;
                    const runsOn = it.end === 1440;
                    return (
                      <span key={it.k} className={`bar${it.continued ? ' bar--from' : ''}${runsOn ? ' bar--on' : ''}${long ? '' : ' bar--tiny'}`} style={{ left: pct(it.start), width: `calc(${pct(it.end - it.start)} - 1px)`, background: it.color, color: textOn(it.color) }}>
                        <Icon name={SHIFT_ICON_NAME[it.icon!]} />
                        {long && <b>{it.continued ? short(it.time) : it.title}</b>}
                      </span>
                    );
                  })}
                  {others.map((it) => {
                    const over = shifts.some((s) => s.start < it.end && s.end > it.start);
                    const style: CSSProperties = { left: pct(it.start), width: `calc(${pct(it.end - it.start)} - 1px)`, ['--c' as string]: it.color };
                    return <i key={it.k} className={`bit bit--${it.kind}${over ? ' bit--over' : ''}`} style={style} />;
                  })}
                  {items.length === 0 && <span className="rota__off">{t.rotation.off}</span>}
                  <small className="rota__cap">{text}</small>
                  {today && <i className="rota__now" style={{ left: pct(now.getHours() * 60 + now.getMinutes()) }} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="stats">
        <Stat label={t.common.shifts} value={formatHours(locale, total.shifts)} unit={t.calendar.hoursShort} />
        <Stat label={t.calendar.blocks} value={formatHours(locale, blocks)} unit={t.calendar.hoursShort} />
      </div>
    </>
  );
}

export function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="card stat">
      <span>{label}</span>
      <p>
        <b>{value}</b> {unit}
      </p>
    </div>
  );
}
