// Download optional GM drum-kit SoundFont banks into public/soundfonts/ and write manifest.json.
// The list lives in scripts/drum-soundfonts.config.json (empty by default: the built-in synthesized drum kit needs no download).
//   node scripts/fetch-soundfonts.js            -> default banks
//   node scripts/fetch-soundfonts.js --all      -> also banks marked "big"
//   node scripts/fetch-soundfonts.js --only <id>
// Re-runnable: banks already present are skipped. Archives are extracted with the system `tar` (bsdtar reads .bz2/.xz/.7z).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'soundfonts');
const cfgFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'drum-soundfonts.config.json');
const cfg = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, 'utf8')) : { banks: [] };
if (!cfg.banks?.length) { console.log('No SoundFont banks configured (scripts/drum-soundfonts.config.json): the built-in drum kit is used.'); process.exit(0); }
const all = process.argv.includes('--all');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TAR = process.platform === 'win32' ? 'C:\\Windows\\System32\\tar.exe' : 'tar'; // Git-bash GNU tar cannot read 7z

fs.mkdirSync(out, { recursive: true });
const manifestFile = path.join(out, 'manifest.json');
const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : { banks: [] };

async function download(url, dest) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Tambolero-soundfont-fetch/0.1 (+https://github.com/ohmcodes/Node.Tambolero)' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const total = +r.headers.get('content-length') || 0; let got = 0; let last = 0;
  const src = Readable.fromWeb(r.body); src.on('data', (c) => { got += c.length; if (Date.now() - last > 2000) { last = Date.now(); process.stdout.write(`  ${(got / 1e6).toFixed(0)}${total ? '/' + (total / 1e6).toFixed(0) : ''} MB\r`); } });
  await pipeline(src, fs.createWriteStream(dest));
}

const findSf2 = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? findSf2(path.join(dir, e.name)) : /\.sf[23]$/i.test(e.name) ? [path.join(dir, e.name)] : []));

for (const b of cfg.banks) {
  if (only && b.id !== only) continue;
  if (b.big && !all && !only) { console.log(`skip ${b.id} (big, use --all)`); continue; }
  const target = path.join(out, `${b.id}.sf2`);
  if (fs.existsSync(target)) { console.log(`have ${b.id}`); continue; }
  console.log(`fetch ${b.id} <- ${b.url}`);
  const tmp = path.join(out, `_tmp-${b.id}`); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  try {
    if (b.archive) {
      const file = path.join(tmp, 'archive'); await download(b.url, file);
      const x = spawnSync(TAR, ['-xf', file, '-C', tmp], { encoding: 'utf8' });
      if (x.status !== 0) throw new Error(`extract failed: ${x.stderr || x.error}`);
      const sf = findSf2(tmp)[0]; if (!sf) throw new Error('no .sf2 inside archive'); fs.renameSync(sf, target);
    } else await download(b.url, target);
    if (b.sha256) { const sum = (await import('node:crypto')).createHash('sha256').update(fs.readFileSync(target)).digest('hex'); console.log(sum === b.sha256 ? '  checksum matches the recorded one (identical file)' : '  WARNING: checksum differs from the recorded one - upstream changed the file (kept anyway; update scripts/drum-soundfonts.config.json if intended)'); }
    manifest.banks = manifest.banks.filter((m) => m.id !== b.id);
    manifest.banks.push({ id: b.id, name: b.name, kind: b.kind, program: b.program, file: `${b.id}.sf2`, size: fs.statSync(target).size, license: b.license, attribution: b.attribution, source: b.source });
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
    console.log(`  ok ${b.id} (${(fs.statSync(target).size / 1e6).toFixed(1)} MB)`);
  } catch (e) { console.warn(`  FAILED ${b.id}: ${e.message}`); }
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`manifest: ${manifest.banks.map((m) => m.id).join(', ') || '(none)'}`);
