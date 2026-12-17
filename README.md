# Mathball

[Spill Mathball i nettleseren](https://hrafnir.github.io/Mathball/)

Mathball kombinerer lagpaintball med hoderegning. Du spiller i førsteperson på blått lag sammen med tre boter mot fire oransje boter. I denne utgaven kjører hele kampen lokalt hos én spiller.

## Før første kamp

Velg **Kampoppsett** for å tilpasse økten. Under **Matte** kan du kombinere 3- til 12-gangen, addisjon og subtraksjon med svar fra 0 til 20. Vil du bare øve på 7-gangen, velger du «Fjern alle», trykker på 7 og slår av både addisjon og subtraksjon.

- **Lagkamp** varer i 1, 3, 5 eller 10 minutter. Laget med flest treff vinner.
- **Sonekamp** går til 15, 30, 45 eller 60 poeng. Et lag får ett poeng per hele sekund det holder midtsonen uten motspillere der.
- **Banene** er Containerhavna, Furuskogen og Soltempelet. Velg bane med pilene i hovedmenyen eller i kampoppsettet.

Magasinet har ti skudd. Ved omlading må du svare riktig på én oppgave. Hvis du blir truffet, må du løse fem oppgaver før du stiller i kø i fire sekunder. Feil svar gir et hint, og du får prøve igjen på samme oppgave. Både botene og kampklokka venter mens du regner. Den faktiske spilletiden kan derfor bli lengre enn valgt kamplengde.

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
| Pause | Esc eller P |
| Fullskjerm | F i kamp eller knappen i menyen |

Spillet er laget for datamaskiner med tastatur og mus eller styreflate, og krever WebGL 2. Klikk i spillet for å aktivere musestyring hvis den ikke starter automatisk. Velg lav grafikk i innstillingene ved behov.

## Lagring

Innstillinger, kallenavn og samlet framgang lagres lokalt i nettleseren. Bruk gjerne et fiktivt kallenavn. Elever som bruker samme nettleserprofil deler framgang. Spillet har ingen elevkontoer, ekstern resultatdatabase eller annonser.

## Lokal utvikling

Bruk Node.js 24. Kjør `npm ci`, deretter `npm run dev`. Kjør `npm test` for simuleringstestene, `npm run build` for produksjonsbygget og `npm run preview` for å kontrollere det lokalt. GitHub Actions tester, bygger og publiserer på GitHub Pages ved endringer på main.

Spillregler, matte og botstyring ligger i egne JavaScript-moduler uavhengig av Three.js-visningen. Banedataene deles av fysikk, navigasjon og grafikk. Nettverksbasert flerspiller krever i tillegg en felles spillserver, synkronisering og spilløkter.

Grafikken i kamp er bygget med Three.js. [Illustrasjon og logo](ART.md) er laget med Imagegen. Forhåndsvisningene er gjengitt fra 3D-banene. Skrifttypene Barlow og Barlow Condensed distribueres via Fontsource. Ikonene kommer fra Lucide.
