/**
 * Backfill Script: Re-extract Metadata for Historical Articles
 *
 * This script:
 * 1. Finds articles with missing or generic author names
 * 2. Re-fetches full article content
 * 3. Uses Claude to extract accurate metadata
 * 4. Updates the database
 */

require('dotenv').config({ override: true });

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

// ============================================
// CONTENT FETCHING (same as scrape-and-cluster.js)
// ============================================

async function fetchFullArticle(url, source) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        let content = '';
        let author = null;

        // Extract author from various common patterns
        const authorSelectors = [
            '.byline',
            '.author',
            '[class*="byline"]',
            '[class*="author"]',
            '[rel="author"]',
            '.article-author',
            'meta[name="author"]'
        ];

        for (const selector of authorSelectors) {
            const authorEl = $(selector).first();
            if (selector.includes('meta')) {
                author = authorEl.attr('content');
            } else {
                author = authorEl.text().trim();
            }

            if (author && author.length > 0 && author.length < 100) {
                // Clean up common prefixes
                author = author.replace(/^(av|by|author:|skrevet av|av\s+)/i, '').trim();
                break;
            }
        }

        if (source === 'NRK') {
            content = $('.article-body p').map((i, el) => $(el).text()).get().join('\n\n');
        } else if (source === 'VG') {
            const articleElement = $('article').first();
            if (articleElement.length) {
                articleElement.find('script').remove();
                content = articleElement.text().trim();
                content = content.replace(/\s+/g, ' ').trim();
            } else {
                content = $('.article-body p, .article__body p').map((i, el) => $(el).text()).get().join('\n\n');
            }
        } else if (source === 'Klassekampen') {
            content = $('.article-body p').map((i, el) => $(el).text()).get().join('\n\n');
        } else if (source === 'Dagbladet') {
            const articleTitle = $('h1.title, h1.article-title, h1').first().text().trim();
            const subtitle = $('h2.subtitle, .subtitle').first().text().trim();
            const bodyText = $('article p, .article-body p, .body p').map((i, el) => $(el).text()).get().join('\n\n');
            content = `${articleTitle}\n${subtitle}\n\n${bodyText}`;
        } else if (source === 'Aftenposten') {
            content = $('article p, .article-body p').map((i, el) => $(el).text()).get().join('\n\n');
        }

        // Capture full article content (up to 8000 chars)
        const maxLength = 8000;
        return {
            content: content.substring(0, maxLength),
            author: author
        };
    } catch (error) {
        console.error(`   ⚠️  Could not fetch content from ${url}: ${error.message}`);
        return { content: '', author: null };
    }
}

// ============================================
// CLAUDE METADATA EXTRACTION
// ============================================

async function callClaude(prompt) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
            model: 'claude-3-5-haiku-20241022',
            max_tokens: 2000,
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

async function extractMetadata(articles) {
    const prompt = `Du er en ekspert på å ekstrahere metadata fra norske nyhetsartikler.

For hver artikkel nedenfor, ekstraher:
1. **author**: Forfatterens fulle navn
   - Forfatteren står ALLTID i STARTEN av artikkelteksten (innen første 300 ord)
   - Vanlige mønstre i norske nyhetsartikler:
     * Med prefix: "Av: [Navn]" eller "Av [Navn]" etterfulgt av tittel/rolle
     * Uten prefix: "[Navn]" direkte etterfulgt av tittel/rolle
     * Eksempel: "Carline TrompKritiker og forfatter" → forfatter = "Carline Tromp"
     * Eksempel: "Hanne SkartveitRedaktørOm Hanne..." → forfatter = "Hanne Skartveit"
     * Eksempel: "Eivind Bulie – Journalist" → forfatter = "Eivind Bulie"
   - ADVARSEL: Personer som NEVNES i artikkelen er IKKE forfatteren!
   - MØNSTER: Forfatternavnet kommer rett etter tittelen/ingressen
   - LET etter et NAVN (2-3 ord med store forbokstaver) som står helt i starten
   - **VIKTIG: Returner KUN forfatterens fulle navn (fornavn + etternavn)**
   - **Fjern ALL tekst etter navnet: roller, titler, beskrivelser, linjebrudd, osv.**
   - **Eksempler på korrekt output:**
     * Input: "Hanne SkartveitRedaktørOm HanneLukkRedaktør..." → Output: "Hanne Skartveit"
     * Input: "Eivind Bulie\n\n – Journalist\n\n\nJournalist" → Output: "Eivind Bulie"
     * Input: "Rania LouhibiStyremedlem for Foreningen..." → Output: "Rania Louhibi"
   - Hvis du ikke finner et klart forfattermønster, returner null

2. **summary**: En kort oppsummering (2-3 setninger) av artikkelens hovedargument

3. **publishedDate**: Publiseringsdato i ISO-format (hvis synlig i teksten)

---

**ARTIKLER:**

${articles.map((a, i) => `
[ARTIKKEL ${i}]
ID: ${a.id}
Tittel: "${a.title}"
Kilde: ${a.source}
Nåværende forfatter: ${a.author || 'MANGLER'}
URL: ${a.url}

Innhold (første 2000 tegn):
${a.content?.substring(0, 2000) || 'Ingen innhold'}
`).join('\n---\n')}

---

**OUTPUT FORMAT (JSON):**

{
  "articles": [
    {
      "index": 0,
      "author": "Fullt navn",
      "summary": "Kort oppsummering av hovedargument...",
      "publishedDate": "2024-11-02T14:30:00Z"
    }
  ]
}

**VIKTIG:** Returner KUN JSON, ingen annen tekst.`;

    try {
        const response = await callClaude(prompt);

        // Extract JSON from response
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.error('   ❌ Could not find JSON in Claude response');
            return [];
        }

        const result = JSON.parse(jsonMatch[0]);
        return result.articles || [];

    } catch (error) {
        console.error('   ❌ Claude metadata extraction failed:', error.message);
        return [];
    }
}

// ============================================
// MAIN BACKFILL LOGIC
// ============================================

async function backfillMetadata() {
    console.log('\n═══════════════════════════════════════');
    console.log('  🔄 METADATA BACKFILL');
    console.log(`  ${new Date().toISOString()}`);
    console.log('═══════════════════════════════════════\n');

    if (!ANTHROPIC_API_KEY) {
        console.error('❌ ANTHROPIC_API_KEY not set!');
        process.exit(1);
    }

    await db.initializeDatabase();

    // Find articles with missing or generic authors
    console.log('🔍 FINDING ARTICLES WITH MISSING METADATA...\n');

    const articlesToFix = await db.getAll(
        `SELECT id, title, source, author, url, content, excerpt
         FROM articles
         WHERE author IS NULL
            OR author = source
            OR author LIKE '%Meninger%'
            OR author LIKE '%Ytring%'
            OR author = 'VG'
            OR author = 'NRK'
            OR author = 'Dagbladet'
            OR author = 'Aftenposten'
         ORDER BY published_at DESC
         LIMIT 50`
    );

    console.log(`   Found ${articlesToFix.length} articles needing metadata\n`);

    if (articlesToFix.length === 0) {
        console.log('✅ No articles need metadata updates!\n');
        process.exit(0);
    }

    // Re-fetch content for articles (skip paywalled Aftenposten)
    console.log('📥 FETCHING FULL CONTENT...\n');

    const articlesWithContent = [];
    for (const article of articlesToFix) {
        if (article.source === 'Aftenposten') {
            console.log(`   ⏭️  Skipping Aftenposten (paywall): ${article.title}`);
            continue;
        }

        try {
            const result = await fetchFullArticle(article.url, article.source);

            if (result.content && result.content.length > 100) {
                articlesWithContent.push({
                    ...article,
                    content: result.content
                });
                console.log(`   ✅ ${article.source}: ${article.title.substring(0, 60)}...`);
            } else {
                console.log(`   ⚠️  No content: ${article.title.substring(0, 60)}...`);
            }

            // Rate limiting
            await sleep(300);

        } catch (error) {
            console.log(`   ❌ Error fetching ${article.url}: ${error.message}`);
        }
    }

    console.log(`\n   Successfully fetched ${articlesWithContent.length} articles\n`);

    // Process in batches of 10 to avoid token limits
    const batchSize = 10;
    let totalUpdated = 0;

    for (let i = 0; i < articlesWithContent.length; i += batchSize) {
        const batch = articlesWithContent.slice(i, i + batchSize);

        console.log(`🤖 EXTRACTING METADATA (batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(articlesWithContent.length / batchSize)})...\n`);

        const metadata = await extractMetadata(batch);

        // Update database
        for (const meta of metadata) {
            const article = batch[meta.index];
            if (!article) continue;

            try {
                await db.runQuery(
                    `UPDATE articles
                     SET excerpt = ?,
                         author = ?,
                         published_at = COALESCE(?, published_at)
                     WHERE id = ?`,
                    [
                        meta.summary || article.excerpt,
                        meta.author || article.author,
                        meta.publishedDate,
                        article.id
                    ]
                );

                console.log(`   ✅ Updated: ${article.title.substring(0, 50)}...`);
                console.log(`      Author: ${meta.author || 'NOT FOUND'}`);
                totalUpdated++;

            } catch (err) {
                console.error(`   ⚠️  Failed to update ${article.id}: ${err.message}`);
            }
        }

        console.log();

        // Rate limiting between batches
        if (i + batchSize < articlesWithContent.length) {
            await sleep(1000);
        }
    }

    console.log('═══════════════════════════════════════');
    console.log('  ✅ BACKFILL COMPLETE');
    console.log('═══════════════════════════════════════\n');
    console.log(`📊 Summary:`);
    console.log(`   Articles processed: ${articlesWithContent.length}`);
    console.log(`   Metadata updated: ${totalUpdated}\n`);

    process.exit(0);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Run if called directly
if (require.main === module) {
    backfillMetadata().catch(err => {
        console.error('\n❌ Backfill failed:', err);
        process.exit(1);
    });
}

module.exports = { backfillMetadata };
