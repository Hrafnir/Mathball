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

Velg **Kampoppsett** for å tilpasse økten. Under **Matte** kan du kombinere 3- til 12-gangen, addisjon og subtraksjon med svar fra 0 til 20. Vil du bare øve på 7-gangen, velger du «Fjern alle», trykker på 7 og slår av både addisjon og subtraksjon.

- **Lagkamp** varer i 1, 3, 5 eller 10 minutter. Laget med flest treff vinner.
- **Sonekamp** går til 15, 30, 45 eller 60 poeng. Et lag får ett poeng per hele sekund det holder midtsonen uten motspillere der.
- **Banene** er Containerhavna, Furuskogen og Soltempelet. Velg bane med pilene i hovedmenyen eller i kampoppsettet.

Magasinet har ti skudd. Ved omlading må du svare riktig på én oppgave. Hvis du blir truffet, må du løse fem oppgaver før du stiller i kø i fire sekunder. Feil svar gir et hint, og du får prøve igjen på samme oppgave.

I flerspiller fortsetter kampen mens du regner eller har kampmenyen åpen. Finn dekning før du lader om. Blir du truffet mens du lader, erstattes oppgaven av de fem oppgavene for å komme tilbake i kampen. I enspiller venter både botene og klokka mens du regner.

## Kontroller

| Handling | Mus eller tastatur |
| --- | --- |
| Beveg deg | W A S D |
| Løp | Hold Shift |
| Se deg rundt | Mus eller piltaster |
| Skyt | Venstre museknapp eller mellomrom |
| Bruk rødpunktsiktet med lett zoom | Hold høyre museknapp |
| Lad om | R |
| Svar | Skriv tallet og trykk Enter |
| Kampmeny i flerspiller, pause i enspiller | Esc eller P |
| Fullskjerm | F i kamp eller knappen i menyen |

Spillet er laget for datamaskiner med tastatur og mus eller styreflate, og krever WebGL 2. Klikk i spillet for å aktivere musestyring hvis den ikke starter automatisk. Velg lav grafikk i innstillingene ved behov.

## Lagring

Innstillinger, kallenavn og samlet framgang lagres lokalt i nettleseren per nettsted. Elever som bruker samme nettleserprofil deler framgang. Bruk et fiktivt kallenavn. Spillet har ingen elevkontoer, ekstern resultatdatabase eller annonser.

I flerspiller ser de andre spillerne kallenavnet ditt. Spillserveren holder rom, kamp og svarstatistikk i minnet. Bare du får se dine oppgaver og tilbakemeldinger. En nøkkel i fanens øktlager brukes ved gjenoppkobling. Tomme rom slettes, og venterom stenges etter 20 minutter uten aktivitet.

## Lokal utvikling

Bruk Node.js 24. Kjør `npm ci`, `npm test`, `npm run build` og `npm start`. Åpne [lokal Mathball](http://127.0.0.1:4180/mathball/) i to faner for å prøve flerspiller. Bygg på nytt og start serveren på nytt etter endringer. `npm run dev` starter bare Vite for arbeid med klienten.

Installer Chromium med `npx playwright install chromium` og kjør `node scripts/check-browser.mjs` etter bygging for å teste to spillere på en midlertidig lokal server. Testen kontrollerer blant annet lagbytte, gjenoppkobling, sikte, treff, svar og retur til banen.

## Drift

Spillserveren simulerer kampene 60 ganger i sekundet og sender 20 oppdateringer i sekundet per spiller via WebSocket. Den avgjør treff, poeng, ammunisjon og mattesvar. Nettleseren beregner egen bevegelse mellom oppdateringene.

Etter `npm ci` og `npm run build` kan tjenesten bygges med Docker Compose. Dockerfile bruker produksjonsbygget og den låste versjonen av ws. Tilpass `ORIGIN` i compose.yaml til nettstedet. Bruk HTTPS og send både /mathball/ og /mathball/ws til samme tjeneste. [Ruten for Caddy](deploy/mathball.caddy) hører hjemme i domenets nettstedblokk. Sjekk /mathball/ready etter oppstart. En omstart av spilltjenesten avslutter åpne rom.

GitHub Actions tester, bygger og publiserer [kopien på GitHub Pages](https://hrafnir.github.io/Mathball/) ved endringer på main. Der åpner **Flerspiller** spillet på pedspill.no. Spillserveren oppdateres separat.

Grafikken i kamp er bygget med Three.js. [Illustrasjon og logo](ART.md) er laget med Imagegen. Forhåndsvisningene er gjengitt fra 3D-banene. Skrifttypene Barlow og Barlow Condensed distribueres via Fontsource. Ikonene kommer fra Lucide.
