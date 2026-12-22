# Kaart van de code

Gemaakt met `node scripts/kaart.mjs`; niet met de hand bewerken. Zoek hier de plek, open daarna alleen dat stuk.

## js/main.js per onderdeel

De interface van het ontwerpprogramma. Regelnummers horen bij deze versie.

- **82–135** algemene hulpmiddelen: `toast`, `status`, `busy`, `tick`, `download`, `result`
- **136–208** stappen: `buildSteps`, `chooseWorkFor`, `wrapLi`, `showStep`, `autoStep`, `updateDone`
- **209–234** opdrachtbon / FDI: `buildToothMap`, `updateTeethMap`
- **235–241** instellingen bewaren: `settings`, `applySettings`, `persist`
- **242–274** scan: `setScan`, `reopenContours`, `updateScanInfo`
- **275–589** vereenvoudigen (grote scans): `simplifyOptions`, `simplifyReport`, `reduceScan`, `ensureWorkableScan`, `autoSimplify`, `loadScanFile`, `snapshotAux`, `restoreAux`, `keepDesign`, `restoreDesign`, `transformScan`, `qaText`, `setCopySource`, `showCopyInfo`, `sourceKind`, `oppRim`, `sharedMidline`, `oppRimSetup`, `copySetupFromSource`, `setAntagonist`
- **590–622** weergave: `viewDir`, `setGroupOpacity`, `applyLayers`
- **623–647** modi en aanwijzen: `setMode`
- **648–723** omtrek bewerken met vinger of muis: zie steps/contour-tools.js: `snapToScan`, `dropPlate`, `finishContourEdit`, `endPointer`, `handleTap`
- **724–795** overlay en kleuren: `refreshOverlay`, `occlusalAxisCached`, `analysisChannel`, `refreshScanColors`, `refreshScanOutside`
- **796–836** analyse: `updateAxisInfo`, `computeFrame`, `updateLandmarkInfo`, `updateMarkInfo`
- **837–876** omtrek: `updateContourUI`, `contourError`, `contourAxis`, `closeContourFromAbove`, `surfaceFor`, `scanBase`
- **877–1118** v72: losse onderdelen (steg): `partBlocks`, `partsLoadedText`, `partSuffix`, `partNote`, `wallNote`, `teethClearOfParts`, `rimOverCap`, `partClear`, `scanDepthAt`, `surroundParts`, `updatePartsUI`, `setPartMode`, `tissueMakers`, `siLater`, `cleanIntersections`, `waxNote`, `fitCheck`
- **1119–1271** werkstukken: `conformTo`, `showPlate`, `syncPlateVisibility`, `clearPlates`, `plateSummary`, `plateLink`, `needFrame`, `buildLepel`, `buildBeet`
- **1272–1608** tandopstelling: `clearTeeth`, `teethSnapshot`, `applyTeethSnapshot`, `pushTeethHistory`, `invalidateTeethDependents`, `syncConceptUI`, `ensureAnatomy`, `ruleSetup`, `rimFitTeeth`, `rimFitNow`, `rimMeasure`, `currentArchFn`, `bearingSurface`, `crownNeed`, `buriedSevens`, `roomForTeeth`, `buildTeeth`, `renderToothList`, `selectTooth`, `setPrimary`, `setGizmo`, `contactText`, `freshSoup`, `splitOverBar`, `withCervix`, `teethWorldSoups`
- **1609–1876** prothesebasis: `plateSideDistance`, `runSteps`, `smoothCap`, `anatomicGingiva`, `trimRoots`, `engraveCode`, `buildBasis`
- **1877–1964** controle: `runChecks`
- **1965–2082** productie: `outputList`, `renderOutputs`, `stopPreview`, `downloadOutput`, `openPreview`, `shareOutputs`
- **2083–2115** project opslaan / openen: `projectData`
- **2116–2239** navigatie en sneltoetsen: `stepBy`, `noteAction`, `undoAny`, `stepUndo`, `syncUndoButtons`, `syncHeaderNav`, `syncWorkSteps`
- **2240–2352** anatomie & weefsel: `scanCaster`, `ensureFrame`, `runAnatomy`, `scanEndsAtEdge`, `edgeMode`, `edgeWanted`, `edgeContour`, `autoContour`
- **2353–2550** vrij bewerken (penselen): `fillSculptTargets`, `setSculptTool`, `sculptParams`, `updateSculptLabels`, `updateSculptInfo`, `sculptSync`, `sculptCommit`, `hitSculpt`, `sculptDown`, `sculptMove`, `sculptUp`, `showThickness`, `finishSculpt`
- **2551–2635** start: `applyScanEdit`, `cutFrame`, `handleParams`, `writeHandleParams`, `handleOpts`
- **2636–2678** ⚡ alles automatisch: `autoAll`, `autoAllInner`
- **2679–2792** 🧹 scan voorbereiden: `prepareScan`, `isTissueSide`, `finLine`, `partProtect`, `tidyOptions`, `tidyLine`
- **2793–2836** 🕯 was (ondersnijdingen opvullen, bewerkbaar): `ensureWax`, `showWax`, `waxChanged`, `waxBlockout`, `waxHit`, `waxDab`, `waxDown`, `waxMove`, `waxUp`

## Modules van het ontwerpprogramma

- **js/aes.js** (5 kB) WinZip-AES (AE-1/AE-2) ontsleuteling voor ZIP-methode 99. `expandKey`, `encryptBlock`, `ctrWinZip`, `decryptWinZip`
- **js/analysis.js** (16 kB) Scananalyse: occlusale as, automatische referentiepunten, ondersnijdingen. `vec`, `occlusalAxis`, `symmetryAxis`, `autoLandmarks`, `undercutMarks`, `planeFrom3`, `autoLandmarksRefined`
- **js/anatomy.js** (36 kB) Anatomische analyse van een tandeloze kaak. `ZONE`, `ZONE_LABEL`, `RULES`, `analyseArch`, `analyseJaw`, `trimCrestEnds`, `crestArch`, `toothOffsetRule`, `setupArch`, `fitDentition`, `FOLD_RULE_DEPTH`, `occlusalPlaneRule`, `staticsReport`, `DEFAULT_SULCUS` + 4
- **js/arrange.js** (30 kB) Rij-logica voor de tandopstelling. `ArchRow`, `rowState`, `extents`, `moveAlong`, `alignToRow`, `frontRelation`, `packRow`, `gapBetween`, `groupOf`, `morph`, `rotateLocal`, `contactMasks`, `crownDistance`, `contactPack` + 3
- **js/articulator.js** (5 kB) Virtuele half-instelbare articulator (Bonwill-driehoek, Balkwill-hoek). `ARTICULATOR_DEFAULTS`, `articulatorPoints`, `rigidFrom3`, `mandiblePose`, `excursionPoses`
- **js/biterim.js** (43 kB) v82: opstellen op een beetwal. `curveOf`, `surfacePoints`, `analyseRim`, `rimMidline`, `rimPlan`, `rimToothFit`, `rimSummary`, `splitJaws`, `analyseOppRim`, `rimDentitionFit`, `rimSymmetryAxis`
- **js/border.js** (24 kB) v72: scanrand strak maken, zoals een technicus een model bijwerkt. `removeFringes`, `fillNotches`, `nearNormals`, `fillInnerHoles`, `tidyBorder`
- **js/bvh.js** (11 kB) Statische BVH (bounding volume hierarchy) over de driehoeken van een soup, voor 'dichtstbijzijnd punt'-vragen. `pointTriangle2`, `TriBVH`, `bvhFor`
- **js/capsmooth.js** (6 kB) v75: kap over de steg als glad, afgerond lichaam, zoals een technicus hem in was zou boetseren. `smoothCapSteps`, `largestPart`
- **js/channel.js** (11 kB) v88: kanaal voor een steg (of een ander smal, steil uitgespaard deel) in de weefselzijde van een product. `flattenChannels`
- **js/construct.js** (17 kB) Parametrische constructies langs de tandboog. `biteRim`, `capUnderRim`, `gingivaBand`, `box`, `cylinder`, `trayHandle`, `HANDLE_DEFAULT`, `handlePath`, `handleGeometry`, `perforations`, `tissueStops`
- **js/contacts.js** (5 kB) Occlusale contacten tussen objecten (elementen onderling of element ↔ antagonistscan), in wereldcoördinaten, dus ook terwijl de articulator de onderkaak beweegt. `CONTACT_SCALE`, `contactColor`, `signedDistance`, `contactsFor`, `clearContacts`, `contactSummary`
- **js/contour-edit.js** (9 kB) Rekenkern voor het bewerken van een plaatomtrek. `pathLength`, `pointAt`, `resample`, `smooth`, `densify`, `nearestOnPath`, `spliceClosed`, `extendOpen`, `dragPoints`, `arcWeights`, `cleanStroke`, `isLoop`
- **js/contour.js** (17 kB) Plaatomtrek: punten op de scan, sluiten, zichtbaar oppervlak selecteren en exact uitsnijden. `validContour`, `editableOutline`, `roundTips`, `untangle`, `splitContour`, `cropSurface`, `ContourSet`
- **js/copysetup.js** (12 kB) v81: opstelling overnemen van een oude prothese (kopieprothese). `crownSamples`, `referenceOf`, `fitToReference`, `fitSteps`
- **js/crowns.js** (27 kB) Anatomische tandkronen volgens het leerboek (Wheeler's Dental Anatomy, 9e druk). `crownDimensions`, `anatomicTooth`
- **js/csg-async.js** (6 kB) v76: dezelfde booleaanse bewerkingen als csg.js, maar in een worker-thread (js/csg-worker.js), zodat de pagina blijft reageren. `unionSubtractClip`, `unionSubtractClipHealed`, `unionSubtract`, `selfIntersectionsAsync`, `simplifySoupAsync`, `extractIntaglioAsync`, `repairSelfIntersectionsAsync`, `removeFinsAsync`, `disableCsgWorker`
- **js/csg-worker.js** (4 kB) v76: zware bewerkingen (Manifold, vereenvoudigen, zelfdoorsnijding) in een eigen thread, zodat de pagina niet bevriest
- **js/csg.js** (14 kB) Booleaanse bewerkingen (vereniging/aftrekking) met de Manifold-bibliotheek (WebAssembly). `loadManifold`, `toManifold`, `fromManifold`, `unionSoups`, `clipToOutline`, `unionSubtract`, `unionSubtractClip`, `subtractSoups`, `subtractFirst`, `healedResult`, `heal`
- **js/decimate.js** (18 kB) Vereenvoudigen (decimeren) van een scan met een harde foutgrens. `SCAN_LIMIT`, `SCAN_TARGET`, `simplifyMesh`, `simplifySoup`, `simplifyText`
- **js/demo-dentate.js** (8 kB) Synthetische betande kaakscan (v69), intraoraal-achtig. `dentateJaw`
- **js/demo.js** (7 kB) Synthetische tandeloze bovenkaak voor demonstratie en tests. `demoJaw`, `demoAntagonist`, `anatomicJaw`
- **js/fins.js** (24 kB) v89: dunne vinnen van een product uit een weefselzijde halen. `findFins`, `removeFins`
- **js/gingiva.js** (25 kB) v74: anatomisch tandvlees voor een prothese, gemodelleerd zoals in was en als één gesloten lichaam berekend. `GINGIVA_TYPES`, `signedDistanceTo`, `signedDistanceToSheet`, `footprintFields`, `footprintDistance`, `gingivaSteps`
- **js/grind.js** (7 kB) Inslijpen: automatisch (penetraties met de antagonist wegnemen, centrisch en in de bewegingsbanen) en handmatig met een slijpkop (vinger of muis). `finishGeometry`, `grindStep`, `brush`, `geometrySnapshot`, `restoreGeometry`
- **js/handoff.js** (1 kB) Bestand doorgeven tussen pagina's (orderoverzicht → CAD) via IndexedDB; werkt ook voor grote STL's. `putHandoff`, `takeHandoff`
- **js/i18n-data.js** (200 kB) v71: woordenboek Nederlands → [English, Deutsch]
- **js/i18n.js** (14 kB) v71: taalkeuze Nederlands / English / Deutsch. `LANGS`, `getLang`, `locale`, `tr`, `t`, `setLang`
- **js/intaglio.js** (6 kB) Weefselzijde (binnenkant) uit een afgewerkt, gesloten product halen. `extractIntaglio`
- **js/isofield.js** (11 kB) v74: iso-oppervlak van een willekeurig veld (surface nets op een verspreid raster), zoals isosheet.js, maar met een functie in plaats van 'afstand tot de scan'. `isoField`, `isoFieldSync`, `taubin`
- **js/isosheet.js** (14 kB) Buitenkant van een plaat als iso-oppervlak (v69). `isoSurface`, `loftLoops`
- **js/label.js** (22 kB) v87: projectcode in de polijstzijde van de prothese graveren (identificatie van de prothese). `GLYPHS`, `labelFor`, `splitTwo`, `layoutText`, `strokeWidth`, `strokeLoops`, `loopArea`, `groupLoops`, `stampSoup`, `labelConfigs`, `findLabelSite`, `labelStamp`
- **js/library.js** (18 kB) Externe tandenbibliotheken (exocad-indeling). `classifyPath`, `parseToothBow`, `readLibraryZip`, `readLibraryFiles`, `setMeta`, `saveSets`, `listSets`, `loadSet`, `deleteSet`, `registerSet`, `prepareCrown`, `cutBelow`, `crownFor`, `hasTooth` + 3
- **js/mesh.js** (33 kB) Geïndexeerde mesh-algoritmes: lassen, randen, kwaliteit, reparatie, gaten dichten. `weld`, `toSoup`, `faceNormal`, `EdgeTable`, `edgeTable`, `edgeMap`, `boundaryLoops`, `rimDistances`, `loopLength`, `components`, `largestComponent`, `dropTissueIslands`, `quality`, `clean` + 13
- **js/meshcheck.js** (10 kB) Zelfdoorsnijding zoeken (v69): driehoeken van één gesloten mesh die elkaar snijden. `selfIntersections`, `repairSelfIntersections`
- **js/off.js** (3 kB) OFF-meshes lezen: ASCII "OFF" en "OFF BINARY". `parseOFF`
- **js/offset.js** (8 kB) Hulpfuncties voor de robuuste offset (v69). `adjacency`, `smoothVectors`, `reference`, `gaussLoop`, `loopArc`, `vertexNormalsInto`, `signedDistance`, `heightToLevel`
- **js/orders-ui.js** (18 kB) Orderoverzicht: inlezen, tonen, printsimulatie en overdracht naar het CAD-programma
- **js/orders.js** (20 kB) Orderoverzicht: 3Shape-exports (3ox / inf / stl / pts) inlezen, groeperen per patiënt en controleren. `PRODUCTS`, `stem`, `orderStem`, `partIndex`, `parseName`, `decodeText`, `parse3ox`, `parseInf`, `universalToFDI`, `jawOfTooth`, `teethFromText`, `parsePts`, `stlMetrics`, `classifyGeometry` + 6
- **js/parts.js** (37 kB) v72: losse onderdelen in een scan, zoals een steg op implantaten of een attachment. `splitParts`, `partZone`, `partDistance`, `footprintField`, `keepOutlineClear`, `barBlocks`, `wallAroundRelief`
- **js/prep.js** (15 kB) Scan voorbereiden: analyseren, repareren, artefacten verwijderen en ontbrekende randdelen aanvullen. `analyzeScan`, `repairScan`, `extendBorder`, `keepComponentNear`
- **js/preview.js** (9 kB) v72: 3D-voorbeeld van het STL-bestand, zoals het geëxporteerd wordt. `openStlPreview`
- **js/scan-edit.js** (13 kB) Scanbewerking (rekenkern, zonder interface). `triCount`, `insidePolygon`, `lassoMask`, `sphereMask`, `countMask`, `invertMask`, `deleteMask`, `deleteMaskClean`, `faceLabels`, `keepLargest`, `planeCut`, `smoothMask`, `closeHoles`, `smoothOutline` + 1
- **js/sculpt.js** (8 kB) Vrij bewerken van een werkstuk (zoals de wasmes-/freeform-tools in 3Shape en penselen in Photoshop). `TOOLS`, `Sculpt`
- **js/setup-tools.js** (46 kB) Opstelgereedschap (v65): tandenbibliotheek importeren, beide kaken opstellen, selecteren per element/groep/kaak, slepen met de vinger terwijl de rij zich aanpast, naast elkaar zetten, morphen, draaien, live contactkleuren,. `geometryFromMesh`, `toothGeometry`, `geometrySoup`, `initSetupTools`
- **js/setup.js** (13 kB) Tandopstelling in 3D: boogframe uit referentiepunten, plaatsing volgens opstelconcept, automatische occlusie. `CONCEPTS`, `archFrame`, `defaultFrame`, `framePoint`, `frameBuccal`, `placeTeeth`, `autoOcclude`, `contactMap`, `clearContactMap`
- **js/shell.js** (46 kB) Scanvolgende plaat: offset van een open kaakoppervlak tot een gesloten schaal. `shell`, `shellAsync`, `unfoldRings`, `blockout`
- **js/sockets.js** (11 kB) v85: losse elementen in sockets basaal aanpassen aan de kam (zoals 'Under teeth min. `floorBlock`, `trimToFloor`, `crownClearance`, `roomPlan`
- **js/stl.js** (4 kB) STL lezen en schrijven. Eén implementatie voor het hele programma. `MAX_TRIANGLES`, `isBinarySTL`, `parseSTL`, `writeSTL`, `concatSoups`, `soupBounds`, `toBase64`, `fromBase64`
- **js/teeth.js** (10 kB) Eigen parametrische tandenbibliotheek (geen gelicentieerde fabrikantvormen). `FDI_UPPER`, `FDI_LOWER`, `isUpper`, `isRightSide`, `toothType`, `validFDI`, `toothDimensions`, `makeTooth`, `archPoint`, `polylineArch`, `offsetArch`, `formArch`, `layoutArch`
- **js/trim.js** (26 kB) Exact uitsnijden van een scan langs een omtreklijn, geprojecteerd langs de insteekas (occlusale as). `axisBasis`, `outlinePolygon`, `PolygonField`, `scanTopology`, `trimByOutline`, `trimByEdge`, `resampleLoop`, `pushOutline`
- **js/unzip.js** (4 kB) Minimale ZIP-lezer (stored + deflate) via de ingebouwde DecompressionStream, met ZIP64 en WinZip-AES (methode 99). `zipSource`, `listZip`, `readZipEntry`
- **js/version.js** (0 kB) Eén plek voor het versienummer. `VERSION`
- **js/viewer.js** (25 kB) 3D-werkruimte op basis van Three.js, met BVH-versnelde selectie en een face-ID-buffer voor zichtbaarheid. `COLORS`, `Viewer`, `pointInPolygon`, `makePolyline`, `makeDots`, `makeFatLine`, `makeRoundDots`, `makeMesh`
- **js/wax.js** (9 kB) Waslaag: ondersnijdingen opvullen langs de insteekas (uitblokken) als bewerkbare laag boven de scan. `WaxLayer`
- **js/zip.js** (2 kB) Minimale ZIP-schrijver (opslaan zonder compressie), zodat meerdere STL's in één download passen. `crc32`, `makeZip`

## Stappen en bediening

- **js/steps/contour-tools.js** (19 kB) Stappen Lepel / Beetplaat / Basis — de plaatomtrek bewerken met vinger of muis (interface). `initContourTools`
- **js/steps/handle-tools.js** (8 kB) v72: handvat vormen met de vinger of de muis, direct in het 3D-beeld (stap Lepel en Beetplaat). `initHandleTools`
- **js/steps/scan-tools.js** (10 kB) Stap "Scan & mesh" — interactieve scanbewerking (interface). `initScanTools`

## Tests en hulpmiddelen

- **tests/blade.mjs** (7 kB) Testhulp (v89): een dun flapje van een product in een open oppervlak zetten, zoals dat bij het halen van de weefselzijde meekomt (intaglio.js neemt dan beide kanten mee). `insertBlade`, `gridSheet`
- **tests/run.mjs** (181 kB) Headless tests (Node 20+): node tests/run.mjs (--snel, --alleen=<tekst>, --taken=<n>; zie tests/verdeel.mjs) Dekken de rekenmodules die in v61 zijn toegevoegd of op echte scans zijn aangepast
- **tests/setup.mjs** (1 kB) v92: de tests gebruiken three uit vendor/
- **tests/verdeel.mjs** (4 kB) v92: tests verdelen over de rekenkernen. `isChild`, `claim`, `report`, `finish`, `runParallel`
- **tests/browser/e2e.mjs** (16 kB) v73: end-to-end in Chrome (Playwright)
- **tests/browser/make-cases.mjs** (9 kB) v73: synthetische testscans: demo-onderkaak en -bovenkaak met een gefreesde steg op implantaten, ook met een scan die vlak naast de steg ophoudt, een inham onder de steg, of een scan die onder én naast de steg ontbreekt
- **scripts/controle.mjs** (4 kB) v92: alles nalopen vóór oplevering, in één opdracht
- **scripts/i18n-build.mjs** (2 kB) Gebruik: node scripts/i18n-build.mjs Leest de vertalingen in i18n/*.txt (regel
- **scripts/kaart.mjs** (3 kB) v92: schrijft docs/KAART.md: wat staat waar in de code (per module de eerste regel en de functies die hij aanbiedt, voor js/main.js ook elk onderdeel met regelnummers). `map`
- **scripts/stamp.mjs** (2 kB) Gebruik: node scripts/stamp.mjs Schrijft in index.html en orders.html een import-map waarin elke module een ?v=<versie> krijgt. `importMap`
- **scripts/versie.mjs** (1 kB) v92: nieuwe versie klaarzetten in één opdracht
