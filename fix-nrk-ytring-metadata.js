/**
 * Fix NRK Ytring Articles - Full Content Extraction
 *
 * This script:
 * 1. Fetches complete article content from NRK Ytring
 * 2. Stores the content in the database
 * 3. Uses Claude to extract author (with title) + summary from full content
 */

require('dotenv').config({ override: true });

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

// ============================================
// ENHANCED NRK CONTENT FETCHING
// ============================================

async function fetchNRKArticle(url) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        // Extract author name and role
        let authorName = $('.author__name').text().trim();
        let authorRole = $('.author__title, .author__role').text().trim();

        // Extract full article content
        let content = '';

        // Try multiple content selectors for NRK
        const contentSelectors = [
            '.article__body',
            '.article-body',
            'article .content',
            '.page-body',
            'main article'
        ];

        for (const selector of contentSelectors) {
            const paragraphs = $(selector).find('p').map((i, el) => $(el).text().trim()).get();
            if (paragraphs.length > 0) {
                content = paragraphs.join('\n\n');
                break;
            }
        }

        // If still no content, try getting ALL paragraphs
        if (!content || content.length < 100) {
            content = $('p').map((i, el) => $(el).text().trim()).get()
                .filter(text => text.length > 20) // Filter out short paragraphs
                .join('\n\n');
        }

        // Get title
        const title = $('h1').first().text().trim();

        return {
            title: title,
            content: content.substring(0, 8000),
            extractedAuthor: authorName,
            extractedRole: authorRole
        };

    } catch (error) {
        console.error(`   ⚠️  Could not fetch ${url}: ${error.message}`);
        return null;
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

async function extractMetadataFromFullArticle(article) {
    const prompt = `Du er en ekspert på å ekstrahere metadata fra norske nyhetsartikler.

Analyser denne NRK Ytring-artikkelen og ekstraher:

1. **author**: Forfatterens FULLE navn MED tittel/rolle
   - Format: "Fullt Navn, Tittel/rolle"
   - Jeg har hentet ut forfatternavnet fra HTML: "${article.extractedAuthor}"
   - Finn forfatterens rolle/tittel fra artikkelens innhold (f.eks. "Kommentator", "Forsker", "Samfunnsdebattant", etc.)
   - Hvis rolle ikke finnes, bruk bare navnet
   - Eksempel: "Håvard Syvertsen, Kommentator"

2. **summary**: EN SETNING som oppsummerer artikkelens hovedbudskap
   - Maks 20 ord
   - Skal være klar og konsis
   - Les HELE artikkelen for å forstå hovedpoenget

---

**ARTIKKEL:**

Tittel: "${article.title}"
Forfatter (fra HTML): ${article.extractedAuthor}
Rolle (fra HTML): ${article.extractedRole || 'Ikke funnet'}

Full artikkelinnhold:
${article.content}

---

**OUTPUT FORMAT (JSON):**

{
  "author": "Fullt navn, tittel/rolle",
  "summary": "En kort setning som oppsummerer hovedbudskapet."
}

**VIKTIG:**
- Les HELE artikkelen for å forstå konteksten
- Returner KUN JSON, ingen annen tekst`;

    try {
        const response = await callClaude(prompt);
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.error('   ❌ Could not find JSON in Claude response');
            return null;
        }
        return JSON.parse(jsonMatch[0]);
    } catch (error) {
        console.error('   ❌ Claude extraction failed:', error.message);
        return null;
    }
}

// ============================================
// MAIN SCRIPT
// ============================================

async function fixNRKYtringArticles() {
    console.log('\n═══════════════════════════════════════');
    console.log('  🔄 FIX NRK YTRING METADATA');
    console.log('═══════════════════════════════════════\n');

    await db.initializeDatabase();

    // Get all NRK Ytring articles in published debates
    const articles = await db.getAll(
        `SELECT DISTINCT a.id, a.title, a.url, a.source
         FROM articles a
         JOIN debate_articles da ON a.id = da.article_id
         WHERE da.debate_id IN (
             SELECT id FROM debates WHERE is_published = 1
         )
         AND a.source IN ('NRK Ytring', 'NRK')
         AND (a.author = 'NRK Ytring' OR a.author IS NULL OR a.content IS NULL)`
    );

    console.log(`📊 Found ${articles.length} NRK articles to fix\n`);

    if (articles.length === 0) {
        console.log('✅ All NRK articles already have complete metadata!\n');
        process.exit(0);
    }

    console.log('📥 FETCHING FULL ARTICLES...\n');

    let updated = 0;

    for (const article of articles) {
        console.log(`\n📰 Processing: ${article.title.substring(0, 60)}...`);

        // Fetch full article
        const fullArticle = await fetchNRKArticle(article.url);

        if (!fullArticle || !fullArticle.content || fullArticle.content.length < 100) {
            console.log(`   ⚠️  Could not fetch content`);
            await sleep(300);
            continue;
        }

        console.log(`   ✅ Fetched ${fullArticle.content.length} chars`);
        console.log(`   👤 Extracted author from HTML: ${fullArticle.extractedAuthor}`);

        // Extract metadata with Claude
        console.log(`   🤖 Asking Claude to analyze full article...`);

        const metadata = await extractMetadataFromFullArticle(fullArticle);

        if (!metadata) {
            console.log(`   ⚠️  Claude extraction failed`);
            await sleep(300);
            continue;
        }

        // Update database with content AND metadata
        try {
            await db.runQuery(
                `UPDATE articles
                 SET content = ?,
                     author = ?,
                     excerpt = ?
                 WHERE id = ?`,
                [
                    fullArticle.content,
                    metadata.author || fullArticle.extractedAuthor || 'NRK Ytring',
                    metadata.summary,
                    article.id
                ]
            );

            console.log(`   ✅ UPDATED:`);
            console.log(`      Author: ${metadata.author}`);
            console.log(`      Summary: ${metadata.summary}`);

            updated++;

        } catch (err) {
            console.error(`   ❌ Database update failed: ${err.message}`);
        }

        await sleep(500);
    }

    console.log('\n═══════════════════════════════════════');
    console.log('  ✅ FIX COMPLETE');
    console.log('═══════════════════════════════════════\n');
    console.log(`📊 Summary:`);
    console.log(`   Articles processed: ${articles.length}`);
    console.log(`   Successfully updated: ${updated}\n`);

    process.exit(0);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

fixNRKYtringArticles().catch(err => {
    console.error('\n❌ Script failed:', err);
    process.exit(1);
});
