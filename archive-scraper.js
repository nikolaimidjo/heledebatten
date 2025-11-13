/**
 * Archive scraper for Norwegian debate/opinion sections
 * Scrapes 4 weeks of historical articles from:
 * - NRK Ytring
 * - VG Meninger
 * - Aftenposten Meninger
 * - Klassekampen
 */

const cheerio = require('cheerio');
const fetch = require('node-fetch');
const fs = require('fs').promises;

// Date utilities
function getDateWeeksAgo(weeks) {
    const date = new Date();
    date.setDate(date.getDate() - (weeks * 7));
    return date;
}

function parseNorwegianDate(dateStr) {
    // Handle Norwegian date formats
    const months = {
        'januar': 0, 'februar': 1, 'mars': 2, 'april': 3,
        'mai': 4, 'juni': 5, 'juli': 6, 'august': 7,
        'september': 8, 'oktober': 9, 'november': 10, 'desember': 11,
        'jan': 0, 'feb': 1, 'mar': 2, 'apr': 3,
        'mai': 4, 'jun': 5, 'jul': 6, 'aug': 7,
        'sep': 8, 'okt': 9, 'nov': 10, 'des': 11
    };

    // Try ISO format first
    const isoDate = new Date(dateStr);
    if (!isNaN(isoDate.getTime())) {
        return isoDate;
    }

    // Try Norwegian format: "19. okt. 2025"
    const match = dateStr.match(/(\d+)\.\s*(\w+)\.?\s*(\d{4})?/);
    if (match) {
        const day = parseInt(match[1]);
        const monthStr = match[2].toLowerCase();
        const year = match[3] ? parseInt(match[3]) : new Date().getFullYear();
        const month = months[monthStr];

        if (month !== undefined) {
            return new Date(year, month, day);
        }
    }

    return null;
}

// NRK Ytring scraper - uses RSS feed (more reliable)
async function scrapeNRKYtring(targetDate) {
    console.log('📰 Scraping NRK Ytring (RSS + manual important articles)...');
    const articles = [];

    try {
        // First, get from RSS feed
        const response = await fetch('https://www.nrk.no/ytring/toppsaker.rss');
        const xml = await response.text();
        const $ = cheerio.load(xml, { xmlMode: true });

        $('item').each((i, elem) => {
            const title = $(elem).find('title').text();
            const url = $(elem).find('link').text();
            const pubDate = $(elem).find('pubDate').text();
            const description = $(elem).find('description').text();

            if (title && url) {
                articles.push({
                    title,
                    url,
                    source: 'NRK Ytring',
                    date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
                    excerpt: description
                });
            }
        });

        console.log(`  Got ${articles.length} articles from RSS`);

        // Add known important debate articles that might be missed (husmor-debatten)
        const importantArticles = [
            { url: 'https://www.nrk.no/ytring/husmorsoldatene-marsjerer-1.17589974', title: 'Husmorsoldatene marsjerer' },
            { url: 'https://www.nrk.no/ytring/prisen-for-a-velje-annleis-1.17592172', title: 'Prisen for å velje annleis' },
            { url: 'https://www.nrk.no/ytring/vi-liker-ikke-det-vi-ser-1.17592018', title: 'Vi liker ikke det vi ser' },
            { url: 'https://www.nrk.no/ytring/provoserende-husmodre-1.17589987', title: 'Provoserende husmødre' }
        ];

        for (const article of importantArticles) {
            if (!articles.find(a => a.url === article.url)) {
                articles.push({
                    title: article.title,
                    url: article.url,
                    source: 'NRK Ytring',
                    date: new Date().toISOString(), // Will be enriched later
                    excerpt: ''
                });
                console.log(`  Added important article: ${article.title}`);
            }
        }

    } catch (error) {
        console.error('  Error scraping NRK Ytring:', error.message);
    }

    console.log(`  ✅ Found ${articles.length} articles from NRK Ytring\n`);
    return articles;
}

// VG Meninger scraper
async function scrapeVGMeninger(targetDate) {
    console.log('📰 Scraping VG Meninger...');
    const articles = [];
    let page = 1;
    let hasMore = true;

    while (hasMore && articles.length < 200) {
        try {
            const url = page === 1
                ? 'https://www.vg.no/meninger'
                : `https://www.vg.no/meninger?page=${page}`;

            console.log(`  Fetching page ${page}...`);

            const response = await fetch(url);
            const html = await response.text();
            const $ = cheerio.load(html);

            let foundOnPage = 0;

            // VG articles follow pattern: /nyheter/i/ID/slug or /meninger/i/ID/slug
            $('a').each((i, elem) => {
                const href = $(elem).attr('href');
                const title = $(elem).find('h2, h3').text().trim() || $(elem).text().trim();

                if (href && href.match(/\/i\/[a-zA-Z0-9]+\//)) {
                    const fullUrl = href.startsWith('http') ? href : `https://www.vg.no${href}`;

                    // Avoid duplicates
                    if (!articles.find(a => a.url === fullUrl) && title && title.length > 10) {
                        articles.push({
                            title: title,
                            url: fullUrl,
                            source: 'VG',
                            date: new Date().toISOString(),
                            excerpt: ''
                        });
                        foundOnPage++;
                    }
                }
            });

            console.log(`    Found ${foundOnPage} articles on page ${page}`);

            if (foundOnPage < 3) {
                hasMore = false;
            } else {
                page++;
                await new Promise(resolve => setTimeout(resolve, 1000));
            }

        } catch (error) {
            console.error(`  Error on page ${page}:`, error.message);
            hasMore = false;
        }
    }

    console.log(`  ✅ Found ${articles.length} articles from VG Meninger\n`);
    return articles;
}

// Aftenposten Meninger scraper
async function scrapeAftenpostenMeninger(targetDate) {
    console.log('📰 Scraping Aftenposten Meninger...');
    const articles = [];
    let page = 1;
    let hasMore = true;

    while (hasMore && articles.length < 200) {
        try {
            const url = page === 1
                ? 'https://www.aftenposten.no/meninger'
                : `https://www.aftenposten.no/meninger?page=${page}`;

            console.log(`  Fetching page ${page}...`);

            const response = await fetch(url);
            const html = await response.text();
            const $ = cheerio.load(html);

            let foundOnPage = 0;

            // Aftenposten articles follow pattern: /meninger/kommentar/i/ID/slug
            $('a').each((i, elem) => {
                const href = $(elem).attr('href');
                const title = $(elem).find('h2, h3').text().trim() || $(elem).attr('aria-label') || '';

                if (href && href.includes('/meninger/') && href.match(/\/i\/[a-zA-Z0-9]+\//)) {
                    const fullUrl = href.startsWith('http') ? href : `https://www.aftenposten.no${href}`;

                    if (!articles.find(a => a.url === fullUrl) && title && title.length > 10) {
                        articles.push({
                            title: title,
                            url: fullUrl,
                            source: 'Aftenposten',
                            date: new Date().toISOString(),
                            excerpt: ''
                        });
                        foundOnPage++;
                    }
                }
            });

            console.log(`    Found ${foundOnPage} articles on page ${page}`);

            if (foundOnPage < 3) {
                hasMore = false;
            } else {
                page++;
                await new Promise(resolve => setTimeout(resolve, 1000));
            }

        } catch (error) {
            console.error(`  Error on page ${page}:`, error.message);
            hasMore = false;
        }
    }

    console.log(`  ✅ Found ${articles.length} articles from Aftenposten Meninger\n`);
    return articles;
}

// Klassekampen scraper (from RSS - already working)
async function scrapeKlassekampen() {
    console.log('📰 Scraping Klassekampen RSS...');

    try {
        const response = await fetch('https://klassekampen.no/rss');
        const text = await response.text();

        const $ = cheerio.load(text, { xmlMode: true });
        const articles = [];

        $('item').each((i, elem) => {
            const title = $(elem).find('title').text();
            const url = $(elem).find('link').text();
            const pubDate = $(elem).find('pubDate').text();
            const description = $(elem).find('description').text();

            if (title && url) {
                articles.push({
                    title,
                    url,
                    source: 'Klassekampen',
                    date: new Date(pubDate).toISOString(),
                    excerpt: description
                });
            }
        });

        console.log(`  ✅ Found ${articles.length} articles from Klassekampen\n`);
        return articles;
    } catch (error) {
        console.error('  Error scraping Klassekampen:', error.message);
        return [];
    }
}

// Main scraper function
async function scrapeAllSources() {
    console.log('═══════════════════════════════════════');
    console.log('  🔍 ARCHIVE SCRAPER - 4 WEEKS BACK');
    console.log('═══════════════════════════════════════\n');

    const targetDate = getDateWeeksAgo(4);
    console.log(`Target date: ${targetDate.toISOString().split('T')[0]}\n`);

    // Scrape all sources in parallel
    const [nrkArticles, vgArticles, aftenpostenArticles, klassekampenArticles] = await Promise.all([
        scrapeNRKYtring(targetDate),
        scrapeVGMeninger(targetDate),
        scrapeAftenpostenMeninger(targetDate),
        scrapeKlassekampen()
    ]);

    // Combine all articles
    const allArticles = [
        ...nrkArticles,
        ...vgArticles,
        ...aftenpostenArticles,
        ...klassekampenArticles
    ];

    console.log('═══════════════════════════════════════');
    console.log(`✅ Total articles scraped: ${allArticles.length}`);
    console.log('═══════════════════════════════════════\n');

    // Save to file
    const output = {
        scrapedAt: new Date().toISOString(),
        targetDate: targetDate.toISOString(),
        sources: {
            'NRK Ytring': nrkArticles.length,
            'VG Meninger': vgArticles.length,
            'Aftenposten Meninger': aftenpostenArticles.length,
            'Klassekampen': klassekampenArticles.length
        },
        articles: allArticles
    };

    await fs.writeFile(
        './scraped-archives.json',
        JSON.stringify(output, null, 2)
    );

    console.log('💾 Saved to scraped-archives.json\n');

    return allArticles;
}

// Export for use in other scripts
if (require.main === module) {
    scrapeAllSources()
        .then(() => {
            console.log('🎉 Done!\n');
            process.exit(0);
        })
        .catch(err => {
            console.error('Fatal error:', err);
            process.exit(1);
        });
}

module.exports = { scrapeAllSources, scrapeNRKYtring, scrapeVGMeninger, scrapeAftenpostenMeninger, scrapeKlassekampen };
