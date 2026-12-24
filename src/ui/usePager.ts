// Turning pages with a finger: the page follows the drag, a flick or a drag past
// a third turns one page, and the old page leaves as the new one arrives.
// Vertical scrolling stays with the browser (touch-action: pan-y).

import { useLayoutEffect, useRef, type PointerEvent } from 'react';
import { Spring, Tracker, project, reducedMotion } from './motion';

export function usePager(pageKey: string, turn: (dir: 1 | -1) => void, enabled: boolean) {
  const frame = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const spring = useRef<Spring | null>(null);
  const ghost = useRef<{ el: HTMLElement; offset: number } | null>(null);
  const pending = useRef<{ dir: 1 | -1; velocity: number } | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; from: number; on: boolean; track: Tracker } | null>(null);
  const moved = useRef(false);

  const dropGhost = () => {
    ghost.current?.el.remove();
    ghost.current = null;
  };
  const motion = () => {
    spring.current ??= new Spring(0, (x) => {
      if (page.current) page.current.style.transform = x ? `translateX(${x}px)` : '';
      if (ghost.current) ghost.current.el.style.transform = `translateX(${x + ghost.current.offset}px)`;
    });
    return spring.current;
  };

  /** Keeps a picture of the page on screen, then asks for the next one. */
  const go = (dir: 1 | -1, velocity = 0) => {
    dropGhost();
    if (page.current && frame.current && !reducedMotion()) {
      const el = page.current.cloneNode(true) as HTMLElement;
      el.inert = true;
      el.setAttribute('aria-hidden', 'true');
      frame.current.append(el);
      el.scrollTop = page.current.scrollTop;
      ghost.current = { el, offset: 0 };
    }
    pending.current = { dir, velocity };
    turn(dir);
  };

  // The new page starts one width away and slides in, wherever the finger left the old one.
  useLayoutEffect(() => {
    const p = pending.current;
    pending.current = null;
    if (page.current) page.current.scrollTop = 0;
    const s = motion();
    if (!p || !ghost.current) {
      dropGhost();
      s.set(0);
      return;
    }
    const width = frame.current!.clientWidth;
    ghost.current.offset = -p.dir * width;
    s.set(s.x + p.dir * width);
    s.to(0, { velocity: p.velocity, damping: Math.abs(p.velocity) > 400 ? 0.86 : 1, onRest: dropGhost });
  }, [pageKey]);

  useLayoutEffect(
    () => () => {
      spring.current?.stop();
      dropGhost();
    },
    [],
  );

  const onPointerDown = (e: PointerEvent) => {
    moved.current = false;
    if (!enabled || !e.isPrimary || e.button !== 0) return;
    const track = new Tracker();
    track.add(e.clientX, e.timeStamp);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: 0, on: false, track };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.track.add(e.clientX, e.timeStamp);
    const dx = e.clientX - d.x;
    const s = motion();
    if (!d.on) {
      if (Math.abs(e.clientY - d.y) > 10 && Math.abs(e.clientY - d.y) > Math.abs(dx)) {
        drag.current = null;
        return;
      }
      if (Math.abs(dx) < 10) return;
      d.on = true;
      moved.current = true;
      d.from = s.x - dx;
      s.stop();
      frame.current?.setPointerCapture(e.pointerId);
    }
    s.set(d.from + dx);
  };
  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.on) return;
    const s = motion();
    const v = e.type === 'pointercancel' ? 0 : d.track.velocity(e.timeStamp);
    // Measured from where the finger went down, so quick swipes in a row each turn a page.
    const travel = e.clientX - d.x + project(v);
    const width = frame.current!.clientWidth;
    if (e.type !== 'pointercancel' && Math.abs(travel) > width / 3 && Math.sign(travel) === Math.sign(e.clientX - d.x)) go(travel < 0 ? 1 : -1, v);
    else s.to(0, { velocity: v, damping: Math.abs(v) > 400 ? 0.86 : 1, onRest: dropGhost });
  };
  /** A drag that ends on a button must not press it. */
  const onClickCapture = (e: { stopPropagation(): void; preventDefault(): void }) => {
    if (!moved.current) return;
    moved.current = false;
    e.stopPropagation();
    e.preventDefault();
  };

  return { frame, page, go, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onClickCapture } };
}
