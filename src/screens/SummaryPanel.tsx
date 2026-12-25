// The summary: the period from Settings › Summary (today's week, fortnight,
// month or year, or the custom dates), its hours day by day, per shift and per
// kind of block, the earnings, and the reports the user added.

import { useMemo, useState } from 'react';
import { isSameDay } from 'date-fns';
import { repo, useData, useSettings } from '../app/store';
import { useI18n } from '../i18n/I18n';
import { fill, formatDate, formatDayRange, formatHours } from '../i18n/format';
import { computePay, formatMoney } from '../lib/pay';
import { CATEGORIES, CATEGORY_COLORS, formatDuration, paidShiftMinutes, type Shift } from '../lib/types';
import { dayContents, summarize, type DayContent } from '../lib/days';
import { periodDays, periodFor } from '../lib/summaryRange';
import { platform } from '../native/platform';
import type { SummaryRange } from '../lib/summaryRange';
import { Segmented } from '../ui/controls';
import { Icon } from '../ui/icons';
import { BlockTile, SectionTitle, ShiftTile } from '../ui/page';
import { AddReportSheet, ReportCards } from './SummaryReports';
import { PdfExportSheet } from './PdfExportSheet';

/** PDF export writes a file with Capacitor Filesystem and shares it; the iOS build leaves that plugin out. */
export const PDF_EXPORT_AVAILABLE = platform !== 'ios';

/** Asks the app to switch tabs (App.tsx listens for it). */
export function goToTab(tab: 'calendar' | 'shifts' | 'summary' | 'settings') {
  window.dispatchEvent(new CustomEvent('slate:navigate', { detail: { tab } }));
}

/** Settings page to open the next time Settings is shown (or now, if it is already shown). */
export type SettingsPageName = 'summary' | 'phone';
let pendingSettingsPage: SettingsPageName | null = null;
export function takePendingSettingsPage(): SettingsPageName | null {
  const page = pendingSettingsPage;
  pendingSettingsPage = null;
  return page;
}

/** Opens Settings on one of its sub-pages (SettingsScreen listens for it). */
export function openSettingsPage(page: SettingsPageName) {
  pendingSettingsPage = page;
  goToTab('settings');
  window.dispatchEvent(new CustomEvent('slate:settings-page', { detail: { page } }));
}

interface Column {
  key: string;
  label: string;
  today: boolean;
  parts: { key: string; color: string; minutes: number; block: boolean }[];
  total: number;
}

/** One column a day, or one a month when the period is longer than six weeks. */
function columnsFor(contents: DayContent[], label: (d: Date, monthly: boolean) => string, now: Date): Column[] {
  const monthly = contents.length > 42;
  const cols = new Map<string, Column>();
  for (const c of contents) {
    const key = monthly ? c.key.slice(0, 7) : c.key;
    let col = cols.get(key);
    if (!col) cols.set(key, (col = { key, label: label(c.date, monthly), today: monthly ? key === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` : isSameDay(c.date, now), parts: [], total: 0 }));
    const add = (k: string, color: string, minutes: number, block: boolean) => {
      const part = col.parts.find((p) => p.key === k);
      if (part) part.minutes += minutes;
      else col.parts.push({ key: k, color, minutes, block });
      col.total += minutes;
    };
    for (const b of c.blocks) add(`b-${b.category}`, CATEGORY_COLORS[b.category], b.duration_minutes, true);
    for (const s of c.shifts) if (!s.continued) add(`s-${s.placed.shift.id}`, s.placed.shift.color, paidShiftMinutes(s.placed.shift), false);
  }
  for (const col of cols.values()) col.parts.sort((a, b) => Number(b.block) - Number(a.block));
  return [...cols.values()];
}

export function SummaryPanel({ anchor, exporting, onExportDone }: { anchor: Date; exporting: boolean; onExportDone: () => void }) {
  const { t, locale } = useI18n();
  const data = useData();
  const settings = useSettings();
  const [adding, setAdding] = useState(false);
  const range = settings.summaryRange;

  const anchorKey = anchor.toDateString();
  const period = useMemo(() => periodFor(range, anchor), [range, anchorKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const contents = useMemo(() => dayContents(data, periodDays(period)), [data, period]);
  const s = useMemo(() => summarize(contents), [contents]);
  const pay = useMemo(
    () => computePay(Object.entries(s.shiftsByWeek).map(([weekStart, minutes]) => ({ weekStart, minutes })), settings.pay),
    [s, settings.pay],
  );
  const perShift = useMemo(() => {
    const m = new Map<string, { shift: Shift; minutes: number }>();
    for (const c of contents)
      for (const seg of c.shifts) {
        if (seg.continued) continue;
        const e = m.get(seg.placed.shift.id) ?? { shift: seg.placed.shift, minutes: 0 };
        e.minutes += paidShiftMinutes(seg.placed.shift);
        m.set(seg.placed.shift.id, e);
      }
    return [...m.values()].sort((a, b) => b.minutes - a.minutes);
  }, [contents]);

  const columns = columnsFor(
    contents,
    (d, monthly) => (monthly ? [...formatDate(locale, d, 'monthShort')][0].toUpperCase() : contents.length <= 7 ? [...formatDate(locale, d, 'weekdayShort')][0].toUpperCase() : String(d.getDate())),
    anchor,
  );
  const max = Math.max(1, ...columns.map((c) => c.total));
  // Every label fits up to two weeks; longer periods label the first, the last and every fifth day.
  const showLabel = (i: number) => columns.length <= 14 || i === 0 || i === columns.length - 1 || ((i + 1) % 5 === 0 && i < columns.length - 3);

  // The switch sets the period kind; the other kinds (two weeks, year, custom)
  // are chosen in Settings › Summary and show as a third, selected option.
  const other = { week: null, month: null, twoWeeks: t.settingsSummary.rangeTwoWeeks, year: t.settingsSummary.rangeYear, custom: formatDayRange(locale, period.start, period.end) }[range.kind];
  const options: { value: SummaryRange['kind']; label: string }[] = [
    { value: 'week', label: t.summary.thisWeek },
    { value: 'month', label: t.summary.thisMonth },
    ...(other ? [{ value: range.kind, label: other }] : []),
  ];

  return (
    <>
      <Segmented label={t.summaryUi.range} value={range.kind} options={options} onChange={(kind) => void repo.updateSettings({ summaryRange: { ...range, kind } })} />

      <section className="card total">
        <p className="total__l">{fill(t.summary.workedPlanned, { range: formatDayRange(locale, period.start, period.end) })}</p>
        <p className="total__n">
          <b>{formatHours(locale, s.total)}</b> {t.summary.hours}
        </p>
        {s.total === 0 ? (
          <p className="note">{t.summary.empty}</p>
        ) : (
          <div className="chart" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`, columnGap: columns.length <= 7 ? 8 : columns.length <= 16 ? 4 : 2 }} aria-hidden="true">
            {columns.map((c, i) => (
              <div key={c.key} className="chart__c">
                <div className="chart__b">
                  {c.parts.map((p) => (
                    <i key={p.key} className={p.block ? 'blk' : ''} style={{ height: `${(p.minutes / max) * 100}%`, ['--c' as string]: p.color }} />
                  ))}
                  {c.total === 0 && <i className="none" />}
                </div>
                <span className={c.today ? 'today' : ''}>{showLabel(i) ? c.label : ''}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {s.total > 0 && (
        <ul className="card dlist">
          {perShift.map(({ shift, minutes }) => (
            <li key={shift.id} className="dlist__row">
              <ShiftTile icon={shift.icon} color={shift.color} size={30} />
              <span className="dlist__name">{shift.title}</span>
              <b className="syne">{formatDuration(minutes)}</b>
            </li>
          ))}
          {CATEGORIES.filter((c) => s.byCategory[c] > 0).map((c) => (
            <li key={c} className="dlist__row">
              <BlockTile color={CATEGORY_COLORS[c]} size={30} />
              <span className="dlist__name">{t.categories[c]}</span>
              <b className="syne">{formatDuration(s.byCategory[c])}</b>
            </li>
          ))}
        </ul>
      )}

      {settings.pay.hourlyRate !== null && s.shifts > 0 && (
        <div className="earn">
          <Icon name="wallet" />
          <p>
            <b>{t.pay.earnings}</b>
            <span>{t.summaryUi.earningsHint}</span>
          </p>
          <strong>{formatMoney(pay.amount ?? 0, settings.pay.currency, locale)}</strong>
        </div>
      )}

      {data.reports.length > 0 && <SectionTitle>{t.summaryUi.reports}</SectionTitle>}
      <ReportCards period={period} />
      <button type="button" className="btn btn--card" onClick={() => setAdding(true)}>
        <Icon name="plus" />
        {t.summaryUi.addReport}
      </button>
      {!PDF_EXPORT_AVAILABLE && <p className="note note--c">{t.summaryUi.pdfAndroid}</p>}

      <AddReportSheet open={adding} onClose={() => setAdding(false)} />
      {exporting && <PdfExportSheet period={period} onClose={onExportDone} />}
    </>
  );
}
