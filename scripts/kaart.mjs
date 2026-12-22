// v92: schrijft docs/KAART.md: wat staat waar in de code (per module de eerste regel en de functies die hij aanbiedt, voor
// js/main.js ook elk onderdeel met regelnummers). Bedoeld voor wie snel de juiste plek zoekt, mens of AI: één korte
// pagina in plaats van honderden kB code lezen.   node scripts/kaart.mjs
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), kb = s => `${Math.round(s.length / 1024)} kB`;
const list = d => fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d)).filter(f => /\.m?js$/.test(f)).sort().map(f => `${d}/${f}`) : [];
// eerste zin van het commentaar bovenaan (over meerdere regels)
function intro(src) {
  const L = src.split('\n'), out = []; let i = 0; while (i < 4 && !/^\/\//.test(L[i] ?? '')) i++;
  for (; /^\/\//.test(L[i] ?? ''); i++) { out.push(L[i].replace(/^\/\/ ?/, '')); if (/[.:]$/.test(L[i].trim()) || out.join(' ').length > 220) break; }
  const t = out.join(' ').replace(/\s+/g, ' ').trim(), m = /^(.{30,}?[.:])(\s|$)/.exec(t); return (m ? m[1] : t).replace(/[:.]$/, '');
}
const exportsOf = src => [...src.matchAll(/^export (?:async )?(?:function\*?|class|const|let) ([A-Za-z0-9_$]+)/gm)].map(m => m[1]);
export function map() {
  const out = ['# Kaart van de code', '', 'Gemaakt met `node scripts/kaart.mjs`; niet met de hand bewerken. Zoek hier de plek, open daarna alleen dat stuk.', ''];
  const block = (title, files) => {
    out.push(`## ${title}`, '');
    for (const f of files) { const s = read(f); if (/i18n-data|vendor/.test(f)) { out.push(`- **${f}** (${kb(s)}) ${intro(s)}`); continue; } const e = exportsOf(s); out.push(`- **${f}** (${kb(s)}) ${intro(s)}${e.length ? `. \`${e.slice(0, 14).join('`, `')}\`${e.length > 14 ? ` + ${e.length - 14}` : ''}` : ''}`); }
    out.push('');
  };
  const main = read('js/main.js').split('\n');
  out.push('## js/main.js per onderdeel', '', 'De interface van het ontwerpprogramma. Regelnummers horen bij deze versie.', '');
  const secs = []; main.forEach((l, i) => { const m = /^\/\/ -{4,} (.+?) -{4,}/.exec(l); if (m) secs.push({ t: m[1], a: i + 1, fn: [] }); const f = /^(?:async )?function ([A-Za-z0-9_$]+)/.exec(l); if (f && secs.length) secs.at(-1).fn.push(f[1]); });
  secs.forEach((s, i) => { const b = (secs[i + 1]?.a ?? main.length + 1) - 1; out.push(`- **${s.a}–${b}** ${s.t}${s.fn.length ? `: \`${s.fn.join('`, `')}\`` : ''}`); });
  out.push('');
  block('Modules van het ontwerpprogramma', list('js').filter(f => f !== 'js/main.js')); block('Stappen en bediening', [...list('js/steps'), ...list('js/ui')]);
  if (list('js/scan').length) block('Scanprogramma', list('js/scan'));
  block('Tests en hulpmiddelen', [...list('tests'), ...list('tests/browser'), ...list('scripts')]);
  return out.join('\n');
}
if (process.argv[1] === new URL(import.meta.url).pathname) { fs.mkdirSync(path.join(root, 'docs'), { recursive: true }); const t = map(); fs.writeFileSync(path.join(root, 'docs/KAART.md'), t); console.log(`docs/KAART.md geschreven (${kb(t)}).`); }
