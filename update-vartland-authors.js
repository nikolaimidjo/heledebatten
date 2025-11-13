/**
 * Update Vårt Land Authors and Content
 *
 * Fetches author information and content from Vårt Land articles
 * that are missing proper metadata
 */

require('dotenv').config({ override: true });

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');

async function fetchVartLandMetadata(url) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        // Extract metadata
        const metaDescription = $('meta[name="description"]').attr('content') || '';
        const articleParagraphs = $('article p, .article-body p, [class*="article"] p')
            .map((i, el) => $(el).text().trim())
            .get()
            .filter(text => {
                // Exclude paywall prompts
                if (text.includes('Allerede abonnent') ||
                    text.toLowerCase().includes('logg inn her')) {
                    return false;
                }
                return text.length > 20;
            })
            .join('\n\n');

        const content = (metaDescription ? `${metaDescription}\n\n${articleParagraphs}` : articleParagraphs).substring(0, 8000);

        // Extract author from meta tag (primary) or .byline (fallback)
        let author = $('meta[property="article:author"]').attr('content');

        if (!author) {
            author = $('.byline').first().text().trim();
        }

        // Handle editorials - check if it's a "leder" (editorial)
        if (author === 'VÅRT LAND') {
            const tags = $('meta[property="article:tag"]')
                .map((i, el) => $(el).attr('content'))
                .get();

            if (tags.includes('leder')) {
                author = 'Vårt Land, Lederartikkel';
            }
        }

        // Extract published date from meta tag
        const publishedDate = $('meta[property="article:published_time"]').attr('content');

        return {
            content,
            author,
            publishedDate
        };
    } catch (error) {
        console.error(`   ⚠️  Error fetching ${url}: ${error.message}`);
        return null;
    }
}

async function updateVartLandArticles() {
    console.log('\n📝 Updating Vårt Land Articles...\\n');

    await db.initializeDatabase();

    // Get all Vårt Land articles with generic author or missing content
    const articles = await db.getAll(`
        SELECT id, title, url, author, content
        FROM articles
        WHERE source = 'Vårt Land'
        AND (
            author IS NULL
            OR author = 'Vårt Land'
            OR content IS NULL
            OR content = ''
            OR LENGTH(content) < 100
        )
    `);

    console.log(`   Found ${articles.length} Vårt Land articles needing updates\\n`);

    if (articles.length === 0) {
        console.log('✅ All Vårt Land articles already have proper metadata!\\n');
        process.exit(0);
    }

    let updated = 0;
    let notFound = 0;

    for (const article of articles) {
        console.log(`   Fetching: ${article.title.substring(0, 60)}...`);

        const metadata = await fetchVartLandMetadata(article.url);

        if (metadata && metadata.author && metadata.content && metadata.content.length > 50) {
            await db.runQuery(
                `UPDATE articles
                 SET author = ?,
                     content = ?,
                     published_at = COALESCE(?, published_at)
                 WHERE id = ?`,
                [metadata.author, metadata.content, metadata.publishedDate, article.id]
            );

            console.log(`     ✅ Updated: ${metadata.author.substring(0, 60)}`);
            console.log(`     📄 Content length: ${metadata.content.length} chars`);
            updated++;
        } else {
            console.log(`     ⚠️  Metadata not found or incomplete`);
            notFound++;
        }

        // Rate limiting
        await sleep(300);
    }

    console.log(`\\n✅ Updated ${updated}/${articles.length} articles`);
    if (notFound > 0) {
        console.log(`   ⚠️  ${notFound} articles still have incomplete metadata\\n`);
    }
    process.exit(0);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

updateVartLandArticles().catch(err => {
    console.error('❌ Error:', err);
    process.exit(1);
});
