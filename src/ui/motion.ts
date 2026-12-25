// Springs and drag helpers for anything a finger can move. A spring starts from
// the value on screen and keeps the velocity it is given, so it can be grabbed
// and turned round at any moment.

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface SpringOptions {
  /** How quickly the value reaches the target, in seconds. */
  response?: number;
  /** 1 settles without a bounce; lower overshoots. */
  damping?: number;
  /** Starting velocity in px/s (a flick); keeps the current one when left out. */
  velocity?: number;
  onRest?: () => void;
}

export class Spring {
  private v = 0;
  private raf = 0;
  constructor(public x: number, private draw: (x: number) => void) {}

  set(x: number) {
    this.stop();
    this.v = 0;
    this.x = x;
    this.draw(x);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  to(target: number, { response = 0.35, damping = 1, velocity, onRest }: SpringOptions = {}) {
    this.stop();
    if (velocity !== undefined) this.v = velocity;
    if (reducedMotion()) {
      this.set(target);
      onRest?.();
      return;
    }
    const w = (2 * Math.PI) / response;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.032) / 4;
      last = now;
      for (let i = 0; i < 4; i++) {
        this.v += (-w * w * (this.x - target) - 2 * damping * w * this.v) * dt;
        this.x += this.v * dt;
      }
      if (Math.abs(this.x - target) < 0.3 && Math.abs(this.v) < 5) {
        this.v = 0;
        this.x = target;
        this.draw(target);
        this.raf = 0;
        onRest?.();
        return;
      }
      this.draw(this.x);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
}

/** Remembers the last few pointer positions, to know how fast a finger was moving. */
export class Tracker {
  private points: { p: number; t: number }[] = [];
  add(p: number, t: number) {
    this.points.push({ p, t });
    if (this.points.length > 6) this.points.shift();
  }
  velocity(now: number): number {
    const last = this.points[this.points.length - 1];
    const first = this.points[0];
    if (!last || last === first || now - last.t > 80) return 0;
    return ((last.p - first.p) / Math.max(1, last.t - first.t)) * 1000;
  }
}

/** Where a flick would come to rest, as a distance from here. */
export const project = (velocity: number) => ((velocity / 1000) * 0.99) / 0.01;
