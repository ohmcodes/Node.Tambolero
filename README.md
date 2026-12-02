# Tambolero

Interactive drum learning app for the traditional acoustic kit: hits fall onto drum pads, you play along on your real kit (the microphone checks your timing), a pattern-grid editor and multi-track composer let you write your own grooves, and community sharing, a mini-game and leaderboards keep practice fun.

- Web: https://tambolero.ohmcodes.com (port **3021**, LAN HTTPS on **3022** so tablets and phones can use the microphone)
- One frontend (`/public`, vanilla ES modules, no build step) shared by the website, itch.io HTML5, Electron (Windows) and Capacitor (Android).

## Features
See [FEATURES.md](FEATURES.md). Highlights: falling hits, wait / play-along / listen / loop / metronome, timing-only mic judging (Perfect / Good / Bad / Missed), 5 / 7 / 9 pad kits, R / L sticking, pattern-grid editor with print / PDF, composer with MP3 / WAV / MIDI export, drum MIDI / MusicXML / audio import, community sheets, game and leaderboards, PWA.

## Library
About 60 original CC0 sheets: beats (rock, pop, funk, blues, reggae, metal, hip-hop, jazz, latin, kids), fills, the standard rudiments and foot exercises, from beginner to advanced. Every sheet carries a `license` and a `source`.

## Quick start
```
npm install
npm run build:sheets
npm start            # http://localhost:3021
npm test
```
Docker: `docker compose up -d` (see [docs/DEVELOPER.md](docs/DEVELOPER.md)). Copy `.env.example` to `.env` to configure sign-in, moderation and HTTPS.

## Controls
Tap the on-screen pads, or use the PC keys: Q crash, W hi-hat (Shift + W open), A snare, S high tom, D low tom, F floor tom, E ride, Space kick, Z hi-hat pedal. Or just play your kit and enable the microphone.

## Docs
[User guide](docs/USER.md) · [Developer guide](docs/DEVELOPER.md) · [Guidelines (the why)](docs/GUIDELINES.md) · [Handoff](docs/HANDOFF.md) · [Changelog](CHANGELOG.md)

## Support
Donation links and the GitHub URL live in `functions/config.js`.

## License
MIT. Starter sheets are CC0.
