const cheerio = require('cheerio');
const fs = require('fs');

const html = fs.readFileSync('/tmp/dagbladet-test.html', 'utf-8');
const $ = cheerio.load(html);

console.log('=== AUTHOR SELECTORS ===');

// Try all the selectors we use in fetchFullArticle
const selectors = [
    'meta[name="author"]',
    'meta[property="article:author"]',
    '.author',
    '.byline',
    'span.author-name',
    'a[rel="author"]'
];

selectors.forEach(sel => {
    const elem = $(sel);
    if (elem.length > 0) {
        console.log(`${sel}:`);
        elem.each((i, el) => {
            const content = $(el).attr('content') || $(el).text();
            console.log(`  [${i}] ${content.trim()}`);
        });
        console.log();
    }
});

console.log('=== SEARCHING FOR TREBORG ===');
$('*').each((i, el) => {
    const text = $(el).text();
    if (text.includes('Treborg') && text.length < 100) {
        console.log(`<${el.name} class="${$(el).attr('class') || ''}"> ${text.trim().substring(0, 200)}`);
    }
});
