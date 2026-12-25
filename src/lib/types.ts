// Shared types, palettes and small formatters. Ported from the web app's
// lib/types.ts without the Supabase fields: there is no user_id (the
// data never leaves the device).

export type BlockCategory = 'studio' | 'lavoro' | 'lezione' | 'altro';
export type RecurrenceType = 'weekly' | 'monthly';
export type ViewMode = 'day' | 'week' | 'month' | 'agenda';

/**
 * An event, or a whole recurring series. For a series, `week_offset` +
 * `day_of_week` give the first occurrence, and `skipped_weeks` replaces the
 * web app's block_exceptions table (one entry per deleted occurrence).
 */
export interface Block {
  id: string;
  title: string;
  category: BlockCategory;
  color: string;
  day_of_week: number;
  start_hour: number;
  start_minute: number;
  duration_minutes: number;
  /** Weeks since Monday 2024-01-01 (EPOCH_WEEK_START in recurrence.ts). */
  week_offset: number;
  notes: string | null;
  is_recurring: boolean;
  recurrence_type?: RecurrenceType;
  recurrence_end_date?: string;
  /** Equals `id` for a series; kept as the "is a series" marker, like the web app. */
  recurrence_group_id?: string;
  /** Week offsets of deleted occurrences ("only this one"). */
  skipped_weeks?: number[];
  /** Minutes before the start for this event's reminder. undefined = the default, null = no reminder. */
  reminder_minutes?: number | null;
  created_at: string;
  updated_at: string;
}

/** One of five icons a shift can have. `day` is the default. */
export const SHIFT_ICONS = ['day', 'early', 'afternoon', 'night', 'flexible'] as const;
export type ShiftIcon = (typeof SHIFT_ICONS)[number];
export const isShiftIcon = (v: unknown): v is ShiftIcon => typeof v === 'string' && (SHIFT_ICONS as readonly string[]).includes(v);

/** A reusable shift definition (e.g. "Mattina 09:00-13:00"). Never recurring. */
export interface Shift {
  id: string;
  title: string;
  icon: ShiftIcon;
  start_hour: number;
  start_minute: number;
  end_hour: number;
  end_minute: number;
  /** Unpaid break inside the shift, in minutes. Not paid, not counted as hours worked. */
  break_minutes: number;
  color: string;
  /** Minutes before each placed shift starts. undefined = the default, null = no reminder. */
  reminder_minutes?: number | null;
  created_at: string;
  updated_at: string;
}

export interface ShiftFormData {
  title: string;
  /** Missing means the day icon (older callers). */
  icon?: ShiftIcon;
  start_hour: number;
  start_minute: number;
  end_hour: number;
  end_minute: number;
  break_minutes: number;
  color: string;
  reminder_minutes?: number | null;
}

/**
 * A repeating pattern of shifts, e.g. "2 mornings, 2 nights, 4 off". Entry i
 * is the shift worked on day i of the cycle (null = day off). Applying it
 * places the shifts on the calendar from a chosen day, cycle after cycle.
 */
export interface Rotation {
  id: string;
  title: string;
  pattern: (string | null)[];
  created_at: string;
  updated_at: string;
}

export interface RotationFormData {
  title: string;
  pattern: (string | null)[];
}

export const ROTATION_MIN_DAYS = 2;
export const ROTATION_MAX_DAYS = 28;
export const BREAK_MAX_MINUTES = 240;

/** A shift placed on one calendar day. Unique on (shift_id, shift_date). */
export interface ShiftAssignment {
  id: string;
  shift_id: string;
  shift_date: string; // 'yyyy-MM-dd'
  created_at: string;
}

/** An assignment joined with its shift, as the views use it. */
export interface PlacedShift extends ShiftAssignment {
  shift: Shift;
}

export interface BlockFormData {
  title: string;
  category: BlockCategory;
  color: string;
  day_of_week: number;
  start_hour: number;
  start_minute: number;
  duration_minutes: number;
  notes: string;
  is_recurring?: boolean;
  recurrence_type?: RecurrenceType;
  recurrence_end_date?: string;
  reminder_minutes?: number | null;
}

/** An occurrence as the views draw it: the series id, the week being shown. */
export type BlockOccurrence = Block;

/**
 * An event read from a calendar on the device (EventKit / CalendarContract),
 * shown read-only next to Slate's blocks. Dates and times are wall-clock
 * values in the device's zone. Recurring events arrive already expanded.
 */
export interface DeviceEvent {
  id: string;
  /** Can be edited from Slate (a writable phone calendar). */
  writable: boolean;
  calendarId: string;
  calendarName: string;
  title: string;
  notes: string;
  location: string | null;
  color: string;
  allDay: boolean;
  /** First day, 'yyyy-MM-dd'. */
  startDate: string;
  /** Last day, inclusive. */
  endDate: string;
  start_hour: number;
  start_minute: number;
  end_hour: number;
  end_minute: number;
}

/** The part of a device event that falls on one day, in minutes from midnight. */
export interface DeviceEventSegment {
  event: DeviceEvent;
  start: number;
  end: number;
}

/**
 * Splits events into what one day shows: all-day events as a list, timed
 * events as the slice of them that falls on that day.
 */
export function deviceEventsForDay(
  events: DeviceEvent[],
  dateKey: string,
): { allDay: DeviceEvent[]; timed: DeviceEventSegment[] } {
  const allDay: DeviceEvent[] = [];
  const timed: DeviceEventSegment[] = [];
  for (const event of events) {
    if (dateKey < event.startDate || dateKey > event.endDate) continue;
    if (event.allDay) {
      allDay.push(event);
      continue;
    }
    const start = dateKey === event.startDate ? event.start_hour * 60 + event.start_minute : 0;
    const end = dateKey === event.endDate ? event.end_hour * 60 + event.end_minute : 24 * 60;
    if (end > start) timed.push({ event, start, end });
  }
  timed.sort((a, b) => a.start - b.start || a.end - b.end);
  return { allDay, timed };
}

/** Where a card sits when several overlap: column `col` of `cols` side by side. */
export interface OverlapSlot {
  col: number;
  cols: number;
}

/**
 * Lays overlapping items out side by side. Items that overlap, directly or
 * through a chain of others, share a cluster and split the width evenly.
 */
export function layoutOverlaps<K>(items: { key: K; start: number; end: number }[]): Map<K, OverlapSlot> {
  const result = new Map<K, OverlapSlot>();
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  let cluster: { key: K; col: number }[] = [];
  let columnEnds: number[] = [];
  let clusterEnd = -1;

  const flush = () => {
    for (const entry of cluster) result.set(entry.key, { col: entry.col, cols: columnEnds.length });
    cluster = [];
    columnEnds = [];
  };

  for (const item of sorted) {
    if (cluster.length > 0 && item.start >= clusterEnd) flush();
    let col = columnEnds.findIndex((end) => end <= item.start);
    if (col === -1) {
      col = columnEnds.length;
      columnEnds.push(item.end);
    } else {
      columnEnds[col] = item.end;
    }
    cluster.push({ key: item.key, col });
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  flush();
  return result;
}

/**
 * Inline `left`/`right` for a card that shares its hour with others. Events sit
 * in the right half of the column when the day also has shifts (`half`).
 */
export function overlapPosition(slot: OverlapSlot | undefined, half?: boolean): { left: string; right: string } | undefined {
  const areaStart = half ? 50 : 0;
  const areaWidth = half ? 50 : 100;
  if (!slot || slot.cols <= 1) {
    return half ? { left: 'calc(50% + 1px)', right: '2px' } : undefined;
  }
  const left = areaStart + (slot.col / slot.cols) * areaWidth;
  const right = 100 - (areaStart + ((slot.col + 1) / slot.cols) * areaWidth);
  return { left: `calc(${left}% + 1px)`, right: `calc(${right}% + 1px)` };
}

export const SHIFT_DEFAULT_COLOR = '#F5B942';

export function formatTime(hour: number, minute: number): string {
  return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
}

/** Short form for tight spaces: "9–13", "9:30–13". */
export function formatCompactRange(sh: number, sm: number, eh: number, em: number): string {
  const part = (h: number, m: number) => (m === 0 ? `${h}` : `${h}:${m.toString().padStart(2, '0')}`);
  return `${part(sh, sm)}–${part(eh, em)}`;
}

/** "1h 30", "45 min", "8h". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h ${m.toString().padStart(2, '0')}`;
}

export function blockEndTime(block: Pick<Block, 'start_hour' | 'start_minute' | 'duration_minutes'>) {
  const total = block.start_hour * 60 + block.start_minute + block.duration_minutes;
  return { hour: Math.floor(total / 60) % 24, minute: total % 60 };
}

type ShiftTimes = Pick<Shift, 'start_hour' | 'start_minute' | 'end_hour' | 'end_minute'>;

/** A shift whose end is at or before its start runs past midnight. */
export function isOvernightShift(shift: ShiftTimes): boolean {
  return shift.end_hour * 60 + shift.end_minute <= shift.start_hour * 60 + shift.start_minute;
}

export function shiftDurationMinutes(shift: ShiftTimes): number {
  const start = shift.start_hour * 60 + shift.start_minute;
  const end = shift.end_hour * 60 + shift.end_minute;
  return end > start ? end - start : end + 24 * 60 - start;
}

/** Hours that count as worked: the shift minus its unpaid break. */
export function paidShiftMinutes(shift: ShiftTimes & { break_minutes?: number }): number {
  const total = shiftDurationMinutes(shift);
  return Math.max(0, total - Math.min(Math.max(shift.break_minutes ?? 0, 0), total));
}

/** Dark or light text, whichever reads better on the colour. */
export function getContrastColor(hexColor: string): string {
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? '#141414' : '#ffffff';
}

export const CATEGORY_COLORS: Record<BlockCategory, string> = {
  studio: '#7AB4E6',
  lavoro: '#EE9D6B',
  lezione: '#F09AC0',
  altro: '#A6A6AB',
};

/** Category keys are stored data and stay Italian; their labels are in `t.categories`. */
export const CATEGORIES: BlockCategory[] = ['studio', 'lavoro', 'lezione', 'altro'];

export const COLOR_PALETTE = ['#F5B942', '#7CC4A4', '#B79CFF', '#8FA8FF', '#FF9D8A', '#F09AC0', '#7AB4E6', '#EE9D6B'];

export type ColorKey =
  | 'apricot' | 'sand' | 'dune' | 'cacao' | 'violet' | 'raspberry' | 'teal' | 'skyBlue' | 'amber' | 'sage' | 'pink' | 'red' | 'periwinkle' | 'green' | 'coral' | 'blue' | 'orange' | 'grey';

/** The shift colours offered by default. */
export const SHIFT_PALETTE = ['#F5B942', '#7CC4A4', '#B79CFF', '#8FA8FF', '#FF9D8A'];

export const COLOR_KEYS: Record<string, ColorKey> = {
  '#F5B942': 'amber',
  '#7CC4A4': 'green',
  '#B79CFF': 'violet',
  '#FF9D8A': 'coral',
  '#F09AC0': 'pink',
  '#7AB4E6': 'blue',
  '#EE9D6B': 'orange',
  '#A6A6AB': 'grey',
  // colours of earlier versions, still in people's data
  '#E49C69': 'apricot',
  '#FFD9A0': 'sand',
  '#F2C299': 'dune',
  '#5C3B2E': 'cacao',
  '#BB86FC': 'violet',
  '#CF6679': 'raspberry',
  '#6BB6A3': 'teal',
  '#7AA7D9': 'skyBlue',
  '#E0524E': 'red',
  '#8FA8FF': 'periwinkle',
};

export function colorKey(hex: string): ColorKey | undefined {
  return COLOR_KEYS[hex.toUpperCase()] ?? COLOR_KEYS[hex];
}

export const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480];

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
