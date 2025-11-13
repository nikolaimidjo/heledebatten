/**
 * Enriches scraped articles with full content, dates, and metadata
 * by fetching individual article pages
 */

const cheerio = require('cheerio');
const fetch = require('node-fetch');
const fs = require('fs').promises;

// Parse Norwegian date formats
function parseNorwegianDate(dateStr) {
    const months = {
        'januar': 0, 'februar': 1, 'mars': 2, 'april': 3,
        'mai': 4, 'juni': 5, 'juli': 6, 'august': 7,
        'september': 8, 'oktober': 9, 'november': 10, 'desember': 11,
        'jan': 0, 'feb': 1, 'mar': 2, 'apr': 3,
        'mai': 4, 'jun': 5, 'jul': 6, 'aug': 7,
        'sep': 8, 'okt': 9, 'nov': 10, 'des': 11
    };

    // Format: "05.10.2025, kl. 16.52" or "5. okt. 2025"
    const match1 = dateStr.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    if (match1) {
        const day = parseInt(match1[1]);
        const month = parseInt(match1[2]) - 1;
        const year = parseInt(match1[3]);
        return new Date(year, month, day);
    }

    const match2 = dateStr.match(/(\d+)\.\s*(\w+)\.?\s*(\d{4})?/);
    if (match2) {
        const day = parseInt(match2[1]);
        const monthStr = match2[2].toLowerCase();
        const year = match2[3] ? parseInt(match2[3]) : new Date().getFullYear();
        const month = months[monthStr];
        if (month !== undefined) {
            return new Date(year, month, day);
        }
    }

    // Try ISO format
    const isoDate = new Date(dateStr);
    if (!isNaN(isoDate.getTime())) {
        return isoDate;
    }

    return null;
}

// Enrich NRK Ytring article
async function enrichNRKArticle(article) {
    try {
        const response = await fetch(article.url);
        const html = await response.text();
        const $ = cheerio.load(html);

        // Find publication date
        let date = null;

        // Look for "Publisert" date
        $('time, .published, .date').each((i, elem) => {
            const text = $(elem).text();
            if (text.includes('Publisert') || text.includes('publisert')) {
                const dateMatch = text.match(/\d{1,2}\.\d{1,2}\.\d{4}/);
                if (dateMatch) {
                    date = parseNorwegianDate(dateMatch[0]);
                }
            }
        });

        // Try meta tags
        if (!date) {
            const publishedMeta = $('meta[property="article:published_time"]').attr('content');
            if (publishedMeta) {
                date = new Date(publishedMeta);
            }
        }

        // Extract content
        let excerpt = '';
        const ingress = $('.article-ingress, .ingress, .standfirst').first().text().trim();
        if (ingress) {
            excerpt = ingress.substring(0, 300);
        } else {
            const firstP = $('.article-body p, .article-content p').first().text().trim();
            excerpt = firstP.substring(0, 300);
        }

        // Extract author
        let author = '';
        $('.author, .byline').each((i, elem) => {
            const text = $(elem).text();
            if (text.startsWith('Av ')) {
                author = text.replace('Av ', '').trim();
            }
        });

        return {
            ...article,
            date: date ? date.toISOString() : article.date,
            excerpt: excerpt || article.excerpt,
            author: author || article.author || ''
        };

    } catch (error) {
        console.error(`  Error enriching ${article.url}:`, error.message);
        return article;
    }
}

// Enrich VG article
async function enrichVGArticle(article) {
    try {
        const response = await fetch(article.url);
        const html = await response.text();
        const $ = cheerio.load(html);

        // Extract date from meta
        const publishedMeta = $('meta[property="article:published_time"]').attr('content');
        const date = publishedMeta ? new Date(publishedMeta) : null;

        // Extract excerpt
        const description = $('meta[name="description"]').attr('content') || '';
        const excerpt = description.substring(0, 300);

        // Extract author
        const author = $('meta[name="author"]').attr('content') || '';

        return {
            ...article,
            date: date ? date.toISOString() : article.date,
            excerpt: excerpt || article.excerpt,
            author: author || article.author || ''
        };

    } catch (error) {
        console.error(`  Error enriching ${article.url}:`, error.message);
        return article;
    }
}

// Enrich Aftenposten article
async function enrichAftenpostenArticle(article) {
    try {
        const response = await fetch(article.url);
        const html = await response.text();
        const $ = cheerio.load(html);

        // Extract date from meta
        const publishedMeta = $('meta[property="article:published_time"]').attr('content');
        const date = publishedMeta ? new Date(publishedMeta) : null;

        // Extract excerpt
        const description = $('meta[name="description"]').attr('content') || '';
        const excerpt = description.substring(0, 300);

        // Extract author
        const author = $('meta[name="author"]').attr('content') || '';

        return {
            ...article,
            date: date ? date.toISOString() : article.date,
            excerpt: excerpt || article.excerpt,
            author: author || article.author || ''
        };

    } catch (error) {
        console.error(`  Error enriching ${article.url}:`, error.message);
        return article;
    }
}

// Main enrichment function
async function enrichArticles(inputFile = './scraped-archives.json', outputFile = './enriched-articles.json') {
    console.log('═══════════════════════════════════════');
    console.log('  📚 ARTICLE ENRICHER');
    console.log('═══════════════════════════════════════\n');

    // Load scraped articles
    const raw = await fs.readFile(inputFile, 'utf-8');
    const data = JSON.parse(raw);

    console.log(`Loaded ${data.articles.length} articles\n`);
    console.log('Enriching articles with dates and content...\n');

    const enriched = [];
    let count = 0;

    for (const article of data.articles) {
        count++;

        if (count % 10 === 0) {
            console.log(`  Progress: ${count}/${data.articles.length}`);
        }

        let enrichedArticle;

        if (article.source === 'NRK Ytring') {
            enrichedArticle = await enrichNRKArticle(article);
        } else if (article.source === 'VG') {
            enrichedArticle = await enrichVGArticle(article);
        } else if (article.source === 'Aftenposten') {
            enrichedArticle = await enrichAftenpostenArticle(article);
        } else {
            enrichedArticle = article;
        }

        enriched.push(enrichedArticle);

        // Rate limiting - be respectful
        await new Promise(resolve => setTimeout(resolve, 200));
    }

    // Save enriched articles
    const output = {
        enrichedAt: new Date().toISOString(),
        totalArticles: enriched.length,
        articles: enriched
    };

    await fs.writeFile(outputFile, JSON.stringify(output, null, 2));

    console.log('\n═══════════════════════════════════════');
    console.log(`✅ Enriched ${enriched.length} articles`);
    console.log(`💾 Saved to ${outputFile}`);
    console.log('═══════════════════════════════════════\n');

    return enriched;
}

// Run if called directly
if (require.main === module) {
    enrichArticles()
        .then(() => {
            console.log('🎉 Done!\n');
            process.exit(0);
        })
        .catch(err => {
            console.error('Fatal error:', err);
            process.exit(1);
        });
}

module.exports = { enrichArticles, enrichNRKArticle, enrichVGArticle, enrichAftenpostenArticle };
