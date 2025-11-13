/**
 * Quick enrichment - only enrich NRK articles that need dates
 */

const { enrichNRKArticle } = require('./article-enricher.js');
const fs = require('fs').promises;

async function quickEnrichNRK() {
    console.log('Quick NRK article enrichment...\n');

    // Load articles
    const raw = await fs.readFile('./scraped-archives.json', 'utf-8');
    const data = JSON.parse(raw);

    console.log(`Total articles: ${data.articles.length}`);

    const nrkArticles = data.articles.filter(a => a.source === 'NRK Ytring');
    console.log(`NRK articles to enrich: ${nrkArticles.length}\n`);

    // Enrich each NRK article
    for (let i = 0; i < nrkArticles.length; i++) {
        const article = nrkArticles[i];
        console.log(`[${i + 1}/${nrkArticles.length}] ${article.title.substring(0, 60)}...`);

        const enriched = await enrichNRKArticle(article);

        // Update in main array
        const mainIndex = data.articles.findIndex(a => a.url === article.url);
        if (mainIndex !== -1) {
            data.articles[mainIndex] = enriched;
        }

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 300));
    }

    // Save updated articles
    await fs.writeFile('./scraped-archives.json', JSON.stringify(data, null, 2));

    console.log('\n✅ Done! Updated scraped-archives.json\n');
}

quickEnrichNRK().catch(console.error);
