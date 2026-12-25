// The reminder row in the block and shift editors: default (the Settings lead),
// off, or one of the lead times. undefined = default, null = off, else minutes.

import { fill } from '../i18n/format';
import { useI18n } from '../i18n/I18n';
import { LEAD_OPTIONS } from '../notify/plan';
import { leadLabel } from '../notify/notifications';
import { ChoiceRow } from '../ui/ChoiceRow';

export function ReminderField({ value, onChange, defaultLead }: {
  value: number | null | undefined;
  onChange: (value: number | null | undefined) => void;
  defaultLead: number;
}) {
  const { t } = useI18n();
  return (
    <ChoiceRow
      name={t.notify.reminder}
      ariaLabel={t.notify.reminder}
      value={value === undefined ? 'default' : value === null ? 'off' : String(value)}
      onChange={(v) => onChange(v === 'default' ? undefined : v === 'off' ? null : Number(v))}
      options={[
        { value: 'default', label: fill(t.notify.reminderDefault, { lead: leadLabel(defaultLead, t) }) },
        { value: 'off', label: t.notify.reminderOff },
        ...[...new Set([...LEAD_OPTIONS, ...(typeof value === 'number' ? [value] : [])])].sort((a, b) => a - b).map((m) => ({ value: String(m), label: leadLabel(m, t) })),
      ]}
    />
  );
}
