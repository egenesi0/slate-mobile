// The Settings tab: one list, and a page for each section.

import { useEffect, useRef, useState } from 'react';
import { kv, repo, useData, useSettings } from '../app/store';
import { ACCENT_OPTIONS, iconKeyFor, resolveTheme } from '../app/theme';
import { useI18n } from '../i18n/I18n';
import { fill, formatDate } from '../i18n/format';
import { LOCALES, LOCALE_NAMES, isLocale } from '../i18n/config';
import { appVersion, haptics, isNative, platform } from '../native/platform';
import { setAppIcon } from '../native/appIcon';
import { exportBackup, LAST_EXPORT_KEY, readFile } from '../backup/backup';
import { SlateRepository, type ImportError } from '../data/repository';
import { type MonthDetailedShift, type MonthCompactShift, type MonthStyle, type SlateData, type ThemeSetting } from '../data/schema';
import type { ViewMode } from '../lib/types';
import { useDeviceCalendar } from '../calendar/CalendarProvider';
import { Group, Row, Segmented, Swatches, Switch, useToast } from '../ui/controls';
import { ChoiceRow } from '../ui/ChoiceRow';
import { Dialog, useBackHandler } from '../ui/Sheet';
import { Icon } from '../ui/icons';
import { AppMark, BackBar, SectionTitle, Title } from '../ui/page';
import { ColourPickerSheet } from '../sheets/ColourPickerSheet';
import { formatMoney } from '../lib/pay';
import { CalendarPicker } from './CalendarPicker';
import { useUpdate } from '../update/useUpdate';
import { LEAD_OPTIONS } from '../notify/plan';
import { leadLabel, permission, requestPermission, type PermissionState } from '../notify/notifications';
import type { NotificationSettings } from '../data/schema';
import { WidgetsPage } from './WidgetsPage';
import { SummaryRangePage } from './SummaryRangePage';
import { takePendingSettingsPage } from './SummaryPanel';

/** The pages of Settings: the main list, one page per section, and the two full pages. */
type Page = 'main' | 'appearance' | 'views' | 'pay' | 'phone' | 'backup' | 'updates' | 'about' | 'calendars' | 'notifications' | 'summary' | 'widgets';
const SECTION_PAGES: Page[] = ['appearance', 'views', 'pay', 'phone', 'notifications', 'summary', 'backup', 'updates', 'about', 'widgets'];

export function SettingsScreen() {
  const { t, locale } = useI18n();
  const settings = useSettings();
  const data = useData();
  const toast = useToast();
  const cal = useDeviceCalendar();
  const [page, setPage] = useState<Page>(() => takePendingSettingsPage() ?? 'main');
  // Opened from elsewhere (Summary's Change button): show that sub-page.
  useEffect(() => {
    const onPage = (e: Event) => {
      const next = (e as CustomEvent<{ page: Page }>).detail?.page;
      if (next) setPage(takePendingSettingsPage() ?? next);
    };
    window.addEventListener('slate:settings-page', onPage);
    return () => window.removeEventListener('slate:settings-page', onPage);
  }, []);
  const [version, setVersion] = useState('');
  const [lastExport, setLastExport] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<SlateData | null>(null);
  const [importText, setImportText] = useState('');
  const [confirmErase, setConfirmErase] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const update = useUpdate();
  const fileInput = useRef<HTMLInputElement>(null);

  useBackHandler(page !== 'main', () => setPage(page === 'calendars' ? 'phone' : 'main'));
  useEffect(() => {
    void appVersion().then(setVersion);
    void kv.get(LAST_EXPORT_KEY).then(setLastExport);
  }, []);
  // Opening the Updates page always checks now, so the page never sits on "checking".
  useEffect(() => {
    if (page === 'updates') void update.check();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);


  const set = (patch: Parameters<typeof repo.updateSettings>[0]) => void repo.updateSettings(patch);

  // The accent also chooses the home-screen icon. Changing the
  // icon asks first, because launchers may move it (the icon picker asked the same).
  const [pendingAccent, setPendingAccent] = useState<string | null>(null);
  const [pickingAccent, setPickingAccent] = useState(false);

  // Early returns come after every hook, so the hook order never changes between renders.
  if (page === 'calendars') return <CalendarPicker onBack={() => setPage('phone')} />;
  const changeAccent = (accent: string) => {
    if (!isNative || iconKeyFor(accent) === iconKeyFor(settings.accent)) {
      set({ accent });
      // Puts the icon right if an update changed which one is the default; does nothing when it already matches.
      if (isNative) void setAppIcon(iconKeyFor(accent)).catch(() => {});
      return;
    }
    setPendingAccent(accent);
  };
  const confirmAccent = async () => {
    const accent = pendingAccent;
    setPendingAccent(null);
    if (!accent) return;
    try {
      await setAppIcon(iconKeyFor(accent));
    } catch {
      toast(t.appIcon.failed, 'warn');
      return;
    }
    set({ accent });
    haptics.success();
  };
  const setCal = (patch: Partial<typeof settings.calendar>) => set({ calendar: { ...settings.calendar, ...patch } });
  const setNotify = (patch: Partial<NotificationSettings>) => set({ notifications: { ...settings.notifications, ...patch } });

  const importMessage = (e: ImportError) =>
    e.kind === 'notJson' ? t.settings.errNotJson : e.kind === 'notSlate' ? t.settings.errNotSlate : e.kind === 'tooNew' ? t.settings.errTooNew : fill(t.settings.errInvalid, { detail: e.detail });

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await readFile(file);
      const parsed = SlateRepository.parseBackup(text, settings);
      if (!parsed.ok) {
        haptics.warning();
        toast(importMessage(parsed.error), 'warn');
        return;
      }
      setImportText(text);
      setPendingImport(parsed.data);
    } catch {
      toast(t.settings.errNotJson, 'warn');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const accessLabel = {
    full: t.calendarSync.statusFull,
    writeOnly: t.calendarSync.statusWriteOnly,
    prompt: t.calendarSync.statusUnknown,
    denied: t.calendarSync.statusDenied,
    unavailable: t.calendarSync.unavailableShort,
  }[cal.access];
  const visibleCount = settings.calendar.visibleCalendarIds === null ? cal.calendars.filter((c) => c.id !== cal.slateCalendarId).length : settings.calendar.visibleCalendarIds.filter((id) => cal.calendars.some((c) => c.id === id)).length;
  const writable = cal.calendars.filter((c) => c.writable);
  const accentName = (hex: string) => {
    const o = ACCENT_OPTIONS.find((x) => x.value === hex.toUpperCase());
    return o ? t.colors[o.name] : t.settings.customColor;
  };

  const rangeLabel = { week: t.settingsSummary.rangeWeek, twoWeeks: t.settingsSummary.rangeTwoWeeks, month: t.settingsSummary.rangeMonth, year: t.settingsSummary.rangeYear, custom: t.settingsSummary.rangeCustom }[settings.summaryRange.kind];

  // Swatches show the light shade in the light theme; the stored value stays the dark one.
  const swatchShade = (hex: string) => (resolveTheme(settings.theme) === 'light' ? (ACCENT_OPTIONS.find((o) => o.value === hex.toUpperCase())?.light ?? hex) : hex);
  const presets = ACCENT_OPTIONS.map((o) => o.value);

  const sectionText: Record<Exclude<Page, 'main' | 'calendars'>, { title: string; lede: string }> = {
    appearance: { title: t.settingsPages.appearance.title, lede: t.settingsPages.appearance.lede },
    notifications: { title: t.settingsPages.notifications.title, lede: t.settingsPages.notifications.lede },
    views: { title: t.settings.viewSettings, lede: '' },
    summary: { title: t.settingsPages.summary.title, lede: t.settingsPages.summary.lede },
    pay: { title: t.settingsPages.pay.title, lede: t.settingsPages.pay.lede },
    phone: { title: t.settingsPages.phone.title, lede: t.settingsPages.phone.lede },
    backup: { title: t.settingsPages.backup.title, lede: t.settingsPages.backup.lede },
    updates: { title: t.settingsPages.updates.title, lede: t.settingsPages.updates.lede },
    widgets: { title: t.settings.widgets, lede: t.widgets.lede },
    about: { title: t.settingsPages.about.title, lede: t.settingsPages.about.lede },
  };

  return (
    <div className={`page${page === 'main' ? '' : ' page--sub'}`} key={page}>
      {page === 'main' && (
        <>
          <Title>{t.settings.title}</Title>
          <Group>
            <Row icon="palette" name={t.settingsPages.appearance.title} value={{ light: t.settings.themeLight, dark: t.settings.themeDark, system: t.settings.themeSystem }[settings.theme]} chevron onClick={() => setPage('appearance')} />
            <Row icon="eye" name={t.settings.viewSettings} value={t.views[settings.defaultView]} chevron onClick={() => setPage('views')} />
            <Row icon="layout" name={t.settings.widgets} chevron onClick={() => setPage('widgets')} />
            <ChoiceRow
              icon="globe"
              name={t.settings.language}
              ariaLabel={t.settings.language}
              value={settings.locale ?? ''}
              onChange={(v) => set({ locale: isLocale(v) ? v : null })}
              options={[{ value: '', label: t.settings.languageSystem }, ...LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))]}
            />
          </Group>
          <Group>
            <Row icon="bell" name={t.settingsPages.notifications.title} value={settings.notifications.enabled ? leadLabel(settings.notifications.leadMinutes, t) : t.common.off} chevron onClick={() => setPage('notifications')} />
            <Row icon="wallet" name={t.settingsPages.pay.title} value={settings.pay.hourlyRate === null ? undefined : `${formatMoney(settings.pay.hourlyRate, settings.pay.currency, locale)}/${t.calendar.hoursShort}`} chevron onClick={() => setPage('pay')} />
            <Row icon="chart" name={t.settingsPages.summary.title} value={rangeLabel} chevron onClick={() => setPage('summary')} />
          </Group>
          <Group>
            <Row icon="calendar" name={t.settingsPages.phone.title} value={accessLabel} chevron onClick={() => setPage('phone')} />
            <Row icon="save" name={t.settingsPages.backup.title} value={lastExport ? formatDate(locale, new Date(lastExport), 'dayMonth') : undefined} chevron onClick={() => setPage('backup')} />
            {update.status.kind !== 'unsupported' && <Row icon="refresh" name={t.settingsPages.updates.title} chevron onClick={() => setPage('updates')} />}
            <Row icon="info" name={t.settingsPages.about.title} value={version} chevron onClick={() => setPage('about')} />
          </Group>
          <p className="note note--c">{t.settings.privacyNote}</p>
        </>
      )}
      {SECTION_PAGES.includes(page) && (
        <>
          <BackBar title={sectionText[page as keyof typeof sectionText].title} backLabel={t.common.back} onBack={() => setPage('main')} />
          {page !== 'appearance' && page !== 'views' && <p className="note note--c">{sectionText[page as keyof typeof sectionText].lede}</p>}
        </>
      )}

      {page === 'appearance' && (
      <>
      <Dialog
        open={pendingAccent !== null}
        onClose={() => setPendingAccent(null)}
        title={t.appIcon.warnTitle}
        message={t.appIcon.warnBody}
        actions={[
          { label: t.appIcon.change, kind: 'primary', onClick: () => void confirmAccent() },
          { label: t.appIcon.keep, kind: 'plain', onClick: () => setPendingAccent(null) },
        ]}
      />
      <Group label={t.settings.theme}>
        <Segmented<ThemeSetting>
          label={t.settings.theme}
          value={settings.theme}
          onChange={(theme) => set({ theme })}
          options={[
            { value: 'light', label: t.settings.themeLight },
            { value: 'dark', label: t.settings.themeDark },
            { value: 'system', label: t.settings.themeSystem },
          ]}
        />
      </Group>
      {isNative && (
        <Group>
          <Row name={t.settings.haptics} hint={t.settings.hapticsHint}>
            <Switch checked={settings.haptics} onChange={(haptics) => set({ haptics })} label={t.settings.haptics} />
          </Row>
        </Group>
      )}
      <SectionTitle right={accentName(settings.accent)}>{t.settings.accent}</SectionTitle>
      <div className="card swcard">
        <Swatches
          colors={presets.includes(settings.accent.toUpperCase()) ? presets : [...presets, settings.accent.toUpperCase()]}
          value={settings.accent}
          onChange={changeAccent}
          names={accentName}
          shade={swatchShade}
          onAdd={() => setPickingAccent(true)}
          addLabel={t.colourPicker.title}
        />
      </div>
      <ColourPickerSheet
        open={pickingAccent}
        onClose={() => setPickingAccent(false)}
        onSave={(hex) => {
          setPickingAccent(false);
          changeAccent(hex);
        }}
      />
      <Group label={t.appIcon.label}>
        <div className="appicon">
          <AppMark />
          <p>
            <b>{t.appIcon.follows}</b>
            <span>{t.appIcon.hint}</span>
          </p>
        </div>
      </Group>
      </>
      )}

      {page === 'views' && (
      <>
      <Group label={t.settings.defaultView}>
        <Segmented<ViewMode> label={t.settings.defaultView} value={settings.defaultView} onChange={(defaultView) => set({ defaultView })}
          options={(['day', 'week', 'month', 'agenda'] as const).map((v) => ({ value: v, label: t.views[v] }))} />
      </Group>
      <Group label={t.settings.monthStyle} footer={t.shiftDisplay.monthHint}>
        <Segmented<MonthStyle> label={t.settings.monthStyle} value={settings.monthStyle} onChange={(monthStyle) => set({ monthStyle })}
          options={[{ value: 'compact', label: t.settings.monthCompact }, { value: 'detailed', label: t.settings.monthDetailed }]} />
      </Group>
      <Group label={t.shiftDisplay.compactTitle}>
        <Segmented<MonthCompactShift> label={t.shiftDisplay.compactTitle} value={settings.monthCompactShift} onChange={(monthCompactShift) => set({ monthCompactShift })}
          options={[{ value: 'fill', label: t.shiftDisplay.compactFill }, { value: 'mark', label: t.shiftDisplay.compactMark }]} />
      </Group>
      <Group label={t.shiftDisplay.detailedTitle}>
        <Segmented<MonthDetailedShift> label={t.shiftDisplay.detailedTitle} value={settings.monthDetailedShift} onChange={(monthDetailedShift) => set({ monthDetailedShift })}
          options={[{ value: 'short', label: t.shiftDisplay.detailedShort }, { value: 'name', label: t.shiftDisplay.detailedName }]} />
      </Group>
      </>
      )}

      {page === 'widgets' && <WidgetsPage />}

      {page === 'pay' && (
      <Group>
        <Row icon="wallet" name={t.pay.rate}>
          <input
            className="row-select"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.5}
            placeholder="—"
            aria-label={t.pay.rate}
            value={settings.pay.hourlyRate ?? ''}
            onChange={(e) => set({ pay: { ...settings.pay, hourlyRate: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) } })}
          />
        </Row>
        <Row icon="wallet" name={t.pay.currency}>
          <input
            className="row-select"
            type="text"
            maxLength={4}
            placeholder="€"
            aria-label={t.pay.currency}
            value={settings.pay.currency}
            onChange={(e) => set({ pay: { ...settings.pay, currency: e.target.value } })}
          />
        </Row>
        <ChoiceRow icon="clock" name={t.pay.overtimeAfter} ariaLabel={t.pay.overtimeAfter} value={settings.pay.overtimeAfterHours == null ? '' : String(settings.pay.overtimeAfterHours)}
          onChange={(v) => set({ pay: { ...settings.pay, overtimeAfterHours: v === '' ? null : Number(v) } })}
          options={[{ value: '', label: t.pay.overtimeOff }, ...[35, 38, 40, 42, 48].map((h) => ({ value: String(h), label: String(h) }))]} />
        <ChoiceRow icon="plus" name={t.pay.multiplier} ariaLabel={t.pay.multiplier} value={String(settings.pay.overtimeMultiplier)}
          onChange={(v) => set({ pay: { ...settings.pay, overtimeMultiplier: Number(v) } })}
          options={[1.25, 1.5, 2, 2.5].map((m) => ({ value: String(m), label: `×${m}` }))} />
      </Group>
      )}


      {page === 'phone' && (
      <Group label={t.mode.phoneTitle} footer={t.mode.phoneShowHint}>
        <Row icon="calendar" name={t.mode.phoneShow}>
          <Switch
            checked={settings.calendar.showDeviceEvents}
            onChange={(showDeviceEvents) => void repo.updateSettings({ calendar: { ...settings.calendar, showDeviceEvents } })}
            label={t.mode.phoneShow}
          />
        </Row>
      </Group>
      )}

      {page === 'phone' && (
      <Group label={t.calendarSync.title} footer={cal.access === 'unavailable' ? t.calendarSync.unavailable : cal.access === 'full' ? <>{t.calendarSync.pushHint}<br /><br />{t.calendarSync.footer}</> : t.calendarSync.footer}>
        <Row icon="lock" name={t.calendarSync.accessRow} value={<><i className={`state state--${cal.access}`} />{accessLabel}</>} />
        {(cal.access === 'prompt' || cal.access === 'writeOnly' || cal.access === 'denied') && (
          <Row name={cal.access === 'prompt' ? t.calendarSync.explainerRead : cal.access === 'writeOnly' ? t.calendarSync.writeOnlyHint : t.calendarSync.deniedHint} stack>
            {/* Android can ask once more after a denial; if the user ticked "don't ask again"
                the system shows nothing and the state stays denied. iOS never re-asks. */}
            {(cal.access === 'prompt' || (cal.access === 'denied' && platform === 'android')) && (
              <button type="button" className="btn" onClick={async () => {
                const a = await cal.request();
                if (a === 'full') setCal({ showDeviceEvents: true });
              }}>
                <Icon name="calendar" /> {t.calendarSync.allow}
              </button>
            )}
          </Row>
        )}
        {cal.access === 'full' && (
          <>
            {settings.calendar.showDeviceEvents && (
              <Row icon="calendar" name={t.calendarSync.visible} value={fill(t.calendarSync.countOf, { n: visibleCount, total: cal.calendars.filter((c) => c.id !== cal.slateCalendarId).length })} chevron onClick={() => setPage('calendars')} />
            )}
            <Row icon="calendarCheck" name={t.calendarSync.push}>
              <Switch checked={settings.calendar.push} onChange={(v) => setCal({ push: v })} label={t.calendarSync.push} />
            </Row>
            {settings.calendar.push && (
              <>
                  <ChoiceRow icon="calendar" name={t.calendarSync.target} ariaLabel={t.calendarSync.target} value={settings.calendar.targetCalendarId ?? ''}
                  onChange={(v) => setCal({ targetCalendarId: v || null })}
                  options={[{ value: '', label: t.calendarSync.targetSlate }, ...writable.filter((c) => c.id !== cal.slateCalendarId || settings.calendar.targetCalendarId === c.id).map((c) => ({ value: c.id, label: `${c.name}${c.account ? ` (${c.account})` : ''}` }))]} />
                <Row icon="rota" name={t.calendarSync.pushShifts}>
                  <Switch checked={settings.calendar.pushShifts} onChange={(v) => setCal({ pushShifts: v })} label={t.calendarSync.pushShifts} />
                </Row>
                <Row
                  icon="refresh"
                  name={cal.status.syncing ? t.calendarSync.syncing : t.calendarSync.syncNow}
                  hint={cal.status.error ? fill(t.calendarSync.syncError, { error: cal.status.error }) : cal.status.lastSync ? fill(t.calendarSync.lastSync, { time: `${formatDate(locale, new Date(cal.status.lastSync), 'dayMonth')}, ${new Date(cal.status.lastSync).toTimeString().slice(0, 5)}` }) : t.calendarSync.monthlyNote}
                  onClick={async () => {
                    const n = await cal.sync();
                    if (n !== null) toast(fill(t.calendarSync.synced, { count: n }));
                  }}
                />
                <Row icon="trash" name={t.calendarSync.removeAll} danger onClick={() => setConfirmRemove(true)} />
              </>
            )}
          </>
        )}
      </Group>
      )}

      {page === 'backup' && (
      <Group footer={t.settings.backupFooter}>
        <Row
          icon="upload"
          name={t.settings.export}
          hint={fill(t.settings.exportMeta, { blocks: data.blocks.length, shifts: data.shifts.length })}
          chevron
          onClick={async () => {
            try {
              if ((await exportBackup()) === 'shared') {
                setLastExport(new Date().toISOString());
                haptics.success();
              }
            } catch (err) {
              console.error(err);
              toast(t.settings.exportFail, 'warn');
            }
          }}
        />
        <Row icon="download" name={t.settings.import} hint={t.settings.importHint} chevron onClick={() => fileInput.current?.click()} />
        <Row icon="clock" name={t.settings.lastBackup} value={lastExport ? formatDate(locale, new Date(lastExport), 'dayMonth') + ' ' + new Date(lastExport).toTimeString().slice(0, 5) : '—'} />
      </Group>
      )}
      <input ref={fileInput} type="file" accept="application/json,.json,text/plain" hidden onChange={(e) => void onFile(e.target.files?.[0])} />

      {page === 'notifications' && (
        <NotificationsPage settings={settings.notifications} setNotify={setNotify} />
      )}

      {page === 'summary' && <SummaryRangePage />}

      {page === 'updates' && update.status.kind !== 'unsupported' && (
        <Group footer={t.update.footer}>
          <Row
            icon={update.status.kind === 'upToDate' ? 'check' : 'refresh'}
            name={
              update.status.kind === 'upToDate' ? t.update.latest
              : update.status.kind === 'available' || update.status.kind === 'needsPermission' ? fill(t.update.available, { version: update.status.update.version })
              : update.status.kind === 'installing' ? fill(t.update.installing, { percent: update.status.total ? Math.round((update.status.received / update.status.total) * 100) : 0 })
              : update.status.kind === 'checking' || update.status.kind === 'idle' ? t.update.checking
              : update.status.kind === 'error' ? fill(t.update.error, { message: update.status.message })
              : t.update.checking
            }
            hint={
              update.status.kind === 'upToDate' ? `v${update.status.version.split(' ')[0]}`
              : update.status.kind === 'needsPermission' ? t.update.needsPermission
              : undefined
            }
          >
            {(update.status.kind === 'available' || update.status.kind === 'needsPermission') && (
              <button type="button" className="pill pill--accent" onClick={() => void update.install()}>{t.update.install}</button>
            )}
            {update.status.kind !== 'installing' && (
              <button
                type="button"
                className="pill"
                disabled={update.status.kind === 'checking' || update.status.kind === 'idle'}
                onClick={() => void update.check()}
              >
                {t.update.check}
              </button>
            )}
          </Row>
        </Group>
      )}

      {page === 'about' && (
      <>
      <Group footer={t.settings.privacyNote}>
        <Row icon="info" name="Slate" hint={<>{t.settings.aboutText}<br />{t.settings.fonts}</>} value={version} />
      </Group>
      <Group>
        <Row icon="info" name={t.settings.legalTerms} chevron onClick={() => openLegal('terms')} />
        <Row icon="lock" name={t.settings.legalPrivacy} chevron onClick={() => openLegal('privacy')} />
        <Row icon="globe" name={t.settings.legalWebsite} chevron onClick={() => window.open(WEBSITE_URL, '_blank', 'noopener')} />
      </Group>
      </>
      )}

      {page === 'backup' && (
        <Group>
          <Row icon="trash" name={t.settings.erase} danger onClick={() => setConfirmErase(true)} />
        </Group>
      )}

      <Dialog
        open={pendingImport !== null}
        onClose={() => setPendingImport(null)}
        title={t.settings.importTitle}
        message={pendingImport && fill(t.settings.importConfirm, { blocks: pendingImport.blocks.length, shifts: pendingImport.shifts.length, assignments: pendingImport.assignments.length })}
        actions={[{
          label: t.settings.importAction,
          kind: 'danger',
          onClick: async () => {
            const res = await repo.importBackup(importText);
            setPendingImport(null);
            if (res.ok) {
              haptics.success();
              toast(t.settings.importDone);
            } else toast(importMessage(res.error), 'warn');
          },
        }]}
      />
      <Dialog
        open={confirmErase}
        onClose={() => setConfirmErase(false)}
        title={t.settings.erase}
        message={t.settings.eraseConfirm}
        actions={[{ label: t.common.delete, kind: 'danger', onClick: async () => { await repo.eraseAll(); setConfirmErase(false); haptics.warning(); toast(t.settings.eraseDone); } }]}
      />
      <Dialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title={t.calendarSync.removeAll}
        message={t.calendarSync.removeConfirm}
        actions={[{ label: t.common.delete, kind: 'danger', onClick: async () => { setConfirmRemove(false); await repo.updateSettings({ calendar: { ...settings.calendar, push: false } }); await cal.removePushed(); toast(t.calendarSync.removed); } }]}
      />
    </div>
  );
}

/** The project website, and the Terms and Privacy pages, opened outside the app. */
const WEBSITE_URL = 'https://slate.egenesio.com';
const LEGAL_URL = 'https://apps.egenesio.com/slate';
function openLegal(page: 'terms' | 'privacy') {
  window.open(`${LEGAL_URL}/${page}`, '_blank', 'noopener');
}

/** Settings › Notifications: the master switch, the default lead time, and what sends notices. */
function NotificationsPage({ settings, setNotify }: { settings: NotificationSettings; setNotify: (patch: Partial<NotificationSettings>) => void }) {
  const { t } = useI18n();
  const [perm, setPerm] = useState<PermissionState>('unsupported');
  const refresh = () => void permission().then(setPerm);
  useEffect(refresh, [settings.enabled]);
  const permText = perm === 'granted' ? t.notify.granted : perm === 'denied' ? t.notify.denied : t.notify.ask;
  return (
    <>
      <Group footer={t.notify.masterHint}>
        <Row icon="bell" name={t.notify.master}>
          <Switch
            label={t.notify.master}
            checked={settings.enabled}
            onChange={async (enabled) => {
              setNotify({ enabled });
              if (enabled && perm === 'prompt') await requestPermission();
              refresh();
            }}
          />
        </Row>
        {settings.enabled && perm !== 'unsupported' && (
          <Row icon="info" name={permText}>
            {perm === 'prompt' && (
              <button type="button" className="pill pill--accent" onClick={async () => { await requestPermission(); refresh(); }}>{t.notify.allow}</button>
            )}
          </Row>
        )}
      </Group>

      {settings.enabled && (
        <>
          <Group footer={t.notify.leadHint}>
            <ChoiceRow icon="clock" name={t.notify.lead} ariaLabel={t.notify.lead} value={String(settings.leadMinutes)}
              onChange={(v) => setNotify({ leadMinutes: Number(v) })}
              options={LEAD_OPTIONS.map((m) => ({ value: String(m), label: leadLabel(m, t) }))} />
          </Group>
          <Group>
            <Row icon="calendar" name={t.notify.events}>
              <Switch label={t.notify.events} checked={settings.events} onChange={(events) => setNotify({ events })} />
            </Row>
            <Row icon="rota" name={t.notify.shifts}>
              <Switch label={t.notify.shifts} checked={settings.shifts} onChange={(shifts) => setNotify({ shifts })} />
            </Row>
          </Group>
          <Group>
            <Row icon="refresh" name={t.notify.newVersion}>
              <Switch label={t.notify.newVersion} checked={settings.newVersion} onChange={(newVersion) => setNotify({ newVersion })} />
            </Row>
            <Row icon="coffee" name={t.notify.donate} hint={t.notify.donateHint}>
              <Switch label={t.notify.donate} checked={settings.donate} onChange={(donate) => setNotify({ donate })} />
            </Row>
          </Group>
        </>
      )}
    </>
  );
}
