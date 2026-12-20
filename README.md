# Getaway

**Play it online: https://joshspsuedonym.github.io/getaway/**

[![Screenshot of Getaway](.github/screenshot.jpg)](https://joshspsuedonym.github.io/getaway/)

> [!WARNING]
> **This project is vibe-coded.** The game, its rules and all text were written with an AI model (Claude) and have not been reviewed by game designers. Expect bugs and balance problems. Please [open an issue](https://github.com/joshspsuedonym/getaway/issues) if something is wrong.

A survival strategy game of robbers and inspectors. It runs in your browser and needs no install.

You run a small crew in a city that is getting tired of you. Each week you plan jobs, launder the money and try to stay one step ahead of the police. The game lasts 52 weeks:

- **Win:** launder $1,000,000 and retire.
- **Survive:** still be free when the year ends.
- **Lose:** get convicted, or lose your whole crew.

## How it plays

- **City:** a new city every game, with 20 districts (financial district, old town, docks, casino strip, airport and more), a river, police stations and live patrols.
- **Jobs:** 11 kinds of job in five tiers, from a corner shop till to a bank vault and airport bullion. Bigger jobs open up as your total takings grow.
  - Choose a crew and an approach: **quiet** (stealth and tech), **loud** (muscle and driving) or a **con** (planning, needs intel).
  - Send someone to **case** a job first to gain intel and improve the odds.
  - Jobs can go cleanly, trip an alarm, fall apart or end with someone arrested at the scene.
- **Crew:** each member has five skills (planning, tech, driving, muscle and stealth), plus loyalty, stress and the evidence the police have on them. Each week they can work a job, case a target, lie low, cover their tracks or go into hiding. New recruits appear every two weeks, and some of them are informants.
- **Money:** stolen money is **dirty** and can be seized in a raid. Buy a laundromat, car wash, restaurant or nightclub to launder it into **clean** money, but businesses grow suspicious if you push too much through them. Gear gives the whole crew better skills.
- **Police:**
  - The city alert rises with every job. It brings more patrols, more inspectors and eventually a task force.
  - Named inspectors each have a trait: forensics, relentless, follows the money, corruptible, runs informants, raid leader or patient. Each builds a case against one crew member at a time.
  - At 100 evidence they get a warrant and raid the safehouse.
  - Arrested crew wait for trial, and some of them talk.
  - You can fight back with a lawyer, bail, bribes for local patrols, a new safehouse, or by laying low.
- **Events:** 15 events with choices, including a corrupt inspector, marked bills, a rival crew, a witness, a rat in the crew, a crackdown and a mayoral election.
- **Difficulty:** Easy, Normal or Hard. Easy gives more money, slower evidence and kinder juries. Hard gives less money, faster evidence and harsher juries.
- **Map:** drag to move it and pinch or scroll to zoom. On phones you can fold the panel away to see more of the city.
- **Privacy:** the game saves in your browser, contacts no other websites, and has no ads, accounts or tracking.

## Running it

Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server
```

## Tests

```sh
node tests/sim.mjs     # a bot plays 240 whole games; checks the numbers stay sane and the game is winnable but not easy
LEVEL=hard node tests/sim.mjs   # the same on Easy or Hard
node tests/e2e.mjs     # plays the game in a browser, on desktop and phone (needs Playwright)
```

## Code

| File | What it does |
|---|---|
| `js/data.js` | Jobs, approaches, businesses, gear, names, inspectors and events |
| `js/city.js` | Seeded random numbers and city generation |
| `js/sim.js` | The rules: planning, the weekly turn, the police, trials and events |
| `js/render.js` | The night map |
| `js/ui.js` | Panels, dialogs, saving and input |

## Licence

MIT.
