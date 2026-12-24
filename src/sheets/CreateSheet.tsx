// Adding to a day: the user's shifts as tiles (one tap puts a shift on the
// day), then a new block, a new shift or a rotation.

import { useEffect, useState } from 'react';
import { repo, useData } from '../app/store';
import { useI18n } from '../i18n/I18n';
import { capitalize, fill, formatDate } from '../i18n/format';
import { haptics } from '../native/platform';
import { keyFromDate } from '../lib/recurrence';
import { SHIFT_ICON_NAME, textOn } from '../lib/shiftIcons';
import { formatTime, type Rotation } from '../lib/types';
import { Sheet } from '../ui/Sheet';
import { Icon, type IconName } from '../ui/icons';

export function CreateSheet({ context, onClose, onEvent, onNewShift, onRotation }: {
  context: { date: Date; hour: number } | null;
  onClose: () => void;
  onEvent: () => void;
  onNewShift: (dateKey: string) => void;
  onRotation: (rotation: Rotation | null, dateKey: string) => void;
}) {
  const { t, locale } = useI18n();
  const { shifts, assignments, rotations } = useData();
  const [choosing, setChoosing] = useState(false);
  useEffect(() => setChoosing(false), [context]);
  if (!context) return null;
  const dateKey = keyFromDate(context.date);
  const placedHere = new Set(assignments.filter((a) => a.shift_date === dateKey).map((a) => a.shift_id));

  const row = (key: string, icon: IconName, name: string, hint: string, onClick: () => void) => (
    <button key={key} type="button" className="addrow" onClick={onClick}>
      <Icon name={icon} />
      <span>
        <b>{name}</b>
        <span>{hint}</span>
      </span>
      <Icon name="chevronRight" className="irow__ch" />
    </button>
  );
  const rotationHint = (r: Rotation) => fill(t.rotation.worked, { n: r.pattern.length, worked: r.pattern.filter((v) => v !== null).length });
  const block = row('block', 'clock', t.blockModal.newTitle, t.create.eventHint, onEvent);
  const shift = row('shift', 'rota', t.create.newShift, t.create.shiftHint, () => onNewShift(dateKey));

  return (
    <Sheet
      key={choosing ? 'rotations' : 'add'}
      open
      onClose={choosing ? () => setChoosing(false) : onClose}
      title={choosing ? t.create.placeRotation : capitalize(formatDate(locale, context.date, 'weekdayDay'))}
      compact
    >
      {choosing ? (
        <div className="grp">
          {rotations.map((r) => row(r.id, 'repeat', r.title, rotationHint(r), () => onRotation(r, dateKey)))}
          {row('new', 'plus', t.rotation.add, t.create.rotationHint, () => onRotation(null, dateKey))}
        </div>
      ) : (
        <>
          {shifts.length > 0 ? (
            <div className="addgrid">
              {shifts.map((s) => {
                const placed = placedHere.has(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`addtile${placed ? ' placed' : ''}`}
                    style={{ ['--c' as string]: s.color, color: textOn(s.color) }}
                    aria-disabled={placed || undefined}
                    onClick={async () => {
                      if (placed) return haptics.warning();
                      await repo.assignShift(s.id, dateKey);
                      haptics.success();
                      onClose();
                    }}
                  >
                    <span className="addtile__top">
                      <Icon name={SHIFT_ICON_NAME[s.icon]} />
                      {placed && <Icon name="check" className="addtile__ck" />}
                    </span>
                    <span className="addtile__t">
                      <b className="syne">{s.title}</b>
                      <span>{placed ? t.create.onThisDay : fill(t.calendar.range, { start: formatTime(s.start_hour, s.start_minute), end: formatTime(s.end_hour, s.end_minute) })}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="addempty">
              <h3 className="syne">{t.create.emptyTitle}</h3>
              <p>{t.create.emptyHint}</p>
            </div>
          )}
          <div className="grp">
            {shifts.length > 0 ? [block, shift] : [shift, block]}
            {shifts.length > 0 &&
              row('rotation', 'repeat', t.create.placeRotation, rotations.length === 1 ? rotations[0].title : t.create.rotationHint, () =>
                rotations.length === 0 ? onRotation(null, dateKey) : rotations.length === 1 ? onRotation(rotations[0], dateKey) : setChoosing(true),
              )}
          </div>
        </>
      )}
    </Sheet>
  );
}
