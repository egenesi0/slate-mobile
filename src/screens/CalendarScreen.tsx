// The Calendar tab: the title with previous and next, the view switch, and the
// day, week, month and agenda views, turned with a finger. Owns the sheets for
// creating and editing blocks and placing shifts.

import { useEffect, useMemo, useState } from 'react';
import { addDays, addMonths, differenceInCalendarDays, endOfMonth, endOfWeek, isSameDay, isSameMonth, startOfMonth } from 'date-fns';
import { useData, useSettings } from '../app/store';
import { useI18n } from '../i18n/I18n';
import { capitalize, fill, formatDate, formatDayRange } from '../i18n/format';
import { useDeviceEvents } from '../calendar/CalendarProvider';
import { haptics, platform } from '../native/platform';
import type { Block, DeviceEvent, PlacedShift, Rotation, ViewMode } from '../lib/types';
import { dayContents, daysFrom, isoWeek, weekStart } from '../lib/days';
import { keyFromDate } from '../lib/recurrence';
import { textOn } from '../lib/shiftIcons';
import { Icon } from '../ui/icons';
import { Segmented } from '../ui/controls';
import { RoundButton, Title } from '../ui/page';
import { usePager } from '../ui/usePager';
import { WeekView } from './WeekView';
import { DayView } from './DayView';
import { MonthView } from './MonthView';
import { AgendaView } from './AgendaView';
import { dayItems, dayLabel } from './DayList';
import { BlockSheet, type BlockTarget } from '../sheets/BlockSheet';
import { CreateSheet } from '../sheets/CreateSheet';
import { RotationSheet } from '../sheets/RotationSheet';
import { ShiftSheet } from '../sheets/ShiftSheet';
import { DeviceEventSheet } from '../sheets/DeviceEventSheet';
import { DaySheet } from '../sheets/DaySheet';

export interface CalendarActions {
  onSlot: (date: Date, hour: number) => void;
  onBlock: (block: Block, date: Date) => void;
  onShift: (placed: PlacedShift) => void;
  onDeviceEvent: (event: DeviceEvent) => void;
  /** Lists the day in a sheet (detailed month). */
  onOpenDay: (date: Date) => void;
  /** Switches to the day view on that date. */
  onGoToDay: (date: Date) => void;
}

const VIEWS: ViewMode[] = ['day', 'week', 'month', 'agenda'];
const AGENDA_DAYS = 14;

export function CalendarScreen() {
  const { t, locale } = useI18n();
  const data = useData();
  const settings = useSettings();
  const [view, setView] = useState<ViewMode>(settings.defaultView);
  const [anchor, setAnchor] = useState(() => new Date());
  const [now, setNow] = useState(() => new Date());
  /** Compact month: the day listed under the board. */
  const [picked, setPicked] = useState<Date | null>(null);

  // sheets
  const [blockTarget, setBlockTarget] = useState<BlockTarget | null>(null);
  const [create, setCreate] = useState<{ date: Date; hour: number } | null>(null);
  const [shiftEdit, setShiftEdit] = useState<{ placed?: PlacedShift; placeOn?: string } | null>(null);
  const [rotate, setRotate] = useState<{ rotation: Rotation | null; from: string } | null>(null);
  const [deviceEvent, setDeviceEvent] = useState<DeviceEvent | null>(null);
  const [daySheet, setDaySheet] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  // range on screen
  const todayKey = keyFromDate(now);
  const range = useMemo(() => {
    if (view === 'month') return { start: weekStart(startOfMonth(anchor)), end: endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 }) };
    if (view === 'agenda') return { start: new Date(), end: addDays(new Date(), AGENDA_DAYS - 1) };
    const start = weekStart(anchor);
    return { start, end: addDays(start, 6) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, anchor, todayKey]);
  const days = useMemo(() => daysFrom(range.start, differenceInCalendarDays(range.end, range.start) + 1), [range]);
  const contents = useMemo(() => dayContents(data, days), [data, days]);
  const deviceEvents = useDeviceEvents(range.start, range.end);

  const pageKey = view === 'day' ? keyFromDate(anchor) : view === 'agenda' ? 'agenda' : `${view}-${keyFromDate(range.start)}-${anchor.getMonth()}`;
  const pager = usePager(
    pageKey,
    (dir) => {
      haptics.tick();
      setPicked(null);
      setAnchor((a) => (view === 'day' ? addDays(a, dir) : view === 'month' ? addMonths(a, dir) : addDays(a, 7 * dir)));
    },
    view !== 'agenda',
  );

  const goToday = () => {
    haptics.tick();
    setPicked(null);
    setAnchor(new Date());
  };
  const onToday = view === 'day' ? isSameDay(anchor, now) : view === 'month' ? isSameMonth(anchor, now) : view === 'agenda' || isSameDay(weekStart(anchor), weekStart(now));
  const selected = picked ?? (isSameMonth(now, anchor) ? now : startOfMonth(anchor));

  const actions: CalendarActions = {
    onSlot: (date, hour) => {
      haptics.light();
      setCreate({ date, hour });
    },
    onBlock: (block, date) => setBlockTarget({ block, date }),
    onShift: (placed) => setShiftEdit({ placed }),
    onDeviceEvent: setDeviceEvent,
    onOpenDay: setDaySheet,
    onGoToDay: (date) => {
      setAnchor(date);
      setView('day');
    },
  };
  // "+" adds to the day in view: the day itself, the picked day, or today when it is on screen.
  const addDate = view === 'day' ? anchor : view === 'month' ? selected : onToday ? now : range.start;
  const add = () => actions.onSlot(addDate, 9);

  const title =
    view === 'day' ? formatDate(locale, anchor, 'weekdayLong') : view === 'agenda' ? t.views.agenda : formatDate(locale, view === 'week' ? range.start : anchor, 'monthLong');
  const subtitle =
    view === 'day'
      ? formatDate(locale, anchor, 'dayMonthLong')
      : view === 'week'
        ? fill(t.calendar.weekTag, { n: isoWeek(range.start), range: formatDayRange(locale, range.start, range.end) })
        : view === 'month'
          ? String(anchor.getFullYear())
          : fill(t.calendar.fromToday, { date: formatDate(locale, now, 'dayMonthLong') });

  const dayKey = keyFromDate(anchor);
  const day = contents.find((c) => c.key === dayKey) ?? { date: anchor, key: dayKey, blocks: [], shifts: [], minutes: 0 };

  return (
    <div className="cal">
      <div className="cal__top">
        <div>
          <Title right={platform === 'android' ? undefined : <RoundButton icon="plus" label={t.calendar.add} onClick={add} />}>{capitalize(title)}</Title>
          <div className="cal__line">
            <p className="ell">{subtitle}</p>
            {!onToday && (
              <button type="button" className="link" onClick={goToday}>
                {t.calendar.today}
              </button>
            )}
            {view !== 'agenda' && (
              <>
                <button type="button" className="arrow" onClick={() => pager.go(-1)} aria-label={t.calendar.previous}>
                  <Icon name="chevronLeft" />
                </button>
                <button type="button" className="arrow" onClick={() => pager.go(1)} aria-label={t.calendar.next}>
                  <Icon name="chevronRight" />
                </button>
              </>
            )}
          </div>
        </div>
        <Segmented label={t.calendar.view} value={view} onChange={setView} options={VIEWS.map((v) => ({ value: v, label: t.views[v] }))} />
        {view === 'day' && (
          <div className="strip">
            {contents.map((c) => {
              const shift = c.shifts.find((s) => !s.continued)?.placed.shift;
              const today = isSameDay(c.date, now);
              const sel = c.key === dayKey;
              return (
                <button
                  key={c.key}
                  type="button"
                  className={`strip__d${sel ? ' sel' : ''}${today ? ' today' : ''}`}
                  style={shift ? { background: shift.color, color: textOn(shift.color) } : undefined}
                  onClick={() => {
                    if (sel) return;
                    haptics.tick();
                    setAnchor(c.date);
                  }}
                  aria-label={dayLabel(t, locale, c.date, dayItems(t, c.date, c, deviceEvents, actions, true), today)}
                  aria-pressed={sel}
                  aria-current={today ? 'date' : undefined}
                >
                  <small>{[...formatDate(locale, c.date, 'weekdayShort')][0].toUpperCase()}</small>
                  <b>{c.date.getDate()}</b>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="cal__pager" ref={pager.frame} {...pager.handlers}>
        <div className="cal__page" ref={pager.page}>
          {view === 'day' && <DayView date={anchor} day={day} deviceEvents={deviceEvents} now={now} actions={actions} />}
          {view === 'week' && <WeekView contents={contents} deviceEvents={deviceEvents} now={now} actions={actions} />}
          {view === 'month' && <MonthView anchor={anchor} contents={contents} deviceEvents={deviceEvents} now={now} actions={actions} selected={selected} onSelect={(d) => { haptics.tick(); setPicked(d); }} />}
          {view === 'agenda' && <AgendaView contents={contents} deviceEvents={deviceEvents} now={now} actions={actions} />}
        </div>
      </div>

      {platform === 'android' && (
        <button type="button" className="fab" onClick={add} aria-label={t.calendar.add}>
          <Icon name="plus" />
        </button>
      )}

      <CreateSheet
        context={create}
        onClose={() => setCreate(null)}
        onEvent={() => {
          if (!create) return;
          setBlockTarget({ date: create.date, hour: create.hour });
          setCreate(null);
        }}
        onNewShift={(dateKey) => {
          setCreate(null);
          setShiftEdit({ placeOn: dateKey });
        }}
        onRotation={(rotation, from) => {
          setCreate(null);
          setRotate({ rotation, from });
        }}
      />
      <BlockSheet target={blockTarget} onClose={() => setBlockTarget(null)} />
      <ShiftSheet
        open={shiftEdit !== null}
        shift={shiftEdit?.placed?.shift ?? null}
        placed={shiftEdit?.placed ?? null}
        placeOn={shiftEdit?.placeOn ?? null}
        onClose={() => setShiftEdit(null)}
      />
      <RotationSheet open={rotate !== null} rotation={rotate?.rotation ?? null} from={rotate?.from} onClose={() => setRotate(null)} />
      <DeviceEventSheet event={deviceEvent} onClose={() => setDeviceEvent(null)} />
      <DaySheet
        date={daySheet}
        contents={contents}
        deviceEvents={deviceEvents}
        actions={actions}
        onClose={() => setDaySheet(null)}
        onAdd={(d) => {
          setDaySheet(null);
          actions.onSlot(d, 9);
        }}
      />
    </div>
  );
}

