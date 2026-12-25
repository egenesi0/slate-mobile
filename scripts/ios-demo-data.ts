/**
 * Prints the data the iOS screenshots are taken with (scripts/ios-screenshots.sh):
 * three shifts, a rotation and a few blocks around today. Not a backup file: this
 * is the stored value itself.
 *
 *   npx tsx scripts/ios-demo-data.ts [locale]
 */
import { addDays } from 'date-fns';
import { emptyData } from '../src/data/schema';
import { isLocale } from '../src/i18n/config';
import { weekStart } from '../src/lib/days';
import { keyFromDate, weekOffsetForDate } from '../src/lib/recurrence';
import { CATEGORY_COLORS, type BlockCategory, type ShiftIcon } from '../src/lib/types';

const stamp = '2026-01-01T00:00:00.000Z';
const today = new Date();
const monday = weekStart(today);
const data = emptyData();
const locale = process.argv[2] ?? 'en';

const shift = (id: string, title: string, icon: ShiftIcon, from: number, to: number, color: string) =>
  data.shifts.push({ id, title, icon, start_hour: from, start_minute: 0, end_hour: to, end_minute: 0, break_minutes: 30, color, created_at: stamp, updated_at: stamp });
shift('m', 'Morning', 'early', 6, 14, '#F5B942');
shift('l', 'Late', 'afternoon', 14, 22, '#7CC4A4');
shift('n', 'Night', 'night', 22, 6, '#B79CFF');

const pattern = ['m', 'm', 'l', 'l', 'n', 'n', null, null];
data.rotations.push({ id: 'r', title: 'Ward rota', pattern, created_at: stamp, updated_at: stamp });
// Today is the first morning of a cycle.
for (let day = -40; day <= 48; day++) {
  const id = pattern[((day % 8) + 8) % 8];
  const shift_date = keyFromDate(addDays(today, day));
  if (id) data.assignments.push({ id: `${id}${shift_date}`, shift_id: id, shift_date, created_at: stamp });
}

const block = (id: string, title: string, category: BlockCategory, date: Date, h: number, m: number, duration_minutes: number) =>
  data.blocks.push({
    id, title, category, color: CATEGORY_COLORS[category], day_of_week: (date.getDay() + 6) % 7, start_hour: h, start_minute: m, duration_minutes,
    week_offset: weekOffsetForDate(date), notes: null, is_recurring: false, created_at: stamp, updated_at: stamp,
  });
block('b1', 'Statistics', 'lezione', today, 16, 0, 90);
block('b2', 'Gym', 'altro', today, 18, 30, 60);
block('b3', 'Reading', 'studio', addDays(today, 1), 16, 0, 120);
block('b4', 'Statistics', 'lezione', addDays(monday, 5), 10, 0, 120);

data.settings = {
  ...data.settings,
  onboarded: true,
  locale: isLocale(locale) ? locale : 'en',
  pay: { ...data.settings.pay, hourlyRate: 14, currency: '€' },
  // No permission question over the pictures.
  notifications: { ...data.settings.notifications, enabled: false, donate: false },
};
process.stdout.write(JSON.stringify(data));
