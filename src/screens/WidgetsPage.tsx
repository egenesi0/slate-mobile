// Settings › Widgets: the five widgets and how to add one. On Android the
// launcher can add it from here; an iPhone has no such request.

import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18n';
import { fill } from '../i18n/format';
import { haptics, platform } from '../native/platform';
import { canPinWidgets, pinWidget, WIDGET_KINDS, type WidgetKind } from '../native/widgets';
import { Group, Row, useToast } from '../ui/controls';
import { RoundButton } from '../ui/page';
import type { IconName } from '../ui/icons';

const ICONS: Record<WidgetKind, IconName> = { next: 'rota', today: 'sun', week: 'layout', month: 'calendar', hours: 'clock' };

export function WidgetsPage() {
  const { t } = useI18n();
  const toast = useToast();
  const [canPin, setCanPin] = useState(false);
  useEffect(() => {
    void canPinWidgets().then(setCanPin);
  }, []);

  const add = (kind: WidgetKind) => {
    haptics.tick();
    pinWidget(kind).catch(() => toast(t.widgets.failed, 'warn'));
  };

  return (
    <Group footer={platform === 'android' ? t.widgets.howAndroid : t.widgets.howIos}>
      {WIDGET_KINDS.map((kind) => (
        <Row key={kind} icon={ICONS[kind]} name={t.widgets.names[kind]} hint={t.widgets.hints[kind]}>
          {canPin && <RoundButton icon="plus" label={fill(t.widgets.add, { name: t.widgets.names[kind] })} onClick={() => add(kind)} />}
        </Row>
      ))}
    </Group>
  );
}
