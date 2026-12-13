# MyVinylWorld

En egen app för vinylsamlingen och önskelistan. Next.js + TypeScript, byggd som vanliga filer (ingen server) och publicerad på GitHub Pages:
https://hanslafin.github.io/Vinylsamling/

- Allt sparas i telefonen (inga konton, ingen databas). Säkerhetskopia till fil finns under Min profil.
- Varje person som öppnar adressen får en egen, tom samling.
- Omslag, Spotify, sökning, streckkoder, butiker och priser hämtas direkt från telefonen.

Kommandon:
- `npm run dev` – kör appen lokalt
- `npm test` – tester
- `NEXT_BASE_PATH=/Vinylsamling npm run build` – bygger till `out/`
- `npm run preview` – fristående HTML-förhandsvisning med testdata i `preview-dist/`

Varje ändring i `main` publiceras automatiskt av `.github/workflows/pages.yml`.
