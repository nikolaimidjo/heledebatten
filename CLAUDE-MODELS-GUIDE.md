# Claude Models Guide

Systemet støtter alle Claude-modeller fra Anthropic. Velg modell basert på dine behov for kvalitet, hastighet og kostnad.

## Tilgjengelige Modeller

### 1. **Claude 3.5 Haiku** (Standard)
```bash
CLAUDE_MODEL=claude-3-5-haiku-20241022
```

**Egenskaper:**
- ⚡ **Raskest** (~2-3 sekunder per kjøring)
- 💰 **Billigst** ($0.80 per 1M input tokens, $4.00 per 1M output)
- ✅ **God kvalitet** for clustering og metadata-ekstrahering
- 📊 **Kostnad per pipeline:** ~$0.05-0.10

**Bruk når:**
- Daglig automatisk kjøring
- Stort volum av artikler
- Budsjett er viktig
- God nok kvalitet for produksjon

---

### 2. **Claude 3.5 Sonnet**
```bash
CLAUDE_MODEL=claude-3-5-sonnet-20241022
```

**Egenskaper:**
- ⚖️ **Balansert** (~5-7 sekunder per kjøring)
- 💵 **Medium pris** ($3.00 per 1M input tokens, $15.00 per 1M output)
- ⭐ **Bedre reasoning** - mer nøyaktig clustering
- 🎯 **Høyere presisjon** på edge cases
- 📊 **Kostnad per pipeline:** ~$0.20-0.40

**Bruk når:**
- Ukentlig kvalitetskjøring
- Du vil ha høyere confidence i resultatene
- Komplekse debatter som trenger bedre forståelse
- Testing/sammenligning mot Haiku

---

### 3. **Claude 3.7 Sonnet** (Nyeste)
```bash
CLAUDE_MODEL=claude-3-7-sonnet-20250219
```

**Egenskaper:**
- 🆕 **Nyeste modell** (februar 2025)
- ⚡ **Raskere enn 3.5 Sonnet** (~4-5 sekunder)
- 💵 **Samme pris** som 3.5 Sonnet
- 🧠 **Forbedret reasoning** og norsk forståelse
- 📊 **Kostnad per pipeline:** ~$0.20-0.40

**Bruk når:**
- Du vil ha beste Sonnet-modell
- Testing av nyeste teknologi
- Sammenligning mot eldre modeller

---

### 4. **Claude Opus 4** (Premium)
```bash
CLAUDE_MODEL=claude-opus-4-20250514
```

**Egenskaper:**
- 🏆 **Best kvalitet** - høyest intelligens
- 🐌 **Tregst** (~10-15 sekunder per kjøring)
- 💎 **Dyrest** ($15.00 per 1M input tokens, $75.00 per 1M output)
- 🎓 **PhD-nivå reasoning** for komplekse sammenhenger
- 📊 **Kostnad per pipeline:** ~$1.00-2.00

**Bruk når:**
- Månedlig kvalitetskontroll
- Kritiske beslutninger trengs
- Benchmark for å evaluere andre modeller
- Budsjettet er fleksibelt

---

## Sammenligning

| Modell | Hastighet | Kostnad/kjøring | Kvalitet | Anbefalt bruk |
|--------|-----------|----------------|----------|---------------|
| **Haiku 3.5** | ⚡⚡⚡ | $0.05-0.10 | ⭐⭐⭐ | Daglig produksjon |
| **Sonnet 3.5** | ⚡⚡ | $0.20-0.40 | ⭐⭐⭐⭐ | Ukentlig kvalitet |
| **Sonnet 3.7** | ⚡⚡ | $0.20-0.40 | ⭐⭐⭐⭐ | Beste balanse |
| **Opus 4** | ⚡ | $1.00-2.00 | ⭐⭐⭐⭐⭐ | Premium/benchmark |

## Hvordan bytte modell

### Midlertidig test (én kjøring)
```bash
# Endre i .env filen
CLAUDE_MODEL=claude-3-5-sonnet-20241022

# Kjør pipeline
node scrape-and-cluster.js
```

### Permanent endring
Oppdater `CLAUDE_MODEL` i `.env` filen, så vil alle fremtidige kjøringer bruke den nye modellen.

## Testing av modeller

### Test 1: Sammenlign clustering-kvalitet
```bash
# Backup database
cp debates.db debates-backup.db

# Test med Haiku
CLAUDE_MODEL=claude-3-5-haiku-20241022
node scrape-and-cluster.js

# Se resultater
sqlite3 debates.db "SELECT title, confidence_score FROM debates ORDER BY created_at DESC LIMIT 5"

# Restore og test med Sonnet
cp debates-backup.db debates.db
CLAUDE_MODEL=claude-3-5-sonnet-20241022
node scrape-and-cluster.js

# Sammenlign
sqlite3 debates.db "SELECT title, confidence_score FROM debates ORDER BY created_at DESC LIMIT 5"
```

### Test 2: Hastighet og kostnad
```bash
# Kjør med timing
time node scrape-and-cluster.js
```

Se på output for:
- `Duration: Xs` - Hvor lang tid tok det totalt
- Claude-API bruker millisekunder per request i response headers

## Forventede forskjeller

### Haiku vs Sonnet
- **Confidence scores:** Sonnet gir gjerne 2-5% høyere confidence
- **Edge cases:** Sonnet fanger flere subtile sammenhenger
- **Metadata:** Begge er gode, Sonnet litt mer konsistent
- **Hastighet:** Haiku er 2-3x raskere

### Sonnet 3.5 vs 3.7
- **Kvalitet:** 3.7 er marginalt bedre (1-2% forbedring)
- **Hastighet:** 3.7 er litt raskere
- **Norsk:** 3.7 har litt bedre norsk forståelse

### Sonnet vs Opus
- **Presisjon:** Opus er 5-10% mer nøyaktig
- **Edge cases:** Opus fanger nesten alt
- **Kostnad:** Opus er 5x dyrere
- **Verdt det?** Sjelden - Sonnet er "good enough"

## Min anbefaling for ditt system

### Daglig produksjon
```bash
CLAUDE_MODEL=claude-3-5-haiku-20241022
```
**Hvorfor:** Rask, billig, god nok kvalitet. Perfekt for automatisk daglig kjøring.

### Ukentlig kvalitetskjøring
```bash
CLAUDE_MODEL=claude-3-7-sonnet-20250219
```
**Hvorfor:** Kjør Sonnet 3.7 en gang i uken for å fange artikler som Haiku kanskje misset, og re-kluster med høyere kvalitet.

### Månedlig audit
```bash
CLAUDE_MODEL=claude-opus-4-20250514
```
**Hvorfor:** Se hva premium-modellen finner. Bruk dette som benchmark for å evaluere Haiku/Sonnet-kvalitet.

## Strategi: Hybrid tilnærming

```bash
# Daglig (mandag-fredag)
CLAUDE_MODEL=claude-3-5-haiku-20241022

# Hver søndag
CLAUDE_MODEL=claude-3-7-sonnet-20250219

# Første dag i måneden
CLAUDE_MODEL=claude-opus-4-20250514
```

**Resultat:**
- 90% av kjøringer bruker billig Haiku
- Ukentlig kvalitetssjekk med Sonnet
- Månedlig premium audit med Opus
- **Total månedskostnad:** ~$5-10 (i stedet for $50+ med kun Opus)

## Debugging

### Se hvilken modell som brukes
```bash
node scrape-and-cluster.js
```
Output vil vise: `🤖 Using AI: claude-3-5-haiku-20241022`

### Teste en spesifikk modell uten å endre .env
```bash
CLAUDE_MODEL=claude-3-5-sonnet-20241022 node scrape-and-cluster.js
```

### Feilmeldinger

**"Model not found"**
- Sjekk at modellnavnet er korrekt stavet
- Kontroller at modellen er tilgjengelig på din API-konto

**"Rate limit exceeded"**
- Haiku har høyere rate limits enn Opus
- Vent 60 sekunder og prøv igjen

**"Insufficient credits"**
- Sjekk API credit balance på console.anthropic.com
- Opus bruker credits MYE raskere enn Haiku

## Konklusjon

**For ditt bruk (norske debatter):**
- Start med **Haiku** - mer enn god nok
- Test **Sonnet 3.7** etter en uke - se om det er merkbar forskjell
- Hvis fornøyd med Haiku, bli der (spar penger)
- Hvis du vil ha mer presisjon, gå til Sonnet 3.7

**Mitt tips:** Kjør Haiku daglig, og Sonnet 3.7 hver søndag for å fange opp artikler som Haiku kanskje bommet på.
