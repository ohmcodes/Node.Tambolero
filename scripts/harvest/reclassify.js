// Placeholder: the harvester is disabled until drum-MIDI licences are verified, so there are no harvested sheets to reclassify.
// Re-enable by restoring a level function (hit density / limb load) once harvested sheets exist.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rebuildIndex } from '../../functions/notation.js';

const sheets = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'sheets');
console.log('No harvested drum sheets to reclassify (harvester disabled). index:', rebuildIndex(sheets));
