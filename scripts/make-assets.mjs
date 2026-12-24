// Builds the Slate app icon for every accent in the app, plus the splash
// images, the favicon and the store icon.
//
// The icon is "Rota": three bars stepping down to the left and a dot, a week of
// shifts. It is drawn in dark ink on the accent colour. On iOS it also has a
// dark version (the glyph in the accent on black) and a tinted one; on Android
// 13 and later the themed icon uses the glyph alone.
//
// ACCENTS must match ACCENT_OPTIONS in src/app/theme.ts (the app picks an icon
// from its accent). Run: npm run assets.
//
// Writes:
//   assets/icon-only.png, splash.png, splash-dark.png (masters)
//   public/favicon.svg, store/icon-512.png
//   android/.../mipmap-*/ic_launcher[_<key>|_round].png (Android 7)
//   android/.../mipmap-anydpi-v26/ic_launcher[_<key>|_round].xml (Android 8+)
//   android/.../drawable*/splash.png, drawable[-night]/splash_mark.xml
//   ios/.../Assets.xcassets/AppIcon[-<Colour>].appiconset and Splash.imageset
import sharp from 'sharp';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const RES = join(root, 'android/app/src/main/res');
const XCASSETS = join(root, 'ios/App/App/Assets.xcassets');
const SIZE = 1024;

// Accent key -> hex. Keys are the icon names used everywhere else.
const ACCENTS = [
  ['periwinkle', '#8FA8FF'], // the default: the primary icon on both platforms
  ['teal', '#6BB6A3'],
  ['lime', '#D4EE5E'],
  ['violet', '#BB86FC'],
  ['apricot', '#E49C69'],
  ['amber', '#E0B84C'],
  ['sage', '#8BC48A'],
  ['pink', '#E58FB4'],
  ['coral', '#F0785A'],
  ['chalk', '#F0EEE8'],
];
const [DEFAULT_KEY, DEFAULT_ACCENT] = ACCENTS[0];
const DEFAULT_LIGHT = '#3F55B8'; // the default accent's light-theme shade
const INK = '#0F1222';
const SPLASH = { light: { bg: '#FFFFFF', mark: DEFAULT_LIGHT }, dark: { bg: '#000000', mark: DEFAULT_ACCENT } };

// ── the glyph, on a 1024 canvas ───────────────────────────
const BARS = [[424, 236, 376, 160], [324, 432, 376, 160], [224, 628, 376, 160]];
const DOT = [720, 708, 80];
const glyph = (fill) =>
  `<g fill="${fill}">${BARS.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}"/>`).join('')}` +
  `<circle cx="${DOT[0]}" cy="${DOT[1]}" r="${DOT[2]}"/></g>`;
// The same shapes as one Android vector path.
const GLYPH_PATH = [
  ...BARS.map(([x, y, w, h]) => `M${x + h / 2},${y}h${w - h}a${h / 2},${h / 2} 0 0 1 0,${h}h${h - w}a${h / 2},${h / 2} 0 0 1 0,${-h}z`),
  `M${DOT[0]},${DOT[1] - DOT[2]}a${DOT[2]},${DOT[2]} 0 0 1 0,${2 * DOT[2]}a${DOT[2]},${DOT[2]} 0 0 1 0,${-2 * DOT[2]}z`,
].join('');

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const png = (svg, w, h = w) => sharp(Buffer.from(svg)).resize(w, h).png();
/** A square icon; `rx` rounds the corners (0 = full bleed). */
const icon = (bg, fill, rx = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}"><rect width="${SIZE}" height="${SIZE}" rx="${rx}" fill="${bg}"/>${glyph(fill)}</svg>`;
/** The mark centred on a splash of any size, at `share` of its shorter side. */
function splash({ bg, mark }, w, h, share = 0.3) {
  const s = (Math.min(w, h) * share) / 576; // the glyph is 576 wide
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${bg}"/><g transform="translate(${w / 2} ${h / 2}) scale(${s}) translate(-512 -512)">${glyph(mark)}</g></svg>`;
}

// ── 1. masters, favicon, store icon ───────────────────────
await mkdir(join(root, 'assets'), { recursive: true });
await png(icon(DEFAULT_ACCENT, INK), SIZE).toFile(join(root, 'assets/icon-only.png'));
await png(splash(SPLASH.light, 2732, 2732, 0.14), 2732).toFile(join(root, 'assets/splash.png'));
await png(splash(SPLASH.dark, 2732, 2732, 0.14), 2732).toFile(join(root, 'assets/splash-dark.png'));
await writeFile(join(root, 'public/favicon.svg'), icon(DEFAULT_ACCENT, INK, 229) + '\n');
await png(icon(DEFAULT_ACCENT, INK), 512).toFile(join(root, 'store/icon-512.png'));

// ── 2. Android launcher icons ─────────────────────────────
const LEGACY = { ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const adaptive = (color) => `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by scripts/make-assets.mjs. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/${color}" />
    <foreground android:drawable="@drawable/launcher_glyph" />
    <monochrome android:drawable="@drawable/launcher_glyph" />
</adaptive-icon>
`;
/** The glyph as a vector; `k` is the share of the 108dp box that shows the 1024 artwork. */
const vector = (fill, k, note) => {
  const t = Number((512 * (1 - k)).toFixed(1));
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- ${note} Written by scripts/make-assets.mjs. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="1024" android:viewportHeight="1024">
    <group android:scaleX="${k}" android:scaleY="${k}" android:translateX="${t}" android:translateY="${t}">
        <path android:fillColor="${fill}" android:pathData="${GLYPH_PATH}" />
    </group>
</vector>
`;
};

await mkdir(join(RES, 'mipmap-anydpi-v26'), { recursive: true });
for (const [key, accent] of ACCENTS) {
  const names = [`ic_launcher_${key}`, ...(key === DEFAULT_KEY ? ['ic_launcher', 'ic_launcher_round'] : [])];
  for (const name of names) {
    for (const [dpi, px] of Object.entries(LEGACY)) {
      await png(icon(accent, INK, name.endsWith('_round') ? SIZE / 2 : 200), px).toFile(join(RES, `mipmap-${dpi}`, `${name}.png`));
    }
    await writeFile(join(RES, 'mipmap-anydpi-v26', `${name}.xml`), adaptive(`launcher_${key}`));
  }
}
await writeFile(join(RES, 'values/launcher_colors.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<!-- Launcher icon backgrounds, one per accent. Written by scripts/make-assets.mjs. -->
<resources>
${ACCENTS.map(([key, accent]) => `    <color name="launcher_${key}">${accent}</color>`).join('\n')}
</resources>
`);
// The launcher shows the middle 72dp of the 108dp box, so the artwork is scaled by 72/108.
await writeFile(join(RES, 'drawable/launcher_glyph.xml'), vector(INK, 0.6667, 'The launcher icon glyph.'));

// ── 3. Android splash ─────────────────────────────────────
// Android 12+ masks the icon to the middle 72dp circle.
await writeFile(join(RES, 'drawable/splash_mark.xml'), vector(SPLASH.light.mark, 0.6, 'Splash icon, light theme.'));
await mkdir(join(RES, 'drawable-night'), { recursive: true });
await writeFile(join(RES, 'drawable-night/splash_mark.xml'), vector(SPLASH.dark.mark, 0.6, 'Splash icon, dark theme.'));
const splashColors = (bg) => `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="splash_background">${bg}</color>
</resources>
`;
await writeFile(join(RES, 'values/splash_colors.xml'), splashColors(SPLASH.light.bg));
await writeFile(join(RES, 'values-night/splash_colors.xml'), splashColors(SPLASH.dark.bg));
// Older Androids stretch a bitmap: rewrite each one at its own size.
let splashes = 0;
for (const dir of await readdir(RES)) {
  if (!dir.startsWith('drawable') || !(await readdir(join(RES, dir))).includes('splash.png')) continue;
  const file = join(RES, dir, 'splash.png');
  const { width, height } = await sharp(file).metadata();
  const svg = splash(dir.includes('night') ? SPLASH.dark : SPLASH.light, width, height);
  await writeFile(file, await png(svg, width, height).toBuffer());
  splashes++;
}

// ── 4. iOS icons and splash ───────────────────────────────
// Opaque 1024 masters; the system applies the corner mask.
const appearance = (value) => ({ appearances: [{ appearance: 'luminosity', value }] });
const image = (filename, extra = {}) => ({ ...extra, filename, idiom: 'universal', platform: 'ios', size: '1024x1024' });
for (const [key, accent] of ACCENTS) {
  const set = key === DEFAULT_KEY ? 'AppIcon' : `AppIcon-${cap(key)}`;
  const dir = join(XCASSETS, `${set}.appiconset`);
  await mkdir(dir, { recursive: true });
  const write = (name, bg, fill) => png(icon(bg, fill), SIZE).flatten({ background: bg }).toFile(join(dir, name));
  await write(`${set}.png`, accent, INK);
  await write(`${set}-dark.png`, '#000000', accent);
  await write(`${set}-tinted.png`, '#2B2B2B', '#DCDCDC');
  await writeFile(join(dir, 'Contents.json'), JSON.stringify({
    images: [image(`${set}.png`), image(`${set}-dark.png`, appearance('dark')), image(`${set}-tinted.png`, appearance('tinted'))],
    info: { author: 'xcode', version: 1 },
  }, null, 2) + '\n');
}
const splashSet = join(XCASSETS, 'Splash.imageset');
for (const file of (await readdir(splashSet)).filter((f) => f.endsWith('.png'))) {
  const { width, height } = await sharp(join(splashSet, file)).metadata();
  const svg = splash(file.includes('dark') ? SPLASH.dark : SPLASH.light, width, height, 0.14);
  await writeFile(join(splashSet, file), await png(svg, width, height).toBuffer());
}

console.log(`icons: ${ACCENTS.length}; Android splash images: ${splashes}`);
