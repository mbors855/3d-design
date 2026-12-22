// v92: een bestand bewaren, op één plek voor alle pagina's. Gewoon downloaden, of in een voorbeeldpagina (artifact in de
// Claude-app) via de bewaarvraag van die pagina: daar zijn downloads, het deelmenu en de camera geblokkeerd.
export const PREVIEW = !!globalThis.claude?.use;
const slot = PREVIEW ? globalThis.claude.use('downloads').catch(() => null) : null;
// Geeft de bestandsnaam terug als het bewaard is, null als de gebruiker nee zei. Buiten een voorbeeldpagina gebeurt het
// klikken meteen (moet binnen de tik van de gebruiker).
export function saveFile(data, name, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  if (PREVIEW) return slot.then(d => { if (!d) throw Object.assign(Error('geen downloads'), { code: 'unavailable' }); return d.save({ filename: name, data: blob }); }).then(() => name, e => { if (e?.code === 'declined') return null; throw e; });
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); return Promise.resolve(name);
}
