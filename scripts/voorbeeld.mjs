// v92: een map maken met alleen wat het programma nodig heeft (geen tests, geschiedenis of woordenboekbronnen), om een versie
// als eigen voorbeeldpagina te laten zien voordat hij op main staat:   node scripts/voorbeeld.mjs [map]
// Standaard komt hij in voorbeeld/ (niet in git). De lijst met bestanden staat in voorbeeld.json ernaast; er wordt niets gewist.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), out = path.resolve(process.argv[2] ?? path.join(root, 'voorbeeld'));
const list = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'index.html', 'orders.html', 'scanner.html', 'css', 'js', 'vendor', 'legacy/scanner-silhouet.html'], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(f => f && fs.existsSync(path.join(root, f)));
for (const f of list) { const to = path.join(out, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(root, f), to); }
const about = 'Ontwerpprogramma voor individuele afdruklepels, beetplaten en gebitsprotheses, plus een pagina om een gipsmodel te scannen met alleen een film van de telefoon, of met telefoon en lijnlaser. Je opent een scan (STL, PLY of OBJ), kiest wat je wilt maken, bekijkt het werkstuk in 3D, past het aan en bewaart het als STL. Donker scherm met een 3D-venster; tandtechnische CAD in de browser.';
const page = path.join(out, 'index.html'), s = fs.readFileSync(page, 'utf8'); fs.writeFileSync(page, s.replace(/ <a href="scan-lab\/[^>]*>Scanlab<\/a>[^<]*(?=<\/p>)/, '').replace(/(<title>[^<]*<\/title>)/, `$1\n<meta name="claude:search" content="${about}">`).replace(/\s*<p class="sub">Vorige versie: <a href="legacy\/v52\.html"[\s\S]*?<\/p>/, ''));
const size = list.reduce((a, f) => a + fs.statSync(path.join(out, f)).size, 0); fs.writeFileSync(`${out}.json`, JSON.stringify(list.map(f => ({ as: f, path: path.join(out, f) }))));
console.log(`${list.length} bestanden, ${(size / 1048576).toFixed(1)} MB → ${out}`);
