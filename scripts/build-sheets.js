// Compile scripts/sheets-src.js -> public/sheets/starter/*.json and rebuild index.json (gitignored, generated).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sheets from './sheets-src.js';
import { rebuildIndex } from '../functions/notation.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'public', 'sheets');
const out = path.join(dir, 'starter');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const ids = new Set();
for (const s of sheets) {
  if (!s.license || !s.source) throw new Error(`${s.id}: license and source are required`);
  if (ids.has(s.id)) throw new Error(`duplicate sheet id ${s.id}`);
  ids.add(s.id);
  fs.writeFileSync(path.join(out, `${s.id}.json`), JSON.stringify(s));
}
console.log(`compiled ${sheets.length} starter sheets; index has ${rebuildIndex(dir)} total`);
