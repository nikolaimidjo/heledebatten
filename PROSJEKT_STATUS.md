# Debatt-Tidslinje - Prosjektstatus

**Sist oppdatert:** 17. oktober 2025

## 📋 Oversikt

Debatt-tidslinje er en webapplikasjon som samler debattartikler fra norske medier og organiserer dem i tematiske tidslinjer. Prosjektet bruker både RSS-feeds og web scraping for å hente artikler, og har et admin-panel for manuell kurering.

## 🏗️ Arkitektur

### Backend (server.js)
- **Framework:** Express.js (Node.js)
- **Port:** 3000
- **Hovedfunksjoner:**
  - RSS-parsing med `rss-parser`
  - Web scraping med `cheerio`
  - Filbasert database (`curated-articles.json`)
  - API-endepunkter for artikler og admin

### Frontend
- **index.html** - Forside med debatt-oversikt (loader fra `index-loader.js`)
- **admin.html** - Admin-panel for kurering (loader fra `admin.js`)
- **debate.html** - Mal for debatt-visning
- **style.css** - Felles styling
- **timeline.js** - Frontend-logikk for tidslinjer

## 🎯 Funksjoner som er implementert

### ✅ Datafangst
- **RSS-feeds:**
  - VG: `https://www.vg.no/rss/feed/`
  - NRK: `https://www.nrk.no/toppsaker.rss`
  - Aftenposten: `https://www.aftenposten.no/rss`
  - Dagbladet: `https://www.dagbladet.no/rss` (kommentert ut - ikke tilgjengelig)

- **Web scraping:**
  - VG Meninger (`scrapeVGMeninger()`)
  - NRK Ytring (`scrapeNRKYtring()`)
  - Aftenposten Meninger (`scrapeAftenpostenMeninger()`)
  - Klassekampen Meninger (`scrapeKlassekampenMeninger()`)

### ✅ Debatt-kategorisering
Artikler kategoriseres automatisk basert på nøkkelord i 9 temaer:
1. **Statsbudsjettet 2026** - budsjett, skatt, finanspolitikk
2. **Klimapolitikk** - klima, miljø, utslipp
3. **Generasjon Z** - ungdom, sosiale medier
4. **Narkotikapolitikk** - avkriminalisering, cannabis
5. **Helsepolitikk** - sykehus, helseforetak
6. **Arbeidslivspolitikk** - lønn, streik, arbeidsliv
7. **Utdanningspolitikk** - skole, universitet
8. **Innvandringspolitikk** - asyl, integrasjon
9. **Gaza-konflikten** - Israel, Palestina

### ✅ API-endepunkter

#### Offentlige endepunkter:
- `GET /api/articles` - Hent alle debattartikler fra alle kilder
- `GET /api/articles/:source` - Hent artikler fra spesifikk kilde (vg, nrk, aftenposten, dagbladet)
- `GET /api/debates/top` - Hent topp 3 debatter (kun godkjente artikler)
- `GET /api/debates/:debateId` - Hent alle artikler for en spesifikk debatt

#### Admin-endepunkter:
- `GET /api/admin/articles` - Hent alle artikler med kuratert status
- `POST /api/admin/approve` - Godkjenn artikkel og tildel til debatt
- `POST /api/admin/reject` - Avvis artikkel

### ✅ Admin-panel (admin.html + admin.js)

**Funksjoner:**
- Statistikk-dashboard (totalt, godkjente, ventende, avviste)
- Filter-tabs: Alle / Venter / Godkjente / Avvist
- Visningsmoduser:
  - **Kronologisk** - Artikler sortert etter dato
  - **Gruppert etter debatt** - Artikler gruppert i debatt-kategorier
- For hver artikkel:
  - Metadata (kilde, status, dato, forfatter)
  - AI-foreslått debatt med antall treff
  - Dropdown for manuell debatt-tildeling
  - Godkjenn/Avvis-knapper
- Kollapsbare debatt-grupper i gruppert visning

### ✅ Datapersistering
- **curated-articles.json** - Filbasert database
- Struktur: `{ articleId: { status, debate, curatedAt } }`
- Funksjoner:
  - `loadCuratedArticles()` - Les fra fil
  - `saveCuratedArticles()` - Skriv til fil
  - `mergeWithCuratedData()` - Merge med live data

### ✅ AI-funksjoner
- Automatisk debatt-forslag basert på innholdsmatching
- Match-score for å vise hvor sikker kategoriseringen er
- Forhåndsvalg av foreslått debatt i admin-panel

## 🚧 Status for gjenstående oppgaver

### 1. Frontend-integrasjon (index.html)
**Status:** Delvis implementert
- ✅ HTML-struktur finnes
- ✅ `index-loader.js` finnes
- ❓ Må verifiseres: Kobling til `/api/debates/top`
- ❓ Må verifiseres: Visning av debatt-kort på forsiden

### 2. Debatt-sider (debate.html)
**Status:** Mal finnes, men ikke dynamisk
- ✅ HTML-mal finnes
- ❓ Må implementeres: Dynamisk lasting basert på URL-parameter
- ❓ Må implementeres: Kobling til `/api/debates/:debateId`
- ❓ Må implementeres: Tidslinje-visning med `timeline.js`

### 3. Database
**Status:** Filbasert løsning fungerer
- ✅ JSON-filbasert database fungerer
- ⏳ Fremtidig forbedring: Migrate til SQLite/PostgreSQL for:
  - Bedre ytelse
  - Samtidig skriving
  - Komplekse queries
  - Historikk-tracking

### 4. Caching
**Status:** Ikke implementert
- ❌ Ingen caching av RSS-feeds
- ❌ Ingen caching av scraped data
- **Anbefaling:** Implementer in-memory cache (15-30 min TTL)

### 5. Bilder på forsiden
**Status:** Ikke implementert
- ❌ Ingen bildefangst fra artikler
- **Anbefaling:** Utvid scraping for å hente `og:image` meta-tags

### 6. Feilhåndtering og logging
**Status:** Grunnleggende implementert
- ✅ Try-catch på alle scraping-funksjoner
- ✅ Console.log for feilsøking
- ⏳ Forbedring: Strukturert logging (Winston/Pino)
- ⏳ Forbedring: Error monitoring (Sentry)

## 📁 Filstruktur

```
debatt-tidslinje/
├── server.js                 # Backend server (Express)
├── admin.js                  # Admin-panel frontend logikk
├── admin.html                # Admin-panel UI
├── index.js                  # [UKJENT - må sjekkes]
├── index-loader.js           # Loader for forside
├── index.html                # Forside
├── debate-loader.js          # Loader for debatt-sider
├── debate.html               # Debatt-side mal
├── timeline.js               # Tidslinje-komponenter
├── style.css                 # Global styling
├── live-data.js              # [UKJENT - må sjekkes]
├── live.html                 # [UKJENT - må sjekkes]
├── script.js                 # [UKJENT - må sjekkes]
├── package.json              # Node.js dependencies
├── curated-articles.json     # Database (genereres runtime)
├── README.md                 # Brukerdokumentasjon
└── PROSJEKT_STATUS.md        # Dette dokumentet
```

## 🎬 Hvordan kjøre prosjektet

### 1. Installer avhengigheter
```bash
cd /Users/nikolai/debatt-tidslinje
npm install
```

### 2. Start serveren
```bash
npm start
```

### 3. Åpne i nettleser
- Forside: http://localhost:3000
- Admin-panel: http://localhost:3000/admin.html
- API: http://localhost:3000/api/articles

## 🔄 Typisk arbeidsflyt

1. **Start server** → Artikler hentes automatisk fra kilder
2. **Åpne admin-panel** → Se alle artikler med AI-foreslåtte debatter
3. **Kurér artikler:**
   - Velg debatt (eller godta AI-forslag)
   - Trykk "Godkjenn" eller "Avvis"
   - Status lagres i `curated-articles.json`
4. **Forside** → Viser kun godkjente artikler gruppert i topp 3 debatter
5. **Debatt-side** → Viser alle artikler for en spesifikk debatt

## 🐛 Kjente problemer

1. **Dagbladet RSS** - Feed-URL er ikke tilgjengelig/feil
2. **Scraping-feil** - Noen sider kan feile pga. endringer i HTML-struktur
3. **Ingen duplikat-håndtering** - Samme artikkel kan forekomme flere ganger
4. **Ingen rate-limiting** - Kan bli blokkert av medier ved for mange requests
5. **Filbasert database** - Kan føre til race conditions ved samtidig skriving

## 📝 Neste prioriteringer

### Høy prioritet:
1. ✅ **Verifiser at forside (`index.html`) fungerer**
   - Test lasting av topp debatter
   - Sjekk at debatt-kort vises riktig

2. ✅ **Implementer dynamisk debatt-side**
   - Les URL-parameter (f.eks. `?debate=klima`)
   - Last artikler fra API
   - Vis tidslinje

3. ✅ **Legg til duplikat-filtrering**
   - Filtrer på URL eller tittel
   - Vis kun unike artikler

### Medium prioritet:
4. **Implementer caching**
   - In-memory cache for RSS/scraping
   - TTL: 15-30 minutter

5. **Forbedre scraping**
   - Hent bilder fra artikler
   - Bedre feilhåndtering
   - Rate-limiting

6. **Database-migrering**
   - Vurder SQLite eller PostgreSQL
   - Migrér fra JSON-fil

### Lav prioritet:
7. **Monitorering og logging**
8. **Testing (unit + integration)**
9. **Docker-containerisering**
10. **Deploy til produksjon**

## 💡 Tekniske notater

### Hvorfor filbasert database?
- Enkelt å komme i gang
- Ingen ekstra dependencies
- Fungerer for proof-of-concept
- **Problem:** Ikke skalerbart for produksjon

### Hvorfor både RSS og scraping?
- RSS gir strukturert data, men ikke alltid meningsartikler
- Scraping gir tilgang til spesifikke meningssider
- Kombinasjonen gir best dekning

### AI-kategorisering
- Nøkkelord-basert matching (ikke ML)
- Teller antall treff for confidence score
- Kan forbedres med:
  - NLP/ML-modeller
  - Semantisk søk
  - Embeddings

---

**Dokumentet oppdateres fortløpende når nye funksjoner implementeres.**
