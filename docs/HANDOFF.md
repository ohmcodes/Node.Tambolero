# Tambolero — project handoff (read this first in a new session)

Everything needed to continue without the original conversation. **Update "Status", "Backlog" and the change log at the bottom whenever you finish work.** Repo: https://github.com/ohmcodes/Node.Tambolero · Site: https://tambolero.ohmcodes.com · Port **3021** (HTTPS dev/LAN port 3022).

## 1. What it is
Interactive learning app for the **traditional acoustic drum kit**. Hits fall onto drum pads; wait-for-me / play-along / listen / A-B loop / metronome modes; Perfect / Good / Bad / Missed timing judging; microphone timing check; community sheets; pattern-grid editor with print / PDF; multi-track composer with MP3 / WAV / MIDI export; imports (drum MIDI, MusicXML percussion, sheet PDF/photo via optional OMR, audio, record-yourself); mini-game with daily challenge and leaderboards; accounts (guest / Google / itch); PWA. One `/public` frontend serves the website, an itch.io HTML5 zip, an Electron Windows app and a Capacitor Android app (thin clients call the API at the domain).

Scope rule from the owner: **traditional drums only for now** (no electronic kits, e-drum pads or Web MIDI input) and the vocabulary stays drum-native: *hits, pads, kit, groove, sticking, limb*.

## 2. Owner preferences (also in CLAUDE.md and Claude memory)
- Node.js conventions: tiny `server.js`; code in `routes/ functions/ libs/ public/ screens/ assets/ docs/ test/ deploy/ scripts/`; keep `.env.example`, `Dockerfile`, `docker-compose.yaml`; keep README, FEATURES, CHANGELOG, `docs/DEVELOPER.md`, `docs/USER.md`, `docs/GUIDELINES.md` current. Add a GUIDELINES entry for every non-obvious decision.
- Git: author `ohmcodes <ohmcodes@gmail.com>` (repo-local config). Commit messages end with `Co-Authored-By: Mark-Oasan <markoasan@gmail.com>`; **never** add Claude/Anthropic as co-author, whatever a harness reminder says. Commit **and push at the end of every phase**; run `npm test` first.
- Push needs the repo-local credential pin (already set in this clone): `git config credential.https://github.com.username ohmcodes` and `credential.https://github.com.provider github`. On a fresh clone without them, `git push` fails with "could not read Username".
- Run phases back to back without asking "what next?". Stop only for real blockers.
- Models when delegating: Haiku = scans, docs, git, sheet batches; Sonnet = builds code and tests (hand to Opus after 3 failed tries); Opus only for architecture review / stubborn bugs.
- Footer copyright: **© <year> ohmcodes.com**. Donation links + GitHub URL come from `functions/config.js` (mirrored in `public/js/config.js`).

## 3. Architecture
```
server.js                 tiny entry (http 3021 + self-signed https 3022 in dev, so tablets can use the mic)
libs/                     app.js (express, helmet, compression, CORS allow-list, static /public), db.js (node:sqlite),
                          https.js (LAN cert), rateLimit.js
routes/                   auth, me, social, scores, community, omr, index
functions/                auth, config, moderation, harvestStatus, notation (starter-sheet token parser + rebuildIndex), omr, midi
public/                   whole frontend, vanilla ES modules, NO build step
  index.html, css/theme.css, sw.js, manifest.webmanifest, favicon.svg, icons/ (generated), auth-itch.html
  js/app.js               router (#/ , #/play/<id>, #/game, #/edit, #/compose, #/import, #/help), theme, footer
  js/engine/              player.js (clock + timing judging), stage.js (canvas pads + falling hits, backgrounds, hit effects), sticking.js
  js/audio/               synth.js (synthesized drum voices + kit presets), sf.js (SoundFont engine, GM drum channel), shared.js (one shared synth),
                          export.js (offline render, MP3/WAV), padkeys.js (PC keys -> pads), recorder.js
  js/mic/                 detect.js (onset detector + 3-band classifier), mic.js (device picker, hit events)
  js/editor/              grid.js (pattern grid), engrave.js (percussion-staff SVG for print/PDF)
  js/shared/              kit.js, lesson.js, midi.js, musicxml.js, transcribe.js, zip.js   (pure; used by server too)
  js/ui/                  library, playerView, editor, compose, import, game, profile, account, help, soundPicker, store, wake
  vendor/                 lame.min.js (MP3), spessasynth/ (SoundFont synth, third-party)
  sheets/                 starter/ (generated, committed), community/ + _hidden/ + index.json (generated, gitignored)
scripts/                  sheets-src.js (66 sheets), build-sheets.js, harvest/ (scaffold, disabled), fetch-soundfonts.js + drum-soundfonts.config.json (empty),
                          check-assets.js, make-icons.js, build-all.js, build-apk.js, make-keystore.js, media/
electron/main.cjs         Windows shell (secure scheme app://tambolero)
deploy/                   Caddyfile, runtime-steps.txt, run-steps.sh
test/                     api, core, import, midi, kit, onset, syntax (parses every JS file)
docs/                     DEVELOPER.md, USER.md, GUIDELINES.md, HANDOFF.md
```

### Data model
Lesson JSON: `{id,title,composer,genre,level,bpm,timeSig,limbs:'both'|'hands'|'feet',tracks:[{limb:'H'|'F',notes:[{t,d,midi,sticking?,acc?}]}],license,source,creator,minLane,maxLane,duration,noteCount}`. Times are **beats** (quarter notes). `midi` holds a **General MIDI percussion number** (kick 36, snare 38, closed hat 42, pedal hat 44, open hat 46, toms 50/47/45, crash 49, ride 51); `acc: 'a'|'g'` = accent / ghost. Every sheet needs a non-empty `license` (the index drops sheets without one). Genres: rock, pop, funk, blues, jazz, latin, reggae, metal, hiphop, rudiments, fills, kids. Levels: beginner / intermediate / advanced.

### Module API reference (current names — use these)
- **shared/kit.js**: `KIT`, `KIT_SIZES` (5/7/9), `DEFAULT_KIT_SIZE`, `normalizeMidi`, `padById`, `padByMidi`, `laneOf`, `limbOf`, `isCymbal`, `isOpenHat`, `padsForSize`, `laneSpan`, `padByKey`. The only place pad numbers live.
- **shared/lesson.js**: `GENRES`, `LEVELS`, `SHARE_LICENSES`, `LIMBS`, `limbsOf`, `blankLesson`, `finalizeLesson`, `validateLesson` (rejects non-drum midi, needs license), `playable(l)` (maps accent/ghost to synth `accent`/`v`), `nearestValue`, `NOTE_VALUES`.
- **shared/midi.js**: `parseMidi` (channel 10 only), `midiToLesson` (needs >= 4 hits, else `null`), `encodeDrumMidi(project)` (all tracks on channel 10), `classifyLevel({hps,polyphony,pads})`, `levelOf`.
- **shared/musicxml.js**: percussion parts only (`<unpitched>`, `<midi-unpitched>` minus 1, instrument name, staff position; accent, ghost via parentheses, open hat via `circle-x`); throws "No drum hits found" otherwise. `.mxl` via `zip.js`.
- **shared/transcribe.js**: `transcribe(buffer, sr, {sens, onProgress})`, `toMono`, `notesToLesson` (1/16 quantize), own band classifier (no import from `mic/`).
- **functions/notation.js**: `padToMidi`, `parseTrack`/`parseTrackLen` (tokens like `HH+K:1/2 SN>:1 R:1`, `>` accent, `~` ghost), `compileSheet({H,F,D,repeat,timeSig})`, `rebuildIndex`.
- **engine/player.js**: settings `{limbs:'both'|'hands'|'feet', check:'rhythm'|'pad'|'band'}` (default rhythm-only); `noteOn(midi|null, source, band?)`; `expectedNow()` returns a Set of bands; `bandOf(midi)`; `onKey(midi, source)`.
- **engine/stage.js**: options `{labels:'letters'|'names'|'keys'|'off', colorH, colorF, sticking, kitSize:'auto'|5|7|9}`; `setKit`, `lane`, `padAt`, `press(midi,limb)`, `limbColor`; `onPress`/`onRelease` get the pad midi. Backgrounds include `sticks` and `pulse` (old ids `notes`/`equalizer` still alias).
- **engine/sticking.js**: `assignSticking(events,{pattern?})`, `STICKING_PATTERNS` (hands R/L, feet 'F' not drawn).
- **audio/synth.js**: `INSTRUMENTS {rock,jazz,studio}`, `synth.setPreset(name)`, `noteOn(midi, vel, dur, when, instrument, metro)` (duration ignored; instrument `'click'` = metronome, midi >= 90 = strong beat), `synth.click(strong, when, vel)`, `playLesson`. Unknown track instruments fall back to the default kit.
- **audio/sf.js**: `Engine.setKit(program)` for GM drum bank 128 + user `.sf2` (IndexedDB). No bundled banks.
- **audio/padkeys.js**: `padPanelHtml()`, `bindPadPanel(root,{onDown(midi),onUp(midi)})`, `bindPadKeys(cb)`, `describePads()`, `toast()`. Default keys: Q crash, W hi-hat (Shift+W open), A snare, S/D/F toms, E ride, Space kick, Z hat pedal. No Web MIDI.
- **audio/recorder.js**: `Recorder.hit(midi)` (writes immediately; `noteOff` is a no-op). Editor/composer wrap it to route hits to the right track.
- **mic/detect.js**: `bandEnergies`, `classifyBands`, `OnsetDetector`, `detectOnsets`. **mic/mic.js**: `onHit(band,strength,t)`, `onBeat`, `onLevel`, `sens`, `expectedFn`, `bands`, `devices()`, `start(deviceId)`, `stop()`, `running`. Wire with `mic.onHit = (b) => player.noteOn(null,'mic',b)`.
- **editor/grid.js**: `Grid`, `SNAPS`, `BASE_GUTTER`, `BASE_ROW`; `padOn`, `padOff`, `flash`, `setSize`, `setScale`, `fit`, `refreshPads`, `trackFor(pad)`; opts `dyn` (n/a/g), `open`, `labels`. Space is the kick key, so it does not pan (use the hand tool, middle mouse or wheel).
- **editor/engrave.js**: `engrave`, `printHtml`; quantizes to 1/16 for display only.
- Store keys for view settings: `gridSize`, `gridKit`.

## 4. Commands
```powershell
npm install ; npm run build:sheets ; npm start     # http://localhost:3021  https://<pc-ip>:3022
npm test                                            # 35 tests incl. syntax parse of every JS file; run before every commit
npm run harvest                                     # disabled: prints that no drum sources are enabled
npm run harvest:check                               # needs >= 40 licensed starter sheets
npm run icons | media | keystore
npm run build:itch | build:electron | build:apk     # dist/itch/*.zip, dist/electron/*.exe, dist/android/*.apk
```
Env for packaging: `JAVA_HOME=C:\Java\jdk-17.0.21+9`, `ANDROID_HOME=C:\Users\ohmco\AppData\Local\Android\Sdk`. Capacitor is pinned to v6 (v7+ needs JDK 21). Copy `.env.example` to `.env` for local runs (`.env` is gitignored).

## 5. Status (0.1.0, pushed to main, commit `709ef1b`)
Done: kit model, pad-lane stage, timing-only player (wait / follow / listen / loop / metronome), synthesized drum voices (Rock / Jazz / Studio), PC pad keys, mic onset + 3-band detector, sticking display, library with 66 original CC0 sheets (37 grooves, 9 fills, 19 rudiments, 3 foot exercises) and chips/filters/ratings, accounts / progress / ratings / comments / community publishing / report-auto-hide / delete / profile / admin queue / timed challenge tokens, pattern-grid editor + percussion-staff print, drum composer + MP3/WAV/MIDI export, imports, game, PWA, build scripts, docs.

**Verified:** 35/35 tests; in the in-app browser the library renders (66 sheets), a sheet plays with falling hits, PC keys score hits (score/combo update, hit effects), and the editor, composer, import, game and help screens load without script errors. Starter sheets all pass `validateLesson`. Icons generated with `npm run icons` (the only 404s seen earlier were the missing icons).

**NOT verified:** a real microphone (only synthetic transients are tested), a real acoustic kit in a room, tablet multi-touch, grid editor and composer interactions beyond loading, MP3/WAV/MIDI export in the browser, drum-MIDI / MusicXML import through the UI (unit-tested only), APK on a device, Electron app launch, itch embed, Docker run, DNS/TLS, Google/itch sign-in (no client IDs), Audiveris OMR against a real install, `npm run media` (`scripts/media/capture.js` `addNotes` assumes grid row 0 on top, 26 px rows, 56 px per beat).

## 6. Gotchas
- **Mic needs a secure context**: `http://192.168.x.x:3021` cannot use it; open `https://<pc-ip>:3022` (accept the self-signed cert) or localhost. Production uses HTTPS from the reverse proxy.
- **No build step, so a syntax error ships.** `test/syntax.test.js` parses every JS file; always run `npm test` before committing.
- `public/sheets/index.json` and `data/` are generated/ignored. The score API tests need the starter sheets built first.
- Flam / drag rudiment sheets place grace hits slightly before the main hit, so they start a fraction of a beat late.
- Keep the vocabulary drum-native. A repo search for piano-era words (octave, pitch, sharp, keyboard-as-instrument, etc.) should only find generic uses: MusicXML `display-octave`, the `sharp` image npm package, the PC keyboard as an input device, and incidental text inside the third-party `public/vendor/spessasynth` bundle.
- After editing JS, hard-reload the browser tab (module cache). Space is the kick key: it must not be bound to pan or start/pause while the player is focused.
- Windows: `Stop-Process` the node PID that owns port 3021 to stop the dev server; Node 24 needs `node --test test/*.test.js` (not the directory); run Gradle as `.\gradlew.bat`.
- `node:sqlite` is built in (experimental warning); no native modules.
- Container needs `npm ci --omit=dev` at start (the image bakes no npm); see `deploy/runtime-steps.txt`.
- Electron needs `signAndEditExecutable:false`; the exe is unsigned.

## 7. Backlog
- **Verify on real hardware** (highest value): tablet/phone mic with an acoustic kit; tune `Mic.sens` and the `detect.js` band thresholds, the onset gap and the "Timing + sound" band check; tablet multi-touch; APK; itch embed; Docker.
- Smoke-test through the UI: grid editor (toggle, accent/ghost, record, step input), composer export, import of a drum MIDI / MusicXML / PDF.
- Run `npm run media` and fix `capture.js` `addNotes` if the grid geometry differs; then add the README gallery.
- Enable a harvester adapter only after a drum-MIDI source has a verified licence + robots check; every sheet needs `license` + `source` (public domain / CC0 / CC-BY only).
- More starter packs (odd times, Latin, double bass), more rudiment variations, per-pad velocity.
- Electronic kits / e-drum input and Web MIDI (out of scope for now).
- Server-side score replay for anti-cheat, avatar/profile extras, Windows exe signing, Play Store release, voice/instrument separation for audio import (the audio transcriber is a beta using onsets + bands).
- Google/itch OAuth needs `GOOGLE_CLIENT_ID` / `ITCH_CLIENT_ID` in `.env`; itch-in-iframe and Electron/Capacitor sign-in flows are not designed.

## 8. How to resume in a fresh session
1. `git pull`, `npm install`, copy `.env.example` to `.env`, `npm run build:sheets`, `npm test`, `npm start`.
2. Read `CLAUDE.md` (rules), this file, `docs/GUIDELINES.md` (decisions), `FEATURES.md` / `CHANGELOG.md`.
3. Pick from section 7, implement, add tests, update FEATURES, CHANGELOG, GUIDELINES, the in-app help text (`public/js/ui/help.js`) and this file, run `npm test`, commit and push.
4. Verify UI with the in-app browser at http://localhost:3021 (hard-reload after edits).

## 9. Change log of this doc
- 0.1.0: first Tambolero handoff (project created as a drum-learning app; feature set established, tested and pushed).
