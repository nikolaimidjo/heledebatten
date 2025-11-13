// Test specific failing URLs
const fetch = require('node-fetch');
const cheerio = require('cheerio');

async function testURL(url) {
    console.log(`\nTesting: ${url}`);

    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        const paragraphs = $('p.Styles_article__text__uU94g').map((i, el) => $(el).text().trim()).get();
        const content = paragraphs.join('\n\n');

        console.log(`Paragraphs: ${paragraphs.length}`);
        console.log(`Content length: ${content.length} chars`);

        if (content.length > 100) {
            console.log(`✅ SUCCESS - ${content.substring(0, 150)}...`);
        } else {
            console.log(`❌ FAIL - Content too short or empty`);
            console.log(`Raw content: "${content}"`);
        }
    } catch (err) {
        console.log(`❌ ERROR: ${err.message}`);
    }
}

async function main() {
    // Test the three failing URLs from database
    await testURL('https://klassekampen.no/artikkel/2025-10-29/lorry');
    await testURL('https://klassekampen.no/artikkel/2025-11-06/leder');
    await testURL('https://klassekampen.no/artikkel/2025-11-05/leder1');
}

main();
