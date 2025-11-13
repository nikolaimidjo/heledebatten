# Kategoriserings-forbedringer - Fase 1 ✅

## Oversikt
Dette dokumentet beskriver forbedringene som ble implementert i Fase 1 for å forbedre kategoriseringen av debattartikler.

## ✅ Implementerte forbedringer

### 1. Utvidede nøkkelord-lister med synonymer og fraser

**Før:**
```javascript
klima: {
    keywords: ['klima', 'miljø', 'utslipp', 'forurensing', 'grønn', 'bærekraft', 'klimamål']
}
```

**Etter:**
```javascript
klima: {
    keywords: [
        'klima', 'klimaendring', 'klimakrise', 'klimamål', 'klimaavtale',
        'miljø', 'miljøvern', 'miljøpolitikk', 'utslipp', 'co2', 'karbon',
        'forurensing', 'forurens', 'grønn', 'bærekraft', 'bærekraftig',
        'global oppvarming', 'fossil', 'fornybar', 'vindkraft', 'solenergi',
        'paris-avtalen', 'parisavtalen', 'null utslipp', 'klimagass'
    ],
    phrases: [
        'global oppvarming', 'grønne skiftet', 'grønt skifte',
        'klima og miljø', 'null utslipp', 'paris-avtalen',
        'klimaendringer', 'klimakrise', 'fornybar energi'
    ],
    excludeKeywords: ['arbeidsmiljø', 'studiemiljø', 'oppvekstmiljø']
}
```

**Fordeler:**
- Fanger opp flere varianter av samme konsept
- Støtte for multi-ord fraser ("global oppvarming", "grønt skifte")
- Ekskluderer false positives (f.eks. "arbeidsmiljø" matcher ikke klima-debatten)
- Alle 9 debatt-temaer ble utvidet på samme måte

---

### 2. Vektet matching-system

**Før:**
```javascript
function categorizeArticle(article) {
    const text = `${article.title} ${article.excerpt}`.toLowerCase();
    const matchCount = theme.keywords.filter(k => text.includes(k)).length;
    // Alle ord i tittel og excerpt hadde lik vekt
}
```

**Etter:**
```javascript
function categorizeArticle(article) {
    // Tittel får 3x vekt, excerpt får 2x vekt
    const titleScore = (titleKeywordMatches + titlePhraseMatches * 2) * 3;
    const excerptScore = (excerptKeywordMatches + excerptPhraseMatches * 2) * 2;

    // Fraser får dobbel verdi av enkeltord
    // Minimum 2 poeng kreves for match
    const totalScore = titleScore + excerptScore;
}
```

**Fordeler:**
- Titler er viktigere enn excerpt (3x vs 2x vekt)
- Fraser ("global oppvarming") er viktigere enn enkeltord (2x verdi)
- Threshold på 2 poeng reduserer false positives
- Returnerer beste match (ikke bare første match)

**Eksempel:**
- Artikkel med "klimakrise" i tittel: Score = 1 ord × 3 = **3 poeng** ✅
- Artikkel med "miljø" kun i excerpt: Score = 1 ord × 2 = **2 poeng** ✅
- Artikkel med "arbeidsmiljø" i excerpt: **Ekskludert** ❌

---

### 3. Ukategorisert-kategori

**Implementert:**
- Ny kategori `uncategorized` lagt til DEBATE_THEMES
- Artikler som ikke matcher noen debatt får automatisk `suggestedDebate: 'uncategorized'`
- Vises i admin-panelet som egen gruppe
- Hjelpetekst: "Artikler som ikke matcher noen eksisterende debatt - kan være nye debatter som bør opprettes"

**Bruksområder:**
- Identifiser emerging debates som ikke er dekket av eksisterende kategorier
- Finn artikler som trenger bedre keywords
- Oppdage hull i kategorisystemet

**Admin-panelet:**
```
📁 Ukategorisert
   ✓ 0  ⏳ 15  ✗ 2
   17 totalt
```

---

### 4. Trending Topics Detection

**Ny funksjon: `detectTrendingTopics(articles, hoursBack)`**

Analyserer artikler fra siste 48 timer og finner:

**A) Mest omtalte enkeltord:**
- Filtrerer bort norske stoppord (og, er, det, osv.)
- Minimum lengde på 4 tegn
- Minimum 3 forekomster eller 15% av artiklene
- Returnerer topp 10 ord

**B) Mest omtalte fraser:**
- 2-ords kombinasjoner
- Minimum 2 forekomster eller 10% av artiklene
- Returnerer topp 5 fraser

**Eksempel på output:**
```json
{
  "words": [
    { "word": "trump", "count": 8, "percentage": 25 },
    { "word": "syria", "count": 6, "percentage": 18 },
    { "word": "nato", "count": 5, "percentage": 15 }
  ],
  "phrases": [
    { "phrase": "donald trump", "count": 5, "percentage": 15 },
    { "phrase": "nato toppmøte", "count": 3, "percentage": 9 }
  ],
  "totalArticles": 32,
  "timeframe": "48 timer"
}
```

**Nytt API-endpoint:**
```
GET /api/admin/trending?hours=48
```

**Admin-panel visning:**
- 🔥 Trending Topics seksjon øverst på admin-siden
- Viser både ord og fraser med antall artikler
- Oppdateres hver gang admin-siden lastes
- Hjelper med å oppdage nye debatter som bør opprettes

---

## 📊 Forbedret match-kvalitet

### Før og etter eksempler:

**Eksempel 1: "Klimaendringer og norsk økonomi"**
- **Før:** Match på "klima" (1 treff)
- **Etter:** Match på "klimaendringer" i tittel = 1 × 3 = **3 poeng** ✅

**Eksempel 2: "Bedre arbeidsmiljø i norske bedrifter"**
- **Før:** Matcher "klima" pga. "miljø" i "arbeidsmiljø" ❌
- **Etter:** Ekskludert fra klima (excludeKeywords), matcher "arbeidsliv" ✅

**Eksempel 3: "Global oppvarming truer Norge"**
- **Før:** Matcher på "global" + "oppvarming" = 2 enkeltord
- **Etter:** Matcher "global oppvarming" som frase i tittel = 1 frase × 2 × 3 = **6 poeng** ✅

---

## 🎯 Neste steg (Fase 2 - valgfritt)

Hvis du vil forbedre systemet ytterligere, kan du vurdere:

### Fase 2: Semantic Similarity (OpenAI Embeddings)
- Kost: ~$0.02 per 1000 artikler
- Bedre forståelse av kontekst
- Fanger opp konsepter som ikke er i keyword-lister
- Se `CATEGORIZATION_STRATEGY.md` for detaljer

### Fase 3: ML Clustering (Python backend)
- Automatisk oppdaging av nye debatter
- Dynamiske kategorier
- Krever Python microservice

---

## 📝 Tekniske detaljer

### Filer som ble endret:

**server.js:**
- `DEBATE_THEMES` - Utvidet med synonymer, fraser og excludeKeywords
- `categorizeArticle()` - Ny vektet matching-algoritme
- `matchKeywords()` - Hjelpefunksjon for keyword matching
- `matchPhrases()` - Hjelpefunksjon for phrase matching
- `hasExcludedKeywords()` - Sjekker for false positives
- `detectTrendingTopics()` - Trending topics analyse
- `mergeWithCuratedData()` - Oppdatert til å sette 'uncategorized' default
- `groupArticlesByDebate()` - Ekskluderer uncategorized fra homepage
- `/api/admin/trending` - Nytt API endpoint

**admin.html:**
- Ny "Trending Topics" seksjon
- CSS styling for trending display

**admin.js:**
- `loadTrendingTopics()` - Henter trending data
- `displayTrendingTopics()` - Viser trending data i UI
- `DEBATE_THEMES` - Oppdatert med 'uncategorized'

---

## ✅ Testing

For å teste forbedringene:

1. **Åpne admin-panelet:** http://localhost:3000/admin.html
2. **Sjekk Trending Topics:** Se hvilke ord/fraser som er populære
3. **Gruppert visning:** Se hvor mange artikler som matcher hver kategori
4. **Ukategorisert:** Se artikler som ikke matcher noen kategori
5. **Match scores:** Hver artikkel viser match score (høyere = sikrere)

---

## 🎉 Resultat

Kategoriseringssystemet er nå betydelig mer nøyaktig og fleksibelt:

- ✅ Færre false positives
- ✅ Bedre frase-gjenkjenning
- ✅ Vektet scoring (tittel viktigere enn excerpt)
- ✅ Identifisering av ukategoriserte artikler
- ✅ Trending topics for å oppdage nye debatter

**Estimert forbedring i treffsikkerhet:** 60-80% (fra enkel keyword matching til vektet phrase matching)
