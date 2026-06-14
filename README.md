# Tally

A single-page stopwatch app for timing named events with splits. Built for mobile — typical use case is tracking how long each person speaks in a meeting.

**No build step. No framework. No dependencies.** Open `index.html` in a browser and it works.

## Features

- Create named timers with an optional description
- Start, split, stop, and reset
- Each split records a labeled segment (incremental time, not cumulative)
- Full run history per timer — runs are re-runnable
- **Continue** a stopped run to append more splits
- Copy any run as formatted text to the clipboard
- All data saved in `localStorage` — survives refresh
- Follows system light/dark theme automatically

## Typical output (Copy to clipboard)

```
Status Meeting 6/13/26

Start time 9:04am

Elaine took 7:30
Jerry took 4:14
George took 9:03

End time 9:25am
```

## Usage

Just open the file:

```
open index.html
```

Or serve it locally if you prefer:

```bash
npx serve .
# or
python3 -m http.server
```

## Running tests

Tests use [Playwright](https://playwright.dev) and cover the full user flow end-to-end in a headless Chromium browser.

```bash
npm install
npm test
```

First-time setup (if Chromium isn't installed yet):

```bash
npx playwright install chromium
```

Other test modes:

```bash
npm run test:headed   # watch the browser
npm run test:ui       # Playwright UI explorer
```

## File structure

```
tally/
├── index.html          # single page shell
├── css/
│   └── style.css       # all styles, CSS custom properties for theming
├── js/
│   ├── storage.js      # localStorage read/write
│   ├── timer.js        # session state machine (start, split, stop, reset)
│   └── ui.js           # view rendering and event wiring
└── tests/
    └── tally.spec.js   # Playwright end-to-end tests
```

## Backlog

- Countdown mode (set a target duration)
- Share sheet (`navigator.share`) on mobile
- Edit timer name/description
- Delete timers or individual runs
- Swipe-to-delete
- Export to JSON/CSV
- Vibration feedback on split
- PWA manifest + service worker (installable, offline)
- Keyboard shortcuts (Space = start/stop, S = split)
