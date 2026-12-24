// Form pieces shared by the sheets: the big name card, the start and end tiles,
// a date row and a stepper. Times and dates open the phone's own pickers.

import type { CSSProperties, ReactNode } from 'react';
import { useI18n } from '../i18n/I18n';
import { formatDate } from '../i18n/format';
import { dateFromKey } from '../lib/recurrence';
import { Icon } from './icons';

/** The card at the top of a form, with the name in large type. */
export function NameCard({ label, value, onChange, placeholder, maxLength, autoFocus, className = '', style, error, children }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  maxLength: number;
  autoFocus?: boolean;
  className?: string;
  style?: CSSProperties;
  error?: string;
  children?: ReactNode;
}) {
  return (
    <div className="namewrap">
      <label className={`name ${className}`} style={style}>
        <span className="name__t">
          <span>{label}</span>
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            maxLength={maxLength}
            autoFocus={autoFocus}
            enterKeyHint="done"
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        </span>
        {children}
      </label>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Two tiles, start and end. The value shown is ours (24 h); the input over it opens the picker. */
export function TimeTiles({ start, end, onStart, onEnd }: { start: string; end: string; onStart: (v: string) => void; onEnd: (v: string) => void }) {
  const { t } = useI18n();
  return (
    <div className="times">
      {([[t.common.startTime, start, onStart], [t.common.endTime, end, onEnd]] as const).map(([label, value, onChange]) => (
        <label key={label} className="time">
          <span>{label}</span>
          <b className="syne">{value}</b>
          <input type="time" value={value} step={300} onChange={(e) => e.target.value && onChange(e.target.value)} />
        </label>
      ))}
    </div>
  );
}

/** A row that shows a date and opens the date picker. An empty value shows `empty`. */
export function DateRow({ name, value, onChange, empty = '', min }: { name: string; value: string; onChange: (v: string) => void; empty?: string; min?: string }) {
  const { locale } = useI18n();
  return (
    <label className="irow daterow">
      <span className="irow__head">
        <span className="irow__nm">{name}</span>
        <span className="irow__vl">{value ? formatDate(locale, dateFromKey(value), 'dayShortMonth') : empty}</span>
        <Icon name="chevronRight" className="irow__ch" />
      </span>
      <input type="date" value={value} min={min} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** Minus, a number that can also be typed, plus. */
export function Stepper({ label, unit, value, max, onChange, onStep }: { label: string; unit: string; value: number; max: number; onChange: (v: number) => void; onStep: (dir: 1 | -1) => void }) {
  const { t } = useI18n();
  return (
    <span className="stepper">
      <button type="button" aria-label={`${label}: ${t.breaks.less}`} disabled={value <= 0} onClick={() => onStep(-1)}>
        <Icon name="minus" />
      </button>
      <label>
        <input
          value={value}
          inputMode="numeric"
          enterKeyHint="done"
          aria-label={label}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onChange(Math.min(max, Number(e.target.value.replace(/\D/g, ''))))}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        {unit}
      </label>
      <button type="button" aria-label={`${label}: ${t.breaks.more}`} disabled={value >= max} onClick={() => onStep(1)}>
        <Icon name="plus" />
      </button>
    </span>
  );
}
