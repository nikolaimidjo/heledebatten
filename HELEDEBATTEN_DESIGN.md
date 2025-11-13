# heledebatten.no - Systemdesign

## 🎯 Konsept

**heledebatten.no** følger spesifikke, hendelsesdrevne debatter i norske medier.

### Eksempler på debatter:
- "Ulrikke Brandstorp-debatten" (utløst av en VG-artikkel)
- "Tradwife-fenomenet" (trend på sosiale medier)
- "Stoltenberg som sentralbanksjef" (politisk utnevnelse)

### Kjennetegn på en debatt:
- ✅ Springer ut fra en spesifikk hendelse/endring
- ✅ Engasjerende - flere stemmer deltar
- ✅ Tydelige argumenter i flere retninger
- ✅ Minst 3+ artikler om samme tema
- ✅ Begrenset tidsvindu (dager/uker)

---

## 🏗️ Arkitektur

### **1. Forsiden (index.html)**

```
┌────────────────────────────────────────────┐
│  HELEDEBATTEN.NO                           │
├────────────────────────────────────────────┤
│                                            │
│  🔥 Aktive debatter                        │
│  ┌──────────────────────────────────────┐ │
│  │ 💬 Ulrikke Brandstorp-debatten       │ │
│  │    23 artikler • Startet 15. okt     │ │
│  │    [Les debatten →]                  │ │
│  └──────────────────────────────────────┘ │
│  ┌──────────────────────────────────────┐ │
│  │ 💬 Tradwife-fenomenet                │ │
│  │    12 artikler • Startet 8. nov      │ │
│  │    [Les debatten →]                  │ │
│  └──────────────────────────────────────┘ │
│                                            │
│  📰 Alle meninger og debattinnlegg         │
│  ┌──────────────────────────────────────┐ │
│  │ [VG] "Regjeringen svikter klimaet"   │ │
│  │ Tags: #klima #politikk               │ │
│  │ 2 timer siden                        │ │
│  └──────────────────────────────────────┘ │
│  ┌──────────────────────────────────────┐ │
│  │ [AP] "Hvorfor jeg sluttet å jobbe"   │ │
│  │ Tags: #arbeidsliv                    │ │
│  │ 3 timer siden                        │ │
│  └──────────────────────────────────────┘ │
│  ┌──────────────────────────────────────┐ │
│  │ [KK] "Pensjonsreformen er urettferd" │ │
│  │ Tags: #pensjon #politikk             │ │
│  │ 5 timer siden                        │ │
│  └──────────────────────────────────────┘ │
│                                            │
│  [Last flere →]                            │
└────────────────────────────────────────────┘
```

**To seksjoner:**
1. **Aktive debatter** - Kuraterte, spesifikke debatter (3+ artikler)
2. **Alle meninger** - Strøm av alle artikler (uansett om de er i en debatt)

---

### **2. Debatt-side (debate.html?id=ulrikke-brandstorp)**

```
┌────────────────────────────────────────────┐
│  ← Tilbake til forsiden                    │
├────────────────────────────────────────────┤
│  💬 Ulrikke Brandstorp-debatten            │
│                                            │
│  📋 Oppsummering                           │
│  Diskusjonen om hvorvidt Ulrikke           │
│  Brandstorp burde fått fortsette som       │
│  programleder på NRK. Debatten startet     │
│  etter VG-artikkelen "Ulrikke burde        │
│  fått jobbe" 15. oktober.                  │
│                                            │
│  🔥 Utløser:                               │
│  ┌──────────────────────────────────────┐ │
│  │ [VG] "Ulrikke burde fått jobbe"      │ │
│  │ 15. okt 2024                         │ │
│  │ [Les artikkel →]                     │ │
│  └──────────────────────────────────────┘ │
│                                            │
│  📊 23 artikler • 5 kilder • 3 dager       │
│  Tags: #medier #identitet #ytringsfrihet   │
│                                            │
│  📰 Tidslinje (nyeste først)               │
│  ┌──────────────────────────────────────┐ │
│  │ [AP] "NRK gjorde rett valg"          │ │
│  │ 2 timer siden                        │ │
│  └──────────────────────────────────────┘ │
│  ┌──────────────────────────────────────┐ │
│  │ [Dagbladet] "Ulrikke fortjente bedre"│ │
│  │ 4 timer siden                        │ │
│  └──────────────────────────────────────┘ │
│  │ ... 21 flere artikler                │ │
└────────────────────────────────────────────┘
```

**Inneholder:**
- Oppsummering av debatten
- Trigger-artikkel (den som startet det hele)
- Statistikk (antall artikler, kilder, varighet)
- Tags for bredere kategorier
- Tidslinje med alle artikler

---

### **3. Admin-panel (admin.html)**

```
┌────────────────────────────────────────────┐
│  🔧 ADMIN PANEL                            │
├────────────────────────────────────────────┤
│                                            │
│  🤖 AI-forslag til nye debatter            │
│  ┌──────────────────────────────────────┐ │
│  │ 💡 Ulrikke Brandstorp-debatten       │ │
│  │    📊 23 artikler funnet (siste 48t) │ │
│  │    📰 VG, AP, NRK, Dagbladet, KK     │ │
│  │    🔑 Nøkkelord: ulrikke, brandstorp │ │
│  │    📅 15. okt - 18. okt              │ │
│  │                                      │ │
│  │    🔥 Trigger:                       │ │
│  │    [VG] "Ulrikke burde fått jobbe"   │ │
│  │                                      │ │
│  │    [Opprett debatt] [Ignorer]        │ │
│  └──────────────────────────────────────┘ │
│                                            │
│  📋 Aktive debatter (2)                    │
│  ┌──────────────────────────────────────┐ │
│  │ 🔥 Tradwife-fenomenet                │ │
│  │    12 artikler • Siste: 2t siden     │ │
│  │    [Rediger] [Arkiver] [Se artikler] │ │
│  └──────────────────────────────────────┘ │
│                                            │
│  📰 Ukategoriserte artikler (47)           │
│  (Artikler som ikke er i en debatt)       │
│  ┌──────────────────────────────────────┐ │
│  │ [VG] "Klimakrisen eskalerer"         │ │
│  │ 💡 AI-forslag: Ingen debatt          │ │
│  │ Tags: #klima                         │ │
│  │ [Godkjenn som standalone]            │ │
│  └──────────────────────────────────────┘ │
└────────────────────────────────────────────┘
```

**Funksjoner:**
1. **AI-forslag** - Viser clustere av artikler som kan være debatter
2. **Debatt-administrasjon** - Rediger, arkiver, se artikler
3. **Ukategoriserte artikler** - Artikler som ikke matcher en debatt
4. **Tagging** - Legg til tags (#klima, #politikk, etc.)

---

## 🗄️ Database-struktur

### **debates.json** (ny fil)
```json
{
  "debates": [
    {
      "id": "ulrikke-brandstorp-2024",
      "slug": "ulrikke-brandstorp",
      "title": "Ulrikke Brandstorp-debatten",
      "description": "Diskusjonen om hvorvidt Ulrikke Brandstorp burde fått fortsette som programleder på NRK",
      "summary": "Debatten startet etter VG-artikkelen...",
      "triggerArticle": {
        "id": "vg-ulrikke-123",
        "title": "Ulrikke burde fått jobbe",
        "url": "https://www.vg.no/...",
        "source": "VG",
        "date": "2024-10-15T10:00:00Z",
        "author": "..."
      },
      "keywords": ["ulrikke", "brandstorp", "nrk", "programleder"],
      "tags": ["medier", "identitet", "ytringsfrihet"],
      "createdAt": "2024-10-15T10:00:00Z",
      "createdBy": "admin",
      "status": "active",
      "stats": {
        "articleCount": 23,
        "sources": ["VG", "Aftenposten", "NRK", "Dagbladet", "Klassekampen"],
        "firstArticle": "2024-10-15T10:00:00Z",
        "lastArticle": "2024-10-18T14:30:00Z",
        "peakDate": "2024-10-16"
      }
    }
  ]
}
```

### **articles.json** (oppdatert struktur)
```json
{
  "articles": {
    "vg-ulrikke-123": {
      "id": "vg-ulrikke-123",
      "title": "Ulrikke burde fått jobbe",
      "source": "VG",
      "author": "...",
      "date": "2024-10-15T10:00:00Z",
      "excerpt": "...",
      "url": "https://...",

      "debateId": "ulrikke-brandstorp-2024",
      "isTrigger": true,
      "tags": ["medier", "identitet"],

      "matchedBy": "gpt-4o-mini",
      "confidence": 95,
      "status": "approved",
      "approvedAt": "2024-10-15T11:00:00Z",
      "approvedBy": "admin"
    },
    "ap-klimakrise-456": {
      "id": "ap-klimakrise-456",
      "title": "Klimakrisen eskalerer",
      "debateId": null,
      "tags": ["klima", "politikk"],
      "status": "approved"
    }
  }
}
```

---

## 🤖 AI-system

### **1. Debatt-oppdaging (daglig kjøring)**

```javascript
// Kjøres hver morgen kl 08:00
async function discoverNewDebates() {
    const last48h = await getArticlesLast48Hours();

    const prompt = `Du er ekspert på norske debatter. Analyser disse ${last48h.length} artiklene fra siste 48 timer.

En debatt har disse kjennetegnene:
- Minst 3 artikler om SAMME spesifikke hendelse/person/tema
- Springer ut fra en konkret hendelse (ikke generell kategori)
- Engasjerende - flere meninger i flere retninger
- Eksempler: "Ulrikke-debatten", "Tradwife-fenomenet", "Stoltenberg-utnevnelsen"

Artikler:
${last48h.map(a => `${a.date} - [${a.source}] "${a.title}"\n   ${a.excerpt}`).join('\n\n')}

Identifiser 0-5 potensielle debatter. For hver:
1. Kort navn (2-5 ord, f.eks. "Ulrikke-debatten")
2. Beskrivelse (1-2 setninger)
3. Hvilken artikkel startet det (trigger)
4. Hvilke andre artikler hører til (match via tittel)
5. Foreslåtte tags (3-5 ord, f.eks. "medier, identitet")
6. Confidence (0-100%)

Kun foreslå hvis confidence > 70% og minst 3 artikler.

Svar i JSON.`;

    const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" }
    });

    return JSON.parse(response.choices[0].message.content);
}
```

### **2. Artikkel-matching (sanntid)**

```javascript
// Når ny artikkel kommer inn
async function matchArticleToDebate(article) {
    const activeDebates = await getActiveDebates();

    if (activeDebates.length === 0) {
        return { debateId: null, tags: await suggestTags(article) };
    }

    const prompt = `Matcher denne artikkelen en av de aktive debattene?

Artikkel:
Tittel: "${article.title}"
Ingress: "${article.excerpt}"
Kilde: ${article.source}
Dato: ${article.date}

Aktive debatter:
${activeDebates.map((d, i) => `${i+1}. ${d.title}
   ${d.description}
   Nøkkelord: ${d.keywords.join(', ')}
   ${d.stats.articleCount} artikler så langt`).join('\n\n')}
${activeDebates.length + 1}. Ingen match

Svar i JSON:
{
  "debateNumber": 1-${activeDebates.length + 1},
  "confidence": 0-100,
  "reasoning": "kort begrunnelse",
  "suggestedTags": ["tag1", "tag2"]
}`;

    const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" }
    });

    const result = JSON.parse(response.choices[0].message.content);

    if (result.confidence > 80 && result.debateNumber <= activeDebates.length) {
        return {
            debateId: activeDebates[result.debateNumber - 1].id,
            confidence: result.confidence,
            reasoning: result.reasoning,
            tags: result.suggestedTags,
            autoApproved: true
        };
    }

    return {
        debateId: null,
        tags: result.suggestedTags,
        autoApproved: false
    };
}
```

---

## 📊 API-endepunkter

### **Nye endpoints:**

```javascript
// Hent aktive debatter (for forsiden)
GET /api/debates
→ { debates: [...], count: 2 }

// Hent én debatt med alle artikler
GET /api/debates/:debateId
→ { debate: {...}, articles: [...] }

// Hent artikkel-strøm (alle artikler, inkl. de uten debatt)
GET /api/articles/stream?limit=20&offset=0
→ { articles: [...], total: 143, hasMore: true }

// Admin: Få AI-forslag til nye debatter
GET /api/admin/discover-debates
→ { suggestions: [...], analyzedArticles: 47 }

// Admin: Opprett ny debatt
POST /api/admin/debates
{ title, description, triggerArticleId, keywords, tags }
→ { success: true, debateId: "..." }

// Admin: Rediger debatt
PUT /api/admin/debates/:debateId
{ title, description, summary, tags, status }
→ { success: true }

// Admin: Arkiver debatt
POST /api/admin/debates/:debateId/archive
→ { success: true }

// Admin: Koble artikkel til debatt
POST /api/admin/articles/:articleId/assign
{ debateId, isTrigger }
→ { success: true }

// Admin: Legg til tags på artikkel
POST /api/admin/articles/:articleId/tags
{ tags: ["klima", "politikk"] }
→ { success: true }
```

---

## 🎨 UI-komponenter

### **Forside:**
- Hero med "Aktive debatter" (2-5 kort)
- Stor strøm med alle artikler (infinite scroll)
- Filtrer strøm etter tags
- Søk i artikler

### **Debatt-side:**
- Oppsummering øverst
- Trigger-artikkel fremhevet
- Statistikk (artikler, kilder, tidsperiode)
- Tags
- Tidslinje med alle artikler (zigzag layout)
- "Del debatten" knapp

### **Admin-panel:**
- AI-forslag til debatter (cards)
- Knapp: "Opprett debatt" (modal med form)
- Liste over aktive debatter
- Rediger debatt (modal)
- Ukategoriserte artikler
- Bulk-tagging

---

## 🚀 Implementasjons-rekkefølge

### **Fase 1: Database & Backend**
1. Lag `debates.json` struktur
2. Oppdater `articles.json` struktur
3. Lag API-endpoints for debates
4. Lag artikel-strøm endpoint

### **Fase 2: AI-system**
1. Implementer debatt-oppdaging
2. Implementer artikkel-matching
3. Implementer tag-forslag

### **Fase 3: Admin-panel**
1. "AI-forslag" seksjon
2. "Opprett debatt" modal
3. Debatt-administrasjon
4. Tag-system

### **Fase 4: Frontends**
1. Oppdater forside (aktive debatter + strøm)
2. Lag ny debatt-side
3. Styling og UX

---

## 💰 Kostnader (estimert)

**GPT-4o (debatt-oppdaging, 1x/dag):**
- 50 artikler × 100 tokens × 30 dager = 150k tokens/måned
- Kostnad: ~$0.75/måned

**GPT-4o-mini (artikkel-matching, sanntid):**
- 50 artikler/dag × 200 tokens × 30 dager = 300k tokens/måned
- Kostnad: ~$0.02/måned

**Total: ~$1/måned** (neglisjerbar)

---

## ✅ Dette løser:

1. ✅ Dynamiske debatter (ikke statiske kategorier)
2. ✅ AI-oppdaging av nye debatter
3. ✅ Artikkel-strøm på forsiden
4. ✅ Tags for brede kategorier
5. ✅ Trigger-artikkel i debatt-oppsummering
6. ✅ Skalerbart (kan håndtere 100+ debatter)

---

## 🎯 Neste steg

Hvis du godkjenner dette designet, starter jeg implementeringen i denne rekkefølgen:

1. **Backend & Database** - Ny struktur for debates + API
2. **AI-system** - Oppdaging og matching
3. **Admin-panel** - Debatt-kurering
4. **Forside** - Aktive debatter + strøm

**Godkjent? Skal jeg starte?** 🚀
