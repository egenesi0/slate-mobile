// The icon of each shift, and the icon's name in the icon set (ui/icons.tsx).
// Stored data uses the keys (`day`, `early`, …); the names are only for drawing.

import type { IconName } from '../ui/icons';
import { SHIFT_ICONS, type ShiftIcon } from './types';

export const SHIFT_ICON_NAME: Record<ShiftIcon, IconName> = {
  day: 'sun',
  early: 'sunrise',
  afternoon: 'sunset',
  night: 'moon',
  flexible: 'clock',
};

export { SHIFT_ICONS };

/** Dark text on light colours, white on dark (the web's `textOn`: luminance above 0.6 is light). */
export function textOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#0f1222' : '#ffffff';
}
