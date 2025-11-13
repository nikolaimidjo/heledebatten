/**
 * Fetch Content for Aftenposten Articles
 *
 * Updates existing Aftenposten articles with pre-paywall content
 */

require('dotenv').config({ override: true });

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');

async function fetchAftenpostenContent(url) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        // Extract author
        let author = null;
        const authorSelectors = [
            '[class*="byline"]',
            '.author',
            '[rel="author"]',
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
                author = author.replace(/^(av|by|author:|skrevet av|av\s+)/i, '').trim();
                author = author.split('Foto:')[0].trim();
                break;
            }
        }

        // Extract content
        const metaDescription = $('meta[name="description"]').attr('content') || '';
        const articleParagraphs = $('article p, .article-body p, [class*="article"] p')
            .map((i, el) => $(el).text().trim())
            .get()
            .filter(text => text.length > 20)
            .join('\n\n');

        const content = metaDescription ? `${metaDescription}\n\n${articleParagraphs}` : articleParagraphs;

        return { content, author };
    } catch (error) {
        console.error(`   ⚠️  Error fetching ${url}: ${error.message}`);
        return { content: '', author: null };
    }
}

async function updateAftenpostenArticles() {
    console.log('\n📰 Fetching Aftenposten Article Content...\n');

    await db.initializeDatabase();

    // Get all Aftenposten articles without content
    const articles = await db.getAll(`
        SELECT id, title, url
        FROM articles
        WHERE source = 'Aftenposten'
        AND (content IS NULL OR length(content) < 100)
    `);

    console.log(`   Found ${articles.length} Aftenposten articles to update\n`);

    if (articles.length === 0) {
        console.log('✅ All Aftenposten articles already have content!\n');
        process.exit(0);
    }

    let updated = 0;

    for (const article of articles) {
        console.log(`   Fetching: ${article.title.substring(0, 50)}...`);

        const result = await fetchAftenpostenContent(article.url);

        if (result.content && result.content.length > 100) {
            await db.runQuery(
                `UPDATE articles
                 SET content = ?
                 WHERE id = ?`,
                [result.content, article.id]
            );

            console.log(`     ✅ Updated (${result.content.length} chars)`);
            updated++;
        } else {
            console.log(`     ⚠️  No content extracted`);
        }

        await sleep(300);
    }

    console.log(`\n✅ Updated ${updated}/${articles.length} articles\n`);
    process.exit(0);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

updateAftenpostenArticles().catch(err => {
    console.error('❌ Error:', err);
    process.exit(1);
});
