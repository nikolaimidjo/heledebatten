/**
 * Restore Deleted Articles Script
 *
 * Re-scrapes and re-adds articles that were accidentally deleted
 */

require('dotenv').config();

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');

// Articles to restore (from KrFU debate)
const articlesToRestore = [
    { url: 'https://www.dagbladet.no/meninger/hvorfor-i-all-verden-skal-hun-trekke-seg/83791734', source: 'Dagbladet' },
    { url: 'https://www.dagbladet.no/meninger/uhyrlig-standpunkt-grei-avklaring/83779108', source: 'Dagbladet' },
    { url: 'https://www.nrk.no/buskerud/politiker-i-abortdebatten_-_jeg-er-resultatet-av-et-overgrep_-1.17629813', source: 'NRK' },
    { url: 'https://www.vg.no/nyheter/i/63p0o8/krfu-leder-sjokkerer-om-abort', source: 'VG' },
    { url: 'https://www.vg.no/nyheter/i/JbK53m/kan-en-mening-vaere-sinnssyk', source: 'VG' },
    { url: 'https://www.vg.no/nyheter/i/JbKg68/uenig-om-abort-ekstrem', source: 'VG' },
    { url: 'https://www.vg.no/nyheter/i/PpWBmR/omar-svendsen-yagci-krfu-lederens-uttalelser-er-en-haan-mot-alle-kvinner-som-har-opplevd-voldtekt', source: 'VG' },
    { url: 'https://www.vg.no/nyheter/i/bm3vdd/krfu-lederen-er-ikke-valgt-av-tiktok', source: 'VG' }
];

const DEBATE_ID = 'krfu-leder-om-abort-etter-voldtekt-1762077446628';

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchFullArticle(url, source) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        let content = '';
        let author = null;
        let title = '';
        let publishedAt = null;

        // Extract title
        title = $('h1').first().text().trim() || $('title').text().trim();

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

        // Extract published date
        const dateSelectors = [
            'meta[property="article:published_time"]',
            'meta[name="publishdate"]',
            'time[datetime]',
            '.published-date'
        ];

        for (const selector of dateSelectors) {
            const dateEl = $(selector).first();
            if (selector.includes('meta')) {
                publishedAt = dateEl.attr('content');
            } else if (selector.includes('time')) {
                publishedAt = dateEl.attr('datetime');
            } else {
                publishedAt = dateEl.text().trim();
            }
            if (publishedAt) break;
        }

        // Extract content based on source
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
            const subtitle = $('h2.subtitle, .subtitle').first().text().trim();
            const bodyText = $('article p, .article-body p, .body p').map((i, el) => $(el).text()).get().join('\n\n');
            content = `${subtitle}\n\n${bodyText}`;
        }

        // Limit to 1500 characters for VG to capture byline info, 1000 for others
        const maxLength = source === 'VG' ? 1500 : 1000;

        return {
            title,
            content: content.substring(0, maxLength),
            author: author || source,
            publishedAt: publishedAt || new Date().toISOString()
        };
    } catch (error) {
        console.error(`   ⚠️  Could not fetch ${url}: ${error.message}`);
        return null;
    }
}

async function restoreArticles() {
    console.log('\n📦 RESTORING DELETED ARTICLES...\n');
    console.log(`   Debate: ${DEBATE_ID}`);
    console.log(`   Articles to restore: ${articlesToRestore.length}\n`);

    await db.initializeDatabase();

    let restored = 0;
    let errors = 0;

    for (const item of articlesToRestore) {
        console.log(`\n   Fetching: ${item.url}`);

        const articleData = await fetchFullArticle(item.url, item.source);

        if (!articleData) {
            console.log(`   ❌ Failed to fetch`);
            errors++;
            continue;
        }

        console.log(`   Title: ${articleData.title}`);
        console.log(`   Author: ${articleData.author}`);

        // Insert article into database
        try {
            const result = await db.insertArticle({
                id: item.url,
                url: item.url,
                title: articleData.title,
                source: item.source,
                author: articleData.author,
                published_at: articleData.publishedAt,
                content: articleData.content,
                excerpt: articleData.title,
                is_processed: 1  // Mark as processed since it's part of an existing debate
            });

            if (result.success) {
                console.log(`   ✅ Article restored to database`);
            } else if (result.duplicate) {
                console.log(`   ℹ️  Article already exists in database`);
            }

            // Add to debate
            await db.addArticleToDebate(DEBATE_ID, item.url, 0.95, 'manual-restore');
            console.log(`   ✅ Linked to debate`);

            restored++;

        } catch (error) {
            console.log(`   ❌ Error: ${error.message}`);
            errors++;
        }

        // Rate limiting
        await sleep(500);
    }

    // Update debate statistics
    console.log('\n   Updating debate statistics...');
    await db.updateDebateStats(DEBATE_ID);

    // Get final count
    const debate = await db.getDebateById(DEBATE_ID);

    console.log('\n═══════════════════════════════════════');
    console.log('  ✅ RESTORATION COMPLETE');
    console.log('═══════════════════════════════════════\n');
    console.log(`   Restored: ${restored} articles`);
    console.log(`   Errors: ${errors}`);
    console.log(`   Debate article count: ${debate.article_count}\n`);

    process.exit(0);
}

// Run
restoreArticles().catch(error => {
    console.error('\n❌ Restoration failed:', error);
    process.exit(1);
});
