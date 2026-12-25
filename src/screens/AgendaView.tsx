// The next two weeks from today as a list, one group per day.

import { differenceInCalendarDays } from 'date-fns';
import { useData } from '../app/store';
import type { DeviceEvent } from '../lib/types';
import { formatDuration, paidShiftMinutes } from '../lib/types';
import type { DayContent } from '../lib/days';
import { useI18n } from '../i18n/I18n';
import { capitalize, fill, formatDate } from '../i18n/format';
import { SectionTitle } from '../ui/page';
import type { CalendarActions } from './CalendarScreen';
import { DayList, dayItems } from './DayList';

export function AgendaView({ contents, deviceEvents, now, actions }: { contents: DayContent[]; deviceEvents: DeviceEvent[]; now: Date; actions: CalendarActions }) {
  const { t, locale } = useI18n();
  const usesShifts = useData().shifts.length > 0;
  return (
    <>
      {contents.map((c) => {
        const away = differenceInCalendarDays(c.date, now);
        const items = dayItems(t, c.date, c, deviceEvents, actions);
        const paid = c.shifts.filter((s) => !s.continued).reduce((m, s) => m + paidShiftMinutes(s.placed.shift), 0);
        const name = away === 0 ? t.calendar.today : away === 1 ? t.calendar.tomorrow : capitalize(formatDate(locale, c.date, 'weekdayDay'));
        return (
          <section key={c.key} className="group">
            <SectionTitle right={paid > 0 ? fill(t.calendar.paid, { hours: formatDuration(paid) }) : usesShifts ? t.rotation.off : undefined}>{name}</SectionTitle>
            {items.length > 0 && <DayList items={items} />}
          </section>
        );
      })}
    </>
  );
}
