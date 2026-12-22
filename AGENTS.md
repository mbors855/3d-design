# Werken aan Digital Denture CAD

Voor Claude, ChatGPT/Codex en iedereen die meebouwt. Lees dit eerst; het kost een minuut en bespaart een uur.

## Regels van de eigenaar (gaan boven alles)

- **Alleen de eigenaar merget.** Pushen mag alleen als hij dat uitdrukkelijk zegt.
- **Geen patiëntgegevens**: geen namen (ook niet als ze in een gescande prothese gegraveerd staan), geen echte scans, geen orderbestanden in de repo, in notities of in samenvattingen. Verzin namen voor tests.
- Meld eerlijk wat niet getest is. "In Chrome getest" is iets anders dan "op een patiënt gepast".
- Antwoord in kort, gewoon Nederlands.

## Zo gaat een versie

1. Begin vanaf de nieuwste versie: `git fetch`, kijk naar `main` én naar open pull requests. Werk dat nergens op GitHub staat is al eens verloren gegaan.
2. Eigen tak: `claude/v93` of `codex/v93`. Eén onderwerp per versie.
3. `node scripts/versie.mjs 93` zet het nummer overal en maakt een kop in `CHANGELOG.md`.
4. Zoek in `docs/KAART.md` welk bestand je nodig hebt; lees niet de hele repo. `js/main.js` is groot: de kaart geeft de regels.
5. Tijdens het werk: `npm run snel` en `node tests/run.mjs --alleen='v93|rand'`. In Chrome één geval: `ONLY='^A_' node tests/browser/e2e.mjs`.
6. Klaar: `npm run controle` moet groen zijn; bij wijzigingen aan rekenwerk of hoofdscherm `npm run controle -- --alles`. Wijkt een geval bedoeld af van het ijkpunt, controleer de schermafdruk en schrijf het ijkpunt opnieuw met `IJKEN=1`.
7. Vul `CHANGELOG.md` in: wat merkt de gebruiker, wat is gemeten (getallen), wat kan nog niet.
8. Laat hem de versie zelf proberen: `node scripts/voorbeeld.mjs` maakt een map met alleen het programma, voor een besloten voorbeeldpagina (kan Claude maken).
9. Vraag of je mag pushen: eigen tak + pull request.

## Zo zit het in elkaar

- Gewone JavaScript-modules, geen bouwstap, geen pakketten van buiten; three.js, three-mesh-bvh en manifold-3d staan in `vendor/`.
- Drie pagina's: `index.html` (`js/main.js`, eenvoudige bediening in `js/ui/`), `scanner.html` (`js/scan/`), `orders.html` (`js/orders*.js`).
- Een oppervlak is een *soup*: `Float32Array`, 9 getallen per driehoek, in mm. Reken in een worker (`js/csg-worker.js`, `js/scan/werker.js`) als het langer dan ± 0,1 s duurt: de pagina moet blijven reageren.
- Scanpunten worden nooit verschoven. Wat is aangevuld, wordt gemeld.

## Valkuilen

- **Elke zichtbare tekst** staat in het Nederlands in de code en met Engels en Duits in `i18n/*.txt` (`NL ⟫ EN ⟫ DE`, getallen als `{0}`). Daarna `node scripts/i18n-build.mjs`. De tests vinden ontbrekende teksten.
- **Rechts en links** zijn die van de patiënt. In het boogframe (`archFrame` in `js/setup.js`) wijst X naar patiënt-links; occlusaal bekeken met het front boven staat 1x links in beeld (bovenkaak) en 4x rechts (onderkaak). Demokaken zijn symmetrisch: een verwisseling valt daarop niet op. Tot v92 stond het verkeerd om.
- **Ids in `index.html` blijven bestaan**: instellingen en tests hangen eraan.
- **Instellingen:** `data-persist` in `index.html` is een voorkeur van het toestel, `data-case` hoort bij één patiënt (in het project, bij een nieuwe scan weer op de beginwaarde). Tandmaat en beethoogte zijn `data-case`.
- **Geen versienummers met de hand** in import-maps; `scripts/stamp.mjs` doet dat (zit in `versie.mjs`).
- Eenvoudige bediening: één vraag per scherm, knoppen minstens 40 px hoog, de hoofdknop altijd in beeld. `tests/browser/bediening.mjs` en `tests/browser/scanner.mjs` lopen dat na op telefoonformaat.
- Nieuwe meldingen in gewone taal, met wat de gebruiker nu moet doen. Geen foutcodes.
- Voeg geen tweede versie van een bestaand onderdeel toe. Vervang het, en zet het oude hooguit in `legacy/`.
