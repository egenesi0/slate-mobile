/**
 * Checks what the app writes for the home-screen widgets (src/widgets/snapshot.ts)
 * and that the sample the native previews use is up to date.
 *
 *   npx tsx scripts/test-widgets.ts            check
 *   npx tsx scripts/test-widgets.ts --write    rewrite scripts/fixtures/widget-snapshot*.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dictionaries } from '../src/i18n/dictionaries';
import { LOCALES } from '../src/i18n/config';
import { emptyData } from '../src/data/schema';
import { snapshotRange, widgetSnapshot } from '../src/widgets/snapshot';
import { SAMPLE_EVENTS, SAMPLE_NOW, sampleData } from './widget-sample';

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : `: ${JSON.stringify(actual)} (expected ${JSON.stringify(expected)})`}`);
}

const accent = { dark: '#8FA8FF', light: '#3F55B8' };
const snap = widgetSnapshot(sampleData(), SAMPLE_EVENTS, SAMPLE_NOW, 'en', dictionaries.en, accent);

check('covers the week the month starts in', [snap.from, snap.to], ['2026-11-30', '2027-06-30']);
check('covers the whole month when it starts first', snapshotRange(new Date(2026, 11, 24)).from.getDate(), 1);
check('today: running shift, event, two blocks', snap.days['2026-12-02'].map((i) => [i.k, i.n, i.a, i.b]), [['s', 'Morning', 360, 840], ['e', 'Dentist', 900, 930], ['b', 'Statistics', 960, 1050], ['b', 'Gym', 1110, 1170]]);
check('all-day event is last and has no times', snap.days['2026-12-03'].at(-1), { k: 'e', n: 'Anna’s birthday', c: '#7AB4E6' });
check('a night is split at midnight', snap.days['2026-12-04'].map((i) => [i.a, i.b, i.t, i.p, i.cont]), [[0, 360, 480, undefined, true], [1320, 1440, 480, 450, undefined]]);
check('empty days are left out', '2026-12-08' in snap.days, false);
check('no undefined text', Object.values(snap.text).every((s) => typeof s === 'string' && s.length > 0), true);

const none = widgetSnapshot(emptyData(), [], SAMPLE_NOW, 'it', dictionaries.it, accent);
check('nothing planned', [none.days, none.locale], [{}, 'it-IT']);

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
for (const l of LOCALES) {
  const t = widgetSnapshot(emptyData(), [], SAMPLE_NOW, l, dictionaries[l], accent).text;
  check(`${l}: same placeholders as English`, Object.fromEntries(Object.entries(t).map(([k, v]) => [k, placeholders(v)])), Object.fromEntries(Object.entries(snap.text).map(([k, v]) => [k, placeholders(v)])));
}

for (const l of ['en', 'it', 'ja'] as const) {
  const file = new URL(`./fixtures/widget-snapshot-${l}.json`, import.meta.url);
  const text = JSON.stringify(widgetSnapshot(sampleData(), SAMPLE_EVENTS, SAMPLE_NOW, l, dictionaries[l], accent), null, 1) + '\n';
  if (process.argv.includes('--write')) writeFileSync(file, text);
  check(`the ${l} preview sample is up to date (else run with --write)`, readFileSync(file, 'utf8') === text, true);
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
