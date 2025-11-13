// Test Klassekampen content extraction
const fetch = require('node-fetch');
const cheerio = require('cheerio');

async function testExtraction() {
    const url = 'https://klassekampen.no/artikkel/2025-11-06/leder';

    console.log(`Testing: ${url}\n`);

    const response = await fetch(url);
    const html = await response.text();
    const $ = cheerio.load(html);

    // Test current selector
    console.log('Testing selector: p.Styles_article__text__uU94g');
    const paragraphs = $('p.Styles_article__text__uU94g').map((i, el) => $(el).text().trim()).get();
    console.log(`Found ${paragraphs.length} paragraphs`);
    console.log(`Total length: ${paragraphs.join('').length} chars\n`);

    if (paragraphs.length > 0) {
        console.log('First paragraph:', paragraphs[0].substring(0, 200) + '...\n');
        console.log('✅ Selector works! Content:', paragraphs.join('\n\n').substring(0, 500));
    } else {
        console.log('❌ No content found');

        // Try fallbacks
        console.log('\nTrying fallback: article p');
        const fallback = $('article p').map((i, el) => $(el).text().trim()).get();
        console.log(`Found ${fallback.length} paragraphs`);
        if (fallback.length > 0) {
            console.log('First:', fallback[0].substring(0, 200));
        }
    }
}

testExtraction().catch(console.error);
