# Kategoriserings-strategi for Debatt-Aggregator

## Nåværende tilstand (Nivå 1: Enkel nøkkelord-matching)

### Hvordan det fungerer nå:
```javascript
// Simple keyword matching
const keywords = ['klima', 'miljø', 'utslipp'];
const matches = keywords.filter(k => text.includes(k)).length;
```

### Problemer:
- ❌ "Klima" != "klimaendringer" != "global oppvarming"
- ❌ Kontekst ignoreres - "arbeidsmiljø" != "miljø"
- ❌ Statiske kategorier - fanger ikke nye debatter
- ❌ Kun enkeltord, ikke fraser ("kunstig intelligens" splittes)
- ❌ Ingen vekting - tittel like viktig som sistesetning

---

## Nivå 2: Forbedret Nøkkelord-matching (realistisk nå)

### Implementer:

#### A) **Bedre nøkkelord-lister med synonymer**
```javascript
const DEBATE_THEMES = {
    klima: {
        keywords: [
            'klima', 'klimaendring', 'global oppvarming',
            'klimakrise', 'klimamål', 'co2', 'utslipp',
            'miljø', 'bærekraft', 'forurensing', 'grønn',
            'fossilt', 'fornybar', 'paris-avtalen'
        ],
        phrases: [
            'global oppvarming', 'grønne skiftet',
            'klima og miljø', 'null utslipp'
        ],
        title: 'Klima og miljø',
        weight: {
            title: 3,      // Tredobbel vekt
            excerpt: 2,    // Dobbel vekt
            content: 1     // Normal vekt
        }
    }
}
```

#### B) **Vektet matching**
```javascript
function categorizeArticleWeighted(article) {
    const titleScore = matchKeywords(article.title, theme.keywords) * 3;
    const excerptScore = matchKeywords(article.excerpt, theme.keywords) * 2;

    const totalScore = titleScore + excerptScore;
    const threshold = 2; // Krever minst 2 poeng

    if (totalScore >= threshold) {
        return { themeId, score: totalScore };
    }
}
```

#### C) **Frase-matching (multi-word)**
```javascript
function matchPhrases(text, phrases) {
    return phrases.filter(phrase =>
        text.toLowerCase().includes(phrase.toLowerCase())
    ).length;
}
```

#### D) **Fuzzy matching for typos**
```javascript
// Bruk npm-pakke: fuzzyset.js eller string-similarity
const similarity = stringSimilarity.compareTwoStrings('klimaendring', 'klimaendringer');
if (similarity > 0.85) { // 85% match
    return true;
}
```

### Implementasjon (kan gjøres nå):
```javascript
npm install string-similarity
```

---

## Nivå 3: Hybrid med Manuell Kurering (Anbefalt)

### Flyt:
```
1. Artikler hentes →
2. Auto-kategorisering (vektet nøkkelord) →
3. Forslag vises i Admin-panel →
4. Menneske godkjenner/justerer →
5. Vises på forsiden
```

### Dette HAR du allerede!
Men kan forbedres:

#### A) **Trending Topics Detection**
```javascript
// Finn emner som plutselig får mange artikler
function detectTrendingTopics(articles) {
    const last24h = articles.filter(a =>
        new Date(a.date) > Date.now() - 24*60*60*1000
    );

    // Gruppér ord som forekommer ofte
    const wordFrequency = {};
    last24h.forEach(article => {
        const words = article.title.toLowerCase().split(' ');
        words.forEach(word => {
            if (word.length > 5) { // Ignorer korte ord
                wordFrequency[word] = (wordFrequency[word] || 0) + 1;
            }
        });
    });

    // Finn ord som forekommer i >3 artikler siste 24t
    return Object.entries(wordFrequency)
        .filter(([word, count]) => count >= 3)
        .sort((a, b) => b[1] - a[1]);
}
```

#### B) **Ukategoriserte artikler**
```javascript
// Lag en "Ukategorisert"-kategori
const uncategorized = articles.filter(a => !a.suggestedDebate);

// Vis disse i admin med forslag til nye kategorier
```

---

## Nivå 4: Semantic Similarity (Medium avansert)

### Bruk OpenAI API for embedding-based matching:

```javascript
const openai = require('openai');

// 1. Lag embeddings for hver kategori (én gang)
const categoryEmbeddings = {
    klima: await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: "Klimaendringer, global oppvarming, miljø, bærekraft, utslipp"
    }),
    // ...
};

// 2. Lag embedding for hver artikkel
const articleEmbedding = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: article.title + " " + article.excerpt
});

// 3. Beregn cosine similarity
function cosineSimilarity(a, b) {
    const dotProduct = a.reduce((sum, val, i) => sum + val * b[i], 0);
    const magA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
    const magB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));
    return dotProduct / (magA * magB);
}

// 4. Match artikkel til nærmeste kategori
const bestMatch = Object.entries(categoryEmbeddings)
    .map(([category, embedding]) => ({
        category,
        similarity: cosineSimilarity(articleEmbedding, embedding)
    }))
    .sort((a, b) => b.similarity - a.similarity)[0];

if (bestMatch.similarity > 0.7) { // 70% threshold
    return bestMatch.category;
}
```

**Kostnad:** ~$0.00002 per artikkel (~$0.02 per 1000 artikler)

---

## Nivå 5: Full ML med Clustering (Avansert)

### Bruk Python backend med NLP:

```python
from sklearn.cluster import DBSCAN
from sentence_transformers import SentenceTransformer

# 1. Last pre-trained norsk modell
model = SentenceTransformer('NbAiLab/nb-sbert-base')

# 2. Generer embeddings for alle artikler
embeddings = model.encode([a['title'] + " " + a['excerpt']
                          for a in articles])

# 3. Cluster artikler automatisk
clustering = DBSCAN(eps=0.3, min_samples=2).fit(embeddings)

# 4. Generer debatt-titler automatisk med GPT
for cluster_id in set(clustering.labels_):
    cluster_articles = [articles[i] for i in
                       np.where(clustering.labels_ == cluster_id)[0]]

    # Bruk GPT til å lage tittel
    debate_title = gpt_generate_title(cluster_articles)
```

**Dette krever:**
- Python backend
- ~500MB modell-nedlasting
- Mer kompleks infrastruktur

---

## 🎯 ANBEFALING FOR DITT PROSJEKT

### **Fase 1 (1-2 dager):** Forbedre nåværende system
✅ Utvid nøkkelord-lister med synonymer og fraser
✅ Implementer vektet matching (tittel > ingress)
✅ Legg til "Ukategorisert"-kategori
✅ Vis trending-ord i admin

### **Fase 2 (1 uke):** Semantic similarity
✅ Integrer OpenAI Embeddings API
✅ Automatisk forslag basert på semantisk likhet
✅ Fortsatt menneske i løkken via admin

### **Fase 3 (fremtidig):** ML-backend
✅ Python microservice for clustering
✅ Automatisk trend-detection
✅ Dynamiske kategorier

---

## 📝 KONKRET NESTE STEG

Vil du at jeg:

1. **Forbedrer nøkkelord-listene** med bedre synonymer og fraser?
2. **Implementerer vektet matching** (tittel viktigere enn excerpt)?
3. **Legger til trending topics detection** (ord som dukker opp ofte siste 24t)?
4. **Lager "Ukategorisert"-kategori** for artikler som ikke matcher?
5. **Integrerer OpenAI** for semantisk kategorisering?

Hva vil gi mest verdi for deg akkurat nå?
