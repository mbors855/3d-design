// v92: nieuwe versie klaarzetten in één opdracht:   node scripts/versie.mjs 92
// Zet het nummer in js/version.js, stempelt de pagina's, bouwt het woordenboek en de kaart, en zet een leeg stuk
// 'Nieuw in NN' bovenaan CHANGELOG.md als dat er nog niet staat.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const want = process.argv[2], file = path.join(root, 'js/version.js'), src = fs.readFileSync(file, 'utf8'), now = /VERSION = '([^']+)'/.exec(src)[1];
if (want) {
  const v = /^\d+$/.test(want) ? `${want}.0` : want; if (!/^\d+(\.\d+)+$/.test(v)) { console.error(`Geen geldig versienummer: ${want}`); process.exit(1); }
  fs.writeFileSync(file, src.replace(`VERSION = '${now}'`, `VERSION = '${v}'`));
  const log = path.join(root, 'CHANGELOG.md'), n = v.replace(/\.0$/, '');
  if (fs.existsSync(log)) { const t = fs.readFileSync(log, 'utf8'); if (!t.includes(`## Nieuw in ${n}`)) fs.writeFileSync(log, t.replace(/\n## Nieuw in /, `\n## Nieuw in ${n}: \n\n- \n\n## Nieuw in `)); }
  console.log(`Versie ${now} → ${v}`);
}
for (const s of ['stamp', 'i18n-build', 'kaart']) execFileSync(process.execPath, [path.join(root, 'scripts', `${s}.mjs`)], { stdio: 'inherit' });
