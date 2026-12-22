# Digital Denture CAD

Browserprototype voor het ontwerpen van individuele lepels, beetplaten en prothesen op 3D-scans (STL), plus een orderoverzicht voor 3Shape-exports.

> Prototype · niet klinisch gevalideerd · niet voor productie zonder controle in slicer/CAM en door een tandtechnicus.

## Openen

Het programma gebruikt JavaScript-modules en heeft dus een webserver nodig (dubbelklikken op `index.html` werkt niet).

- **Online:** GitHub Pages van deze repository.
- **Lokaal:** `python3 -m http.server 8000` in deze map en open `http://localhost:8000`.

## Onderdelen

| Pagina | Wat |
|---|---|
| `index.html` | CAD: opdrachtbon → scan → analyse → lepel / beetplaat → opstelling → basis → controle → productie |
| `orders.html` | Orderoverzicht: 3Shape-export (ZIP of losse .3ox/.inf/.stl/.pts) inlezen, controleren, printsimulatie, naamgeving |

## Tests

```bash
mkdir -p node_modules/three && ln -sf ../../vendor/three.module.js node_modules/three/three.module.js && ln -sf ../../vendor/three.core.js node_modules/three/three.core.js && printf '{"name":"three","type":"module","exports":"./three.module.js"}' > node_modules/three/package.json
node tests/run.mjs
```

In Chrome (v73, met Playwright; geen webserver nodig): testscans met een steg maken en ⚡ Alles automatisch per geval doorlopen. Per geval: gesloten, niet-manifold, losse delen, overlapjes, de meldingen en een schermafdruk (in `tests/browser/out/`).

```bash
node tests/browser/make-cases.mjs
node tests/browser/e2e.mjs                 # alle gevallen uit tests/browser/cases.json
ONLY='^A_' node tests/browser/e2e.mjs      # alleen een deel
```

Rekenmodules zonder browser (Node 20+; `three` wordt uit `vendor/` geladen via `node_modules/three`, zie hieronder): naamherkenning, OFF/eoff, WinZip-AES, bibliotheek sluiten en spiegelen, ideale standen, rij aansluiten ≤ 0,05 mm, articulatorbewegingen, inslijpen, 3ox/inf, controles, printsimulatie, ZIP, randopschoning, schaal, weefselzijde, kamlijn.

Validatie van versie 61 op een echte lab-export (51 STL-bestanden, 3Shape DentalDesigner + losse beetwallen):

- weefselzijde + nieuwe plaat: **39/39 gesloten**, 1–4 s per product;
- beetplaten vergeleken met het 3Shape-origineel: mediaan **0,04–0,13 mm** afwijking van de buitenvorm, wand 2,0 mm (p1 ≥ 1,94 mm);
- beetwal op echte scans: 33/39 volledig schoon, 6 gesloten met enkele niet-manifold randen (melding in het programma);
- handvat op 12 echte lepels: 12/12 schoon;
- penselen: toevoegen, wegnemen, gladmaken, verschuiven, pasvlak beschermd, gesloten na bewerken, ongedaan maken;
- anatomie op de demo-kaken: plooi binnen 1 mm, alle frenula en de tongriem gevonden, torus herkend, omtrek geldig;
- browser-doorloop (Chrome, desktop + mobiel, incl. penselen, anatomie, automatische omtrek, scan aanpassen, STL-voorbeelden): 40/40.

## Structuur

```
index.html, orders.html     pagina's
css/                        opmaak
js/main.js                  CAD-interface
js/orders.js, orders-ui.js  orderoverzicht (rekenwerk / interface)
js/intaglio.js              weefselzijde uit gesloten product
js/copysetup.js             opstelling overnemen van een oude prothese (kopieprothese, ICP op de kronen)
js/biterim.js               beetwal lezen (occlusievlak, walranden, wal of tanden) en opstellen op de wal
js/sculpt.js                penselen (vrij bewerken)
js/anatomy.js               plooi, frenula, omtrek, weefselzones, scan richting ideaal
js/shell.js, mesh.js, csg.js, construct.js, contour.js, analysis.js, setup.js, teeth.js
js/csg-worker.js, csg-async.js  zware bewerkingen (Manifold, vereenvoudigen, zelfdoorsnijding) in een eigen thread (v76)
js/prep.js                  scan voorbereiden (analyse, reparatie, aanvullen)
js/trim.js                  exacte uitsnede langs de omtrek (insteekas)
js/wax.js                   waslaag (ondersnijdingen), penselen
js/crowns.js                anatomische kronen (port van DentCraft, MIT/Apache-2.0)
js/gingiva.js               anatomisch tandvlees (veld: festoenen, papillen, juga, flens)
js/isofield.js              iso-oppervlak van een veld (surface nets, altijd gesloten), Taubin-gladmaken
js/capsmooth.js             gladde, afgeronde kap over de steg (veld)
js/library.js, off.js, aes.js  tandenbibliotheek importeren (exocad .eoff + ToothBow, ZIP/AES), op het apparaat bewaren
js/arrange.js               rij: boog, langs de boog schuiven, aansluiten, morphen, draaien
js/sockets.js               sockets basaal aanpassen aan de kam, ruimte boven de kam (v85–v86)
js/label.js                 projectcode graveren: enkellijnsletters, stempel, plek in verhemelte of linguaal (v87)
js/channel.js               kanaal voor een steg in een weefselzijde: platte kopie voor de analyse (v88)
js/setup-tools.js           opstelgereedschap: selectie, slepen, BK+OK, contact, articulator, inslijpen (UI)
js/contacts.js              getekende afstanden en contactkleuren
js/articulator.js           virtuele articulator (protrusie, laterotrusie, openen)
js/grind.js                 inslijpen (automatisch en slijpkop)
js/scan-edit.js             scanbewerking: lasso, gum, gladmaken, vlak afsnijden, losse delen, gaten (rekenkern)
js/steps/scan-tools.js      scanbewerking (interface)
js/version.js               versienummer (scripts/stamp.mjs zet het in de import-maps)
js/unzip.js, zip.js, handoff.js, stl.js, viewer.js
vendor/                     three.js, three-mesh-bvh, manifold-3d (WebAssembly)
tests/run.mjs               headless tests
tests/browser/              Chrome-tests (Playwright) en testscans met steg
legacy/v52.html             vorige versie (één bestand)
```
