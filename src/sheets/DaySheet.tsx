// Detailed month: tapping a day lists what is on it.

import type { DeviceEvent } from '../lib/types';
import type { DayContent } from '../lib/days';
import { keyFromDate } from '../lib/recurrence';
import { useI18n } from '../i18n/I18n';
import { capitalize, formatDate } from '../i18n/format';
import { Sheet } from '../ui/Sheet';
import type { CalendarActions } from '../screens/CalendarScreen';
import { DayList, dayItems } from '../screens/DayList';

export function DaySheet({ date, contents, deviceEvents, actions, onClose, onAdd }: {
  date: Date | null;
  contents: DayContent[];
  deviceEvents: DeviceEvent[];
  actions: CalendarActions;
  onClose: () => void;
  onAdd: (d: Date) => void;
}) {
  const { t, locale } = useI18n();
  if (!date) return null;
  const key = keyFromDate(date);
  return (
    <Sheet open onClose={onClose} title={capitalize(formatDate(locale, date, 'fullDay'))} compact>
      <DayList items={dayItems(t, date, contents.find((c) => c.key === key), deviceEvents, actions)} />
      <button type="button" className="btn" onClick={() => onAdd(date)}>
        {t.calendar.addToDay}
      </button>
      <button type="button" className="btn btn--plain" onClick={() => { onClose(); actions.onGoToDay(date); }}>
        {t.calendar.openDay}
      </button>
    </Sheet>
  );
}
