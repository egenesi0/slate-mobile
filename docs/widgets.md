# Widgets

Five widgets on iPhone (iOS 17 and later) and Android: **Next shift**, **Today**, **Week**, **Month** and **Hours**.
iPhone also has Next shift and Hours on the Lock Screen.

## How the data gets there

A widget cannot run the web app. After every change, on resume and on pause, `src/native/widgets.ts` writes one JSON
snapshot (`src/widgets/snapshot.ts`) through the local `Widgets` plugin:

- iPhone: `UserDefaults(suiteName: "group.com.egenesio.slate")`, key `snapshot`, then `WidgetCenter.reloadAllTimelines()`.
- Android: `SharedPreferences` file `slate_widgets`, key `snapshot`, then every widget is redrawn.

The snapshot stays on the phone. It covers the current month (from its first week's Monday if that is earlier) and six more. Text is already
translated into the app's language; the widgets add only what depends on the time.

```jsonc
{
  "v": 1,
  "locale": "en-GB",                 // for dates and decimals
  "theme": "system",                 // "dark" | "light" | "system" (follow the phone)
  "accent": { "dark": "#8FA8FF", "light": "#3F55B8" },
  "from": "2026-11-30", "to": "2027-06-30",
  "weekdayLetters": ["M", …], "weekdays": ["Mon", …],   // Monday first
  "text": { "until": "Until {time}", … },
  "days": {                          // days with nothing are missing; items sorted by start, all-day events last
    "2026-12-02": [
      { "k": "s", "n": "Morning", "c": "#F5B942", "a": 360, "b": 840,   // minutes from midnight on this day
        "id": "m", "ic": "early",    // day | early | afternoon | night | flexible
        "t": 480,                    // whole length of the shift, both sides of midnight
        "p": 450 },                  // paid minutes, only on the day it starts
      { "k": "b", … }, { "k": "e", … }   // block, phone event
    ],
    "2026-12-04": [ { "k": "s", "cont": true, "a": 0, "b": 360, … } ]   // began the day before
  }
}
```

## What each widget works out

`now` = the phone's wall clock. Times are 24-hour, "22:00". A length is "3h 36", "3h" or "36 min". Hours are decimal with at most one
digit, in the locale's notation ("37.5", "37,5"). Months and weekdays are capitalised.

**No snapshot, or today after `to`**: every widget shows only `text.open` (before the first launch there is no text: "Open Slate").

**Next shift**
1. *Running*: a shift today with a ≤ now < b. "Now", name, `until` (end = b, or for a shift that goes on past midnight (a + t) mod 1440).
   Ring = minutes done / t; for a `cont` part done = t − (b − now). Soft accent ground.
2. Otherwise the first shift that starts after now (never a `cont` part).
   - *Days off*: today has no shift at all that starts today or that ran this morning, and the next one is 2 or more days away:
     up to four day chips from today (today ringed), "Day off", "{n} days" (days from today until that shift), "Morning, Wed 9".
   - *Upcoming*: solid tile; "Today", "Tomorrow" or the day ("Wed 9"); name; `range`.
3. *None*: `noShifts`, `placeOne`.

**Today**: weekday, day number with an accent full stop, `off` day note when no shift touches today, the items (when they do not fit, the
last row becomes `more`), the day as a line of 24 hours with a dot at now. A `cont` part shows `until`, an all-day event `allDay`. An empty day
shows `nothing`.

**Week**: this Monday to Sunday, a row each across 24 hours; today in the accent with the dot; a day with no items shows `off`, a day with only all-day events the name of the first.

**Month**: the current month. A day has the colour and icon of the first shift that starts on it. Head: `sum` (or `sumOne`) = shifts that
start in the month and their paid hours.

**Hours**: paid hours of shifts that start this week. Bar = one segment per shift definition, largest first (at most 6). Rows: the two largest; with more than
two, the largest and `others`. Zero hours: "0" and an empty track. Lock Screen circle: hours of the shifts already over (`done`) out of the week's.

A shift that crosses midnight is cut flat at that edge in the day lines. Three fills carry meaning everywhere: a shift is a solid colour with
ink #0f1222 (white on a dark colour: luminance ≤ 0.6, see `textOn`), a block a soft tint with a 1 px edge, a phone event an outline.

## Limits

- The words come translated from the app: after a change of phone language, placed widgets follow when Slate is next opened.
- AltStore gives the App Group a name of its own and lists it in `Info.plist` under `ALTAppGroups`; both Swift readers look there first.
- Before Android 12 a widget that follows the phone's theme holds both pictures, and `layout/` or `layout-night/` picks one.
