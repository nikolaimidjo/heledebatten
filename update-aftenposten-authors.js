/**
 * Update Aftenposten Authors from JSON-LD
 *
 * Fetches author information from JSON-LD structured data for Aftenposten articles
 * that are missing author info or only have generic "Aftenposten" as author
 */

require('dotenv').config({ override: true });

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');

async function fetchAftenpostenAuthor(url) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        let author = null;

        // Extract author from JSON-LD structured data
        const jsonLdScripts = $('script[type="application/ld+json"]');
        jsonLdScripts.each((i, el) => {
            if (author) return; // Already found

            try {
                const jsonText = $(el).html();
                const jsonData = JSON.parse(jsonText);

                // Handle array of JSON-LD objects
                const dataArray = Array.isArray(jsonData) ? jsonData : [jsonData];

                for (const data of dataArray) {
                    if (data['@type'] === 'NewsArticle' && data.author) {
                        const authors = Array.isArray(data.author) ? data.author : [data.author];
                        if (authors[0] && authors[0].name) {
                            author = authors[0].name;
                            // Add job title if available
                            if (authors[0].jobTitle) {
                                author = `${author}, ${authors[0].jobTitle}`;
                            }
                            return false; // Break out of each loop
                        }
                    }
                }
            } catch (e) {
                // JSON parsing failed for this script tag
            }
        });

        return author;
    } catch (error) {
        console.error(`   ⚠️  Error fetching ${url}: ${error.message}`);
        return null;
    }
}

async function updateAftenpostenAuthors() {
    console.log('\n📝 Updating Aftenposten Authors from JSON-LD...\n');

    await db.initializeDatabase();

    // Get all Aftenposten articles without proper author
    const articles = await db.getAll(`
        SELECT id, title, url, author
        FROM articles
        WHERE source = 'Aftenposten'
        AND (author IS NULL OR author = 'Aftenposten')
    `);

    console.log(`   Found ${articles.length} Aftenposten articles with missing/generic author\n`);

    if (articles.length === 0) {
        console.log('✅ All Aftenposten articles already have proper authors!\n');
        process.exit(0);
    }

    let updated = 0;
    let notFound = 0;

    for (const article of articles) {
        console.log(`   Fetching: ${article.title.substring(0, 60)}...`);

        const author = await fetchAftenpostenAuthor(article.url);

        if (author && author !== 'Aftenposten') {
            await db.runQuery(
                `UPDATE articles
                 SET author = ?
                 WHERE id = ?`,
                [author, article.id]
            );

            console.log(`     ✅ Updated: ${author}`);
            updated++;
        } else {
            console.log(`     ⚠️  Author not found in JSON-LD`);
            notFound++;
        }

        // Rate limiting
        await sleep(300);
    }

    console.log(`\n✅ Updated ${updated}/${articles.length} articles`);
    if (notFound > 0) {
        console.log(`   ⚠️  ${notFound} articles still have no author info\n`);
    }
    process.exit(0);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

updateAftenpostenAuthors().catch(err => {
    console.error('❌ Error:', err);
    process.exit(1);
});
