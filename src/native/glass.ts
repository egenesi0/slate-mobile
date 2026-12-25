// The iPhone's Liquid Glass bars (iOS 26 and later). A web view cannot draw that
// material, so the local Glass plugin (ios/App/App/GlassPlugin.swift) puts the tab
// bar and the buttons at the top of a screen over the page. This module keeps what
// they show; taps come back as events. Everywhere else the CSS ones stay.

import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface GlassItem {
  id: string;
  label: string;
  /** Name of a system symbol. */
  symbol: string;
}

interface GlassState {
  tabs: GlassItem[];
  selected: string;
  leading: GlassItem[];
  trailing: GlassItem[];
  covered: boolean;
  dark: boolean;
  accent: string;
}

interface GlassPlugin {
  update(state: GlassState): Promise<void>;
  addListener(event: 'tab' | 'button', listener: (e: { id: string }) => void): Promise<PluginListenerHandle>;
}

declare global {
  interface Window {
    /** Set by the app before the page loads, only where the bars are native. */
    slateGlass?: { symbols: Record<string, string> };
  }
}

const Glass = registerPlugin<GlassPlugin>('Glass');

export const nativeGlass = window.slateGlass !== undefined;
/** The system's symbols by icon name, as pictures. */
export const systemSymbols: Record<string, string> = window.slateGlass?.symbols ?? {};
if (nativeGlass) document.documentElement.dataset.glass = 'native';

export type BarSide = 'leading' | 'trailing';
interface BarButton extends GlassItem {
  side: BarSide;
  press: () => void;
}

let tabs: GlassItem[] = [];
let selected = '';
let onTab: (id: string) => void = () => {};
let dark = true;
let accent = '#8FA8FF';
let covers = 0;
const buttons = new Map<string, BarButton>();
let queued = false;
let sent = '';

/** Several changes in one render make one update. */
function push() {
  if (!nativeGlass || queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    const on = (side: BarSide) => [...buttons.values()].filter((b) => b.side === side).map(({ id, label, symbol }) => ({ id, label, symbol }));
    const state: GlassState = { tabs, selected, leading: on('leading'), trailing: on('trailing'), covered: covers > 0, dark, accent };
    const json = JSON.stringify(state);
    if (json === sent) return;
    sent = json;
    Glass.update(state).catch((err) => console.warn('[glass] update failed', err));
  });
}

if (nativeGlass) {
  void Glass.addListener('tab', ({ id }) => onTab(id));
  void Glass.addListener('button', ({ id }) => buttons.get(id)?.press());
}

/** The tab bar; an empty list hides it. */
export function setGlassTabs(next: GlassItem[], current: string, listener: (id: string) => void) {
  tabs = next;
  selected = current;
  onTab = listener;
  push();
}

/** Adds a button, or changes the one with the same id where it is. */
export function setGlassButton(button: BarButton) {
  buttons.set(button.id, button);
  push();
}
export function removeGlassButton(id: string) {
  buttons.delete(id);
  push();
}

/** While a sheet or a dialog is open the bars are off the screen. Returns the function that ends it. */
export function coverGlass(): () => void {
  covers++;
  push();
  let open = true;
  return () => {
    if (!open) return;
    open = false;
    covers--;
    push();
  };
}

export function setGlassLook(isDark: boolean, colour: string) {
  dark = isDark;
  accent = colour;
  push();
}
