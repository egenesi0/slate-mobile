# Slate app: design notes

The look of the app since the December 2026 redesign. The source of truth is the
code: colours and fills in `src/styles/tokens.css`, shared pieces in
`src/styles/base.css` and `src/ui/`. The renders in `docs/mockups/` and the plan in
`docs/redesign-plan.md` show the design before it and are kept for history.

## 1. Idea

A rota on a board. Coloured pills step along the week, and one dot marks now. The
app icon is the same picture: three pills and a dot.

Three fills carry meaning on every screen, so they also work without colour:

| Kind | Fill | Mark |
|---|---|---|
| Shift | Solid colour, dark ink `#0f1222` | Tile with the shift's icon |
| Block | Soft tint of its colour | Small rounded square |
| Phone event | Outline only | Outlined tile |

## 2. Colour

- Black background in the dark theme, white in the light one. There is no
  separate OLED theme.
- One accent, periwinkle by default (`#8fa8ff` dark, a darker shade in light),
  or one the user picks. It marks today, now, the chosen tab and the main button.
  The soft shades are mixed from it in CSS. A custom accent is darkened for the
  light theme until it reaches 4.5:1 (`src/app/theme.ts`).
- The app icon follows the accent (`iconKeyFor`).
- Gold is only for money.

## 3. Type

Syne 700/800 for titles, names and numbers; the system font for everything else.
Main titles are 34px, end with an accent full stop, stay on one line and shrink
when they do not fit. Body 16px, secondary 14–15px, nothing under 11px.

## 4. Screens

- **Day**: week strip, the current or next shift with its progress, timeline.
- **Week**: one row a day across 24 hours, like a rota on a wall.
- **Month**: compact fills each day with its shift and lists the chosen day;
  detailed writes what is on each day.
- **Agenda**: the next 14 days.
- **Add**: the user's shifts as tiles. One tap puts a shift on the day.
- iPhone has a floating tab bar and round buttons in the title; Android has a
  navigation bar and a floating add button. The rest is shared.

## 5. Motion and touch

- Springs (`src/ui/motion.ts`): response .35, no bounce; a little bounce (.86)
  only after a flick. They start from what is on screen and keep the finger's
  speed, so a page or a sheet can be caught and turned round at any moment.
- Pages follow the finger; sheets drag down to close and leave the way they came.
- Presses answer on touch down. Touch targets are at least 44px.
- With reduced motion nothing slides.

---

## 6. Device calendar sync

Replaces Google Calendar. Suggested plugin: a Capacitor calendar plugin backed by
EventKit (iOS) and CalendarContract (Android).

**Flow**

1. First launch shows the pre-permission explainer (`07-permission`): mark,
   tag `Passo 1 di 2`, display title "La tua settimana, a blocchi.", a
   small preview of the three card styles, three rows (not numbered) explaining
   what happens, then `Collega il calendario` (primary) and `Non ora` (text).
2. Only after the tap does the app call the system prompt (`07b`). On iOS ask
   for full access (`requestFullAccessToEvents`); if the user only wants to
   write, iOS 17 write-only access is enough for the copy feature. Purpose
   string: "Slate mostra i tuoi eventi accanto ai blocchi e, se lo scegli,
   copia i blocchi in un calendario «Slate». Nulla lascia il telefono."
3. Step 2 of 2 (not rendered) is the calendar picker (`06c`), reused from
   Settings.
4. `Non ora` lands on the empty week (`08`). Settings keeps the way back in.

**Settings section "Calendari del dispositivo"**

- `Accesso al calendario`: status (`Completo` with a `--ok` square, or
  `Non consentito` with a button that opens system settings).
- `Calendari mostrati` → picker: calendars grouped by account (iCloud, Google,
  On this phone), each with a hatched colour square and a checkmark (iOS) or
  checkbox (Android). Read-only calendars say `Sola lettura`.
- `Copia i blocchi` switch: Slate writes its blocks into a dedicated calendar.
- `Destinazione`: defaults to a calendar named "Slate" that the app creates.
  That calendar is never shown as device events (it would duplicate the
  blocks); the picker says so.
- Footnote: shifts are not copied, nothing leaves the phone.

Device events are read-only inside Slate; tapping one opens a small sheet with
details and "Apri in Calendario".

---

## 7. Backup

No cloud, so Settings gets a `Backup` group:

- `Esporta backup`: writes a `.json` (blocks, shifts, assignments, settings) and
  opens the share sheet. Meta line says what is in it. Leading icon in accent.
- `Importa backup`: file picker, then a confirmation sheet ("Sostituisce i dati
  di questo telefono").
- `Ultimo backup`: date and time of the last export.
- Footnote: "Slate non ha un cloud: i dati vivono solo su questo telefono."
- `Elimina tutti i dati` at the bottom of Settings, in `--warn`, with a
  confirmation.

## 8. Copy

- Slate's own items are **blocks** (`blocco / blocchi`); "event" is only for
  phone calendar events.
- No `A · B` joins; use commas or parentheses.
