/**
 * Comprehensive Metadata Backfill Script
 *
 * This script updates ALL articles in the database with the new metadata standard:
 * - Author: "Full Name, Title/Role" (e.g., "Hanne Skartveit, Redaktør")
 * - Summary: One sentence, max 20 words
 *
 * Features:
 * - Processes all articles (not just those with missing metadata)
 * - Batch processing (10 articles at a time)
 * - Resume capability (tracks progress)
 * - Skips Aftenposten (paywall)
 */

require('dotenv').config({ override: true });

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');
const fs = require('fs');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const BATCH_SIZE = 10;
const PROGRESS_FILE = '.backfill-progress.json';

// ============================================
// CONTENT FETCHING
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
            const articleElement = $('article').first();
            if (articleElement.length) {
                articleElement.find('script').remove();
                content = articleElement.text().trim();
                content = content.replace(/\s+/g, ' ').trim();
            } else {
                content = $('.article-body p, .article__body p').map((i, el) => $(el).text()).get().join('\n\n');
            }
        } else if (source === 'Dagbladet') {
            const articleTitle = $('h1.title, h1.article-title, h1').first().text().trim();
            const subtitle = $('h2.subtitle, .subtitle').first().text().trim();
            const bodyText = $('article p, .article-body p, .body p').map((i, el) => $(el).text()).get().join('\n\n');
            content = `${articleTitle}\n${subtitle}\n\n${bodyText}`;
        }

        const maxLength = 8000;
        return content.substring(0, maxLength);
    } catch (error) {
        console.error(`   ⚠️  Could not fetch ${url}: ${error.message}`);
        return '';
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
            max_tokens: 4000,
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

1. **author**: Forfatterens FULLE navn MED tittel/rolle som det vises i artikkelen
   - Forfatteren står ALLTID i STARTEN av artikkelteksten (innen første 300 ord)
   - Vanlige mønstre i norske nyhetsartikler:
     * Med prefix: "Av: [Navn]" eller "Av [Navn]" etterfulgt av tittel/rolle
     * Uten prefix: "[Navn]" direkte etterfulgt av tittel/rolle
     * Eksempel: "Carline TrompKritiker og forfatter" → forfatter = "Carline Tromp, Kritiker og forfatter"
     * Eksempel: "Hanne SkartveitRedaktørOm Hanne..." → forfatter = "Hanne Skartveit, Redaktør"
     * Eksempel: "Eivind Bulie – Journalist" → forfatter = "Eivind Bulie, Journalist"
     * Eksempel: "Omar Svendsen-YagciLeder i Unge Venstre" → forfatter = "Omar Svendsen-Yagci, Leder i Unge Venstre"
   - ADVARSEL: Personer som NEVNES i artikkelen er IKKE forfatteren!
   - MØNSTER: Forfatternavnet kommer rett etter tittelen/ingressen
   - LET etter et NAVN (2-3 ord med store forbokstaver) som står helt i starten
   - **VIKTIG: Inkluder tittel/rolle AKKURAT som den står i artikkelen**
   - **Format: "Fullt Navn, Tittel/rolle"**
   - **Eksempler på korrekt output:**
     * Input: "Hanne SkartveitRedaktørOm HanneLukkRedaktør..." → Output: "Hanne Skartveit, Redaktør"
     * Input: "Eivind Bulie\\n\\n – Journalist\\n\\n\\nJournalist" → Output: "Eivind Bulie, Journalist"
     * Input: "Rania LouhibiStyremedlem for Foreningen..." → Output: "Rania Louhibi, Styremedlem for Foreningen for konservative studenter (FAKS)"
   - Hvis du ikke finner et klart forfattermønster, returner null

2. **summary**: EN SETNING som oppsummerer artikkelens hovedbudskap
   - Maks 20 ord
   - Skal være klar og konsis
   - Fokuser på forfatterens hovedpoeng/argument

3. **publishedDate**: Publiseringsdato i ISO-format (hvis synlig i teksten)

---

**ARTIKLER:**

${articles.map((a, i) => `
[ARTIKKEL ${i}]
Tittel: "${a.title}"
Kilde: ${a.source}
Nåværende forfatter: ${a.author || 'MANGLER'}
URL: ${a.url}

Innhold (første 2500 tegn):
${a.content?.substring(0, 2500) || 'Ingen innhold'}
`).join('\n---\n')}

---

**OUTPUT FORMAT (JSON):**

{
  "articles": [
    {
      "index": 0,
      "author": "Fullt navn, tittel/rolle",
      "summary": "En kort setning som oppsummerer hovedbudskapet.",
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
            console.log('Response:', response);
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
// PROGRESS TRACKING
// ============================================

function loadProgress() {
    try {
        if (fs.existsSync(PROGRESS_FILE)) {
            const data = fs.readFileSync(PROGRESS_FILE, 'utf8');
            return JSON.parse(data);
        }
    } catch (error) {
        console.error('⚠️  Could not load progress file:', error.message);
    }
    return { processedIds: [], lastBatch: 0 };
}

function saveProgress(progress) {
    try {
        fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2));
    } catch (error) {
        console.error('⚠️  Could not save progress:', error.message);
    }
}

// ============================================
// MAIN BACKFILL LOGIC
// ============================================

async function backfillAllMetadata() {
    console.log('\n═══════════════════════════════════════');
    console.log('  🔄 COMPREHENSIVE METADATA BACKFILL');
    console.log(`  ${new Date().toISOString()}`);
    console.log('═══════════════════════════════════════\n');

    if (!ANTHROPIC_API_KEY) {
        console.error('❌ ANTHROPIC_API_KEY not set!');
        process.exit(1);
    }

    await db.initializeDatabase();

    // Load progress
    const progress = loadProgress();
    console.log(`📂 Progress: ${progress.processedIds.length} articles already processed\n`);

    // Get all articles (excluding already processed if resuming)
    console.log('🔍 LOADING ARTICLES...\n');

    let query = `SELECT id, title, source, author, url, content, excerpt
                 FROM articles
                 WHERE source != 'Aftenposten'`;

    if (progress.processedIds.length > 0) {
        const excludeIds = progress.processedIds.map(id => `'${id}'`).join(',');
        query += ` AND id NOT IN (${excludeIds})`;
    }

    query += ' ORDER BY published_at DESC';

    const allArticles = await db.getAll(query);

    console.log(`   Found ${allArticles.length} articles to process`);
    console.log(`   (${progress.processedIds.length} already completed)\n`);

    if (allArticles.length === 0) {
        console.log('✅ All articles already processed!\n');
        // Clean up progress file
        if (fs.existsSync(PROGRESS_FILE)) {
            fs.unlinkSync(PROGRESS_FILE);
        }
        process.exit(0);
    }

    // Fetch full content
    console.log('📥 FETCHING FULL CONTENT...\n');

    const articlesWithContent = [];
    let fetchCount = 0;

    for (const article of allArticles) {
        try {
            const content = await fetchFullArticle(article.url, article.source);

            if (content && content.length > 100) {
                articlesWithContent.push({
                    ...article,
                    content: content
                });
                fetchCount++;

                if (fetchCount % 10 === 0) {
                    console.log(`   Fetched ${fetchCount}/${allArticles.length} articles...`);
                }
            } else {
                console.log(`   ⚠️  No content: ${article.title.substring(0, 50)}...`);
            }

            await sleep(300);

        } catch (error) {
            console.error(`   ❌ Error fetching ${article.url}: ${error.message}`);
        }
    }

    console.log(`\n   ✅ Successfully fetched ${articlesWithContent.length} articles\n`);

    // Process in batches
    console.log(`🤖 EXTRACTING METADATA (${BATCH_SIZE} articles per batch)...\n`);

    let totalUpdated = 0;
    const totalBatches = Math.ceil(articlesWithContent.length / BATCH_SIZE);

    for (let i = 0; i < articlesWithContent.length; i += BATCH_SIZE) {
        const batch = articlesWithContent.slice(i, i + BATCH_SIZE);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;

        console.log(`📦 BATCH ${batchNum}/${totalBatches} (${batch.length} articles)...\n`);

        const metadata = await extractMetadata(batch);

        // Update database
        for (const meta of metadata) {
            const article = batch[meta.index];
            if (!article) continue;

            try {
                await db.runQuery(
                    `UPDATE articles
                     SET author = ?,
                         excerpt = ?,
                         published_at = COALESCE(?, published_at)
                     WHERE id = ?`,
                    [
                        meta.author || article.author,
                        meta.summary || article.excerpt,
                        meta.publishedDate,
                        article.id
                    ]
                );

                console.log(`   ✅ ${article.title.substring(0, 50)}...`);
                console.log(`      Author: ${meta.author || 'NOT FOUND'}`);
                console.log(`      Summary: ${meta.summary || 'NOT FOUND'}\n`);

                totalUpdated++;
                progress.processedIds.push(article.id);

            } catch (err) {
                console.error(`   ⚠️  Failed to update ${article.id}: ${err.message}`);
            }
        }

        // Save progress after each batch
        progress.lastBatch = batchNum;
        saveProgress(progress);
        console.log(`   💾 Progress saved (batch ${batchNum}/${totalBatches})\n`);

        // Rate limiting between batches
        if (i + BATCH_SIZE < articlesWithContent.length) {
            console.log('   ⏳ Waiting 2 seconds before next batch...\n');
            await sleep(2000);
        }
    }

    // Clean up progress file on completion
    if (fs.existsSync(PROGRESS_FILE)) {
        fs.unlinkSync(PROGRESS_FILE);
    }

    console.log('═══════════════════════════════════════');
    console.log('  ✅ BACKFILL COMPLETE');
    console.log('═══════════════════════════════════════\n');
    console.log(`📊 Summary:`);
    console.log(`   Total articles: ${allArticles.length}`);
    console.log(`   Content fetched: ${articlesWithContent.length}`);
    console.log(`   Metadata updated: ${totalUpdated}\n`);

    process.exit(0);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Run if called directly
if (require.main === module) {
    backfillAllMetadata().catch(err => {
        console.error('\n❌ Backfill failed:', err);
        process.exit(1);
    });
}

module.exports = { backfillAllMetadata };
