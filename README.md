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

## Claude

V ⚙ vlož Anthropic API klíč. Tlačítko **Vyhodnotit s Claudem** u dne pošle plán + skutečná data
(váhy, aktivitu ze Stravy) a uloží stručné zhodnocení do dne.
Klíč zůstává jen v tvém prohlížeči a volá se přímo `api.anthropic.com`, takže web nikomu cizímu nesdílej.

## Historie vah

Do sloupce *Skut. kg* zapisuj skutečné váhy. Tlačítko **Historie** u cviku ukáže všechny zápisy
napříč bloky a týdny včetně změny oproti předchozímu zápisu.
