# Developer guide

See also [HANDOFF.md](HANDOFF.md) for the project overview, status and backlog, and [GUIDELINES.md](GUIDELINES.md) for the reasoning behind decisions.

## Run
```powershell
npm install
npm run build:sheets      # generate the starter sheets + public/sheets/index.json (also rebuilt on server start)
npm run harvest           # prints that no drum sources are enabled (harvester disabled, licences unverified)
npm start                 # http://localhost:3021 and https://<pc-ip>:3022 (self-signed, for tablet/phone mic)
npm test                  # unit + API + syntax tests
npm run harvest:check     # needs >= 40 licensed starter sheets
```

## Layout
`server.js` (tiny) -> `libs/app.js` -> `routes/*` -> `functions/*`. Frontend is vanilla ES modules in `public/js` (no build step):
`engine/` (player clock + judging, stage renderer, sticking), `audio/` (drum synth, SoundFont engine, export, PC pad keys), `mic/` (onset detector + mic), `editor/` (pattern grid, engraver), `shared/` (pure code shared with the server: kit table, lesson validation, MIDI / MusicXML import, transcriber), `ui/` (screens).

## The kit contract
`public/js/shared/kit.js` is the single source of truth: pads (id, label, name, GM `midi`, limb, color, PC key), kit sizes 5 / 7 / 9, `laneOf`, `padByMidi`, `normalizeMidi`, `laneSpan`. A lesson is `{id,title,composer,genre,level,bpm,timeSig,limbs,tracks:[{limb:'H'|'F',notes:[{t,d,midi,sticking?}]}],license,source,creator,minLane,maxLane,duration,noteCount}`; times are beats (quarter notes).

## Starter sheets
`scripts/sheets-src.js` generates the sheets from step strings (one character per step per pad lane, `x` hit, `o` open hat) and rudiment sticking tokens (`R L -`, `f` flam, `d` drag, `@pad`). `scripts/build-sheets.js` writes `public/sheets/starter/*.json` and rebuilds `index.json` through `functions/notation.js` (`rebuildIndex`). Every sheet is original, `license: 'CC0-1.0'`, `source: 'Original (Tambolero)'`.

## Targets
| Target | Command | Output |
|---|---|---|
| Website (tambolero.ohmcodes.com) | `docker compose up -d` behind Caddy/nginx (`deploy/`) | serves `/public` + API |
| itch.io HTML5 | `npm run build:itch` | `dist/itch/Tambolero-itch.zip` (client bundle, API at the domain) |
| Windows | `npm run build:electron` | `dist/electron/Tambolero-<ver>-portable.exe` |
| Android | `npm run build:apk` | `dist/android/Tambolero-debug.apk` |

All client targets use `scripts/build-all.js`, which copies `/public` to `dist/app` and rewrites `js/config.js` (`API_BASE`, override with `--api <url>`). SoundFonts and community sheets are fetched from the server at runtime.

**Android:** JDK 17 (`JAVA_HOME` or `C:\Java\jdk-17*`), Android SDK (`ANDROID_HOME`). Capacitor is pinned to v6 because v7+ needs JDK 21. The script adds `RECORD_AUDIO` so the WebView can use the microphone. appId `com.ohmcodes.tambolero`. Play Store release: `npm run keystore` once, then `npm run build:apk -- --release` (signed .aab + .apk).

**Electron** serves the bundle from the secure custom scheme `app://tambolero` (ES modules, service worker and `getUserMedia` need a secure context; `file://` does not work). Only microphone and fullscreen permissions are granted. The exe is unsigned, so Windows SmartScreen warns until it is signed.

**itch.io:** upload the zip as an HTML project, set the viewport (for example 1280x800) and enable fullscreen. The microphone inside the itch iframe depends on itch granting it; if blocked, players can use the on-screen pads / PC keys or open the website. Google sign-in is not available inside itch; guest progress is local.

## Media
`npm run media` regenerates screenshots, the demo video, itch assets (`itch/`) and the README gallery from the live app. Run it after UI changes instead of hand-editing media.

## Docker
Nothing is baked in beyond the app: steps for the lean image are in `deploy/runtime-steps.txt`; `docker-compose.yaml` defines the web container and the (idle) harvester. Persistent data (SQLite in `data/`, community sheets in `public/sheets/community`) belongs on named volumes.

## Server config
Everything is env-driven; see `.env.example`: `PORT`, `PUBLIC_URL`, sign-in IDs, `ADMIN_USER_IDS`, `REPORT_HIDE_AT`, `SCORE_SECRET`, `SCORE_MIN_RATIO`, optional `AUDIVERIS_CMD` for sheet OMR. Public config (name, donation links, GitHub) is in `functions/config.js` and mirrored in `public/js/config.js`.

## Delegation (see CLAUDE.md)
Haiku for scans / docs / git, Sonnet to build and test, Opus only for architecture review or stubborn bugs.
