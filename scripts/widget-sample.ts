// The sample the widget previews and tests are drawn from: Wednesday 2 December
// 2026, a morning shift running, a dentist's appointment and two blocks.

import { emptyData, type SlateData } from '../src/data/schema';
import type { DeviceEvent, Shift, ShiftIcon } from '../src/lib/types';
import { weekOffsetForDate } from '../src/lib/recurrence';

export const SAMPLE_NOW = new Date(2026, 11, 2, 10, 24);
const stamp = '2026-11-01T00:00:00.000Z';

const shift = (id: string, title: string, icon: ShiftIcon, from: number, to: number, color: string, break_minutes = 30): Shift => ({
  id, title, icon, start_hour: from, start_minute: 0, end_hour: to, end_minute: 0, break_minutes, color, created_at: stamp, updated_at: stamp,
});

export function sampleData(): SlateData {
  const data = emptyData();
  data.shifts = [
    shift('m', 'Morning', 'early', 6, 14, '#F5B942'),
    shift('l', 'Late', 'afternoon', 14, 22, '#7CC4A4'),
    shift('n', 'Night', 'night', 22, 6, '#B79CFF'),
  ];
  const place = (shift_id: string, ...days: string[]) =>
    days.forEach((shift_date) => data.assignments.push({ id: `${shift_id}${shift_date}`, shift_id, shift_date, created_at: stamp }));
  place('l', '2026-11-30');
  for (const d of [1, 9, 17, 25]) {
    const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
    place('m', day(d), day(d + 1));
    place('n', day(d + 2), day(d + 3));
  }
  place('l', '2026-12-07', '2026-12-15', '2026-12-21', '2026-12-23', '2026-12-29', '2026-12-31');
  const block = (id: string, title: string, category: 'lezione' | 'altro', color: string, day: number, h: number, m: number, duration_minutes: number) =>
    data.blocks.push({
      id, title, category, color, day_of_week: (new Date(2026, 11, day).getDay() + 6) % 7, start_hour: h, start_minute: m, duration_minutes,
      week_offset: weekOffsetForDate(new Date(2026, 11, day)), notes: null, is_recurring: false, created_at: stamp, updated_at: stamp,
    });
  block('b1', 'Statistics', 'lezione', '#F09AC0', 2, 16, 0, 90);
  block('b2', 'Gym', 'altro', '#A6A6AB', 2, 18, 30, 60);
  block('b3', 'Statistics', 'lezione', '#F09AC0', 5, 10, 0, 120);
  block('b4', 'Gym', 'altro', '#A6A6AB', 5, 18, 30, 60);
  return data;
}

export const SAMPLE_EVENTS: DeviceEvent[] = [
  { id: 'e1@1', writable: true, calendarId: 'c', calendarName: 'Home', title: 'Dentist', notes: '', location: null, color: '#7AB4E6', allDay: false, startDate: '2026-12-02', endDate: '2026-12-02', start_hour: 15, start_minute: 0, end_hour: 15, end_minute: 30 },
  { id: 'e2@1', writable: true, calendarId: 'c', calendarName: 'Home', title: 'Anna’s birthday', notes: '', location: null, color: '#7AB4E6', allDay: true, startDate: '2026-12-03', endDate: '2026-12-03', start_hour: 0, start_minute: 0, end_hour: 0, end_minute: 0 },
];
