// The Shifts tab: the shifts the user saved, how many are on this month, and rotations.

import { useMemo, useState } from 'react';
import { endOfMonth, startOfMonth } from 'date-fns';
import { useData } from '../app/store';
import { useI18n } from '../i18n/I18n';
import { fill, formatDate, formatHours } from '../i18n/format';
import { keyFromDate } from '../lib/recurrence';
import type { Rotation, Shift } from '../lib/types';
import { formatTime, isOvernightShift, paidShiftMinutes } from '../lib/types';
import { placedShifts } from '../data/repository';
import { ShiftSheet } from '../sheets/ShiftSheet';
import { RotationSheet } from '../sheets/RotationSheet';
import { platform } from '../native/platform';
import { SHIFT_ICON_NAME, textOn } from '../lib/shiftIcons';
import { Icon } from '../ui/icons';
import { RoundButton, SectionTitle, ShiftTile, Title } from '../ui/page';
import { Stat } from './WeekView';

export function ShiftsScreen() {
  const { t, locale } = useI18n();
  const data = useData();
  const [editing, setEditing] = useState<Shift | null | undefined>(undefined);
  const [editingRotation, setEditingRotation] = useState<Rotation | null | undefined>(undefined);
  const now = new Date();
  const month = useMemo(() => placedShifts(data, keyFromDate(startOfMonth(now)), keyFromDate(endOfMonth(now))), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const monthMinutes = month.reduce((m, p) => m + paidShiftMinutes(p.shift), 0);

  const shiftById = new Map(data.shifts.map((s) => [s.id, s]));
  const newShift = () => setEditing(null);

  return (
    <div className="page">
      <Title right={platform === 'android' ? undefined : <RoundButton icon="plus" label={t.create.newShift} onClick={newShift} />}>{t.shiftsView.title}</Title>

      {data.shifts.length === 0 ? (
        <div className="empty">
          <div className="empty__art" aria-hidden="true">
            <i />
            <i />
            <i />
            <b />
          </div>
          <div>
            <h2>{t.shiftsView.empty}</h2>
            <p>{t.shiftsView.emptyHint}</p>
          </div>
          <button type="button" className="btn btn--fit" onClick={newShift}>
            {t.shiftsView.createFirst}
          </button>
        </div>
      ) : (
        <>
          <div className="stats">
            <Stat label={fill(t.shiftsView.inMonth, { month: formatDate(locale, now, 'monthLong') })} value={String(month.length)} unit={t.common.shifts.toLowerCase()} />
            <Stat label={t.shiftsView.paidHours} value={formatHours(locale, monthMinutes)} unit={t.calendar.hoursShort} />
          </div>
          <ul className="card dlist">
            {data.shifts.map((s) => (
              <li key={s.id}>
                <button type="button" className="dlist__row srow" onClick={() => setEditing(s)}>
                  <ShiftTile icon={s.icon} color={s.color} size={44} />
                  <span className="srow__t">
                    <b className="syne">{s.title}</b>
                    <span>
                      {fill(t.calendar.range, { start: formatTime(s.start_hour, s.start_minute), end: formatTime(s.end_hour, s.end_minute) })}
                      {isOvernightShift(s) && ` ${t.shiftsView.nextDay}`}
                      {s.break_minutes > 0 && `, ${fill(t.breaks.withBreak, { minutes: s.break_minutes })}`}
                    </span>
                  </span>
                  <Icon name="chevronRight" className="irow__ch" />
                </button>
              </li>
            ))}
          </ul>

          <SectionTitle>{t.rotation.section}</SectionTitle>
          {data.rotations.length === 0 && <p className="note">{t.rotation.intro}</p>}
          {data.rotations.map((r) => (
            <button key={r.id} type="button" className="card rot press" onClick={() => setEditingRotation(r)}>
              <span className="rot__head">
                <span className="srow__t">
                  <b className="syne">{r.title}</b>
                  <span>{fill(t.rotation.worked, { n: r.pattern.length, worked: r.pattern.filter((v) => v !== null).length })}</span>
                </span>
                <Icon name="chevronRight" className="irow__ch" />
              </span>
              <span className="rot__days" style={{ gridTemplateColumns: `repeat(${r.pattern.length <= 8 ? r.pattern.length : 7}, minmax(0, 1fr))` }} aria-hidden="true">
                {r.pattern.map((id, i) => {
                  const s = id ? shiftById.get(id) : undefined;
                  return s ? (
                    <i key={i} style={{ background: s.color, color: textOn(s.color) }}>
                      <Icon name={SHIFT_ICON_NAME[s.icon]} />
                    </i>
                  ) : (
                    <i key={i} className="off" />
                  );
                })}
              </span>
            </button>
          ))}
          <button type="button" className="btn btn--card" onClick={() => setEditingRotation(null)}>
            <Icon name="plus" />
            {t.rotation.add}
          </button>
        </>
      )}

      {platform === 'android' && data.shifts.length > 0 && (
        <button type="button" className="fab fab--page" onClick={newShift} aria-label={t.create.newShift}>
          <Icon name="plus" />
        </button>
      )}
      <ShiftSheet open={editing !== undefined} shift={editing ?? null} placed={null} placeOn={null} onClose={() => setEditing(undefined)} />
      <RotationSheet open={editingRotation !== undefined} rotation={editingRotation ?? null} onClose={() => setEditingRotation(undefined)} />
    </div>
  );
}
