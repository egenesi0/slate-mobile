// Details of an event from a calendar on the phone. Events in a writable phone
// calendar can be edited and deleted from here.

import { useEffect, useState } from 'react';
import { CapacitorCalendar } from '@ebarooni/capacitor-calendar';
import { useI18n } from '../i18n/I18n';
import { capitalize, fill, formatDate, formatDayRange } from '../i18n/format';
import { isNative, haptics } from '../native/platform';
import { dateFromKey } from '../lib/recurrence';
import type { DeviceEvent } from '../lib/types';
import { formatTime } from '../lib/types';
import { Dialog, Sheet } from '../ui/Sheet';
import { NameCard, TimeTiles } from '../ui/fields';
import { Icon, type IconName } from '../ui/icons';
import { useDeviceCalendar } from '../calendar/CalendarProvider';
import { deleteDeviceEvent, deviceEventStart, updateDeviceEvent } from '../calendar/device';

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (h: number, m: number) => `${pad(h)}:${pad(m)}`;

export function DeviceEventSheet({ event, onClose }: { event: DeviceEvent | null; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { refresh } = useDeviceCalendar();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);

  /** Fills the fields from the event, dropping edits that were not saved. */
  const reset = () => {
    if (!event) return;
    setEditing(false);
    setConfirm(false);
    setError('');
    setTitle(event.title);
    setNotes(event.notes);
    setStart(hhmm(event.start_hour, event.start_minute));
    setEnd(hhmm(event.end_hour, event.end_minute));
  };
  useEffect(reset, [event]);

  if (!event) return null;
  const start0 = dateFromKey(event.startDate);
  const end0 = dateFromKey(event.endDate);
  const when = event.allDay
    ? `${event.startDate === event.endDate ? capitalize(formatDate(locale, start0, 'fullDay')) : formatDayRange(locale, start0, end0)}, ${t.calendar.allDay.toLowerCase()}`
    : `${capitalize(formatDate(locale, start0, 'fullDay'))}, ${fill(t.calendar.range, { start: formatTime(event.start_hour, event.start_minute), end: formatTime(event.end_hour, event.end_minute) })}`;
  const canEdit = event.writable && !event.allDay;
  const canDelete = event.writable;

  const save = async () => {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    if (!title.trim()) {
      setError(t.blockModal.titleRequired);
      haptics.warning();
      return;
    }
    const day = deviceEventStart(event);
    const d = new Date(day);
    const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), sh, sm).getTime();
    const e = new Date(d.getFullYear(), d.getMonth(), d.getDate(), eh, em).getTime();
    if (e <= s) {
      setError(t.eventTags.endAfterStart);
      haptics.warning();
      return;
    }
    try {
      await updateDeviceEvent(event, { title: title.trim(), notes, start: s, end: e });
      haptics.success();
      await refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      haptics.warning();
    }
  };

  const remove = async () => {
    try {
      await deleteDeviceEvent(event);
      haptics.warning();
      await refresh();
      setConfirm(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const info = (icon: IconName, label: string, value: string) => (
    <div className="info">
      <Icon name={icon} />
      <p>
        <span>{label}</span>
        <b>{value}</b>
      </p>
    </div>
  );

  return (
    <Sheet open onClose={editing ? reset : onClose} title={editing ? t.eventTags.edit : t.calendar.deviceEvent} compact onConfirm={editing ? save : undefined} confirmLabel={editing ? t.common.save : undefined}>
      {editing ? (
        <>
          <NameCard
            label={t.blockModal.title}
            value={title}
            onChange={(v) => {
              setTitle(v);
              setError('');
            }}
            maxLength={200}
            className="name--event"
            error={error}
          />
          <TimeTiles
            start={start}
            end={end}
            onStart={(v) => {
              setStart(v);
              setError('');
            }}
            onEnd={(v) => {
              setEnd(v);
              setError('');
            }}
          />
          <textarea className="card notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder={t.deviceEvent.notes} aria-label={t.deviceEvent.notes} />
          <p className="note note--c">{t.eventTags.editSeries}</p>
        </>
      ) : (
        <>
          <div className="name name--event">
            <span className="name__t">
              <span>{event.calendarName}</span>
              <b className="syne">{event.title || '–'}</b>
            </span>
          </div>
          <div className="card">
            {info('clock', t.deviceEvent.when, when)}
            {event.location && info('mapPin', t.deviceEvent.location, event.location)}
            {event.notes && info('note', t.deviceEvent.notes, event.notes)}
          </div>
          {(canEdit || canDelete || isNative) && (
            <div className="acts">
              {canEdit && (
                <button type="button" className="act act--accent" onClick={() => setEditing(true)}>
                  {t.eventTags.edit}
                </button>
              )}
              {isNative && (
                <button type="button" className="act act--accent" onClick={() => CapacitorCalendar.openCalendar({ date: start0.getTime() }).catch(() => {})}>
                  {t.deviceEvent.open}
                </button>
              )}
              {canDelete && (
                <button type="button" className="act act--danger" onClick={() => setConfirm(true)}>
                  {t.eventTags.delete}
                </button>
              )}
            </div>
          )}
          <p className="note note--c">{canEdit ? t.eventTags.deviceEditable : t.deviceEvent.readOnly}</p>
          {error && <p className="err" role="alert">{error}</p>}
        </>
      )}
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t.eventTags.delete}
        message={<>{fill(t.eventTags.deleteOneConfirm, { title: event.title || '—' })}<br /><br />{t.eventTags.deleteOne}</>}
        actions={[{ label: t.common.delete, kind: 'danger', onClick: () => void remove() }]}
      />
    </Sheet>
  );
}
