# Tréninkový plán

Statický web (HTML + CSS + JS) s daty v `data/plan.json`. Funguje na počítači i na telefonu.

## Struktura

```
index.html
css/styles.css
js/app.js
data/plan.json          ← „backend“ (bloky → týdny → dny → cviky)
worker/strava-proxy.js  ← Cloudflare Worker pro Stravu
```

## Nasazení na GitHub Pages

1. Nahraj složku do repozitáře, v Settings → Pages zvol větev `main` a kořen `/`.
2. Otevři `https://<uzivatel>.github.io/<repo>/`.

## Jak se ukládají změny

- Každá úprava se hned ukládá do `localStorage` prohlížeče (má přednost před `plan.json`).
- Tlačítko **Uložit do GitHubu** zapíše aktuální plán zpět do `data/plan.json` v repozitáři.
  Potřebuješ fine-grained token s právem *Contents: Read and write* pouze pro toto repo.
- V ⚙ najdeš také **Export JSON** a **Obnovit z plan.json**.

## Strava

Token výměna vyžaduje `client_secret`, který nesmí být ve statickém webu.

1. Na https://www.strava.com/settings/api vytvoř aplikaci. Jako *Authorization Callback Domain* zadej doménu webu (např. `uzivatel.github.io`).
2. Vytvoř Cloudflare Worker z `worker/strava-proxy.js` a nastav proměnné `CLIENT_ID`, `CLIENT_SECRET`, `ORIGIN`.
3. V ⚙ vyplň URL workeru a Client ID, klikni **Připojit Stravu**.
4. U dne klikni **Přiřadit ze Stravy**, vyber aktivitu. Den se označí jako splněný.

## Claude (v chatu)

Claude není v aplikaci, žádný API klíč se nezadává. Plán a váhy přečte z `data/plan.json` v repu
(nejdřív klikni na **Uložit do GitHubu**) a v chatu je vyhodnotí. Nový plán z chatu se do aplikace
dostane vložením JSONu v ⚙ → *Importovat*, nebo zápisem `data/plan.json` do repa; aplikace si při otevření
sama načte novější verzi (podle pole `rev`).

## Historie vah

Do sloupce *Skut. kg* zapisuj skutečné váhy. Tlačítko **Historie** u cviku ukáže všechny zápisy
napříč bloky a týdny včetně změny oproti předchozímu zápisu.

## Datový model (`data/plan.json`)

- `exercises[]`: katalog cviků `{id, name, sets, reps, kg, history[{date, kg, day}]}`. Sérii, opakování a plánovanou váhu upravuješ jen na kartě **Váhy**.
- Cvik s `mode: "time"` je na čas: místo sérií, opakování a kg má `min` (plánované minuty) a ve dni se zapisují skutečné minuty do `real`. Do historie vah a grafu se nezapisuje.
- Dny v posilovně odkazují na cvik přes `exercises[]: {ex: <id>, real: <skutečné kg>, plan: <zmrazené plán kg>}`.
- Zapsání *Skut. kg* v dni přidá záznam do `history` a nastaví aktuální váhu cviku; plán dne se při zápisu (nebo označení dne jako splněného) zmrazí.
- `rev` se mění při každém uložení; aplikace si podle něj načte novější plán z repa.

## intervals.icu

U trenažérového dne vyplň pole *Intervals.icu workout text* a datum. V ⚙ zadej API klíč
(intervals.icu → Settings → Developer Settings) a Athlete ID (např. `i12345`, prázdné = `0`).
Tlačítko **Odeslat do intervals.icu** zapíše trénink do kalendáře (po změně textu nabídne *Aktualizovat*),
**→ intervals.icu** u týdne odešle všechny trenažéry týdne. Požadavky jdou přes Cloudflare Worker (cesta `/icu/...`),
proto do něj nahraj aktuální `worker/strava-proxy.js`.
