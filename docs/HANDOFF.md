# Tambolero — project handoff (read this first in a new session)

## 1. What it is
Interactive drum learning app for the traditional acoustic kit. Hits fall onto drum pads; wait / play-along / listen / loop / metronome modes; mic timing check; community sheets; pattern-grid editor with print / PDF; multi-track composer with MP3 / WAV / MIDI export; imports; mini-game and leaderboards; accounts; PWA. One `/public` frontend serves the website (https://tambolero.ohmcodes.com, port 3021, LAN HTTPS 3022), itch.io HTML5, Electron (Windows) and Capacitor (Android).

## 2. Owner preferences (also in CLAUDE.md and Claude memory)
- Node conventions: tiny `server.js`, code in `routes/ functions/ libs/ public/ docs/ test/ deploy/ scripts/`; keep `.env.example`, `Dockerfile`, `docker-compose.yaml`; keep README, docs, CHANGELOG, FEATURES and GUIDELINES current.
- Git author `ohmcodes <ohmcodes@gmail.com>`; commit messages end with `Co-Authored-By: Mark-Oasan <markoasan@gmail.com>`; never add Claude / Anthropic as co-author. Commit and push at the end of each phase; run `npm test` first.
- Run phases back to back without asking what is next.
- Models: Haiku scans / docs / git, Sonnet builds and tests, Opus only for architecture review or stubborn bugs.

## 3. Architecture
- `server.js` -> `libs/app.js` (express, helmet, compression) -> `routes/*` -> `functions/*`; SQLite via `node:sqlite` in `libs/db.js`.
- Frontend `public/js`: `engine/` (player, stage, sticking), `audio/` (synth, sf, export, padkeys, recorder), `mic/` (detect, mic), `editor/` (grid, engrave), `shared/` (kit, lesson, midi, musicxml, transcribe, zip), `ui/` (screens: library, playerView, editor, compose, import, game, profile, account, help, soundPicker, store).
- Kit contract: `public/js/shared/kit.js` (pads, GM drum `midi`, limbs, PC keys, kit sizes). Lessons: `{...,limbs,tracks:[{limb,notes:[{t,d,midi,sticking?}]}],license,source,minLane,maxLane,duration,noteCount}`, times in beats.
- Library: `scripts/sheets-src.js` generates about 60 CC0 sheets; `scripts/build-sheets.js` writes `public/sheets/starter` and `index.json` (generated).

## 4. Commands
`npm start` · `npm test` · `npm run build:sheets` · `npm run harvest` (disabled, prints a notice) · `npm run harvest:check` (>= 40 licensed starter sheets) · `npm run icons` · `npm run media` · `npm run build:itch|electron|apk` · `npm run keystore`.

## 5. Status
Port from the previous sibling app is complete in 0.1.0: kit, engine, synthesized drum voices, mic timing, grid editor, composer, library, docs. See CHANGELOG.md. Not verified on real hardware: mic detection of an acoustic kit, tablet pad multi-touch, Android and itch builds.

## 6. Gotchas
- `public/sheets/index.json` is generated; run `npm run build:sheets` (the server also rebuilds it).
- Score API tests need the starter sheets built first (the index is read from disk).
- Grace notes in flam / drag rudiments sit slightly before the main hit; those sheets start a fraction of a beat late.
- Judge is timing-only; Keep the vocabulary drum-native (hits, pads, kit, groove, sticking, limb).
- `npm test` parses every JS file, so a syntax error anywhere fails it.
- The SoundFont engine only plays the GM drum channel; there are no bundled banks.
- Windows shells: avoid backslashes inside quoted shell snippets; prefer scripts.

## 7. Backlog
- Electronic kits / e-drum input (out of scope for now).
- Enable a harvester adapter once a drum-MIDI source has a verified licence.
- More starter packs (odd times, Latin, double bass), per-pad velocity once electronic kits exist.
- Verify mic band classification with real acoustic kits and tune thresholds.

## 8. How to resume
1. Read this file and CLAUDE.md. 2. `npm install`, `npm run build:sheets`, `npm test`. 3. Pick from the backlog; update this file, CHANGELOG and FEATURES as you finish.

## 9. Change log of this doc
- 0.1.0: fresh handoff for Tambolero.
