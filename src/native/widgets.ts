// Hands the widgets their data (see src/widgets/snapshot.ts) through the local
// plugin: Android WidgetsPlugin.java, iOS WidgetsPlugin.swift. On the web it
// does nothing.

import { registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { kv, repo } from '../app/store';
import { accentPair } from '../app/theme';
import * as device from '../calendar/device';
import { loadPushState, pushedEventIds } from '../calendar/push';
import { deviceLocale } from '../i18n/config';
import { dictionaries } from '../i18n/dictionaries';
import type { DeviceEvent } from '../lib/types';
import { eventsEnd, snapshotRange, widgetSnapshot } from '../widgets/snapshot';
import { isNative, onResume, platform } from './platform';

export const WIDGET_KINDS = ['next', 'today', 'week', 'month', 'hours'] as const;
export type WidgetKind = (typeof WIDGET_KINDS)[number];

interface WidgetsPlugin {
  update(options: { data: string }): Promise<void>;
  /** Android 8 and later: asks the launcher to add a widget. */
  canPin(): Promise<{ value: boolean }>;
  pin(options: { kind: WidgetKind }): Promise<void>;
}

const Widgets = registerPlugin<WidgetsPlugin>('Widgets');

async function deviceEvents(now: Date): Promise<DeviceEvent[]> {
  const { showDeviceEvents, visibleCalendarIds } = repo.getSnapshot().settings.calendar;
  if (!showDeviceEvents || (await device.checkAccess()) !== 'full') return [];
  const push = await loadPushState(kv);
  const calendars = (await device.listCalendars()).filter(
    (c) => c.id !== push.calendarId && (visibleCalendarIds === null || visibleCalendarIds.includes(c.id)),
  );
  const { from } = snapshotRange(now);
  const pushed = pushedEventIds(push);
  return (await device.listEvents(from, eventsEnd(now), calendars)).filter((e) => !pushed.has(device.rawEventId(e.id)));
}

let last = '';
async function write(): Promise<void> {
  const now = new Date();
  const events = await deviceEvents(now).catch(() => [] as DeviceEvent[]);
  // Read after the wait, so a change made meanwhile is included.
  const data = repo.getSnapshot();
  const locale = data.settings.locale ?? deviceLocale();
  const json = JSON.stringify(widgetSnapshot(data, events, now, locale, dictionaries[locale], accentPair(data.settings.accent)));
  if (json === last) return;
  await Widgets.update({ data: json });
  last = json;
}

let running: Promise<void> | null = null;
let again = false;
/** One write at a time; a change during a write causes one more. */
function sync(): void {
  if (running) {
    again = true;
    return;
  }
  running = write()
    .catch((err) => console.warn('[widgets] update failed', err))
    .finally(() => {
      running = null;
      if (again) {
        again = false;
        sync();
      }
    });
}

/** Keeps the widgets up to date while the app runs. Returns the stop function. */
export function startWidgets(): () => void {
  if (!isNative) return () => {};
  let timer: number | undefined;
  const offChange = repo.subscribe(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(sync, 400);
  });
  const offResume = onResume(sync);
  // Leaving the app right after an edit: write now, before it is suspended.
  const paused = App.addListener('pause', () => {
    window.clearTimeout(timer);
    sync();
  });
  sync();
  return () => {
    window.clearTimeout(timer);
    offChange();
    offResume();
    void paused.then((h) => h.remove()).catch(() => {});
  };
}

/** Whether the launcher can add a widget from inside the app (Android only). */
export async function canPinWidgets(): Promise<boolean> {
  if (!isNative || platform !== 'android') return false;
  return Widgets.canPin().then((r) => r.value, () => false);
}

export async function pinWidget(kind: WidgetKind): Promise<void> {
  await Widgets.pin({ kind });
}
