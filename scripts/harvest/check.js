// Fails if the library has fewer than 40 starter sheets or any sheet lacks license/source.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const f = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'sheets', 'index.json');
const MIN_STARTER = 40;
const { items } = JSON.parse(fs.readFileSync(f, 'utf8'));
const bad = items.filter((s) => !s.license || !s.source);
const starter = items.filter((s) => String(s.path || '').startsWith('starter/') && s.license && s.source);
console.log(`${items.length} sheets (${starter.length} licensed starter sheets), ${bad.length} missing license/source`);
if (starter.length < MIN_STARTER || bad.length) { console.error(`FAIL: need >=${MIN_STARTER} licensed starter sheets and no unlicensed sheet`); process.exit(1); }
