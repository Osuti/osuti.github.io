# Osuti – poliitiline meediamonitooring

Osuti jälgib Riigikogu 7. märtsi 2027. aasta valimiste eel, millest Eesti erakonnad ja poliitikud räägivad meedias, oma kanalites ja Riigikogus, mida nad lubavad ning kuidas täidetakse Reformierakonna ja Eesti 200 koalitsioonilepet 2025–2027.

Leht on staatiline: kõik andmed on kaustas `data/` JSON-failidena ja leht joonistab need brauseris. Serverit ega andmebaasi pole.

## Failid

| Fail või kaust | Mis see on |
|---|---|
| `index.html` | leht |
| `osuti.css`, `leht.css` | kujundus |
| `js/` | lehe skriptid; `js/runtime.js` laeb andmed ja joonistab lehe osad, `js/d3.min.js` on graafikute teek [D3](https://d3js.org) (ISC litsents, vt `js/d3-LICENSE.txt`) |
| `data/*.json` | andmed, iga fail kujul `{"rows": [...], "meta": [...]}` |
| `data/meta.json` | andmefailide loend ja viimase uuenduse aeg |

## Andmete uuendamine

Andmeid uuendatakse kord päevas: uued failid kirjutatakse kausta `data/` (ja `data/meta.json` saab uue kuupäeva). Lehe faile selleks muuta ei ole vaja.

## Metoodika

Kuidas andmeid kogutakse ja liigitatakse, on kirjas lehe vahekaardil **Metoodika**. Pealkirjad kuuluvad nende väljaannetele; Osuti näitab ainult pealkirja ja linki algallikale.
