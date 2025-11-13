/**
 * Fix Dagbladet article metadata
 * Re-fetch articles to get correct author and published date
 */

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');

async function fetchDagbladetMetadata(url) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        // Extract author from meta tag
        let author = $('meta[name="author"]').attr('content') ||
                     $('meta[property="article:author"]').attr('content');

        if (author) {
            author = author.trim();
        }

        // Extract published date from meta tags
        let publishedDate = $('meta[property="article:published_time"]').attr('content') ||
                           $('meta[name="publish-date"]').attr('content') ||
                           $('time[datetime]').first().attr('datetime');

        return {
            author: author || null,
            publishedDate: publishedDate || null
        };
    } catch (error) {
        console.error(`   ⚠️  Error fetching ${url}: ${error.message}`);
        return { author: null, publishedDate: null };
    }
}

async function fixDagbladetArticles() {
    console.log('🔧 Fixing Dagbladet article metadata...\n');

    // Get all Dagbladet articles
    const articles = await db.getAll(
        `SELECT id, url, author, published_at
         FROM articles
         WHERE source = 'Dagbladet'
         ORDER BY scraped_at DESC`
    );

    console.log(`   Found ${articles.length} Dagbladet articles\n`);

    let fixed = 0;
    let errors = 0;

    for (let i = 0; i < articles.length; i++) {
        const article = articles[i];

        console.log(`   [${i + 1}/${articles.length}] ${article.url.substring(0, 60)}...`);

        // Fetch fresh metadata
        const metadata = await fetchDagbladetMetadata(article.url);

        // Update if we got new data
        if (metadata.author || metadata.publishedDate) {
            try {
                await db.runQuery(
                    `UPDATE articles
                     SET author = COALESCE(?, author),
                         published_at = COALESCE(?, published_at)
                     WHERE id = ?`,
                    [metadata.author, metadata.publishedDate, article.id]
                );

                console.log(`      ✅ Updated: author="${metadata.author || 'unchanged'}", date="${metadata.publishedDate || 'unchanged'}"`);
                fixed++;
            } catch (err) {
                console.error(`      ❌ Database error: ${err.message}`);
                errors++;
            }
        } else {
            console.log(`      ⚠️  No metadata found`);
        }

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 500));
    }

    console.log(`\n✅ Complete!`);
    console.log(`   Fixed: ${fixed}`);
    console.log(`   Errors: ${errors}`);
    console.log(`   Unchanged: ${articles.length - fixed - errors}\n`);
}

// Run if called directly
if (require.main === module) {
    db.initializeDatabase()
        .then(() => fixDagbladetArticles())
        .then(() => process.exit(0))
        .catch(err => {
            console.error('Error:', err);
            process.exit(1);
        });
}

module.exports = { fixDagbladetArticles };
