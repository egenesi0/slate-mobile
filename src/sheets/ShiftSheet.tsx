// Create / edit a shift definition (the web app's ShiftModal). Opened from a
// placed shift it can also remove it from that day; opened from a day it
// places the new shift there once saved.

import { useEffect, useState } from 'react';
import { repo, useSettings } from '../app/store';
import { useI18n } from '../i18n/I18n';
import { fill, formatDate } from '../i18n/format';
import { haptics } from '../native/platform';
import { dateFromKey } from '../lib/recurrence';
import type { PlacedShift, Shift } from '../lib/types';
import { SHIFT_ICONS, type ShiftIcon, BREAK_MAX_MINUTES, SHIFT_PALETTE, SHIFT_DEFAULT_COLOR, colorKey, formatDuration, formatTime, isOvernightShift, paidShiftMinutes, shiftDurationMinutes } from '../lib/types';
import { Dialog, Sheet } from '../ui/Sheet';
import { Icon } from '../ui/icons';
import { Row, Swatches } from '../ui/controls';
import { NameCard, Stepper, TimeTiles } from '../ui/fields';
import { SHIFT_ICON_NAME, textOn } from '../lib/shiftIcons';
import { ColourPickerSheet } from './ColourPickerSheet';
import { ReminderField } from './ReminderField';

export function ShiftSheet({ open, shift, placed, placeOn, onClose }: {
  open: boolean;
  shift: Shift | null;
  placed: PlacedShift | null;
  placeOn: string | null;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const settings = useSettings();
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('13:00');
  const [color, setColor] = useState(SHIFT_DEFAULT_COLOR);
  const [icon, setIcon] = useState<ShiftIcon>('day');
  const [picking, setPicking] = useState(false);
  const [brk, setBrk] = useState(0);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [reminder, setReminder] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirm(false);
    setTitle(shift?.title ?? '');
    setStart(shift ? formatTime(shift.start_hour, shift.start_minute) : '09:00');
    setEnd(shift ? formatTime(shift.end_hour, shift.end_minute) : '13:00');
    setColor(shift?.color ?? SHIFT_DEFAULT_COLOR);
    setIcon(shift?.icon ?? 'day');
    setBrk(shift?.break_minutes ?? 0);
    setReminder(shift?.reminder_minutes);
  }, [open, shift]);

  if (!open) return null;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const times = { start_hour: sh || 0, start_minute: sm || 0, end_hour: eh || 0, end_minute: em || 0 };
  const same = times.start_hour === times.end_hour && times.start_minute === times.end_minute;
  const duration = same ? 0 : shiftDurationMinutes(times);
  const breakTooLong = brk > 0 && brk >= duration;

  const save = async () => {
    if (!title.trim()) {
      setError(t.blockModal.titleRequired);
      haptics.warning();
      return;
    }
    if (same || breakTooLong) {
      haptics.warning();
      return;
    }
    const form = { title, icon, color, break_minutes: brk, reminder_minutes: reminder, ...times };
    if (shift) await repo.updateShift(shift.id, form);
    else {
      const created = await repo.createShift(form);
      if (placeOn) await repo.assignShift(created.id, placeOn);
    }
    haptics.success();
    onClose();
  };

  const custom = settings.customShiftColors.filter((c) => !SHIFT_PALETTE.includes(c));
  const palette = [...SHIFT_PALETTE, ...custom];
  const colors = palette.some((c) => c.toUpperCase() === color.toUpperCase()) ? palette : [...palette, color];
  const stepBreak = (by: number) => {
    haptics.tick();
    setError('');
    // From a value off the grid (12 min), step to the next multiple of five.
    const next = by > 0 ? Math.floor((brk + by) / 5) * 5 : Math.ceil((brk + by) / 5) * 5;
    setBrk(Math.min(BREAK_MAX_MINUTES, Math.max(0, next)));
  };
  const timeError = same ? t.shiftModal.sameTimeError : breakTooLong ? t.breaks.tooLong : '';

  return (
    <Sheet open onClose={onClose} title={shift ? t.shiftModal.editTitle : t.shiftModal.newTitle} onConfirm={save}>
      <NameCard
        label={t.shiftModal.name}
        value={title}
        onChange={(v) => {
          setTitle(v);
          setError('');
        }}
        placeholder={t.shiftModal.namePlaceholder}
        maxLength={100}
        autoFocus={!shift}
        className="name--shift"
        style={{ background: color, color: textOn(color) }}
        error={error}
      >
        <Icon name={SHIFT_ICON_NAME[icon]} />
      </NameCard>

      <TimeTiles start={start} end={end} onStart={setStart} onEnd={setEnd} />
      {timeError ? <p className="err" role="alert">{timeError}</p> : isOvernightShift(times) && <p className="note note--c">{t.shiftModal.overnight}</p>}

      <div className="grp">
        <Row name={t.breaks.label}>
          <Stepper label={t.breaks.label} unit="min" value={brk} max={BREAK_MAX_MINUTES} onChange={(v) => { setBrk(v); setError(''); }} onStep={(d) => stepBreak(d * 5)} />
        </Row>
        <Row name={t.breaks.paid} value={same || breakTooLong ? '–' : formatDuration(paidShiftMinutes({ ...times, break_minutes: brk }))} />
        <ReminderField value={reminder} onChange={setReminder} defaultLead={settings.notifications.leadMinutes} />
      </div>

      <div className="card looks">
        <div className="looks__icons" role="radiogroup" aria-label={t.shiftDisplay.icon}>
          {SHIFT_ICONS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={icon === k}
              aria-label={t.shiftDisplay[k]}
              style={icon === k ? { background: color, color: textOn(color) } : undefined}
              onClick={() => {
                haptics.tick();
                setIcon(k);
              }}
            >
              <Icon name={SHIFT_ICON_NAME[k]} />
            </button>
          ))}
        </div>
        <Swatches
          colors={colors}
          value={color}
          onChange={setColor}
          names={(c) => {
            const key = colorKey(c);
            return key ? t.colors[key] : c;
          }}
          onAdd={() => setPicking(true)}
          addLabel={t.colourPicker.add}
        />
        {custom.some((c) => c.toUpperCase() === color.toUpperCase()) && (
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => {
              void repo.updateSettings({ customShiftColors: settings.customShiftColors.filter((c) => c.toUpperCase() !== color.toUpperCase()) });
              setColor(shift && shift.color.toUpperCase() !== color.toUpperCase() ? shift.color : SHIFT_DEFAULT_COLOR);
            }}
          >
            {t.colourPicker.remove}
          </button>
        )}
      </div>

      {shift && (
        <>
          <div className="acts">
            {placed && (
              <button
                type="button"
                className="act"
                onClick={async () => {
                  await repo.unassignShift(placed.id);
                  haptics.warning();
                  onClose();
                }}
              >
                {fill(t.shiftModal.removeFrom, { day: formatDate(locale, dateFromKey(placed.shift_date), 'weekdayDay') })}
              </button>
            )}
            <button type="button" className="act act--danger" onClick={() => setConfirm(true)}>
              {t.shiftModal.deleteShift}
            </button>
          </div>
          <p className="note note--c">{t.shiftModal.appliesEverywhere}</p>
        </>
      )}

      <ColourPickerSheet
        open={picking}
        onClose={() => setPicking(false)}
        onSave={(hex) => {
          const next = [...settings.customShiftColors.filter((x) => x !== hex), hex].slice(-12);
          void repo.updateSettings({ customShiftColors: next });
          setColor(hex);
          setPicking(false);
        }}
      />
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t.shiftModal.deleteShift}
        message={fill(t.shiftModal.confirmDelete, { title: shift?.title ?? '' })}
        actions={[{ label: t.common.delete, kind: 'danger', onClick: async () => { if (shift) await repo.deleteShift(shift.id); haptics.warning(); setConfirm(false); onClose(); } }]}
      />
    </Sheet>
  );
}
