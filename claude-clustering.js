/**
 * AI Clustering Module (OpenAI GPT-4)
 *
 * Tar inn nye artikler og:
 * 1. Sjekker om de matcher eksisterende debatter
 * 2. Oppretter nye debatter hvis nødvendig
 * 3. Oppdaterer database
 */

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database.js');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const AI_PROVIDER = process.env.AI_PROVIDER || 'openai'; // 'claude' or 'openai'
const MAX_ARTICLES_PER_BATCH = 100; // Økt fra 50 til 100 for å fange flere debatter
const HIGH_CONFIDENCE_THRESHOLD = 0.85; // Auto-publish threshold
const LOW_CONFIDENCE_THRESHOLD = 0.7; // Below this, save as pending match

// ============================================
// UTILITY FUNCTIONS
// ============================================

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ============================================
// AI API (DUAL PROVIDER SUPPORT)
// ============================================

async function callAI(prompt, options = {}) {
    if (AI_PROVIDER === 'openai') {
        // OpenAI API
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${OPENAI_API_KEY}`
            },
            body: JSON.stringify({
                model: options.model || 'gpt-4o-mini',
                max_tokens: options.maxTokens || 4000,
                temperature: 0.2,
                messages: [{ role: 'user', content: prompt }]
            })
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`OpenAI API error: ${error}`);
        }

        const data = await response.json();
        return data.choices[0].message.content;
    } else {
        // Anthropic Claude API
        const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': ANTHROPIC_API_KEY,
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify({
                model: options.model || 'claude-3-5-haiku-20241022',
                max_tokens: options.maxTokens || 4000,
                temperature: 0.2,
                messages: [{ role: 'user', content: prompt }]
            })
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`Claude API error: ${error}`);
        }

        const data = await response.json();
        return data.content[0].text;
    }
}

// ============================================
// FETCH ARTICLE CONTENT
// ============================================

async function fetchFullArticle(url, source) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        let content = '';

        if (source === 'NRK') {
            content = $('.article-body p').map((i, el) => $(el).text()).get().join('\n\n');
        } else if (source === 'VG') {
            content = $('.article-body p, .article__body p').map((i, el) => $(el).text()).get().join('\n\n');
        } else if (source === 'Klassekampen') {
            content = $('.article-body p').map((i, el) => $(el).text()).get().join('\n\n');
        } else if (source === 'Dagbladet') {
            // Try to get better title from article page
            const articleTitle = $('h1.title, h1.article-title, h1').first().text().trim();
            const subtitle = $('h2.subtitle, .subtitle').first().text().trim();
            const bodyText = $('article p, .article-body p, .body p').map((i, el) => $(el).text()).get().join('\n\n');

            content = `${articleTitle}\n${subtitle}\n\n${bodyText}`;
        }

        // Limit to 1000 characters to save tokens
        return content.substring(0, 1000);
    } catch (error) {
        console.error(`   ⚠️  Kunne ikke hente innhold fra ${url}: ${error.message}`);
        return '';
    }
}

// ============================================
// DEBATE DETECTION
// ============================================

async function analyzeArticlesForDebates(articles) {
    console.log(`\n🤖 Analyserer ${articles.length} artikler med Claude...`);

    // Enrich articles with full content (only for free sources)
    console.log('📥 Henter fullt innhold fra artikler...');
    for (const article of articles) {
        // Skip paywall sources
        if (article.source !== 'Aftenposten') {
            console.log(`   - ${article.title.substring(0, 60)}...`);
            article.fullContent = await fetchFullArticle(article.url, article.source);
            await sleep(500); // Rate limiting
        }
    }

    const articleSummaries = articles.map((a, i) => ({
        id: i,
        date: a.published_at.substring(0, 10),
        title: a.title,
        content: a.fullContent || a.summary || '',
        source: a.source
    }));

    const prompt = `Du er en ekspert på norske samfunnsdebatter. Din oppgave er å identifisere REELLE debatter - ikke bare tematiske overlapp.

**HVA ER EN REELL DEBATT?**

En REELL debatt må oppfylle ALLE disse kriteriene:

1. **Trigger-artikkel**: En spesifikk artikkel som setter ord på noe kontroversielt eller provoserende
2. **Respons eller kontekst**: Andre artikler som enten:
   - EKSPLISITT responderer på trigger-artikkelen
   - Gir kontekst eller bakgrunn til samme debatt
   - Diskuterer samme spesifikke sak fra ulike vinkler
3. **Uenighet/dialog/analyse**: Artikler som er uenige, støtter, nyanserer, analyserer
4. **Samme spesifikke sak**: Ikke bare samme generelle tema
5. **Tett i tid**: Publisert innen 7-14 dager

**KRITISK: KUN MENINGSINNHOLD!**
✅ Inkluder: Kommentarer, kronikker, analyser, meningsytringer, debattinnlegg
❌ IKKE inkluder: Nyhetsartikler, reportasjer, intervjuer, rene faktaoppslag

**IKKE EN DEBATT:**
❌ Artikler om generelt samme tema
❌ Artikler som tilfeldigvis bruker samme ord, men diskuterer ulike saker
❌ Artikler spredt over lang tid
❌ Nyhetsartikler eller reportasjer (selv om de handler om samme sak)

**VIKTIG:** Artikler kan være del av samme debatt selv om de bruker HELT ULIKE ORD!

Eksempler:
- "løftebrudd", "budsjettbløff", "sløsing" → SAMME politiske skandale
- "husmødre", "tradwives", "husmorhæren" → SAMME sosialt fenomen

---

**ARTIKLER TIL ANALYSE:**

${articleSummaries.map(a => `
[${a.id}] ${a.date} | ${a.source}
TITTEL: "${a.title}"

INNHOLD:
${a.content.substring(0, 800)}
${a.content.length > 800 ? '...' : ''}
`).join('\n---\n')}

---

**OPPGAVE:**

Identifiser kun 1-4 REELLE debatter (hvis det finnes noen).

For hver debatt du finner:
1. Forklar hvorfor det er en REELL debatt om en SPESIFIKK sak
2. Identifiser trigger-artikkelen
3. Forklar hvordan andre artikler responderer
4. Vis at artiklene er tett i tid

Returner JSON (INGEN annen tekst):
{
  "debates": [
    {
      "title": "Kort, spesifikk tittel (maks 50 tegn)",
      "description": "Hva debatten handler om",
      "theme": "hovedtema",
      "eventContext": "Hvilken HENDELSE eller SAK artiklene diskuterer",
      "eventDate": "YYYY-MM-DD",
      "articleIds": [0, 3, 7],
      "reasoning": "Forklaring på hvorfor dette er en REELL debatt",
      "debateScore": 8
    }
  ]
}

**VIKTIG om eventContext:**
- Beskriv den FAKTISKE hendelsen/saken som utløste debatten
- Eksempel: "AP la frem statsbudsjett 14. oktober med kutt i gratis ferge"
- Ikke bare si "debatt om budsjett", men HVILKEN konkret hendelse

debateScore (1-10):
- 9-10: Klar hendelse + eksplisitte responser
- 7-8: God debatt om spesifikk sak
- 5-6: Mulig debatt, litt usikker

Returner kun debatter med score ≥ 7.`;

    const providerName = AI_PROVIDER === 'openai' ? 'OpenAI GPT-4' : 'Claude';
    console.log(`📤 Sender ${articles.length} artikler til ${providerName}...`);

    const response = await callAI(prompt);

    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
        console.error('❌ Kunne ikke finne JSON i AI respons');
        return [];
    }

    const result = JSON.parse(jsonMatch[0]);
    console.log(`✅ ${providerName} fant ${result.debates?.length || 0} REELLE debatter`);

    if (!result.debates) {
        return [];
    }

    // Map back to full articles
    return result.debates
        .filter(d => d.debateScore >= 8)  // Økt fra 7 til 8 for strengere kvalitetskontroll
        .map(debate => ({
            ...debate,
            articles: debate.articleIds.map(id => articles[id]).filter(Boolean)
        }))
        .filter(d => d.articles.length >= 2);  // En debatt krever minst 2 artikler
}

// ============================================
// DEBATE MATCHING
// ============================================

async function validateDebateMatch(newDebate, existingDebate) {
    const prompt = `Du er en ekspert på norske samfunnsdebatter. Din oppgave er å avgjøre om to debatter er DEN SAMME debatten eller ikke.

**EKSISTERENDE DEBATT:**
Tittel: "${existingDebate.title}"
Beskrivelse: ${existingDebate.description}
Hendelse: ${existingDebate.event_context}
Dato: ${existingDebate.event_date}
Artikler (${existingDebate.articles?.length || 0}):
${(existingDebate.articles || []).slice(0, 5).map(a => `- ${a.title} (${a.source}, ${a.published_at?.substring(0, 10)})`).join('\n')}

**NY DEBATT:**
Tittel: "${newDebate.title}"
Beskrivelse: ${newDebate.description}
Hendelse: ${newDebate.eventContext}
Dato: ${newDebate.eventDate}
Tags: ${newDebate.theme}
Artikler (${newDebate.articles.length}):
${newDebate.articles.slice(0, 5).map(a => `- ${a.title} (${a.source}, ${a.published_at?.substring(0, 10)})`).join('\n')}

**OPPGAVE:**
Vurder om disse to debattene diskuterer SAMME SPESIFIKKE SAK/HENDELSE, eller om de er to forskjellige debatter.

Husk:
- De kan bruke HELT ULIKE ORD, men likevel være samme debatt
- Eksempel: "budsjettbløff" og "løftebrudd" kan være samme politiske skandale
- Eksempel: "husmødre" og "tradwives" kan være samme sosialt fenomen
- De MÅ handle om samme konkrete hendelse/sak, ikke bare samme generelle tema
- De MÅ være tett i tid (innen 2-3 uker)

Returner JSON (INGEN annen tekst):
{
  "isMatch": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "Kort forklaring"
}`;

    try {
        const response = await callAI(prompt, { maxTokens: 500 });
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.error('   ⚠️  Kunne ikke parse AI respons for validering');
            return false;
        }
        const result = JSON.parse(jsonMatch[0]);
        return result.isMatch && result.confidence >= 0.7;
    } catch (error) {
        console.error(`   ⚠️  Feil ved AI validering: ${error.message}`);
        return false; // Ved feil, anta at det ikke er match
    }
}

async function matchToExistingDebates(newDebates, existingDebates) {
    console.log('\n🔍 Sjekker om nye debatter matcher eksisterende...');

    const matched = [];
    const unmatched = [];
    const needsValidation = []; // For usikre matcher

    // Filtrer kun aktive debatter (both published and unpublished)
    const activeDebates = existingDebates.filter(d => d.status === 'active' || d.status === 'pending');

    for (const newDebate of newDebates) {
        let bestMatch = null;
        let bestScore = 0;

        for (const existingDebate of activeDebates) {
            // Get debate articles for comparison
            const existingArticles = await db.getDebateArticles(existingDebate.id);

            // 1. Tittel og tema likhet (40%)
            const titleSimilarity = calculateSimilarity(
                newDebate.title.toLowerCase(),
                existingDebate.title.toLowerCase()
            );

            const themeSimilarity = calculateSimilarity(
                newDebate.theme || '',
                newDebate.theme || '' // Database doesn't have tags field
            );

            const textScore = (titleSimilarity * 0.7) + (themeSimilarity * 0.3);

            // 2. Event context likhet (30%)
            const contextSimilarity = calculateSimilarity(
                (newDebate.eventContext || '').toLowerCase(),
                (existingDebate.event_context || '').toLowerCase()
            );

            // 3. Tidsvindu - artikler innen 14 dager? (20%)
            let timeScore = 0;
            if (newDebate.eventDate && existingDebate.event_date) {
                const daysDiff = Math.abs(
                    (new Date(newDebate.eventDate) - new Date(existingDebate.event_date)) / (1000 * 60 * 60 * 24)
                );
                timeScore = daysDiff <= 14 ? 1 - (daysDiff / 14) : 0;
            }

            // 4. Artikkel-overlapp - deler de noen artikler? (10%)
            const existingUrls = new Set(existingArticles.map(a => a.url));
            const newUrls = new Set((newDebate.articles || []).map(a => a.url));
            const sharedArticles = [...newUrls].filter(url => existingUrls.has(url));
            const overlapScore = sharedArticles.length > 0 ? 1 : 0;

            // Total score
            const score = (textScore * 0.4) + (contextSimilarity * 0.3) + (timeScore * 0.2) + (overlapScore * 0.1);

            if (score > bestScore) {
                bestScore = score;
                bestMatch = existingDebate;
            }
        }

        // Beslutningslogikk:
        // - Score ≥ 0.7: Automatisk match
        // - Score 0.5-0.7: Trenger Claude validering
        // - Score < 0.5: Ny debatt
        if (bestScore >= 0.7) {
            console.log(`   ✅ "${newDebate.title}" matcher "${bestMatch.title}" (score: ${bestScore.toFixed(2)})`);
            matched.push({ newDebate, existingDebate: bestMatch, score: bestScore });
        } else if (bestScore >= 0.5) {
            console.log(`   🤔 "${newDebate.title}" mulig match med "${bestMatch.title}" (score: ${bestScore.toFixed(2)}) - validerer...`);
            needsValidation.push({ newDebate, existingDebate: bestMatch, score: bestScore });
        } else {
            console.log(`   🆕 "${newDebate.title}" er en ny debatt (best score: ${bestScore.toFixed(2)})`);
            unmatched.push(newDebate);
        }
    }

    // Valider usikre matcher med Claude
    if (needsValidation.length > 0) {
        console.log(`\n🤖 Validerer ${needsValidation.length} usikre matcher med Claude...`);
        for (const validation of needsValidation) {
            // Get articles for validation
            validation.existingDebate.articles = await db.getDebateArticles(validation.existingDebate.id);

            const isMatch = await validateDebateMatch(validation.newDebate, validation.existingDebate);
            if (isMatch) {
                console.log(`   ✅ Claude bekrefter: "${validation.newDebate.title}" = "${validation.existingDebate.title}"`);
                matched.push({ newDebate: validation.newDebate, existingDebate: validation.existingDebate, score: validation.score });
            } else {
                console.log(`   ❌ Claude avviser: "${validation.newDebate.title}" ≠ "${validation.existingDebate.title}"`);
                unmatched.push(validation.newDebate);
            }
            await sleep(1000); // Rate limiting
        }
    }

    return { matched, unmatched };
}

function calculateSimilarity(str1, str2) {
    // Simple word overlap similarity
    const words1 = new Set(str1.split(/\s+/));
    const words2 = new Set(str2.split(/\s+/));

    const intersection = new Set([...words1].filter(x => words2.has(x)));
    const union = new Set([...words1, ...words2]);

    return intersection.size / union.size;
}

// ============================================
// DEBATE MANAGEMENT (DATABASE)
// ============================================

/**
 * Create new debate in database
 * High confidence debates (≥0.85) are auto-published
 * Lower confidence debates (0.7-0.85) require admin approval
 */
async function createDebateInDatabase(debate, confidence = 0.8) {
    const debateData = {
        title: debate.title,
        description: debate.description,
        summary: debate.description,
        eventContext: debate.eventContext || null,
        eventDate: debate.eventDate || null,
        status: confidence >= HIGH_CONFIDENCE_THRESHOLD ? 'active' : 'pending',
        createdBy: 'ai-auto',
        confidence_score: confidence,
        reasoning: debate.reasoning || null,
        articles: debate.articles // Will be linked by createDebate function
    };

    const debateId = await db.createDebate(debateData);
    console.log(`   ✅ Opprettet debatt "${debate.title}" (ID: ${debateId}, confidence: ${confidence.toFixed(2)})`);

    return debateId;
}

/**
 * Add new articles to existing debate
 */
async function addArticlesToDebate(debateId, articles, confidence = 0.8) {
    let addedCount = 0;

    for (const article of articles) {
        const articleId = article.id || article.url;

        // Check if already linked
        const alreadyLinked = await db.isArticleInDebate(articleId, debateId);
        if (alreadyLinked) {
            continue;
        }

        // Add article to debate
        await db.addArticleToDebate(debateId, articleId, confidence, 'ai-auto');
        addedCount++;
    }

    if (addedCount > 0) {
        await db.updateDebateStats(debateId);
        console.log(`   📝 Lagt til ${addedCount} nye artikler i debatt ${debateId}`);
    }

    return addedCount;
}

// ============================================
// MAIN CLUSTERING FUNCTION
// ============================================

async function clusterArticles(newArticles) {
    // Check API key based on provider
    if (AI_PROVIDER === 'openai' && !OPENAI_API_KEY) {
        throw new Error('OPENAI_API_KEY environment variable not set');
    } else if (AI_PROVIDER === 'claude' && !ANTHROPIC_API_KEY) {
        throw new Error('ANTHROPIC_API_KEY environment variable not set');
    }

    const providerName = AI_PROVIDER === 'openai' ? 'GPT-4' : 'Claude';
    console.log(`\n🤖 AI CLUSTERING (${providerName})`);
    console.log(`   Provider: ${AI_PROVIDER.toUpperCase()}`);
    console.log(`   Artikler å analysere: ${newArticles.length}`);

    // Limit batch size
    const articlesToAnalyze = newArticles.slice(0, MAX_ARTICLES_PER_BATCH);

    if (newArticles.length > MAX_ARTICLES_PER_BATCH) {
        console.log(`   ⚠️  Begrenset til ${MAX_ARTICLES_PER_BATCH} artikler`);
    }

    // Step 1: Analyze articles for debates
    const detectedDebates = await analyzeArticlesForDebates(articlesToAnalyze);

    if (detectedDebates.length === 0) {
        const providerName = AI_PROVIDER === 'openai' ? 'GPT-4' : 'Claude';
        console.log(`   ℹ️  ${providerName} fant ingen nye debatter`);
        return {
            newDebates: 0,
            updatedDebates: 0,
            lowConfidenceMatches: 0,
            pendingDebates: 0
        };
    }

    // Step 2: Load existing debates from database
    const existingDebates = await db.getActiveDebates();

    // Step 3: Match to existing debates
    const { matched, unmatched } = await matchToExistingDebates(
        detectedDebates,
        existingDebates
    );

    // Step 4: Update existing debates with new articles
    let updatedCount = 0;
    let lowConfidenceCount = 0;

    for (const { newDebate, existingDebate, score } of matched) {
        if (score >= HIGH_CONFIDENCE_THRESHOLD) {
            // High confidence - add articles directly
            const added = await addArticlesToDebate(existingDebate.id, newDebate.articles, score);
            if (added > 0) {
                updatedCount++;
            }
        } else {
            // Medium confidence - save as pending match for admin review
            for (const article of newDebate.articles) {
                const articleId = article.id || article.url;
                const alreadyLinked = await db.isArticleInDebate(articleId, existingDebate.id);
                if (!alreadyLinked) {
                    await db.savePendingMatch(
                        articleId,
                        existingDebate.id,
                        score,
                        `Mulig match (score: ${score.toFixed(2)}): ${article.title}`
                    );
                    lowConfidenceCount++;
                }
            }
            console.log(`   ⚠️  ${newDebate.articles.length} artikler lagret som pending matches for debatt "${existingDebate.title}"`);
        }
    }

    // Step 5: Create new debates
    let newDebatesCount = 0;
    let pendingDebatesCount = 0;

    for (const newDebate of unmatched) {
        const confidence = (newDebate.debateScore || 8) / 10; // Convert 1-10 score to 0-1

        const debateId = await createDebateInDatabase(newDebate, confidence);

        if (confidence >= HIGH_CONFIDENCE_THRESHOLD) {
            newDebatesCount++;
        } else {
            pendingDebatesCount++;
        }
    }

    console.log(`\n✅ Oppdaterte ${updatedCount} eksisterende debatter`);
    console.log(`🆕 Opprettet ${newDebatesCount} nye debatter (auto-published)`);
    if (pendingDebatesCount > 0) {
        console.log(`⏳ Opprettet ${pendingDebatesCount} debatter som venter på godkjenning`);
    }
    if (lowConfidenceCount > 0) {
        console.log(`⚠️  ${lowConfidenceCount} artikkel-matcher venter på godkjenning`);
    }

    return {
        newDebates: newDebatesCount,
        updatedDebates: updatedCount,
        lowConfidenceMatches: lowConfidenceCount,
        pendingDebates: pendingDebatesCount
    };
}

// ============================================
// EXPORTS
// ============================================

module.exports = {
    clusterArticles
};
