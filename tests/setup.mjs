// v92: de tests gebruiken three uit vendor/. Node zoekt 'three' in node_modules; die verwijzing maakt dit bestand zelf,
// zodat `node tests/run.mjs` meteen werkt na een verse kopie (geen npm install nodig).
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), dir = path.join(root, 'node_modules/three');
if (!fs.existsSync(path.join(dir, 'package.json'))) {
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['three.module.js', 'three.core.js']) {
    const to = path.join(dir, f); fs.rmSync(to, { force: true });
    try { fs.symlinkSync(`../../vendor/${f}`, to); } catch { fs.copyFileSync(path.join(root, 'vendor', f), to); } // Windows zonder rechten: kopie
  }
  fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"three","type":"module","exports":"./three.module.js"}');
}
