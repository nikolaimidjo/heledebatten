/**
 * Update VG Authors from Meta Tags
 *
 * VG stores author in <meta property="article:author"> which we didn't check before
 */

require('dotenv').config({ override: true });

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');

async function fetchVGAuthor(url) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        // Check meta tag first
        let author = $('meta[property="article:author"]').attr('content');

        if (!author || author === 'VG' || author === 'VG Meninger') {
            // For debate contributions, check the lead paragraph (often contains author info)
            const leadText = $('._lead_o9xde_2, .article-lead, [class*="lead"]').first().text().trim();

            // Look for patterns like "Vi er en gruppe..." in the lead
            if (leadText && leadText.match(/^Vi er (en gruppe|leger|forskere)/i)) {
                author = leadText.substring(0, 200); // Use lead as author attribution
            }

            // If still no author, try to find signature at the end of article
            if (!author) {
                const articleText = $('article').text();
                const lines = articleText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
                const lastLines = lines.slice(-10); // Last 10 lines

                // Look for patterns like "Dr. Name\nTitle"
                for (const line of lastLines) {
                    if (line.match(/^Dr\.|^Professor|^Lege|^Forsker/i)) {
                        author = line.substring(0, 200);
                        break;
                    }
                }
            }
        }

        return author;
    } catch (error) {
        console.error(`   ⚠️  Error fetching ${url}: ${error.message}`);
        return null;
    }
}

async function updateVGAuthors() {
    console.log('\n📝 Updating VG Authors from Meta Tags...\n');

    await db.initializeDatabase();

    // Get all VG articles without proper author
    const articles = await db.getAll(`
        SELECT id, title, url, author
        FROM articles
        WHERE source = 'VG'
        AND (author IS NULL OR author = 'VG' OR author = 'VG Meninger')
    `);

    console.log(`   Found ${articles.length} VG articles with missing/generic author\n`);

    if (articles.length === 0) {
        console.log('✅ All VG articles already have proper authors!\n');
        process.exit(0);
    }

    let updated = 0;
    let notFound = 0;

    for (const article of articles) {
        console.log(`   Fetching: ${article.title.substring(0, 60)}...`);

        const author = await fetchVGAuthor(article.url);

        if (author && author !== 'VG' && author !== 'VG Meninger') {
            await db.runQuery(
                `UPDATE articles
                 SET author = ?
                 WHERE id = ?`,
                [author, article.id]
            );

            console.log(`     ✅ Updated: ${author.substring(0, 80)}`);
            updated++;
        } else {
            console.log(`     ⚠️  Author not found`);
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

updateVGAuthors().catch(err => {
    console.error('❌ Error:', err);
    process.exit(1);
});
