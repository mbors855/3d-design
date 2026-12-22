// v92: overzicht in de volledige bediening. Elk onderdeel van een stap (een kopje met alles eronder) is in- en uit te
// klappen; wat je vaak nodig hebt staat open, de rest is één tik weg. De stand wordt per onderdeel onthouden
// (localStorage 'ddcad.open'; de waarde 'alles' houdt alles open, voor de tests). Op de telefoon zitten de knoppen van de
// bovenbalk in één menu, zodat het beeld groot blijft.
const KEY = 'ddcad.open';
const OPEN = new Set(['Elementen (FDI)', 'Steg en andere onderdelen', 'Scan bewerken', 'Scan voorbereiden', 'Kamlijn-referentiepunten', 'Anatomie & weefsel', 'Selecteren en slepen']);
const label = t => t.replace(/[^\p{L}\p{N}&()/:.,\- ]+/gu, '').replace(/\s+/g, ' ').trim();

export function initPanels({ $ }) {
  let saved = {}, all = false;
  try { const v = localStorage.getItem(KEY); if (v === 'alles') all = true; else saved = JSON.parse(v || '{}') || {}; } catch { saved = {}; }
  const keep = (id, open) => { if (all) return; saved[id] = open; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* geen opslag */ } };
  const bind = (d, id, def) => { d.open = all || (saved[id] ?? def); d.addEventListener('toggle', () => keep(id, d.open)); };
  for (const panel of document.querySelectorAll('#right .panel')) {
    for (const h of [...panel.children].filter(e => e.tagName === 'H4')) {
      const d = document.createElement('details'), s = document.createElement('summary'), name = label(h.textContent); d.className = 'sect';
      s.append(...h.childNodes); d.append(s); let n = h.nextElementSibling; h.replaceWith(d);
      while (n && n.tagName !== 'H4' && !n.hasAttribute('data-buiten')) { const next = n.nextElementSibling; d.append(n); n = next; }
      bind(d, `${panel.dataset.panel}:${name}`, OPEN.has(name));
    }
    for (const d of panel.querySelectorAll('details.sect[data-naam]')) bind(d, `${panel.dataset.panel}:${d.dataset.naam}`, false);
  }
  // menu van de bovenbalk (telefoon, en in de eenvoudige bediening overal)
  const btn = $('menuBtn'), menu = $('headerMenu');
  const toggle = on => { menu.classList.toggle('open', on); btn.setAttribute('aria-expanded', String(on)); };
  btn.onclick = e => { e.stopPropagation(); toggle(!menu.classList.contains('open')); };
  document.addEventListener('click', e => { if (!menu.contains(e.target) || e.target.closest('button, a, label')) toggle(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false); });
}
