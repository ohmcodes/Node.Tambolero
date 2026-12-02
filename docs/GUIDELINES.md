# Developer guidelines (the "why")

Add an entry here whenever a non-obvious decision is made.

## Timing-only mic
Drum sounds are short broadband bursts: there is no reliable note to match, and acoustic kits bleed into each other in a room. So judging is timing only (Perfect / Good / Bad / Missed). The mic runs onset detection and, optionally, a coarse 3-band classifier (low = kick, mid = snare / toms, high = hats / cymbals). Rhythm-only is the default because the band check depends on the room and mic placement; the band check is opt-in ("Timing + sound").

## GM drum numbers in `midi`
Lessons keep the field name `midi` and store General MIDI percussion numbers (kick 36, snare 38, closed hat 42, pedal hat 44, open hat 46, toms 45 / 47 / 50, crash 49, ride 51). That keeps MIDI import / export, validation, the SoundFont drum channel and the server code unchanged. `shared/kit.js` folds other GM numbers onto the nearest pad (`normalizeMidi`) so any drum MIDI file maps cleanly. The pad table lives only in `kit.js`; never hard-code numbers elsewhere.

## Limbs, not hands
A track has `limb: 'H' | 'F'` (hands / feet); the sheet's `limbs` is `both | hands | feet`. The kick and hi-hat pedal are feet. The "You play" setting makes the limbs you do not play sound as backing, which is how you practice feet against a played-for-you hand pattern.

## Pattern grid editor
Drum notation is a grid, not a melody: rows are pads and columns are steps at the snap resolution (1/4 to 1/32). A melodic-roll layout would waste space and mislead. The grid still writes `{t, d, midi}` notes so the player, engraver and exporters need no special case.

## Acoustic only for now
No electronic kits, e-drum pads or Web MIDI input. Electronic kits need velocity, zones and device mapping that the timing-only judge does not use yet. Revisit when the rest is stable.

## Harvester disabled until licences are verified
`scripts/harvest/` keeps its scaffolding but the adapters folder is empty, so `npm run harvest` only reports that no drum sources are enabled. Drum MIDI collections are rarely clearly licensed; an adapter is added only after its licence and terms are checked. The starter library is generated from original patterns instead (`scripts/sheets-src.js`, CC0).

## No bundled SoundFont banks
`public/soundfonts` is empty. Drum voices are synthesized in WebAudio (Rock / Jazz / Studio presets), which keeps the repository and Docker image small and avoids bank licence questions. The SoundFont engine stays for the GM drum channel and for users' own .sf2 files, stored in IndexedDB on the device.

## Generated starter sheets
Sheets are written as step strings and rudiment tokens, not hand-typed JSON. A one-character typo in a pattern would otherwise be invisible; the generator throws if a lane string has the wrong length for the bar. Flams and drags place their grace hits before the main hit, so those sheets start a fraction of a beat late.

## OMR runs on the server through Audiveris, not in the browser
Optical music recognition needs Java and minutes of CPU, so it is an optional server feature (`AUDIVERIS_CMD`). Results always need a human check in the editor.

## Challenge scores: server timing token instead of input replay
The server issues a signed run token when a challenge starts and rejects a score whose run was shorter than a fraction of the sheet length. It is cheap, blocks absurd scores and needs no input replay. It is not tamper-proof; replaying inputs server-side is the next step if cheating matters.

## Moderation: hide by moving files, not a database flag
Community sheets are files in `public/sheets/community`. Hiding moves the file to `public/sheets/_hidden`, which the index builder skips, so a hidden sheet disappears everywhere (index, static files, other containers) with one rename.

## Engraver quantizes to 16ths for display only
The printed drum staff snaps hits to 16ths so it is readable; playback and the stored lesson keep exact times.
