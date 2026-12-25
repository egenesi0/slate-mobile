import { useEffect, useLayoutEffect, useState } from 'react';
import { useSettings, repo } from './store';
import { applyAppearance, iconKeyFor, onSystemThemeChange } from './theme';
import { useI18n } from '../i18n/I18n';
import { hideSplash, setHapticsEnabled, setRootBackHandler, haptics, syncStatusBar } from '../native/platform';
import { CalendarScreen } from '../screens/CalendarScreen';
import { SummaryScreen } from '../screens/SummaryScreen';
import { ShiftsScreen } from '../screens/ShiftsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { Onboarding } from '../screens/Onboarding';
import { startNotifications } from '../notify/notifications';
import { startWidgets } from '../native/widgets';
import { nativeGlass, setGlassTabs } from '../native/glass';
import { syncAppIconOnStart } from '../native/appIcon';
import { Icon, type IconName } from '../ui/icons';
import { useToast } from '../ui/controls';

type Tab = 'calendar' | 'shifts' | 'summary' | 'settings';
/** `symbol` is the system's, for the iPhone's own tab bar. */
const TABS: { id: Tab; icon: IconName; symbol: string }[] = [
  { id: 'calendar', icon: 'calendar', symbol: 'calendar' },
  { id: 'shifts', icon: 'rota', symbol: 'clock.fill' },
  { id: 'summary', icon: 'chart', symbol: 'chart.bar.fill' },
  { id: 'settings', icon: 'settings', symbol: 'gearshape.fill' },
];

export function App() {
  const settings = useSettings();
  const { t } = useI18n();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('calendar');

  useEffect(() => {
    applyAppearance(settings);
    return onSystemThemeChange(() => applyAppearance(repo.getSnapshot().settings));
  }, [settings.theme, settings.accent]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setHapticsEnabled(settings.haptics), [settings.haptics]);

  // The launcher icon follows the saved choice (Android; see syncAppIconOnStart).
  useEffect(() => {
    const s = repo.getSnapshot().settings;
    syncAppIconOnStart(iconKeyFor(s.accent));
  }, []);

  // Reminders, the new-version notice and taps on them; reschedules after every change.
  useEffect(() => startNotifications(() => setTab('settings')), []);

  // The home-screen widgets show what the app writes for them.
  useEffect(() => startWidgets(), []);

  // Other screens ask for a tab with a 'slate:navigate' event (see goToTab in SummaryPanel).
  useEffect(() => {
    const onNavigate = (e: Event) => {
      const tab = (e as CustomEvent<{ tab: Tab }>).detail?.tab;
      if (tab) setTab(tab);
    };
    window.addEventListener('slate:navigate', onNavigate);
    return () => window.removeEventListener('slate:navigate', onNavigate);
  }, []);

  useEffect(() => {
    hideSplash(() => syncStatusBar(document.documentElement.dataset.theme !== 'light'));
    if (repo.loadProblem) toast(t.settings.loadProblem, 'warn');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Android back with no sheet open: other tabs go back to the calendar.
  useEffect(() => {
    setRootBackHandler(() => {
      if (tab !== 'calendar') {
        setTab('calendar');
        return true;
      }
      return false;
    });
  }, [tab]);

  const choose = (next: Tab) => {
    if (tab !== next) {
      haptics.tick();
      setTab(next);
    } else {
      // Again on the same tab: back to the top, as in the system's apps.
      document.querySelector('.app__main .page, .app__main .cal__page')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  useLayoutEffect(() => {
    if (!nativeGlass) return;
    setGlassTabs(settings.onboarded ? TABS.map(({ id, symbol }) => ({ id, symbol, label: t.nav[id] })) : [], tab, (id) => choose(id as Tab));
  });

  if (!settings.onboarded) return <Onboarding onDone={(connected) => setTab(connected ? 'calendar' : 'calendar')} />;

  return (
    <div className="app" data-tab={tab}>
      <main className="app__main">
        {tab === 'calendar' && <CalendarScreen />}
        {tab === 'shifts' && <ShiftsScreen />}
        {tab === 'summary' && <SummaryScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </main>
      <nav className="tabbar" aria-label={t.nav.menu} hidden={nativeGlass}>
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            className={`tabbar__item${tab === x.id ? ' active' : ''}`}
            aria-current={tab === x.id ? 'page' : undefined}
            onClick={() => choose(x.id)}
          >
            <span className="tabbar__icon">
              <Icon name={x.icon} />
            </span>
            <span>{t.nav[x.id]}</span>
          </button>
        ))}
      </nav>
      <div className="tabfade" aria-hidden="true" />
    </div>
  );
}
