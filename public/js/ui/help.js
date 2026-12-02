export function renderHelp(view) {
  view.innerHTML = `<div class="help" style="max-width:780px">
  <h1>Help &amp; how-to</h1>
  <h2>Play a groove</h2><ul>
    <li>Pick a sheet in the <b>Library</b>: <b>Beats</b>, <b>Fills</b>, <b>Rudiments</b> or a style such as rock, funk, jazz, latin, reggae, metal, hip-hop or kids. Hits fall toward the pads; strike each pad when its hit reaches the line.</li>
    <li><b>Wait mode</b>: the groove pauses until you play. <b>Play along</b>: it keeps going and grades your timing as Perfect / Good / Bad / Missed.</li>
    <li>Tap <b>Start</b>, then <b>Enable microphone</b> and play your real acoustic kit near the device. No kit? Tap the on-screen pads or use the PC keys.</li>
  </ul>
  <h2>The pads</h2><ul>
    <li>Lanes run left to right: <b>CR</b> crash, <b>HH</b> hi-hat, <b>SN</b> snare, <b>T1</b> high tom, <b>T2</b> low tom, <b>FT</b> floor tom, <b>RD</b> ride, <b>K</b> kick, <b>HP</b> hi-hat pedal. Hands play the cymbals, snare and toms; feet play the kick and hi-hat pedal.</li>
    <li><b>Kit size</b> shows 5, 7 or 9 pads. <b>Auto</b> picks the smallest kit that has every pad the sheet uses. Pad labels can be letters, names, PC keys or off.</li>
    <li>Turn on <b>Sticking</b> to see R / L above each hit (sheets can carry their own sticking, otherwise it is worked out for you).</li>
  </ul>
  <h2>PC keys</h2><ul>
    <li><b>Q</b> crash · <b>W</b> hi-hat (<b>Shift + W</b> = open hat) · <b>A</b> snare · <b>S</b> high tom · <b>D</b> low tom · <b>F</b> floor tom · <b>E</b> ride · <b>Space</b> kick · <b>Z</b> hi-hat pedal. Hold several keys at once for two hands and a foot. They work in the player, the editor and the composer.</li>
    <li>On a touch screen, tap several pads at once; each touch plays its own pad.</li>
  </ul>
  <h2>Microphone (timing)</h2><ul>
    <li>The mic listens for the <b>moment you strike</b>, not for which drum. It works with the tablet or phone mic, a PC mic, or a USB-C / external mic: choose it in the device list.</li>
    <li>By default only your <b>timing</b> is judged (Rhythm only). The <b>Timing + sound</b> check also uses three frequency bands: low = kick, middle = snare and toms, high = hi-hat and cymbals.</li>
    <li>Needs HTTPS (or localhost). If strikes are missed, raise <b>Sensitivity</b>; if the room noise triggers hits, lower it. Turn on <b>Hear only my kit</b> (done automatically when the mic starts) so the app does not hear itself.</li>
    <li>On a tablet or phone, browsers only allow the mic on <b>https://</b> or localhost. Run <code>npm start</code> on your PC and open the <b>https://&lt;pc-ip&gt;:3022</b> address it prints on the tablet (accept the certificate warning once). Plain <code>http://ip:3021</code> cannot use the mic.</li>
  </ul>
  <h2>Practice options</h2><ul>
    <li><b>You play</b>: hands + feet, hands only (the feet play along), or feet only (the hands play along).</li>
    <li><b>Speed</b>, <b>Loop A / B</b> for a hard bar, <b>Backing</b> (other limbs, metronome, both or off), colors and hit effects are all adjustable.</li>
    <li><b>Listen</b> plays the whole sheet by itself so you can hear it first. <b>Hear only my kit</b> silences everything the app plays so you only hear your own drums.</li>
  </ul>
  <h2>Kit sounds</h2><ul><li>Pick <b>Kit sound</b>: the built-in <b>Rock</b>, <b>Jazz</b> or <b>Studio</b> acoustic kit (synthesized in your browser), or add your own drum <b>.sf2</b> file. VST plugins cannot run inside a web page, so SoundFonts are the way to bring your own kit.</li></ul>
  <h2>Create your own grooves</h2><ul>
    <li><b>Create</b> opens the pattern grid: one row per pad, one column per step. Click a cell to add a hit, click again to remove it. Edit any sheet to fork your own copy.</li>
    <li><b>Print / PDF</b> makes a drum-staff sheet; choose "Save as PDF" in the print dialog.</li>
    <li><b>Share to community</b> (sign in first) publishes it for everyone; pick a license and confirm you have the right to share it. You can report a sheet from the Library.</li>
  </ul>
  <h2>Compose &amp; export</h2><ul><li><b>Compose</b>: stack several tracks, add hits on the grid and press <b>Record</b> to capture your playing (mic or PC keys) into the selected track. Export <b>MP3 / WAV / MIDI</b>, or <b>Make lesson</b> to practice and share it.</li></ul>
  <h2>Import</h2><ul><li><b>Import</b> accepts drum MIDI, MusicXML, audio and video. Audio is transcribed on your device (beta: best for one clear drum track) - always check and clean it in the editor. You can also <b>record yourself</b> playing a groove and turn it into a lesson.</li><li><b>Sheet PDF or photo</b> (png/jpg): read by the server with optical music recognition when the host has it installed (about 1-2 minutes). Always check the result in the editor.</li></ul>
  <h2>Game &amp; leaderboards</h2><ul><li>Open <b>Game</b> for the daily challenge and quick picks, or press <b>Play as challenge</b> on any sheet. Challenges play along in real time; Perfect/Good/Bad/Missed, combos and speed set your score. Sign in to appear on the leaderboards.</li></ul>
  <h2>Full screen</h2><ul><li>Use the full-screen button on the stage; the panel button hides or shows the settings.</li></ul>
  <h2>Progress &amp; ratings</h2><ul><li>Stars and best scores save on this device (guest). Click the stars on a sheet to rate it.</li></ul>
  </div>`;
}
