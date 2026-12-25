// Bottom sheet. It follows the finger when its top is dragged, closes on a flick
// or past half way, and can be caught again while it moves. Registers an Android
// back handler while open; also closes on Escape and on the dimmed background.

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { coverGlass } from '../native/glass';
import { pushBackHandler } from '../native/platform';
import { Spring, Tracker, project } from './motion';
import { RoundButton } from './page';
import { useI18n } from '../i18n/I18n';

export function useBackHandler(active: boolean, handler: () => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return;
    const off = pushBackHandler(() => ref.current());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ref.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      off();
      window.removeEventListener('keydown', onKey);
    };
  }, [active]);
}

/** The native bars leave the screen while this is open. */
function useCover(open: boolean) {
  useLayoutEffect(() => (open ? coverGlass() : undefined), [open]);
}

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Shows the confirm button (✓). */
  onConfirm?: () => void;
  confirmLabel?: string;
  confirmDisabled?: boolean;
  /** Short sheets (pickers, choices) hug their content. */
  compact?: boolean;
  className?: string;
}

export function Sheet({ open, ...props }: SheetProps) {
  useBackHandler(open, props.onClose);
  useCover(open);
  return open ? <OpenSheet {...props} /> : null;
}

/** Slides a copy of the closed sheet away, so whatever closed it can unmount at once. */
function slideOut(overlay: HTMLElement, from: number, velocity: number) {
  const sheet = overlay.querySelector<HTMLElement>('.sheet')!;
  const height = sheet.offsetHeight;
  const scroll = overlay.querySelector('.sheet__body')?.scrollTop ?? 0;
  const ghost = overlay.cloneNode(true) as HTMLElement;
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  ghost.style.pointerEvents = 'none';
  document.body.append(ghost);
  const ghostSheet = ghost.querySelector<HTMLElement>('.sheet')!;
  const ghostScrim = ghost.querySelector<HTMLElement>('.scrim')!;
  ghost.querySelector('.sheet__body')!.scrollTop = scroll;
  const spring = new Spring(from, (y) => {
    ghostSheet.style.transform = `translateY(${y}px)`;
    ghostScrim.style.opacity = String(Math.max(0, 1 - y / height));
  });
  spring.to(height + 40, { response: 0.34, velocity, onRest: () => ghost.remove() });
}

function OpenSheet({ onClose, title, children, onConfirm, confirmLabel, confirmDisabled, compact, className = '' }: Omit<SheetProps, 'open'>) {
  const { t } = useI18n();
  const overlay = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const spring = useRef<Spring | null>(null);
  const drag = useRef<{ id: number; startY: number; from: number; track: Tracker } | null>(null);
  const exitVelocity = useRef(0);
  // Read before the content mounts: a name field may take the focus at once.
  const [trigger] = useState(() => document.activeElement as HTMLElement | null);

  useLayoutEffect(() => {
    const root = overlay.current!;
    const el = sheet.current!;
    const mountedAt = performance.now();
    const s = new Spring(el.offsetHeight + 40, (y) => {
      el.style.transform = `translateY(${y}px)`;
      scrim.current!.style.opacity = String(Math.min(1, Math.max(0, 1 - y / el.offsetHeight)));
    });
    spring.current = s;
    s.set(s.x);
    s.to(0, { response: 0.38 });
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    return () => {
      s.stop();
      // React's development double mount closes at once: nothing to slide away.
      if (performance.now() - mountedAt > 60) slideOut(root, s.x, exitVelocity.current);
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button') || !e.isPrimary) return;
    spring.current!.stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    const track = new Tracker();
    track.add(e.clientY, e.timeStamp);
    drag.current = { id: e.pointerId, startY: e.clientY, from: spring.current!.x, track };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.track.add(e.clientY, e.timeStamp);
    const y = d.from + e.clientY - d.startY;
    spring.current!.set(y >= 0 ? y : (y * 60) / (60 - y));
  };
  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const v = e.type === 'pointercancel' ? 0 : d.track.velocity(e.timeStamp);
    const s = spring.current!;
    if (s.x + project(v) > sheet.current!.offsetHeight * 0.45) {
      exitVelocity.current = v;
      onClose();
      // A sheet that asks before closing stays: put it back.
      requestAnimationFrame(() => {
        exitVelocity.current = 0;
        if (sheet.current) s.to(0, { velocity: 0 });
      });
    } else {
      s.to(0, { velocity: v, damping: Math.abs(v) > 400 ? 0.86 : 1 });
    }
  };

  return createPortal(
    <div className="overlay" role="presentation" ref={overlay}>
      <div className="scrim" onClick={onClose} ref={scrim} />
      <div ref={sheet} tabIndex={-1} className={`sheet${compact ? ' sheet--compact' : ''} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet__top" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <div className="sheet__grab" />
          <div className="sheet__bar">
            <RoundButton icon="close" label={t.common.close} onClick={onClose} />
            <h2 className="sheet__title">{title}</h2>
            {onConfirm ? <RoundButton icon="check" label={confirmLabel ?? t.common.save} onClick={onConfirm} disabled={confirmDisabled} accent /> : <span />}
          </div>
        </div>
        <div className="sheet__body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

interface DialogAction {
  label: string;
  onClick: () => void;
  kind?: 'primary' | 'danger' | 'plain';
}

/** Centred confirm / choice dialog. The last action is the default. */
export function Dialog({ open, onClose, title, message, actions }: { open: boolean; onClose: () => void; title: string; message?: ReactNode; actions: DialogAction[] }) {
  const { t } = useI18n();
  useBackHandler(open, onClose);
  useCover(open);
  if (!open) return null;
  return createPortal(
    <div className="overlay overlay--center" role="presentation">
      <div className="scrim" onClick={onClose} />
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={title}>
        <h2 className="dialog__title">{title}</h2>
        {message && <div className="dialog__msg">{message}</div>}
        <div className="dialog__acts">
          {actions.map((a) => (
            <button key={a.label} type="button" className={`dialog__btn dialog__btn--${a.kind ?? 'plain'}`} onClick={a.onClick}>
              {a.label}
            </button>
          ))}
          <button type="button" className="dialog__btn dialog__btn--cancel" onClick={onClose}>
            {t.common.cancel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
