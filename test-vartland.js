/**
 * Test Vårt Land scraping to understand structure before integration
 */

const fetch = require('node-fetch');
const cheerio = require('cheerio');

async function analyzeVartLand() {
    console.log('=== VÅRT LAND DETAILED ANALYSIS ===\n');

    // 1. Analyze listing page
    console.log('1. LISTING PAGE ANALYSIS\n');
    const listingResponse = await fetch('https://www.vl.no/meninger');
    const listingHtml = await listingResponse.text();
    const $ = cheerio.load(listingHtml);

    // Find all article links
    const articles = [];
    const seen = new Set();

    $('a[href*="/meninger/"]').each((i, el) => {
        let href = $(el).attr('href');
        if (!href) return;

        // Make absolute URL
        if (!href.startsWith('http')) {
            href = 'https://www.vl.no' + href;
        }

        // Skip duplicates and non-article pages
        if (seen.has(href) || href.endsWith('/meninger') || href.endsWith('/meninger/')) {
            return;
        }

        seen.add(href);
        articles.push({ url: href });
    });

    console.log(`Found ${articles.length} unique article URLs\n`);

    // Analyze URL patterns
    console.log('URL Pattern Examples:');
    articles.slice(0, 5).forEach((a, i) => {
        console.log(`${i+1}. ${a.url}`);
    });

    // 2. Test 3 different article types
    console.log('\n\n2. ARTICLE METADATA TEST\n');

    const testUrls = articles.slice(0, 3).map(a => a.url);

    for (const url of testUrls) {
        console.log(`\nTesting: ${url.substring(0, 80)}...`);

        try {
            const response = await fetch(url);
            const html = await response.text();
            const $article = cheerio.load(html);

            // Check meta tags
            const metaAuthor = $article('meta[property="article:author"]').attr('content');
            const metaPublished = $article('meta[property="article:published_time"]').attr('content');
            const metaModified = $article('meta[property="article:modified_time"]').attr('content');
            const metaSection = $article('meta[property="article:section"]').attr('content');
            const metaDescription = $article('meta[name="description"]').attr('content');

            console.log('  Meta Tags:');
            console.log(`    - article:author: ${metaAuthor || 'NOT FOUND'}`);
            console.log(`    - published_time: ${metaPublished || 'NOT FOUND'}`);
            console.log(`    - modified_time: ${metaModified || 'NOT FOUND'}`);
            console.log(`    - section: ${metaSection || 'NOT FOUND'}`);
            console.log(`    - description: ${metaDescription ? metaDescription.substring(0, 60) + '...' : 'NOT FOUND'}`);

            // Check HTML selectors
            const byline = $article('.byline').first().text().trim();
            const author = $article('.author').first().text().trim();

            console.log('  HTML Selectors:');
            console.log(`    - .byline: ${byline ? byline.substring(0, 50) : 'NOT FOUND'}`);
            console.log(`    - .author: ${author ? author.substring(0, 50) : 'NOT FOUND'}`);

            // Check title
            const h1Title = $article('h1').first().text().trim();
            const ogTitle = $article('meta[property="og:title"]').attr('content');

            console.log('  Title:');
            console.log(`    - h1: ${h1Title ? h1Title.substring(0, 60) : 'NOT FOUND'}`);
            console.log(`    - og:title: ${ogTitle ? ogTitle.substring(0, 60) : 'NOT FOUND'}`);

            // Check content availability (paywall test)
            const paragraphs = $article('article p, .article-body p, [class*="article"] p')
                .map((i, el) => $article(el).text().trim())
                .get()
                .filter(text => text.length > 20);

            console.log('  Content:');
            console.log(`    - Paragraphs found: ${paragraphs.length}`);
            if (paragraphs.length > 0) {
                console.log(`    - First para: ${paragraphs[0].substring(0, 80)}...`);
                console.log(`    - Has "Allerede abonnent": ${paragraphs.some(p => p.includes('Allerede abonnent'))}`);
                console.log(`    - Has "Logg inn": ${paragraphs.some(p => p.toLowerCase().includes('logg inn'))}`);
            }

            // Wait between requests
            await new Promise(resolve => setTimeout(resolve, 500));

        } catch (error) {
            console.log(`  ERROR: ${error.message}`);
        }
    }

    // 3. Check for special article types
    console.log('\n\n3. SPECIAL CASES TO HANDLE\n');

    console.log('Things to check:');
    console.log('- Do they have "Leder" (editorials) with no author?');
    console.log('- Do they have group submissions like VG?');
    console.log('- Do they have guest commentators vs staff?');
    console.log('- What happens with multi-author articles?');
    console.log('- Do they use "Verdidebatt" subsection?');
}

analyzeVartLand().catch(err => {
    console.error('Error:', err);
    process.exit(1);
});
