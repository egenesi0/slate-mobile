// Create / edit a Slate block (the web app's BlockModal).

import { useEffect, useState } from 'react';
import { repo, useSettings } from '../app/store';
import { useI18n } from '../i18n/I18n';
import { fill, formatDate, weekdayNames } from '../i18n/format';
import { haptics } from '../native/platform';
import { dateFromKey, keyFromDate, weekOffsetForDate } from '../lib/recurrence';
import type { Block, BlockCategory, BlockFormData, RecurrenceType } from '../lib/types';
import { CATEGORIES, CATEGORY_COLORS, COLOR_PALETTE, blockEndTime, colorKey, formatDuration, formatTime } from '../lib/types';
import { Dialog, Sheet } from '../ui/Sheet';
import { ChoiceRow } from '../ui/ChoiceRow';
import { Swatches } from '../ui/controls';
import { DateRow, NameCard, TimeTiles } from '../ui/fields';
import type { DeleteScope } from '../data/repository';
import { ReminderField } from './ReminderField';

/** From one "HH:MM" to the next time the clock shows the other. */
const minutesBetween = (from: string, to: string) => {
  const [a, b] = [from, to].map((v) => v.split(':').map(Number)).map(([h, m]) => h * 60 + m);
  return (b - a + 1440) % 1440;
};

export interface BlockTarget {
  /** Editing: the occurrence that was tapped (series id, shown week). */
  block?: Block;
  /** The day it was opened on. */
  date: Date;
  hour?: number;
}

export function BlockSheet({ target, onClose }: { target: BlockTarget | null; onClose: () => void }) {
  const { t, locale } = useI18n();
  const settings = useSettings();
  const editing = target?.block ?? null;
  const series = editing?.is_recurring ? repo.getBlock(editing.id) ?? editing : null;

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BlockCategory>('studio');
  const [color, setColor] = useState(CATEGORY_COLORS.studio);
  const [date, setDate] = useState('');
  const [weekday, setWeekday] = useState(0);
  const [start, setStart] = useState('09:00');
  const [duration, setDuration] = useState(60);
  const [endPicked, setEndPicked] = useState(false);
  const [repeat, setRepeat] = useState<'none' | RecurrenceType>('none');
  const [repeatEnd, setRepeatEnd] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<'plain' | 'series' | null>(null);
  const [reminder, setReminder] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    if (!target) return;
    setEndPicked(false);
    const b = target.block;
    setError('');
    setConfirm(null);
    if (b) {
      setTitle(b.title);
      setCategory(b.category);
      setColor(b.color);
      setDate(keyFromDate(target.date));
      setWeekday(b.day_of_week);
      setStart(formatTime(b.start_hour, b.start_minute));
      setDuration(b.duration_minutes);
      setRepeat(b.is_recurring && b.recurrence_type ? b.recurrence_type : 'none');
      setRepeatEnd(b.recurrence_end_date ?? '');
      setNotes(b.notes ?? '');
      setReminder(b.reminder_minutes);
    } else {
      setTitle('');
      setCategory('studio');
      setColor(CATEGORY_COLORS.studio);
      setDate(keyFromDate(target.date));
      setWeekday((target.date.getDay() + 6) % 7);
      setStart(formatTime(target.hour ?? 9, 0));
      setDuration(60);
      setRepeat('none');
      setRepeatEnd('');
      setNotes('');
      setReminder(undefined);
    }
  }, [target]);

  if (!target) return null;

  const [sh, sm] = start.split(':').map(Number);
  const end = blockEndTime({ start_hour: sh || 0, start_minute: sm || 0, duration_minutes: duration });
  const editingSeries = !!editing?.is_recurring;

  const save = async () => {
    if (!title.trim()) {
      setError(t.blockModal.titleRequired);
      haptics.warning();
      return;
    }
    if (duration < 5) {
      haptics.warning();
      return;
    }
    const day = dateFromKey(date || keyFromDate(target.date));
    const form: BlockFormData = {
      title,
      category,
      color,
      day_of_week: editingSeries ? weekday : (day.getDay() + 6) % 7,
      start_hour: sh || 0,
      start_minute: sm || 0,
      duration_minutes: duration,
      notes,
      is_recurring: repeat !== 'none',
      recurrence_type: repeat === 'none' ? undefined : repeat,
      recurrence_end_date: repeat !== 'none' && repeatEnd ? repeatEnd : undefined,
      reminder_minutes: reminder,
    };
    if (editing) await repo.updateBlock(editing.id, form, editingSeries ? undefined : weekOffsetForDate(day));
    else await repo.createBlock(form, weekOffsetForDate(day));
    haptics.success();
    onClose();
  };

  const remove = async (scope?: DeleteScope) => {
    if (!editing) return;
    if (scope && editing.is_recurring) await repo.deleteOccurrence(editing.id, editing.week_offset, scope);
    else await repo.deleteBlock(editing.id);
    haptics.warning();
    setConfirm(null);
    onClose();
  };

  const pushNote = settings.calendar.push ? t.calendarSync.pushNote : null;

  /** Moving the end changes the length; an end before the start is on the next day. */
  const changeEnd = (value: string) => {
    setDuration(minutesBetween(start, value));
    setEndPicked(true);
    setError('');
  };
  /** Moving the start carries the end along, unless the end was picked by hand. */
  const changeStart = (value: string) => {
    if (endPicked) setDuration(minutesBetween(value, formatTime(end.hour, end.minute)));
    setStart(value);
  };
  const nextDay = (sh || 0) * 60 + (sm || 0) + duration > 1440;
  // Colours outside the palette (an older one, or a category's grey) are offered too.
  const colors = [...COLOR_PALETTE];
  for (const c of [editing?.color, color]) if (c && !colors.some((x) => x.toUpperCase() === c.toUpperCase())) colors.push(c);
  const colorName = (c: string) => {
    const k = colorKey(c);
    return k ? t.colors[k] : c;
  };

  return (
    <Sheet open onClose={onClose} title={editing ? t.blockModal.editTitle : t.blockModal.newTitle} onConfirm={save}>
      <NameCard
        label={t.blockModal.title}
        value={title}
        onChange={(v) => {
          setTitle(v);
          setError('');
        }}
        placeholder={t.blockModal.titlePlaceholder}
        maxLength={200}
        autoFocus={!editing}
        className="name--block"
        style={{ ['--c' as string]: color }}
        error={error}
      />

      <div className="cats" role="radiogroup" aria-label={t.blockModal.category}>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={c === category}
            className={c === category ? 'on' : ''}
            onClick={() => {
              haptics.tick();
              setCategory(c);
              setColor(CATEGORY_COLORS[c]);
            }}
          >
            <i className="sq" style={{ ['--c' as string]: CATEGORY_COLORS[c] }} />
            {t.categories[c]}
          </button>
        ))}
      </div>
      <div className="card swline">
        <Swatches colors={colors} value={color} onChange={setColor} names={colorName} columns={colors.length} />
      </div>

      <TimeTiles start={start} end={formatTime(end.hour, end.minute)} onStart={changeStart} onEnd={changeEnd} />
      {duration < 5 && <p className="err" role="alert">{t.shiftModal.sameTimeError}</p>}
      {nextDay && <p className="note note--c">{formatDuration(duration)} {t.shiftsView.nextDay}</p>}

      <div className="grp">
        {editingSeries ? (
          <ChoiceRow name={t.blockModal.day} ariaLabel={t.blockModal.day} value={String(weekday)} onChange={(v) => setWeekday(Number(v))} options={weekdayNames(locale).map((n, i) => ({ value: String(i), label: n }))} />
        ) : (
          <DateRow name={t.blockModal.date} value={date} onChange={(v) => v && setDate(v)} />
        )}
        <ChoiceRow
          name={t.blockModal.repeat}
          ariaLabel={t.blockModal.repeat}
          value={repeat}
          onChange={(v) => setRepeat(v as typeof repeat)}
          options={[
            { value: 'none', label: t.blockModal.repeatNone },
            { value: 'weekly', label: t.blockModal.weekly },
            { value: 'monthly', label: t.blockModal.monthly },
          ]}
        />
        {repeat !== 'none' && <DateRow name={t.blockModal.repeatEnd} value={repeatEnd} onChange={setRepeatEnd} empty={t.blockModal.never} min={date} />}
        <ReminderField value={reminder} onChange={setReminder} defaultLead={settings.notifications.leadMinutes} />
      </div>
      <textarea className="card notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={5000} placeholder={t.blockModal.notes} aria-label={t.blockModal.notes} />

      {editing && (
        <div className="acts">
          <button type="button" className="act act--danger" onClick={() => setConfirm(editing.is_recurring ? 'series' : 'plain')}>
            {t.blockModal.deleteEvent}
          </button>
        </div>
      )}
      {(editingSeries || pushNote) && (
        <p className="note note--c">
          {editingSeries && t.blockModal.seriesHint} {pushNote}
        </p>
      )}

      <Dialog
        open={confirm === 'plain'}
        onClose={() => setConfirm(null)}
        title={t.blockModal.deleteEvent}
        message={t.blockModal.confirmDelete}
        actions={[{ label: t.common.delete, kind: 'danger', onClick: () => void remove() }]}
      />
      {/* Deleting a repeating block: one tap picks how much of it goes. */}
      <Sheet open={confirm === 'series'} onClose={() => setConfirm(null)} title={t.blockModal.deleteWhat} compact>
        {series && <p className="note note--c">{fill(t.blockModal.occurrenceOf, { date: formatDate(locale, target.date, 'fullDay') })}</p>}
        <div className="acts">
          {(
            [
              ['current', t.blockModal.deleteCurrent],
              ['this-and-following', t.blockModal.deleteFollowing],
              ['all', t.blockModal.deleteAll],
            ] as [DeleteScope, string][]
          ).map(([value, label]) => (
            <button key={value} type="button" className="act act--danger" onClick={() => void remove(value)}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn--keep" onClick={() => setConfirm(null)}>
          {t.blockModal.keep}
        </button>
      </Sheet>
    </Sheet>
  );
}
