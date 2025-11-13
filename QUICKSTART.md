# heleDEBATTEN - Quick Start Guide

## 🚀 Start automatisering på 2 minutter

### Steg 1: Sjekk at alt er installert

```bash
npm install
```

### Steg 2: Sett API-nøkkel (hvis ikke allerede gjort)

```bash
export ANTHROPIC_API_KEY="sk-ant-api03-..."
```

### Steg 3: Test manuell kjøring

```bash
node run-pipeline.js
```

Dette vil:
- ✅ Hente artikler fra 5 kilder (VG, NRK, Aftenposten, Klassekampen, Dagbladet)
- ✅ Lagre i `curated-articles.json`
- ✅ Kjøre Claude AI-analyse
- ✅ Oppdatere `debates.json`

**Forventet kjøretid:** 1-3 minutter (avhengig av hvor mange nye artikler)

### Steg 4: Start automatisk scheduler

```bash
node scheduler.js
```

Dette vil:
- ✅ Kjøre pipeline umiddelbart (første gang)
- ✅ Deretter kjøre hver 6. time automatisk
- ✅ Logge til `logs/` mappen
- ✅ Fortsette å kjøre til du stopper den (Ctrl+C)

---

## 📊 Verifiser at det fungerer

### Sjekk at artikler er hentet

```bash
cat curated-articles.json | jq '.metadata'
```

**Forventet output:**
```json
{
  "last_updated": "2025-10-28T11:00:00.000Z",
  "total_articles": 119,
  "sources": {
    "VG": 45,
    "NRK": 38,
    "Aftenposten": 22,
    "Klassekampen": 14
  }
}
```

### Sjekk at debatter er opprettet

```bash
cat debates.json | jq '.debates | length'
```

**Forventet:** Et tall (f.eks. `35`)

### Sjekk logger

```bash
ls logs/
cat logs/pipeline-$(date +%Y-%m-%d).log | tail -20
```

---

## 🎯 Produksjonsdrift med PM2

### Installer PM2 (en gang)

```bash
npm install -g pm2
```

### Start scheduler med PM2

```bash
pm2 start scheduler.js --name heledebatten-scheduler
pm2 save
pm2 startup
```

### Overvåk

```bash
# Se status
pm2 list

# Se live logs
pm2 logs heledebatten-scheduler

# Se metrics
pm2 monit
```

### Stopp

```bash
pm2 stop heledebatten-scheduler
pm2 delete heledebatten-scheduler
```

---

## 🔧 Justere kjørefrekvens

Åpne `scheduler.js` og endre linje 17:

```javascript
// Hver 6. time (standard)
const SCHEDULE = '0 */6 * * *';

// Hver time
const SCHEDULE = '0 * * * *';

// Hver dag kl 08:00
const SCHEDULE = '0 8 * * *';
```

Restart scheduler etter endring:
```bash
pm2 restart heledebatten-scheduler
```

---

## ❓ Problemer?

### "ANTHROPIC_API_KEY ikke satt"

```bash
export ANTHROPIC_API_KEY="sk-ant-api03-..."
```

### "Kunne ikke hente artikler"

- Sjekk internettforbindelse
- Noen kilder kan være midlertidig nede - dette er normalt

### "Claude API error"

- Sjekk at API-nøkkelen er korrekt
- Sjekk Claude API quota på https://console.anthropic.com

---

## 📖 Mer dokumentasjon

Se `PIPELINE_README.md` for full dokumentasjon.

---

## ✅ Ferdig!

Systemet kjører nå automatisk. Nye artikler og debatter vil dukke opp på forsiden.

Frontend (hvis server kjører):
http://localhost:3000/
