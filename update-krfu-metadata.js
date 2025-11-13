require('dotenv').config({ override: true });
const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');

const DEBATE_ID = 'krfu-leder-om-abort-etter-voldtekt-1762077446628';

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

async function callClaude(prompt) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': process.env.ANTHROPIC_API_KEY,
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

async function extractMetadataForDebate() {
    console.log('\n═══════════════════════════════════════');
    console.log('  🔄 UPDATE KRFU DEBATE METADATA');
    console.log('═══════════════════════════════════════\n');

    await db.initializeDatabase();

    // Get all articles in the debate
    const articles = await db.getAll(
        `SELECT a.id, a.title, a.source, a.author, a.url, a.excerpt
         FROM articles a
         JOIN debate_articles da ON a.id = da.article_id
         WHERE da.debate_id = ?
         ORDER BY a.published_at`,
        [DEBATE_ID]
    );

    console.log(`📊 Found ${articles.length} articles in KrFU debate\n`);
    console.log('📥 FETCHING FULL CONTENT...\n');

    // Fetch full content for each article
    const articlesWithContent = [];
    for (const article of articles) {
        const content = await fetchFullArticle(article.url, article.source);

        if (content && content.length > 100) {
            articlesWithContent.push({
                ...article,
                content: content
            });
            console.log(`   ✅ ${article.source}: ${article.title}`);
        } else {
            console.log(`   ⚠️  No content: ${article.title}`);
        }

        await sleep(300);
    }

    console.log(`\n   Successfully fetched ${articlesWithContent.length} articles\n`);

    // Extract metadata with Claude
    console.log('🤖 EXTRACTING METADATA WITH CLAUDE...\n');

    const prompt = `Du er en ekspert på å ekstrahere metadata fra norske nyhetsartikler.

For hver artikkel nedenfor, ekstraher:

1. **author**: Forfatterens FULLE navn MED tittel/rolle som det vises i artikkelen
   - Eksempler:
     * "Omar Svendsen-Yagci, TikToker og sentralstyremedlem i AUF"
     * "Hanne Skartveit, redaktør"
     * "Carline Tromp, kritiker og forfatter"
     * "Eivind Bulie, journalist"
     * "Rania Louhibi, styremedlem for Foreningen for konservative studenter (FAKS)"
   - VIKTIG: Inkluder tittel/rolle AKKURAT som den står i artikkelen
   - Forfatteren står helt i STARTEN av artikkelteksten (innen første 300 ord)

2. **summary**: EN SETNING som oppsummerer artikkelens hovedbudskap
   - Maks 20 ord
   - Skal være klar og konsis
   - Fokuser på forfatterens hovedpoeng/argument

---

**ARTIKLER:**

${articlesWithContent.map((a, i) => `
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
      "summary": "En kort setning som oppsummerer hovedbudskapet."
    }
  ]
}

**VIKTIG:** Returner KUN JSON, ingen annen tekst.`;

    try {
        const response = await callClaude(prompt);

        // Extract JSON from response
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.error('❌ Could not find JSON in Claude response');
            console.log('Response:', response);
            return;
        }

        const result = JSON.parse(jsonMatch[0]);

        console.log(`✅ Extracted metadata for ${result.articles.length} articles\n`);
        console.log('💾 UPDATING DATABASE...\n');

        // Update database
        let updated = 0;
        for (const meta of result.articles) {
            const article = articlesWithContent[meta.index];
            if (!article) continue;

            try {
                await db.runQuery(
                    `UPDATE articles
                     SET author = ?,
                         excerpt = ?
                     WHERE id = ?`,
                    [
                        meta.author,
                        meta.summary,
                        article.id
                    ]
                );

                console.log(`✅ ${article.title}`);
                console.log(`   Author: ${meta.author}`);
                console.log(`   Summary: ${meta.summary}\n`);
                updated++;

            } catch (err) {
                console.error(`⚠️  Failed to update ${article.id}: ${err.message}`);
            }
        }

        console.log('═══════════════════════════════════════');
        console.log('  ✅ UPDATE COMPLETE');
        console.log('═══════════════════════════════════════\n');
        console.log(`📊 Summary:`);
        console.log(`   Articles updated: ${updated}/${articlesWithContent.length}\n`);

    } catch (error) {
        console.error('❌ Claude extraction failed:', error.message);
    }

    process.exit(0);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

extractMetadataForDebate();
