import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { haptics } from '../native/platform';
import { textOn } from '../lib/shiftIcons';
import { Icon, type IconName } from './icons';

/** A switch. The hit area is 44px tall (styles/base.css). */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch${checked ? ' on' : ''}`}
      onClick={() => {
        haptics.tick();
        onChange(!checked);
      }}
    />
  );
}

/** Capsule segmented control; the pill slides to the chosen option. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  const index = options.findIndex((o) => o.value === value);
  return (
    <div className="seg" role="radiogroup" aria-label={label} style={{ ['--n' as string]: options.length, ['--i' as string]: Math.max(0, index) }}>
      {index >= 0 && <span className="seg__pill" aria-hidden="true" />}
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? 'on' : ''}
          onClick={() => {
            if (o.value !== value) haptics.tick();
            onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A settings-style row in a grouped list. */
export function Row({ icon, name, hint, value, onClick, children, chevron, danger, stack }: {
  icon?: IconName;
  name: ReactNode;
  hint?: ReactNode;
  value?: ReactNode;
  onClick?: () => void;
  children?: ReactNode;
  chevron?: boolean;
  danger?: boolean;
  stack?: boolean;
}) {
  const inner = (
    <>
      <div className="irow__head">
        {icon && (
          <span className="irow__ic">
            <Icon name={icon} />
          </span>
        )}
        <span className={`irow__nm${danger ? ' warn' : ''}`}>
          {name}
          {hint && <small>{hint}</small>}
        </span>
        {value !== undefined && <span className="irow__vl">{value}</span>}
        {chevron && <Icon name="chevronRight" className="irow__ch" />}
        {!stack && children}
      </div>
      {stack && children}
    </>
  );
  const cls = `irow${stack ? ' irow--stack' : ''}${icon ? '' : ' irow--noicon'}`;
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function Group({ label, footer, children }: { label?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return (
    <section className="grp-wrap">
      {label && <h2 className="grp-h">{label}</h2>}
      <div className="grp">{children}</div>
      {footer && <p className="grp-f">{footer}</p>}
    </section>
  );
}

/** Colour choices, plus an optional "+" (a colour of one's own). */
export function Swatches({ colors, value, onChange, names, shade, onAdd, addLabel, columns = 6 }: {
  colors: string[];
  value: string;
  onChange: (c: string) => void;
  names: (c: string) => string;
  /** The colour each swatch shows, when it differs from its value (the light shade in the light theme). */
  shade?: (c: string) => string;
  onAdd?: () => void;
  addLabel?: string;
  columns?: number;
}) {
  const same = (c: string) => c.toUpperCase() === value.toUpperCase();
  return (
    <div className="swatches" role="radiogroup" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {colors.map((c) => {
        const shown = shade ? shade(c) : c;
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={same(c)}
            aria-label={names(c)}
            className="sw"
            style={{ ['--c' as string]: shown, color: textOn(shown) }}
            onClick={() => {
              haptics.tick();
              onChange(c);
            }}
          >
            {same(c) && <Icon name="check" />}
          </button>
        );
      })}
      {onAdd && (
        <button type="button" className="sw sw--add" aria-label={addLabel} onClick={onAdd}>
          <Icon name="plus" />
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toast

const ToastContext = createContext<(msg: string, kind?: 'ok' | 'warn') => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'warn'; key: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((msg: string, kind: 'ok' | 'warn' = 'ok') => {
    window.clearTimeout(timer.current);
    setToast({ msg, kind, key: Date.now() });
    timer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast &&
        createPortal(
          <div key={toast.key} className={`toast toast--${toast.kind}`} role="status" onClick={() => setToast(null)}>
            {toast.msg}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
