// Create / edit a rotation: a repeating cycle of shifts (or days off), placed
// on the calendar from a chosen day. "Place" saves the rotation and places it. Placing never removes shifts
// that are already there; days that already hold the same shift are skipped.

import { useEffect, useState } from 'react';
import { addDays } from 'date-fns';
import { repo, useData } from '../app/store';
import { useI18n } from '../i18n/I18n';
import { fill } from '../i18n/format';
import { dateFromKey, keyFromDate } from '../lib/recurrence';
import type { Rotation } from '../lib/types';
import { ROTATION_MAX_DAYS, ROTATION_MIN_DAYS } from '../lib/types';
import { haptics } from '../native/platform';
import { Dialog, Sheet } from '../ui/Sheet';
import { ChoiceRow } from '../ui/ChoiceRow';
import { useToast } from '../ui/controls';
import { DateRow, NameCard } from '../ui/fields';
import { SHIFT_ICON_NAME, textOn } from '../lib/shiftIcons';
import { Icon } from '../ui/icons';

const LENGTHS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 21, 28].filter((n) => n >= ROTATION_MIN_DAYS && n <= ROTATION_MAX_DAYS);
const WEEKS = [1, 2, 4, 8, 12, 26];

export function RotationSheet({ open, rotation, from: startOn, onClose }: { open: boolean; rotation: Rotation | null; /** Day the "Start on" row opens with; today when left out. */ from?: string; onClose: () => void }) {
  const { t } = useI18n();
  const data = useData();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [pattern, setPattern] = useState<(string | null)[]>([null, null, null, null]);
  const [from, setFrom] = useState(keyFromDate(new Date()));
  const [weeks, setWeeks] = useState(4);
  const [picked, setPicked] = useState(0);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirm(false);
    setTitle(rotation?.title ?? '');
    setPattern(rotation ? [...rotation.pattern] : [null, null, null, null]);
    setFrom(startOn ?? keyFromDate(new Date()));
    setWeeks(4);
    setPicked(0);
  }, [open, rotation, startOn]);

  if (!open) return null;

  const lengths = LENGTHS.includes(pattern.length) ? LENGTHS : [...LENGTHS, pattern.length].sort((a, b) => a - b);
  const changeLength = (n: number) => {
    setPattern((prev) => Array.from({ length: n }, (_, i) => prev[i] ?? null));
    setPicked((p) => Math.min(p, n - 1));
  };
  const setDay = (i: number, shiftId: string | null) => setPattern((prev) => prev.map((v, j) => (j === i ? shiftId : v)));

  /** Checks the form and saves the rotation. Returns the saved rotation's id, or null if the form is not valid. */
  const saveOnly = async (): Promise<string | null> => {
    if (!title.trim()) {
      setError(t.blockModal.titleRequired);
      haptics.warning();
      return null;
    }
    if (pattern.every((v) => v === null)) {
      setError(t.rotation.needShift);
      haptics.warning();
      return null;
    }
    if (rotation) {
      await repo.updateRotation(rotation.id, { title, pattern });
      return rotation.id;
    }
    const created = await repo.createRotation({ title, pattern });
    return created.id;
  };

  const save = async () => {
    if (!(await saveOnly())) return;
    haptics.success();
    onClose();
  };

  const placeOnCalendar = async () => {
    const id = await saveOnly();
    if (!id) return;
    const placed = await repo.applyRotation(id, from, weeks * 7);
    if (placed > 0) {
      haptics.success();
      toast(fill(t.rotation.applied, { count: placed }));
    } else {
      haptics.warning();
      toast(t.rotation.appliedNone, 'warn');
    }
    onClose();
  };

  const shiftById = new Map(data.shifts.map((x) => [x.id, x]));
  const long = pattern.length > 8;
  // What "Place" would add: worked days in the range that do not already hold the same shift.
  const taken = new Set(data.assignments.map((x) => `${x.shift_id}@${x.shift_date}`));
  const start = dateFromKey(from);
  const count = Array.from({ length: weeks * 7 }, (_, i) => pattern[i % pattern.length] && `${pattern[i % pattern.length]}@${keyFromDate(addDays(start, i))}`).filter((k) => k && !taken.has(k)).length;

  return (
    <Sheet open onClose={onClose} title={rotation ? t.rotation.editTitle : t.rotation.newTitle} onConfirm={save}>
      <NameCard
        label={t.rotation.name}
        value={title}
        onChange={(v) => {
          setTitle(v);
          setError('');
        }}
        placeholder={t.rotation.namePlaceholder}
        maxLength={100}
        autoFocus={!rotation}
        error={error}
      />

      <div className="card cycle">
        <ChoiceRow name={t.rotation.cycle} ariaLabel={t.rotation.cycle} value={String(pattern.length)} onChange={(v) => changeLength(Number(v))} options={lengths.map((n) => ({ value: String(n), label: fill(t.rotation.days, { n }) }))} />
        <div className={`cycle__days${long ? ' cycle__days--long' : ''}`} role="radiogroup" aria-label={t.rotation.pattern}>
          {pattern.map((id, i) => {
            const s = id ? shiftById.get(id) : undefined;
            const label = fill(t.rotation.day, { n: i + 1 });
            return (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={i === picked}
                aria-label={`${label}, ${s ? s.title : t.rotation.off}`}
                className={i === picked ? 'on' : ''}
                style={s ? { background: s.color, color: textOn(s.color) } : undefined}
                onClick={() => {
                  haptics.tick();
                  setPicked(i);
                }}
              >
                <small>{long ? i + 1 : label}</small>
                {s ? <Icon name={SHIFT_ICON_NAME[s.icon]} /> : <i />}
                {!long && <span>{s ? s.title : t.rotation.off}</span>}
              </button>
            );
          })}
        </div>
        {/* The shift for the chosen day. Choosing one moves on to the next day. */}
        <div className="cycle__pick" role="group" aria-label={fill(t.rotation.day, { n: picked + 1 })}>
          {[...data.shifts, null].map((s) => (
            <button
              key={s?.id ?? 'off'}
              type="button"
              aria-pressed={pattern[picked] === (s?.id ?? null)}
              onClick={() => {
                haptics.tick();
                setDay(picked, s?.id ?? null);
                setPicked((p) => Math.min(pattern.length - 1, p + 1));
                setError('');
              }}
            >
              <i style={s ? { background: s.color } : undefined} />
              {s ? s.title : t.rotation.off}
            </button>
          ))}
        </div>
      </div>

      <h3 className="h2">{t.rotation.apply}</h3>
      <div className="grp">
        <DateRow name={t.rotation.applyFrom} value={from} onChange={(v) => v && setFrom(v)} />
        <ChoiceRow name={t.rotation.applyFor} ariaLabel={t.rotation.applyFor} value={String(weeks)} onChange={(v) => setWeeks(Number(v))} options={WEEKS.map((w) => ({ value: String(w), label: w === 1 ? t.rotation.week : fill(t.rotation.weeks, { n: w }) }))} />
      </div>
      <button type="button" className="btn" onClick={placeOnCalendar} disabled={count === 0}>
        {count === 1 ? t.rotation.placeOne : count === 0 ? t.rotation.apply : fill(t.rotation.place, { n: count })}
      </button>
      {count === 0 && pattern.some((v) => v !== null) && <p className="note note--c">{t.rotation.appliedNone}</p>}
      {rotation && (
        <button type="button" className="btn btn--danger" onClick={() => setConfirm(true)}>
          {t.rotation.delete}
        </button>
      )}
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t.rotation.delete}
        message={fill(t.rotation.confirmDelete, { title: rotation?.title ?? '' })}
        actions={[{ label: t.common.delete, kind: 'danger', onClick: async () => { if (rotation) await repo.deleteRotation(rotation.id); haptics.warning(); setConfirm(false); onClose(); } }]}
      />
    </Sheet>
  );
}
