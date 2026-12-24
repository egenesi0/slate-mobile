// The Summary tab: hours for the chosen period (SummaryPanel), with the
// earnings when pay is set. Opens on the period that contains today.

import { useState } from 'react';
import { useI18n } from '../i18n/I18n';
import { RoundButton, Title } from '../ui/page';
import { PDF_EXPORT_AVAILABLE, SummaryPanel, openSettingsPage } from './SummaryPanel';

export function SummaryScreen() {
  const { t } = useI18n();
  const [exporting, setExporting] = useState(false);
  return (
    <div className="page">
      <Title
        right={
          <>
            <RoundButton icon="settings" label={t.settingsSummary.title} onClick={() => openSettingsPage('summary')} />
            {PDF_EXPORT_AVAILABLE && <RoundButton icon="save" label={t.summaryUi.exportPdf} onClick={() => setExporting(true)} />}
          </>
        }
      >
        {t.summary.title}
      </Title>
      <SummaryPanel anchor={new Date()} exporting={exporting} onExportDone={() => setExporting(false)} />
    </div>
  );
}
