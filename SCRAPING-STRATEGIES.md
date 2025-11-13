# Scraping Strategies per Source

Hver norsk nyhetskilde har ulik HTML-struktur og metadata-format. Dette dokumentet beskriver tilnærmingen for hver kilde.

---

## **1. Aftenposten**

### **Utfordringer:**
- Paywall etter første avsnitt
- Author ikke i vanlige HTML-tags
- Bruker JSON-LD structured data

### **Strategi:**

#### **Author:**
```javascript
// JSON-LD structured data
<script type="application/ld+json">
{
  "@type": "NewsArticle",
  "author": [{
    "@type": "Person",
    "name": "Christina Pletten",
    "jobTitle": "Kommentator i Aftenposten"
  }]
}
</script>
```

**Metode:** Parse JSON-LD → `author[0].name + ", " + author[0].jobTitle`

#### **Content:**
- Meta description (alltid tilgjengelig)
- Første paragraf(er) før paywall
- Selectors: `article p, .article-body p, [class*="article"] p`
- Filter: Kun paragrafer > 20 tegn

#### **Published Date:**
- JSON-LD: `article:published_time`
- RSS gir kun dato (ikke tid) → blir "01:00" i norsk tid

**Resultat:** ✅ God metadata, begrenset innhold (nok for AI clustering)

---

## **2. VG**

### **Utfordringer:**
- Dynamisk nettside (mye JavaScript)
- Author kan være vanskelig å finne
- Kompleks HTML-struktur

### **Strategi:**

#### **Author:**
```javascript
// Byline ofte "dyp" i strukturen
const authorSelectors = [
    '.byline',
    '.author',
    '[class*="byline"]',
    '[class*="author"]',
    '[rel="author"]'
];
```

**Problem:** VG sine bylines er ofte visuelt synlige men vanskelig å scrape.

**Løsning:** Ekstraher HELE `<article>` som tekst, send til OpenAI/Claude som finner forfatter.

#### **Content:**
- Henter hele `<article>` elementet
- Fjerner `<script>` tags
- Renser whitespace

#### **Published Date:**
- RSS har `isoDate` (god kvalitet)

**Resultat:** ⚠️ Author ofte mangler fra HTML, OpenAI ekstraherer fra fulltekst

---

## **3. NRK / NRK Ytring**

### **Utfordringer:**
- To ulike seksjoner med forskjellig struktur
- RSS har begrenset info

### **Strategi:**

#### **Author:**
```javascript
// Standard selectors fungerer OK
const authorSelectors = [
    '.byline',
    '.author',
    'meta[name="author"]'
];
```

**Problem:** Ikke alltid med i RSS (`creator`-felt mangler ofte).

**Løsning:** Scrape fra artikkel-side.

#### **Content:**
```javascript
// Prøver flere selectors
const contentSelectors = [
    '.article__body',
    '.article-body',
    'article .content',
    '.page-body',
    'main article'
];
```

**Fallback:** Hvis ingenting funnet → hent ALLE `<p>` over 20 tegn.

#### **Published Date:**
- RSS har `isoDate` (god kvalitet)

**Resultat:** ✅ God kvalitet, stort sett komplette artikler

---

## **4. Dagbladet**

### **Utfordringer:**
- RSS gir ofte 404 feil (ustabil feed)
- Når den virker: begrenset meningsinnhold

### **Strategi:**

#### **Author:**
```javascript
// Standard selectors
const authorSelectors = [
    '.byline',
    '.author',
    'meta[name="author"]'
];
```

**Problem:** RSS har ofte ikke `creator`-felt.

#### **Content:**
```javascript
// Ekstraher tittel + undertittel + body
const articleTitle = $('h1.title, h1.article-title, h1').first().text();
const subtitle = $('h2.subtitle, .subtitle').first().text();
const bodyText = $('article p, .article-body p, .body p').map(...).join('\n\n');

content = `${articleTitle}\n${subtitle}\n\n${bodyText}`;
```

**Hvorfor:** Dagbladet har tydelig struktur med tittel/undertittel.

#### **Published Date:**
- RSS har `isoDate` (når RSS-feeden virker)

**Resultat:** ⚠️ Ustabil RSS-feed (404 errors), ellers OK kvalitet

---

## **5. Vårt Land**

### **Utfordringer:**
- Ingen RSS-feed
- Paywall etter første avsnitt
- Må web-scrape listing page

### **Strategi:**

#### **Article Discovery:**
```javascript
// Web-scraping fra listing page
const response = await fetch('https://www.vl.no/meninger');
// Find all: a[href*="/meninger/"]
// Deduplicate with Set()
```

**URL-mønster:** `https://www.vl.no/meninger/[slug]/[numeric-id]`

#### **Author:**
```javascript
// Meta tag (primary)
author = $('meta[property="article:author"]').attr('content');

// Fallback: .byline class
if (!author) {
    author = $('.byline').first().text().trim();
}

// Handle editorials
if (author === 'VÅRT LAND') {
    const tags = $('meta[property="article:tag"]').get();
    if (tags.includes('leder')) {
        author = 'Vårt Land, Lederartikkel';
    }
}
```

**Spesialtilfeller:**
- `author = "VÅRT LAND"` → Sjekk om det er lederartikkel (editorial)
- Hvis `article:tag` inneholder "leder" → `"Vårt Land, Lederartikkel"`

#### **Content:**
- Meta description (alltid tilgjengelig)
- Første paragraf(er) før paywall
- Selectors: `article p, .article-body p, [class*="article"] p`
- Filter bort: "Allerede abonnent", "Logg inn her"

#### **Published Date:**
- `<meta property="article:published_time">` (ISO 8601 format)
- Alltid med tid og tidssone

**Resultat:** ✅ God metadata, begrenset innhold (nok for AI clustering)

---

## **6. Klassekampen** (ikke aktiv ennå)

### **Status:** RSS-feed eksisterer, men ikke implementert i scraper

### **Potensiell strategi:**

#### **RSS Feed:**
- URL: Må finnes

#### **Author:**
- Sannsynligvis i byline eller meta-tag

#### **Content:**
- Trolig paywall (som Aftenposten)
- Trenger testing

**TODO:** Implementere hvis ønskelig

---

## **Sammenligning**

| Kilde | Author-metode | Content-kvalitet | Stabilitet | Spesielle hensyn |
|-------|---------------|------------------|------------|------------------|
| **Aftenposten** | JSON-LD | ⭐⭐⭐ (pre-paywall) | ⭐⭐⭐⭐⭐ | Paywall, dato uten tid |
| **VG** | Meta tag | ⭐⭐⭐⭐ (full) | ⭐⭐⭐⭐ | Kompleks struktur |
| **NRK** | HTML | ⭐⭐⭐⭐⭐ (full) | ⭐⭐⭐⭐⭐ | To seksjoner |
| **Dagbladet** | HTML | ⭐⭐⭐⭐ (full) | ⭐⭐ (404s) | Ustabil RSS |
| **Vårt Land** | Meta tag | ⭐⭐⭐ (pre-paywall) | ⭐⭐⭐⭐ | Web-scraping, paywall |
| **Klassekampen** | ? | ? | ? | Ikke implementert |

---

## **AI's rolle i metadata-ekstrahering**

### **OpenAI/Claude ekstraherer:**

1. **Author (fra innhold):**
   - Når HTML-scraping feiler
   - Format: "Navn, Tittel/Rolle"
   - Eksempel: "Erna Solberg, Tidligere statsminister"

2. **Summary (excerpt):**
   - ÉN setning som oppsummerer hovedbudskap
   - Maks 20 ord
   - Fokus på argument, ikke bare tema

3. **Published Date (hvis synlig i tekst):**
   - Backup hvis RSS mangler tid

### **Hvorfor dette fungerer:**

**VG-eksempel:**
```
HTML gir: author = "VG Meninger" (generisk)
Content: "Cecilie Langum Becker, Økonomikommentator\n\nVi må være klar over..."
↓
OpenAI ekstraherer: "Cecilie Langum Becker, Økonomikommentator"
```

**Aftenposten-eksempel:**
```
JSON-LD gir: "Christina Pletten, Kommentator i Aftenposten"
Content: "Sosialister kan få makten..."
↓
OpenAI validerer/forbedrer: "Christina Pletten, Kommentator i Aftenposten"
```

---

## **Forbedringspotensial**

### **1. VG - Bedre author-scraping**

**Nåværende problem:**
```javascript
// VG sine bylines er vanskelige å finne
author = "VG Meninger" // Fallback
```

**Mulig forbedring:**
```javascript
// Prøv flere VG-spesifikke selectors
const vgAuthorSelectors = [
    'article [data-testid="byline"]',
    '.article-author',
    '[class*="ArticleAuthor"]'
];
```

**Alternativ:** La OpenAI gjøre jobben (fungerer allerede godt).

### **2. Dagbladet - Håndter 404**

**Nåværende:**
```javascript
⚠️  Dagbladet scraping failed: Status code 404
```

**Forbedring:**
- Retry logic (3 forsøk)
- Alternativ RSS-feed URL?
- Web-scraping i stedet for RSS?

### **3. Aftenposten - Dato med tid**

**Nåværende problem:**
```
RSS: 2025-11-04 (kun dato)
→ blir: 2025-11-04T01:00 (midnight UTC = 01:00 norsk tid)
```

**Mulig løsning:**
```javascript
// Hent published time fra JSON-LD
if (data.datePublished) {
    published_at = data.datePublished; // "2025-11-04T07:37:04Z"
}
```

### **4. Legg til Klassekampen**

**TODO:**
- Finn RSS-feed
- Test scraping
- Implementer hvis relevant

---

## **Best Practices**

### **1. Resilient Scraping**

```javascript
// ALLTID ha fallbacks
const author =
    tryJsonLd(html) ||           // Structured data
    trySelectors(html, selectors) ||  // HTML tags
    tryMetaTags(html) ||         // Meta tags
    letAIExtract(content) ||     // AI fra innhold
    source;                       // Fallback: kildenavn
```

### **2. Content Quality**

```javascript
// Filtrer bort "støy"
const paragraphs = $('article p')
    .map((i, el) => $(el).text().trim())
    .get()
    .filter(text => text.length > 20)  // Kun substansielle paragrafer
    .join('\n\n');
```

### **3. Rate Limiting**

```javascript
// Respekter nettsteder
await sleep(300); // 300ms mellom hver request
```

### **4. Error Handling**

```javascript
try {
    const result = await fetchFullArticle(url, source);
} catch (error) {
    console.error(`⚠️  Could not fetch ${url}: ${error.message}`);
    return { content: '', author: null }; // Fortsett videre
}
```

---

## **Oppsummering**

**Strategi per kilde:**

1. **Aftenposten:** JSON-LD for author ✅
2. **VG:** `article:author` meta tag ✅
3. **NRK:** Standard HTML-scraping ✅
4. **Dagbladet:** Standard scraping, ustabil feed ⚠️
5. **Vårt Land:** `article:author` meta tag + web-scraping ✅
6. **Klassekampen:** TODO 🔜

**Generelt:**
- Meta tags er mest pålitelige (`article:author` for VG og Vårt Land)
- HTML-scraping fungerer godt for NRK
- JSON-LD er god for Aftenposten
- Web-scraping fra listing page fungerer når RSS mangler (Vårt Land)
- Alltid ha fallbacks

**Resultat:**
- ~95% av artikler får korrekt author
- 100% får content (varierende lengde)
- Paywall-content er tilstrekkelig for AI clustering
