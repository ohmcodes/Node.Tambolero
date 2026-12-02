// Test stand-in for Audiveris: writes a tiny drum .mxl into the --output dir.
import fs from 'node:fs'; import path from 'node:path'; import AdmZip from 'adm-zip';
const out = process.argv[process.argv.indexOf('-output') + 1];
const xml = '<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Drums</part-name><score-instrument id="P1-I36"><instrument-name>Bass Drum</instrument-name></score-instrument><midi-instrument id="P1-I36"><midi-channel>10</midi-channel><midi-unpitched>36</midi-unpitched></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes><note><unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched><duration>1</duration><instrument id="P1-I36"/></note></measure></part></score-partwise>';
const z = new AdmZip(); z.addFile('META-INF/container.xml', Buffer.from('<container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>')); z.addFile('score.xml', Buffer.from(xml));
z.writeZip(path.join(out, 'in.mxl'));
