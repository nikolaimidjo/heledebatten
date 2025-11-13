/**
 * Update Metadata for Published Debates
 *
 * This script specifically targets articles in published debates that are
 * missing author information or have suboptimal metadata.
 */

require('dotenv').config({ override: true });

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

// Published debate IDs
const PUBLISHED_DEBATES = [
    'tradwives-og-husmorhaeren-1762077446615',
    'aps-budsjettbloff-1762077446621',
    'krfu-leder-om-abort-etter-voldtekt-1762077446628'
];

// ============================================
// CONTENT FETCHING
// ============================================

async function fetchFullArticle(url, source) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        let content = '';

        if (source === 'NRK' || source === 'NRK Ytring') {
            // Try multiple selectors for NRK articles
            const bodySelectors = [
                '.article-body',
                '.article__body',
                '.article-content',
                '[class*="article-body"]',
                'article',
                '.content'
            ];

            for (const selector of bodySelectors) {
                const text = $(selector).find('p').map((i, el) => $(el).text()).get().join('\n\n');
                if (text && text.length > 100) {
                    content = text;
                    break;
                }
            }

            // If still no content, try getting all paragraphs
            if (!content || content.length < 100) {
                content = $('p').map((i, el) => $(el).text()).get().join('\n\n');
            }
        } else if (source === 'VG') {
            const articleElement = $('article').first();
            if (articleElement.length) {
                articleElement.find('script').remove();
                content = articleElement.text().trim();
                content = content.replace(/\s+/g, ' ').trim();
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
   - Format: "Fullt Navn, Tittel/rolle"
   - Eksempler: "Carline Tromp, Kritiker og forfatter", "Hanne Skartveit, Redaktør"
   - Hvis ingen klar forfatter finnes, bruk kilde + "Ytring" (f.eks. "NRK Ytring")

2. **summary**: EN SETNING som oppsummerer artikkelens hovedbudskap
   - Maks 20 ord
   - Skal være klar og konsis

3. **publishedDate**: Publiseringsdato i ISO-format (hvis synlig)

---

**ARTIKLER:**

${articles.map((a, i) => `
[ARTIKKEL ${i}]
Tittel: "${a.title}"
Kilde: ${a.source}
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
      "summary": "En kort setning.",
      "publishedDate": "2024-11-02T14:30:00Z"
    }
  ]
}

**VIKTIG:** Returner KUN JSON, ingen annen tekst.`;

    try {
        const response = await callClaude(prompt);
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.error('   ❌ Could not find JSON in Claude response');
            return [];
        }
        const result = JSON.parse(jsonMatch[0]);
        return result.articles || [];
    } catch (error) {
        console.error('   ❌ Claude extraction failed:', error.message);
        return [];
    }
}

// ============================================
// MAIN UPDATE LOGIC
// ============================================

async function updatePublishedDebates() {
    console.log('\n═══════════════════════════════════════');
    console.log('  🔄 UPDATE PUBLISHED DEBATES METADATA');
    console.log('═══════════════════════════════════════\n');

    await db.initializeDatabase();

    // Get all articles in published debates that need updating
    const articlesToUpdate = await db.getAll(
        `SELECT DISTINCT a.id, a.title, a.source, a.author, a.url, a.content, a.excerpt
         FROM articles a
         JOIN debate_articles da ON a.id = da.article_id
         WHERE da.debate_id IN (${PUBLISHED_DEBATES.map(id => `'${id}'`).join(',')})
         AND (a.author NOT LIKE '%,%' OR a.author IS NULL OR LENGTH(a.excerpt) > 100)`
    );

    console.log(`📊 Found ${articlesToUpdate.length} articles needing updates\n`);

    if (articlesToUpdate.length === 0) {
        console.log('✅ All published debates already have complete metadata!\n');
        process.exit(0);
    }

    // Fetch full content
    console.log('📥 FETCHING FULL CONTENT...\n');

    const articlesWithContent = [];
    for (const article of articlesToUpdate) {
        try {
            const content = await fetchFullArticle(article.url, article.source);

            if (content && content.length > 100) {
                articlesWithContent.push({
                    ...article,
                    content: content
                });
                console.log(`   ✅ ${article.source}: ${article.title.substring(0, 60)}...`);
            } else {
                console.log(`   ⚠️  No content: ${article.title.substring(0, 60)}...`);
            }

            await sleep(300);
        } catch (error) {
            console.error(`   ❌ Error: ${article.url}: ${error.message}`);
        }
    }

    console.log(`\n   ✅ Fetched ${articlesWithContent.length} articles\n`);

    // Extract metadata
    console.log('🤖 EXTRACTING METADATA...\n');

    const metadata = await extractMetadata(articlesWithContent);

    // Update database
    console.log('💾 UPDATING DATABASE...\n');

    let updated = 0;
    for (const meta of metadata) {
        const article = articlesWithContent[meta.index];
        if (!article) continue;

        try {
            await db.runQuery(
                `UPDATE articles
                 SET author = ?,
                     excerpt = ?,
                     published_at = COALESCE(?, published_at)
                 WHERE id = ?`,
                [
                    meta.author || article.author || `${article.source} Meninger`,
                    meta.summary || article.excerpt,
                    meta.publishedDate,
                    article.id
                ]
            );

            console.log(`   ✅ ${article.title.substring(0, 50)}...`);
            console.log(`      Author: ${meta.author || 'NOT FOUND'}`);
            console.log(`      Summary: ${meta.summary || 'NOT FOUND'}\n`);
            updated++;
        } catch (err) {
            console.error(`   ⚠️  Failed: ${article.id}: ${err.message}`);
        }
    }

    console.log('═══════════════════════════════════════');
    console.log('  ✅ UPDATE COMPLETE');
    console.log('═══════════════════════════════════════\n');
    console.log(`📊 Summary:`);
    console.log(`   Articles updated: ${updated}/${articlesToUpdate.length}\n`);

    process.exit(0);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

updatePublishedDebates().catch(err => {
    console.error('\n❌ Update failed:', err);
    process.exit(1);
});
