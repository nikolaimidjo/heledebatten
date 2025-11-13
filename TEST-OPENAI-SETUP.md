# Test OpenAI Model - Setup Guide

## Steg-for-steg instruksjoner

### 1. Få OpenAI API-nøkkel

1. Gå til https://platform.openai.com/api-keys
2. Logg inn med din OpenAI-konto (opprett hvis du ikke har)
3. Klikk "Create new secret key"
4. Gi den et navn: "Debatt-Tidslinje"
5. Kopier nøkkelen (den starter med `sk-proj-...`)
   - **VIKTIG:** Du ser den kun én gang!

### 2. Legg til API-nøkkel i .env

Åpne `.env` filen og erstatt:

```bash
OPENAI_API_KEY=your-openai-api-key-here
```

Med din faktiske nøkkel:

```bash
OPENAI_API_KEY=sk-proj-ABC123...din-nøkkel-her
```

### 3. Bytt til OpenAI provider

I samme `.env` fil, endre:

```bash
AI_PROVIDER=openai
```

### 4. Backup eksisterende database (viktig!)

```bash
cp debates.db debates-claude-backup.db
```

Dette lar deg sammenligne resultater senere.

### 5. Kjør test-pipeline

```bash
node scrape-and-cluster.js
```

Du vil se:
```
🤖 Using AI Provider: OPENAI
```

### 6. Se resultater

```bash
# Se nye debatter opprettet
sqlite3 debates.db "SELECT title, confidence_score, created_by FROM debates ORDER BY created_at DESC LIMIT 10"

# Se metadata-ekstrahering
sqlite3 debates.db "SELECT title, author, excerpt FROM articles WHERE is_processed = 1 LIMIT 5"
```

## Forventet output

```
═══════════════════════════════════════
  📅 DAILY SCRAPING & CLUSTERING
  2025-11-04T10:30:00.000Z
═══════════════════════════════════════

   🤖 Using AI Provider: OPENAI

📰 SCRAPING ALL SOURCES...

   VG: 15 articles
   NRK: 8 articles
   Aftenposten: 12 articles
   Dagbladet: 5 articles

   Total scraped: 40 articles

📥 FETCHING FULL CONTENT...

   Fetched 40/40...
   Fetched content for 40 articles

💾 STORING TO DATABASE...

   ✅ New: 5
   ↩️  Duplicates: 35

🔄 CLUSTERING...

   Found 5 unprocessed articles

🤖 CLUSTERING WITH OPENAI...

   New articles: 5
   Existing debates: 3

   ✅ Matched 0 to existing debates
   🆕 Found 1 new debates
   📝 Extracted metadata for 5 articles

📝 UPDATING ARTICLE METADATA...

   ✅ Updated metadata for 5 articles

   ✅ Updated 0 existing debates

   ✅ Created debate: "Regjeringens budsjettpolitikk" (confidence: 0.88)

═══════════════════════════════════════
  ✅ PIPELINE COMPLETE
═══════════════════════════════════════

📊 Summary:
   Scraped: 40 articles (5 new)
   Created: 1 debates
   Updated: 0 debates
   Duration: 45s
```

## Sammenligning Claude vs OpenAI

### Test A: Se hvilken som finner bedre metadata

```bash
# Kjør først med Claude
cp debates-claude-backup.db debates.db
# Endre .env: AI_PROVIDER=claude
node scrape-and-cluster.js

# Eksporter resultater
sqlite3 debates.db "SELECT title, author, excerpt FROM articles LIMIT 10" > claude-results.txt

# Kjør med OpenAI
cp debates-claude-backup.db debates.db
# Endre .env: AI_PROVIDER=openai
node scrape-and-cluster.js

# Eksporter resultater
sqlite3 debates.db "SELECT title, author, excerpt FROM articles LIMIT 10" > openai-results.txt

# Sammenlign
diff claude-results.txt openai-results.txt
```

### Test B: Se hvilken som clusterer bedre

```bash
# Kjør begge og sammenlign debatter opprettet
sqlite3 debates.db "SELECT title, article_count, confidence_score FROM debates WHERE created_by LIKE '%ai%' ORDER BY created_at DESC"
```

## Hva du skal se etter

### Metadata-ekstrahering (author + excerpt)

**Claude:**
```
author: "Erna Solberg, Tidligere statsminister"
excerpt: "Regjeringen må prioritere klimatiltak fremfor skattelettelser"
```

**OpenAI:**
```
author: "Erna Solberg, tidligere statsminister"
excerpt: "Artikkelen argumenterer for at regjeringen bør prioritere klimatiltak"
```

**Forskjeller:**
- Store/små bokstaver i tittel
- Mer/mindre detaljert oppsummering

### Clustering

**Claude:**
- Konservativ confidence (0.75-0.90)
- Streng på "samme hendelse"
- Færre false positives

**OpenAI:**
- Høyere confidence (0.85-0.95)
- Kanskje mer liberale matches
- Kan lage flere debatter

## Kostnader

### OpenAI GPT-4o

**Input:** $2.50 per 1M tokens
**Output:** $10.00 per 1M tokens

**Per pipeline-kjøring:**
- Input: ~5,000 tokens (artikler + prompt)
- Output: ~1,500 tokens (JSON response)

**Kostnad:** ~$0.03 input + ~$0.015 output = **$0.045 per kjøring**

**Månedlig (daglig kjøring):** ~$1.35

### Claude 3.5 Haiku (for sammenligning)

**Input:** $0.80 per 1M tokens
**Output:** $4.00 per 1M tokens

**Kostnad:** ~$0.01 input + ~$0.006 output = **$0.016 per kjøring**

**Månedlig (daglig kjøring):** ~$0.48

**Konklusjon:** OpenAI er ~3x dyrere enn Claude Haiku

## Tilbake til Claude

Når du er ferdig med testing:

```bash
# Gjenopprett backup
cp debates-claude-backup.db debates.db

# Endre .env
AI_PROVIDER=claude
CLAUDE_MODEL=claude-3-5-haiku-20241022

# Kjør normal pipeline
node scrape-and-cluster.js
```

## Troubleshooting

### "OpenAI API error: 401 Unauthorized"
- Sjekk at OPENAI_API_KEY er riktig i .env
- Kontroller at nøkkelen ikke har utløpt

### "OpenAI API error: 429 Rate limit"
- Du har brukt opp free tier eller monthly quota
- Vent eller oppgrader til paid plan

### "Could not find JSON in Claude response"
- OpenAI kan legge til tekst før/etter JSON
- Systemet skal håndtere dette, men hvis det feiler:
  - Sjekk console output for raw response
  - Rapporter bug

### OpenAI gir rare resultater
- Sjekk temperature (satt til 0.2 for konsistens)
- Sjekk at prompt er samme som for Claude
- Noen variasjoner er normale

## Neste steg

Etter testing, bestem:

1. **Fornøyd med Claude Haiku?** → Bli der (billigst, raskest)
2. **OpenAI bedre?** → Bytt permanent
3. **Begge har fordeler?** → Hybrid (Claude for daglig, OpenAI for ukentlig)

Min anbefaling: **Test i 1 uke, se på forskjellene, bestem basert på kvalitet vs kostnad.**
