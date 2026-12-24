// The day view when nothing is on the day.

import { useI18n } from '../i18n/I18n';

export function EmptyDay({ onAdd }: { onAdd: () => void }) {
  const { t } = useI18n();
  return (
    <div className="empty">
      <div className="empty__art" aria-hidden="true">
        <i />
        <i />
        <i />
        <b />
      </div>
      <div>
        <h2>{t.calendar.nothingPlanned}</h2>
        <p>{t.calendar.nothingHint}</p>
      </div>
      <button type="button" className="btn btn--fit" onClick={onAdd}>
        {t.calendar.addToDay}
      </button>
    </div>
  );
}
