# Kalkulačka ceny dopravy (Austromar + PDF)

Web aplikácia vypočíta a porovná cenu z 2 zdrojov:
1. **Austromar** (live výpočet cez server proxy)
2. **Zberná preprava 2025 PDF** (lokálny tarifný model podľa JSON)

## Spustenie

1. Nainštaluj Node.js 18+
2. V termináli:

```bash
cd C:/Users/hrabcakova/doprava-kalkulacka-online
npm install
set AUSTROMAR_USER=4445
set AUSTROMAR_PASS=e288701
npm start
```

3. Otvor: http://localhost:3000

## Spustenie bez admin práv (online adresa)

Ak nemáš admin prístup, použi pripravený skript:

```powershell
powershell -ExecutionPolicy Bypass -File C:/Users/hrabcakova/doprava-kalkulacka-online/start-online-noadmin.ps1
```

Skript:
- použije portable Node.js,
- spustí server,
- vytvorí verejnú URL cez Cloudflare Quick Tunnel.

Po spustení sleduj terminál a otvor URL v tvare:
- `https://*.trycloudflare.com`

Poznámka: URL je dočasná a po vypnutí tunela prestane fungovať.

Ak sa zobrazí `Error 1033` (Cloudflare Tunnel error), znamená to, že tunel sa odpojil alebo je blokovaný sieťou. V tom prípade spusti skript znova, prípadne použi trvalé nasadenie na Render.

## Online nasadenie

Aplikáciu môžeš nasadiť na Render/Railway/Fly.io ako Node.js app.
Potrebné env premenné:
- `AUSTROMAR_USER`
- `AUSTROMAR_PASS`

### Trvalá online adresa cez Render (odporúčané)

1. Vytvor GitHub repozitár a nahraj tento priečinok (`doprava-kalkulacka-online`).
2. V Render účte zvoľ **New +** -> **Blueprint**.
3. Vyber GitHub repozitár (Render načíta `render.yaml`).
4. Nastav environment variables:
	- `AUSTROMAR_USER=4445`
	- `AUSTROMAR_PASS=e288701`
5. Klikni **Apply** a počkaj na deploy.

Výsledok: dostaneš stabilnú verejnú URL v tvare `https://<nazov>.onrender.com`.

Bezpečnosť: prihlasovacie údaje neukladaj do kódu ani do verejného repozitára, zadávaj ich iba ako Render environment variables.

## Druhý zdroj (PDF)

Do `public` pridaj súbor:
- `tariff-zberna-2025.json`

Formát je v ukážke:
- `public/tariff-zberna-2025.example.json`

Bez vlastného súboru sa použije demo vzorka.
