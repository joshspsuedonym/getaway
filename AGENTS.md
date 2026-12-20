# AGENTS.md: Getaway

Guide for AI coding agents (and people) changing or forking this repo. Read it before editing.

Getaway is a turn-based survival strategy game in the browser: run a crew of robbers for 52 weeks against inspectors and police. Live at https://joshspsuedonym.github.io/getaway/.

## Layout

| File | What it does |
|---|---|
| `js/data.js` | All content: skills, district types, jobs, approaches, businesses, gear, inspectors, events, names. Constants `GA.WEEKS`, `GA.GOAL`, `GA.LAWYER`. |
| `js/city.js` | Seeded RNG (`GA.rng`, mulberry32) and city generation (Voronoi districts, river, stations). |
| `js/sim.js` | The rules, with no DOM: `GA.newGame(seed, level)`, player actions (`GA.act*`), `GA.endWeek`, police, trials, events, difficulty (`GA.LEVELS`). |
| `js/render.js` | Canvas map: cached base layer, heat, patrols, labels, icons, pan and zoom. |
| `js/ui.js` | Panels, dialogs, input, saving (`localStorage` key `getaway-save-v1`). Exposes `window.getaway` for tests. |
| `tests/sim.mjs` | A bot plays 240 whole games in Node and checks values stay sane and the game is winnable but not easy. |
| `tests/e2e.mjs` | Plays the game in a browser on desktop and phone. |

## Tests

```sh
node tests/sim.mjs              # always after touching data.js or sim.js
LEVEL=easy node tests/sim.mjs   # and LEVEL=hard
node tests/e2e.mjs              # after touching ui.js, render.js, index.html or css
```

## Rules specific to this repo

- **Keep `sim.js` free of the DOM** so it runs under the Node bot.
- **All randomness in the rules goes through the game's seeded RNG** (`GA.useRand(s)` / `R()`), never `Math.random()`, so a seed always makes the same game. The state must survive `JSON.stringify`.
- **Balance:** after a rules or numbers change, report the bot's endings per style and level. The test fails if almost nobody wins (<5%) or almost nobody loses (<8%) on Normal.
- **Save format:** if you change the state's shape, bump `v` in `GA.newGame` and the check in `ui.js` `load()`, or old saves will break.
- **Tone:** a stylised heist game set in a fictional city. No real places, people or police forces, and no real-world crime instructions.
- Phone layout matters: test at 390×844. The panel is a bottom sheet under 860px wide.

## Rules for every change

- **No build step, no dependencies at runtime.** Plain HTML, CSS and JavaScript loaded with `<script>` tags. Don't add a framework, bundler, CDN, analytics or any request to another site. The page must work opened as a file or from any static host.
- **Privacy:** nothing leaves the browser. State lives in `localStorage` only.
- **Run the tests before you finish** (commands above). Browser tests need Playwright (`npm i -D playwright && npx playwright install chromium`), or set `CHROME_PATH` to a Chromium you have.
- **Be honest about what was checked.** This project is AI-written and says so in the README. If you add content you could not verify, say so in the commit message; don't remove the README warning.
- **Writing style for user-facing text:** plain, short sentences; sentence case; no marketing words.
- **Licence:** MIT. Forks are welcome; keep the `LICENSE` file.
