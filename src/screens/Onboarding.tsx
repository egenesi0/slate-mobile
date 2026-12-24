// First launch: welcome, notifications and
// calendars, each with Skip. System prompts come only after the Allow button.

import { useState } from 'react';
import { repo, useSettings } from '../app/store';
import { useI18n } from '../i18n/I18n';
import { useDeviceCalendar } from '../calendar/CalendarProvider';
import { haptics, isNative } from '../native/platform';
import { fill } from '../i18n/format';
import { CATEGORY_COLORS, SHIFT_PALETTE } from '../lib/types';
import { Icon } from '../ui/icons';
import { ShiftTile } from '../ui/page';
import { requestPermission } from '../notify/notifications';

type OnboardingProps = { onDone: (openCalendars: boolean) => void };

export function Onboarding({ onDone }: OnboardingProps) {
  const { t } = useI18n();
  const settings = useSettings();
  const cal = useDeviceCalendar();
  const o = t.onboarding;
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);

  const finish = async (connected: boolean) => {
    await repo.updateSettings({ onboarded: true, calendar: { ...settings.calendar, showDeviceEvents: connected } });
    onDone(connected);
  };

  const allowNotifications = async () => {
    setBusy(true);
    try {
      if (isNative) await requestPermission();
    } catch {
      /* the system prompt failed; the step still moves on */
    }
    setBusy(false);
    haptics.success();
    setStep(2);
  };

  const allowCalendar = async () => {
    if (!isNative) return finish(false);
    setBusy(true);
    const access = await cal.request();
    setBusy(false);
    haptics.success();
    await finish(access === 'full');
  };

  const pages = [
    { title: 'slate', text: o.welcome, action: o.continue, run: () => setStep(1), skip: null },
    { title: o.notifyTitle, text: o.notify, action: o.allowNotifications, run: () => void allowNotifications(), skip: () => setStep(2) },
    { title: o.calendarTitle, text: o.calendar, action: o.allowCalendar, run: () => void allowCalendar(), skip: () => void finish(false) },
  ];
  const page = pages[step];

  return (
    <div className="ob">
      <div className="ob__art" key={`art-${step}`} aria-hidden="true">
        {step === 0 && <ArtRota />}
        {step === 1 && <ArtReminder />}
        {step === 2 && <ArtPlans />}
      </div>
      {step > 0 && (
        <button type="button" className="ob__skip" onClick={() => void finish(false)}>
          {o.skip}
        </button>
      )}
      <div className="ob__text" key={`text-${step}`} aria-live="polite">
        <h1 className={step === 0 ? 'big' : ''}>
          {page.title}
          <span>.</span>
        </h1>
        <p>{page.text}</p>
      </div>
      <div className="ob__acts">
        <div className="ob__dots" role="img" aria-label={`${step + 1} / ${pages.length}`}>
          {pages.map((_, i) => (
            <i key={i} className={i === step ? 'on' : ''} />
          ))}
        </div>
        <button type="button" className="btn" disabled={busy} onClick={page.run}>
          {page.action}
        </button>
        <button type="button" className={`btn btn--plain${page.skip ? '' : ' hide'}`} disabled={!page.skip} onClick={page.skip ?? undefined}>
          {t.onboarding.notNow}
        </button>
      </div>
    </div>
  );
}

const [AMBER, GREEN, VIOLET] = SHIFT_PALETTE;

/** Three shifts stepping down the board, like the app icon. */
function ArtRota() {
  const { t } = useI18n();
  return (
    <div className="ob-rota">
      <p>
        <b style={{ background: AMBER }}>
          <Icon name="sunrise" />
          {t.shiftDisplay.early}
        </b>
      </p>
      <p>
        <b style={{ background: GREEN }}>
          <Icon name="sunset" />
          {t.shiftDisplay.afternoon}
        </b>
      </p>
      <p>
        <b style={{ background: VIOLET }}>
          <Icon name="moon" />
          {t.shiftDisplay.night}
        </b>
        <i />
      </p>
    </div>
  );
}

function ArtReminder() {
  const { t } = useI18n();
  return (
    <div className="ob-note">
      <div>
        <ShiftTile icon="early" color={AMBER} size={42} />
        <p>
          <b>{fill(t.onboarding.art.soon, { title: t.shiftDisplay.early })}</b>
          <span>{fill(t.calendar.range, { start: '06:00', end: '14:00' })}</span>
        </p>
      </div>
      <i />
    </div>
  );
}

/** One of each: a shift, a block and a phone event, as they look in the day view. */
function ArtPlans() {
  const { t } = useI18n();
  const a = t.onboarding.art;
  return (
    <div className="ob-plans">
      <div className="s" style={{ ['--c' as string]: AMBER }}>
        <i>
          <Icon name="sunrise" />
        </i>
        <p>
          <b className="syne">{t.shiftDisplay.early}</b>
          <span>{a.yourShift}</span>
        </p>
      </div>
      <p className="b" style={{ ['--c' as string]: CATEGORY_COLORS.lezione }}>
        <b>{a.block}</b>
        <span>{a.yourBlock}</span>
      </p>
      <p className="e">
        <b>{a.event}</b>
        <span>{a.phoneEvent}</span>
      </p>
    </div>
  );
}
