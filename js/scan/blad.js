// v92: het scanblad van de lijnscan: een draaischijf waar het model op staat en een wandkaart erachter, allebei met
// merktekens. Uit de merktekens volgen in elk beeld de maat (mm), de stand van de camera en de draaiing van de schijf; de
// laserlijn op schijf en wand geeft het laservlak. Maten in mm. Schijf: x/y in het vlak, z omhoog. Wand: x rechts, y omhoog
// langs de kaart, z naar de camera.
export const CODES = [15809, 28738, 55977, 8689, 53724, 3495, 65107, 39628, 25067, 59145, 20446, 41430, 60237, 17079, 21603, 7979, 11770, 28805, 44319, 25730, 11468, 62109, 8469, 57445, 13038, 12243, 653, 21984, 34293, 11057];
export const DISC = { radius: 72, ring: 63, size: 12, count: 16, free: 50 }; // free: hier binnen staat het model
export const WALL = { width: 184, height: 134, size: 16 };
// merktekens: { id, on: 'disc' | 'wall', c: [vier hoeken in mm, met de klok mee vanaf linksboven van het teken] }
export const MARKERS = (() => {
  const out = [];
  for (let k = 0; k < DISC.count; k++) {
    const a = 2 * Math.PI * k / DISC.count, r = [Math.cos(a), Math.sin(a)], t = [-r[1], r[0]], h = DISC.size / 2; // bovenkant van het teken wijst naar buiten
    out.push({ id: k, on: 'disc', c: [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([o, s]) => [DISC.ring * r[0] + h * (o * r[0] + s * t[0]), DISC.ring * r[1] + h * (o * r[1] + s * t[1]), 0]) });
  }
  const at = []; for (const x of [-80, 80]) for (const y of [14, 40, 66, 92, 118]) at.push([x, y]); for (const x of [-40, 0, 40]) at.push([x, 118]);
  at.forEach(([x, y], i) => { const h = WALL.size / 2; out.push({ id: DISC.count + i, on: 'wall', c: [[x - h, y + h, 0], [x + h, y + h, 0], [x + h, y - h, 0], [x - h, y - h, 0]] }); });
  return out;
})();
export const BY_ID = new Map(MARKERS.map(m => [m.id, m]));
// zwart op dit punt van het blad? (u,v) in [0,1] binnen het teken, v naar beneden: rand van één vakje, dan 4 × 4 bits
export function inkAt(id, u, v) { const x = Math.floor(u * 6), y = Math.floor(v * 6); if (x < 0 || y < 0 || x > 5 || y > 5) return false; if (x === 0 || y === 0 || x === 5 || y === 5) return true; return !(CODES[id] >> ((y - 1) * 4 + (x - 1)) & 1); }


// Het scanblad als PDF (twee A4-bladzijden): zo print elke telefoon of computer hem op ware grootte. Vlakken en lijnen als
// echte vectoren, tekst in Helvetica. T vertaalt de paar woorden erop.
export function sheetPDF(T = s => s) {
  const num = v => (+v.toFixed(3)).toString(), esc = t => t.replace(/[\\()]/g, '\\$&').replace(/[^\x00-\xff]/g, c => ({ '–': '-', '’': "'" })[c] ?? '?');
  const ink = (m, ox, oy) => { // zwarte vakjes van een merkteken, per rij aaneengesloten (geen naden)
    const [a, b, , d] = m.c, P = (u, v) => `${num(ox + a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v)} ${num(oy + a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v)}`; let s = '';
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { if (!inkAt(m.id, (x + 0.5) / 6, (y + 0.5) / 6)) continue; let e = x; while (e < 6 && inkAt(m.id, (e + 0.5) / 6, (y + 0.5) / 6)) e++; s += `${P(x / 6, y / 6)} m ${P(e / 6, y / 6)} l ${P(e / 6, (y + 1) / 6)} l ${P(x / 6, (y + 1) / 6)} l h\n`; x = e; }
    return s + 'f\n';
  };
  const circle = (x, y, r) => { const k = 0.5523 * r; return `${num(x + r)} ${num(y)} m ${num(x + r)} ${num(y + k)} ${num(x + k)} ${num(y + r)} ${num(x)} ${num(y + r)} c ${num(x - k)} ${num(y + r)} ${num(x - r)} ${num(y + k)} ${num(x - r)} ${num(y)} c ${num(x - r)} ${num(y - k)} ${num(x - k)} ${num(y - r)} ${num(x)} ${num(y - r)} c ${num(x + k)} ${num(y - r)} ${num(x + r)} ${num(y - k)} ${num(x + r)} ${num(y)} c S\n`; };
  // breedte van de tekst schatten (Helvetica: gemiddeld 0,5 em) om te centreren
  const W = { i: .22, l: .22, j: .22, t: .28, f: .28, r: .33, ' ': .28, '.': .28, ',': .28, ':': .28, m: .83, w: .72, M: .83, W: .94, '%': .89 }, width = (t, s) => [...t].reduce((a, c) => a + (W[c] ?? (/[A-ZÄÖÜ]/.test(c) ? .69 : .55)), 0) * s;
  const text = (t, y, size, font = 'F1') => `BT /${font} ${size} Tf ${num(105 - width(t, size) / 2)} ${num(y)} Td (${esc(t)}) Tj ET\n`;
  const ruler = y => `0.35 w 55 ${y} m 155 ${y} l S\n${Array.from({ length: 11 }, (_, i) => `${55 + 10 * i} ${y - (i % 10 ? 1.5 : 3)} m ${55 + 10 * i} ${y + (i % 10 ? 1.5 : 3)} l S\n`).join('')}${text(T('Meet na: deze lijn moet precies 100 mm zijn'), y - 8, 3.8)}${text(T('Print op 100 %, zonder aanpassen aan de pagina.'), y - 17, 4.4, 'F2')}`;
  const cx = 105, cy = 190, wy = 130;
  const pages = [
    `${text(T('Scanblad 1 van 2: draaischijf'), 280, 5.6, 'F2')}${MARKERS.filter(m => m.on === 'disc').map(m => ink(m, cx, cy)).join('')}0.35 w [2.4 1.2] 0 d ${circle(cx, cy, DISC.radius)}[] 0 d 0.7 G 0.25 w ${circle(cx, cy, DISC.free - 4)}${cx - 4} ${cy} m ${cx + 4} ${cy} l S ${cx} ${cy - 4} m ${cx} ${cy + 4} l S 0 G\n${text(T('Knip de cirkel uit en plak hem op karton. Zet het model in het midden.'), 106, 4.2)}${ruler(84)}`,
    `${text(T('Scanblad 2 van 2: wandkaart'), 280, 5.6, 'F2')}${MARKERS.filter(m => m.on === 'wall').map(m => ink(m, cx, wy)).join('')}0.35 w [2.4 1.2] 0 d ${cx - WALL.width / 2} ${wy} ${WALL.width} ${WALL.height} re S [] 0 d\n${text(T('Plak de kaart vlak op een doos en zet hem rechtop achter de schijf.'), 106, 4.2)}${ruler(84)}`,
  ].map(c => `q 2.834646 0 0 2.834646 0 0 cm 1 J\n${c}Q`);
  const objs = ['<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>', '<< /Type /Pages /Kids [5 0 R 7 0 R] /Count 2 >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  pages.forEach((c, i) => objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + 2 * i} 0 R >>`, `<< /Length ${c.length} >>\nstream\n${c}\nendstream`));
  let out = '%PDF-1.4\n'; const at = []; objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; }); const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Uint8Array.from(out, c => c.charCodeAt(0));
}
