# heleDEBATTEN - Automatisert Pipeline

## Oversikt

Dette systemet henter automatisk debattartikler fra norske medier, lagrer dem, og bruker Claude AI til å identifisere og gruppere debatter.

## Arkitektur

```
┌─────────────────────┐
│   RSS Feeds +       │
│   Web Scraping      │
│   (5 kilder)        │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  run-pipeline.js    │
│  • Hent artikler    │
│  • Fjern duplikater │
│  • Lagre artikler   │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│curated-articles.json│
│  (alle artikler)    │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│claude-clustering.js │
│  • Analyser artikler│
│  • Match debatter   │
│  • Opprett nye      │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│   debates.json      │
│  (clustrede debatter│
└─────────────────────┘
           │
           ▼
┌─────────────────────┐
│   Frontend          │
│  (index.html)       │
└─────────────────────┘
```

## Filer

### Hovedkomponenter

- **`run-pipeline.js`** - Hovedscript som kjører hele prosessen
- **`claude-clustering.js`** - Claude AI clustering og debatt-matching
- **`scheduler.js`** - Automatisk kjøring (cron)

### Datafiler

- **`curated-articles.json`** - Alle innhentede artikler
- **`debates.json`** - Identifiserte debatter med artikler
- **`logs/`** - Log-filer fra kjøringer

## Kjøring

### 1. Sett opp miljøvariabler

```bash
export ANTHROPIC_API_KEY="sk-ant-api03-..."
```

Eller lag `.env` fil:
```
ANTHROPIC_API_KEY=sk-ant-api03-...
```

### 2. Manuell kjøring (testing)

```bash
node run-pipeline.js
```

**Forventet output:**
```
✅ [2025-10-28T...] ═══════════════════════════════════════
✅ [2025-10-28T...]   heleDEBATTEN - PIPELINE START
✅ [2025-10-28T...] ═══════════════════════════════════════

🔄 [2025-10-28T...] 📥 STEG 1: Henter artikler fra alle kilder...
🔄 [2025-10-28T...] Henter fra VG Meninger...
✅ [2025-10-28T...] VG: 15 artikler hentet
🔄 [2025-10-28T...] Henter fra NRK Ytring...
✅ [2025-10-28T...] NRK: 23 artikler hentet
...
✅ [2025-10-28T...] 📊 Totalt 76 artikler hentet

🔄 [2025-10-28T...] 💾 STEG 2: Filtrerer duplikater og lagrer...
✅ [2025-10-28T...] 🔍 Filtrerte bort 33 duplikater
✅ [2025-10-28T...] ✨ 43 nye unike artikler
✅ [2025-10-28T...] 💾 Lagret 43 nye artikler til curated-articles.json

🔄 [2025-10-28T...] 🤖 STEG 3: Kjører Claude AI-analyse...
✅ [2025-10-28T...] ✅ Claude fant 3 nye debatter
✅ [2025-10-28T...] 📝 2 debatter oppdatert

✅ [2025-10-28T...] ═══════════════════════════════════════
✅ [2025-10-28T...]   PIPELINE FULLFØRT
✅ [2025-10-28T...] ═══════════════════════════════════════
✅ [2025-10-28T...] ✅ Hentet 43 nye artikler
✅ [2025-10-28T...] 📊 Totalt 119 artikler i database
✅ [2025-10-28T...] 🔍 Claude fant 3 nye debatter
✅ [2025-10-28T...] 📝 2 debatter oppdatert
✅ [2025-10-28T...] ⏰ Ferdig på 45.23 sekunder
```

### 3. Automatisk kjøring (produksjon)

```bash
node scheduler.js
```

Dette starter en prosess som:
- Kjører pipeline **umiddelbart** (første gang)
- Deretter kjører **hver 6. time** automatisk
- Logger status hver time
- Kjører kontinuerlig til du stopper den (Ctrl+C)

**Forventet output:**
```
ℹ️ [2025-10-28T...] ═══════════════════════════════════════
ℹ️ [2025-10-28T...]   heleDEBATTEN - SCHEDULER
ℹ️ [2025-10-28T...] ═══════════════════════════════════════
ℹ️ [2025-10-28T...] Tidsplan: 0 */6 * * *
ℹ️ [2025-10-28T...] (Hver 6. time)
ℹ️ [2025-10-28T...] ═══════════════════════════════════════

✅ [2025-10-28T...] ✅ Scheduler startet
⏰ [2025-10-28T...] ⏰ Neste kjøring om 6 timer

ℹ️ [2025-10-28T...] Kjører første gang nå...

⏰ [2025-10-28T...] ⏰ SCHEDULED RUN - Starter pipeline...
[...pipeline output...]
✅ [2025-10-28T...] ✅ Pipeline fullført: 43 nye artikler, 3 nye debatter

[...6 timer senere...]
⏰ [2025-10-28T...] ⏰ SCHEDULED RUN - Starter pipeline...
```

### 4. Kjør i bakgrunnen (produksjon)

Med `pm2` (anbefalt):
```bash
npm install -g pm2
pm2 start scheduler.js --name "heledebatten-scheduler"
pm2 logs heledebatten-scheduler
pm2 stop heledebatten-scheduler
```

Med `nohup`:
```bash
nohup node scheduler.js > scheduler.log 2>&1 &
```

## Konfigurasjon

### Endre kjørefrekvens

I `scheduler.js`, linje 17:

```javascript
// Hver 6. time (standard)
const SCHEDULE = '0 */6 * * *';

// Hver time
const SCHEDULE = '0 * * * *';

// Hver 30. minutt
const SCHEDULE = '*/30 * * * *';

// Hver dag kl 08:00
const SCHEDULE = '0 8 * * *';
```

### Endre maks artikler per Claude-batch

I `claude-clustering.js`, linje 12:

```javascript
const MAX_ARTICLES_PER_BATCH = 50; // Endre dette tallet
```

### Legge til nye kilder

I `run-pipeline.js`, legg til i `MEDIA_SOURCES` og lag ny scraping-funksjon.

## Datastruktur

### curated-articles.json

```json
{
  "articles": [
    {
      "id": "uuid-v4",
      "title": "Artikkel tittel",
      "url": "https://...",
      "source": "VG",
      "author": "Forfatter Navn",
      "published_at": "2025-10-28T10:00:00Z",
      "summary": "Første 200 tegn...",
      "fetched_at": "2025-10-28T11:00:00Z",
      "in_debate": "debate-id-123" // eller null
    }
  ],
  "metadata": {
    "last_updated": "2025-10-28T11:00:00Z",
    "total_articles": 119,
    "sources": {
      "VG": 45,
      "NRK": 38,
      "Aftenposten": 22,
      "Klassekampen": 14
    }
  }
}
```

### debates.json

```json
{
  "debates": [
    {
      "id": "tradwives-og-husmorhaeren-1761162272483",
      "slug": "tradwives-og-husmorhaeren",
      "title": "Tradwives og husmorhæren",
      "description": "Debatt om tradisjonelle kjønnsroller",
      "summary": "4 artikler diskuterer Kjønnsroller og feminisme",
      "keywords": [],
      "tags": ["Kjønnsroller og feminisme"],
      "triggerArticle": null,
      "articles": [
        {
          "title": "Husmorsoldatene marsjerer",
          "url": "https://...",
          "source": "NRK Ytring",
          "date": "2025-10-22T19:35:54.831Z",
          "author": "Forfatter"
        }
      ],
      "eventContext": "Linn Therese Solheim lanserte 'Husmorhæren'",
      "eventDate": "2025-10-22",
      "createdAt": "2025-10-22T19:44:32.483Z",
      "createdBy": "auto-pipeline",
      "status": "active",
      "stats": {
        "articleCount": 4,
        "sources": ["NRK Ytring"],
        "firstArticle": "2025-10-22T19:35:54.831Z",
        "lastArticle": "2025-10-22T19:35:54.831Z"
      }
    }
  ]
}
```

## Logging

### Console logs

Alle komponenter logger til console med emojis:
- ✅ Info/success
- ❌ Error
- ⚠️  Warning
- 🔄 Progress
- ℹ️  Info

### Fil-logger

Lagres i `logs/`:

- `pipeline-2025-10-28.log` - Pipeline-kjøringer
- `scheduler-2025-10-28.log` - Scheduler-hendelser

## Feilhåndtering

### Pipeline feiler

Hvis én kilde feiler:
- Andre kilder fortsetter å kjøre
- Logger error, men stopper ikke

Hvis Claude feiler:
- Artikler lagres likevel i curated-articles.json
- Pipeline returnerer error
- Neste kjøring vil prøve igjen

### Scheduler feiler

- Scheduler logger error
- Venter til neste scheduled kjøring
- Stopper ikke prosessen

## Monitoring

### Sjekk status

```bash
# Sjekk siste pipeline-kjøring
cat logs/pipeline-$(date +%Y-%m-%d).log | tail -20

# Sjekk scheduler status
cat logs/scheduler-$(date +%Y-%m-%d).log | tail -20

# Sjekk antall artikler
cat curated-articles.json | jq '.metadata'

# Sjekk antall debatter
cat debates.json | jq '.debates | length'
```

### Sjekk med pm2

```bash
pm2 list
pm2 logs heledebatten-scheduler
pm2 monit
```

## Utviklingsnotat

### Testing

```bash
# Test pipeline uten Claude
# (kommenter ut Claude-kall i run-pipeline.js)

# Test kun scraping
node -e "const p = require('./run-pipeline.js'); p.runPipeline()"

# Test kun Claude
node -e "const c = require('./claude-clustering.js'); c.clusterArticles([...])"
```

### Debugging

Legg til `console.log` statements:

```javascript
console.log('DEBUG:', JSON.stringify(data, null, 2));
```

## Produksjonsdrift

### Anbefalt setup

1. Bruk `pm2` for prosesshåndtering
2. Sett opp `logrotate` for log-filer
3. Overvåk med `pm2-web` eller liknende
4. Backup `curated-articles.json` og `debates.json` daglig
5. Sjekk Claude API quota regelmessig

### Server-setup eksempel

```bash
# Installer avhengigheter
npm install

# Start med pm2
pm2 start scheduler.js --name heledebatten-scheduler
pm2 startup
pm2 save

# Overvåk
pm2 monit

# Logs
pm2 logs heledebatten-scheduler --lines 100
```

## Troubleshooting

### "ANTHROPIC_API_KEY ikke satt"

```bash
export ANTHROPIC_API_KEY="sk-ant-api03-..."
```

### "Kunne ikke hente artikler"

Sjekk internettforbindelse og at kilder er tilgjengelige.

### "Claude API error"

- Sjekk API key
- Sjekk quota
- Reduser batch size (MAX_ARTICLES_PER_BATCH)

### "Scheduler stopper"

Kjør med pm2 i stedet for direkte i terminal.

## Vedlikehold

### Daglig

- Sjekk at scheduler kjører
- Verifiser at nye artikler kommer inn

### Ukentlig

- Gjennomgå log-filer
- Sjekk Claude API bruk
- Verifiser debatt-kvalitet

### Månedlig

- Backup datafiler
- Oppdater npm-pakker
- Review og arkiver gamle debatter

## Kontakt

For spørsmål eller problemer, se hovedprosjektets README eller kontakt utvikler.
