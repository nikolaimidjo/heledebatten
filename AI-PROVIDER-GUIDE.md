# AI Provider Guide

Systemet støtter både Claude (Anthropic) og ChatGPT (OpenAI) for clustering.

## Hvordan bytte AI-provider

### 1. Sett API-nøkkel i `.env` filen

```bash
# For Claude (standard)
ANTHROPIC_API_KEY=sk-ant-api03-...
AI_PROVIDER=claude

# For OpenAI/ChatGPT
OPENAI_API_KEY=sk-proj-...
AI_PROVIDER=openai
```

### 2. Kjør pipeline

```bash
node scrape-and-cluster.js
```

Systemet vil automatisk bruke den valgte AI-provideren.

## Modeller som brukes

### Claude (standard)
- **Modell:** `claude-3-5-haiku-20241022`
- **Styrker:** Rask, god på norsk, følger JSON-format nøyaktig
- **Kostnad:** ~$0.80 per 1M input tokens

### OpenAI
- **Modell:** `gpt-4o` (optimized GPT-4)
- **Styrker:** God på reasoning, rimelig på norsk
- **Kostnad:** ~$2.50 per 1M input tokens

## Slik tester du

### Test 1: Kjør full pipeline
```bash
# Endre AI_PROVIDER i .env til 'openai'
# Legg til OPENAI_API_KEY
node scrape-and-cluster.js
```

### Test 2: Sammenlign resultater

1. Kjør pipeline med Claude → se hvilke debatter som opprettes
2. Reset databasen (eller kopier den)
3. Kjør pipeline med OpenAI → se forskjeller

```bash
# Backup database før test
cp debates.db debates-claude-backup.db

# Kjør med OpenAI
# ... endre .env ...
node scrape-and-cluster.js

# Sammenlign
sqlite3 debates.db "SELECT title, confidence_score FROM debates ORDER BY created_at DESC LIMIT 10"
```

## Forskjeller du kan forvente

| Aspekt | Claude | OpenAI |
|--------|--------|--------|
| **JSON-format** | Følger nesten alltid nøyaktig | Kan legge til ekstra tekst |
| **Norsk forståelse** | Utmerket | Veldig bra |
| **Confidence scores** | Konservativ (0.75-0.90) | Kanskje høyere (0.85-0.95) |
| **Metadata-ekstrahering** | Presist på author + tittel | Kan variere |
| **Hastighet** | Raskt (~2-3 sek) | Litt raskere (~1-2 sek) |
| **Kostnad per kjøring** | ~$0.05-0.10 | ~$0.15-0.30 |

## Troubleshooting

### Feil: "Could not find JSON in response"
OpenAI kan noen ganger legge til tekst før/etter JSON. Løsning:
- Regex-en i koden `response.match(/\{[\s\S]*\}/)` skal fange dette
- Hvis det fortsatt feiler, se på raw response for debugging

### Feil: "OpenAI API error: 401"
- Sjekk at OPENAI_API_KEY er korrekt i `.env`
- Sjekk at du har kreditt på OpenAI-kontoen

### Claude vs OpenAI gir ulike resultater
Dette er normalt! AI-modeller er ikke-deterministiske. Forventet variasjon:
- ±5-10% forskjell i confidence scores
- Noen artikler kan matche forskjellige debatter
- Metadata-ekstrahering kan variere litt

## Anbefaling

**For produksjon:** Bruk **Claude** (claude-3-5-haiku-20241022)
- Raskere
- Billigere
- Bedre på norsk
- Følger instruksjoner mer nøyaktig

**For testing:** Bruk **OpenAI** (gpt-4o)
- Se hvordan ulik AI tolker samme artikler
- Sammenlign clustering-kvalitet
- Finn edge cases
