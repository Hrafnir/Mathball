# Mathball

[Spill Mathball på pedspill.no](https://pedspill.no/mathball/)

Mathball kombinerer lagpaintball med hoderegning. Spill i førsteperson med 2–8 spillere per rom eller velg **Enspiller** for å trene med sju boter.

## Spill sammen

1. Verten velger bane, kampform og matte i **Kampoppsett** før rommet opprettes.
2. Velg **Flerspiller**, skriv inn et kallenavn og velg **Opprett rom**. La «Fyll ledige plasser med boter» stå på for å spille fire mot fire. Slå det av for å spille med bare mennesker.
3. Del den sekssifrede romkoden eller trykk **Kopier lenke**. De andre skriver inn kallenavn og velger **Bli med**. Alle med koden kan bli med før kampstart, så del den bare med dem som skal spille.
4. Bruk **Bytt lag** om ønskelig. Hvert lag har fire plasser. Verten velger **Start kamp** når alle er klare. Når kampen er ferdig, kan dere spille en ny runde i samme rom.

Ved korte nettbrudd prøver spillet å koble til igjen. Serveren reserverer plassen i opptil 35 sekunder etter frakobling. Oppdater i samme fane hvis du trenger å laste siden på nytt.

## Før første kamp

Velg **Kampoppsett** for å tilpasse økten. Under **Matte** kan du kombinere seks kategorier med til sammen 1 273 ulike oppgaver. Vil du bare øve på 7-gangen, velger du **Fjern alle** og deretter **7×**. Lagre oppsettet før du starter en kamp eller oppretter et rom.

| Kategori | Eksempel | Antall |
| --- | --- | ---: |
| Multiplikasjon, 3- til 12-gangen | 7 × 8 | 120 |
| Addisjon til 20 | 8 + 7 | 190 |
| Subtraksjon fra tall til og med 20 | 16 − 9 | 210 |
| Divisjon uten rest | 24 ÷ 6 | 132 |
| Brøk av et tall | 3/4 av 20 | 171 |
| Algebra med én ukjent | x + 4 = 9 | 450 |

Alle svar er hele tall fra 0 til 144. I algebra skriver du verdien av x. Kategoriene du velger kommer omtrent like ofte. Hver elev får sin egen blanding.

- **Lagkamp** varer i 1, 3, 5 eller 10 minutter. Laget med flest treff vinner.
- **Sonekamp** går til 15, 30, 45 eller 60 poeng. Et lag får ett poeng per hele sekund det holder midtsonen uten motspillere der.
- **Banene** er Containerhavna, Furuskogen og Soltempelet. Velg bane med pilene i hovedmenyen eller i kampoppsettet.

Magasinet har ti skudd. Når det er tomt, kan du fortsatt bevege deg. Finn dekning og trykk **R** eller **Lad om** på skjermen. Svar riktig på én oppgave for å fylle magasinet. Hvis du blir truffet, må du løse fem oppgaver før du stiller i kø i fire sekunder. Feil svar gir et hint, og du får prøve igjen på samme oppgave.

Kampen fortsetter under omlading i begge spillmodusene. Blir du truffet mens du lader, erstattes oppgaven av de fem oppgavene for å komme tilbake i kampen. I enspiller venter botene og klokka mens du løser disse fem oppgavene. I flerspiller fortsetter kampen også etter treff og når kampmenyen er åpen.

## Kontroller

| Handling | Mus eller tastatur |
| --- | --- |
| Beveg deg | W A S D |
| Løp | Hold Shift |
| Se deg rundt | Mus eller piltaster |
| Skyt | Venstre museknapp eller mellomrom |
| Slå rødpunktsiktet av eller på | F eller høyreklikk |
| Len deg til venstre eller høyre | Hold Q eller E |
| Gå ned på huk eller reis deg | C |
| Lad om | R |
| Svar | Skriv tallet og trykk Enter |
| Kampmeny i flerspiller, pause i enspiller | Esc eller P |
| Fullskjerm | G i kamp eller knappen i menyen |

På en datamaskin kan du spille med tastaturet alene. Klikk på banen for å aktivere mus eller styreflate. Når du sitter på huk, er du lavere og beveger deg saktere. Du kan lene deg rundt et hjørne og skyte fra den nye posisjonen. Motspillere kan treffe den delen av kroppen du viser.

### iPad

Hold gjerne iPaden liggende. Styr med venstre tommel og dra med høyre for å se deg rundt. Hold **Skyt** inne og dra på knappen for å skyte mens du sikter. Trykk én gang på **Sikt**, **Huk**, **Løp**, **Len V** eller **Len H** for å aktivere, og en gang til for å slå av. En aktiv knapp blir turkis. Trykk **Lad om** når du er i dekning. Bruk tallpanelet og trykk **Svar**.

Spillet krever WebGL 2. Velg lav grafikk i innstillingene ved behov.

## Lagring

Innstillinger, kallenavn og samlet framgang lagres lokalt i nettleseren per nettsted. Elever som bruker samme nettleserprofil deler framgang. Bruk et fiktivt kallenavn. Spillet har ingen elevkontoer, ekstern resultatdatabase eller annonser.

I flerspiller ser de andre spillerne kallenavnet ditt. Spillserveren holder rom, kamp og svarstatistikk i minnet. Bare du får se dine oppgaver og tilbakemeldinger. En nøkkel i fanens øktlager brukes ved gjenoppkobling. Tomme rom slettes, og venterom stenges etter 20 minutter uten aktivitet.

## Lokal utvikling

Bruk Node.js 24. Kjør `npm ci`, `npm test`, `npm run build` og `npm start`. Åpne [lokal Mathball](http://127.0.0.1:4180/mathball/) i to faner for å prøve flerspiller. Bygg på nytt og start serveren på nytt etter endringer. `npm run dev` starter bare Vite for arbeid med klienten.

Installer Chromium med `npx playwright install chromium` og kjør `node scripts/check-browser.mjs` etter bygging for å teste to spillere på en midlertidig lokal server. Testen kontrollerer blant annet lagbytte, gjenoppkobling, sikte, treff, svar og retur til banen. For å prøve nettbrettvisningen lokalt, kjør `npx playwright install webkit` og `node scripts/check-touch.mjs`. Kjør `ENGINE=chromium node scripts/check-touch.mjs` for å teste flere fingre samtidig.

## Drift

Spillserveren simulerer kampene 60 ganger i sekundet og sender 20 oppdateringer i sekundet per spiller via WebSocket. Den avgjør treff, poeng, ammunisjon og mattesvar. Nettleseren beregner egen bevegelse mellom oppdateringene.

Etter `npm ci` og `npm run build` kan tjenesten bygges med Docker Compose. Dockerfile bruker produksjonsbygget og den låste versjonen av ws. Tilpass `ORIGIN` i compose.yaml til nettstedet. Bruk HTTPS og send både /mathball/ og /mathball/ws til samme tjeneste. [Ruten for Caddy](deploy/mathball.caddy) hører hjemme i domenets nettstedblokk. Sjekk /mathball/ready etter oppstart. En omstart av spilltjenesten avslutter åpne rom.

GitHub Actions tester, bygger og publiserer [kopien på GitHub Pages](https://hrafnir.github.io/Mathball/) ved endringer på main. Der åpner **Flerspiller** spillet på pedspill.no. Spillserveren oppdateres separat.

Grafikken i kamp er bygget med Three.js. [Illustrasjon og logo](ART.md) er laget med Imagegen. Forhåndsvisningene er gjengitt fra 3D-banene. Skrifttypene Barlow og Barlow Condensed distribueres via Fontsource. Ikonene kommer fra Lucide.
