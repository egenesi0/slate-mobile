// Pieces every screen shares: the big title, round buttons, and the marks that
// tell a shift (solid colour), a block (tint) and a phone event (outline) apart.

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { SHIFT_ICON_NAME, textOn } from '../lib/shiftIcons';
import type { ShiftIcon } from '../lib/types';
import { Icon, type IconName } from './icons';

export function RoundButton({ icon, label, onClick, accent, disabled }: { icon: IconName; label: string; onClick: () => void; accent?: boolean; disabled?: boolean }) {
  return (
    <button type="button" className={`round${accent ? ' round--accent' : ''}`} aria-label={label} onClick={onClick} disabled={disabled}>
      <Icon name={icon} />
    </button>
  );
}

/** Large screen title on one line; the full stop takes the accent colour. A title that does not fit shrinks. */
export function Title({ children, right }: { children: string; right?: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = '';
      if (el.scrollWidth > el.clientWidth) el.style.fontSize = `${Math.max(20, Math.floor((parseFloat(getComputedStyle(el).fontSize) * el.clientWidth) / el.scrollWidth))}px`;
    };
    fit();
    // Syne is wider than the fallback font, so measure again once it has loaded.
    let current = true;
    void document.fonts?.ready.then(() => current && fit());
    window.addEventListener('resize', fit);
    return () => {
      current = false;
      window.removeEventListener('resize', fit);
    };
  });
  return (
    <header className="head">
      <h1 className="title" ref={ref}>
        {children}
        <i aria-hidden="true">.</i>
      </h1>
      {right && <div className="head__r">{right}</div>}
    </header>
  );
}

/** Title bar of a page opened from another one. */
export function BackBar({ title, onBack, backLabel, right }: { title: string; onBack: () => void; backLabel: string; right?: ReactNode }) {
  return (
    <header className="backbar">
      <RoundButton icon="chevronLeft" label={backLabel} onClick={onBack} />
      <h1>{title}</h1>
      {right ?? <span />}
    </header>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="h2">
      <h2>{children}</h2>
      {right && <span>{right}</span>}
    </div>
  );
}

export function ShiftTile({ icon, color, size = 32 }: { icon: ShiftIcon; color: string; size?: number }) {
  return (
    <span className="tile" style={{ ['--s' as string]: `${size}px`, ['--c' as string]: color, color: textOn(color) }}>
      <Icon name={SHIFT_ICON_NAME[icon]} />
    </span>
  );
}

export function BlockTile({ color, size = 32 }: { color: string; size?: number }) {
  return <span className="tile tile--block" style={{ ['--s' as string]: `${size}px`, ['--c' as string]: color }} />;
}

export function EventTile({ size = 32 }: { size?: number }) {
  return (
    <span className="tile tile--event" style={{ ['--s' as string]: `${size}px` }}>
      <Icon name="calendar" />
    </span>
  );
}

/** The app icon as it looks with the current accent (same shapes as scripts/make-assets.mjs). */
export function AppMark({ size = 62 }: { size?: number }) {
  return (
    <svg className="appmark" width={size} height={size} viewBox="0 0 1024 1024" aria-hidden="true">
      <rect width="1024" height="1024" rx="229" fill="var(--accent)" />
      <g fill="var(--accent-ink)">
        <rect x="424" y="236" width="376" height="160" rx="80" />
        <rect x="324" y="432" width="376" height="160" rx="80" />
        <rect x="224" y="628" width="376" height="160" rx="80" />
        <circle cx="720" cy="708" r="80" />
      </g>
    </svg>
  );
}
