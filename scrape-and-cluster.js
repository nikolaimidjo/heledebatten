/**
 * Daily Scraping and Clustering Pipeline
 *
 * This script runs once per day and:
 * 1. Scrapes all news sources for new opinion articles
 * 2. Deduplicates and stores them in the database
 * 3. Runs Claude clustering with full context
 * 4. Updates existing debates or creates new ones
 */

// Load environment variables from .env file
// Override any existing environment variables to ensure we use the correct API key from .env
require('dotenv').config({ override: true });

const fetch = require('node-fetch');
const cheerio = require('cheerio');
const db = require('./database');
const { sendDailyReport, sendLowConfidenceAlert } = require('./email-notifications');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const AI_PROVIDER = process.env.AI_PROVIDER || 'claude'; // 'claude' or 'openai'
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-3-5-haiku-20241022';

// ============================================
// SCRAPING FUNCTIONS (from server.js)
// ============================================

async function fetchFullArticle(url, source) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        const maxLength = 8000; // Define at the top so Aftenposten and Vårt Land can use it
        let content = '';
        let author = null;

        // Only run generic author extraction for sources WITHOUT custom author logic
        // (Dagbladet, Aftenposten, and Vårt Land have their own author extraction below)
        const sourcesWithCustomAuthorExtraction = ['Dagbladet', 'Aftenposten', 'Vårt Land'];

        if (!sourcesWithCustomAuthorExtraction.includes(source)) {
            // Extract author from various common patterns
            const authorSelectors = [
                '.byline',
                '.author',
                '[class*="byline"]',
                '[class*="author"]',
                '[rel="author"]',
                '.article-author',
                'meta[name="author"]',
                'meta[property="article:author"]'  // VG uses this!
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
                    // Clean up excessive whitespace and newlines
                    author = author.replace(/\s+/g, ' ').trim();
                    break;
                }
            }
        }

        if (source === 'NRK') {
            // Try multiple content selectors for NRK Ytring articles
            const contentSelectors = [
                '.article__body',
                '.article-body',
                'article .content',
                '.page-body',
                'main article'
            ];

            for (const selector of contentSelectors) {
                const paragraphs = $(selector).find('p').map((i, el) => $(el).text().trim()).get();
                if (paragraphs.length > 0) {
                    content = paragraphs.join('\n\n');
                    break;
                }
            }

            // If still no content, try getting ALL paragraphs
            if (!content || content.length < 100) {
                content = $('p').map((i, el) => $(el).text().trim()).get()
                    .filter(text => text.length > 20) // Filter out short paragraphs
                    .join('\n\n');
            }
        } else if (source === 'VG') {
            // For VG, extract ALL text from the main article element to capture byline info
            // The author name appears visually but may be in various places in the DOM
            const articleElement = $('article').first();
            if (articleElement.length) {
                // Remove script tags to avoid JavaScript noise
                articleElement.find('script').remove();
                content = articleElement.text().trim();
                // Clean up extra whitespace
                content = content.replace(/\s+/g, ' ').trim();
            } else {
                content = $('.article-body p, .article__body p').map((i, el) => $(el).text()).get().join('\n\n');
            }
        } else if (source === 'Klassekampen') {
            // Try multiple selectors in priority order
            const selectors = [
                'p.Styles_article__text__uU94g',  // Current structure (2025)
                '.article-body p',                 // Fallback 1
                'article p',                       // Fallback 2
                '.Styles_article__content__1Su1y p' // Fallback 3
            ];

            for (const selector of selectors) {
                const paragraphs = $(selector).map((i, el) => $(el).text().trim()).get();
                if (paragraphs.length > 0 && paragraphs.join('').length > 100) {
                    content = paragraphs.join('\n\n');
                    break;
                }
            }

            // If still no content, log warning and try generic p tags
            if (!content || content.length < 100) {
                console.warn(`   ⚠️  Klassekampen content extraction weak for: ${url}`);
                content = $('p').map((i, el) => $(el).text().trim()).get()
                    .filter(text => text.length > 20)
                    .join('\n\n');
            }
        } else if (source === 'Dagbladet') {
            const articleTitle = $('h1.title, h1.article-title, h1').first().text().trim();
            const subtitle = $('h2.subtitle, .subtitle').first().text().trim();
            const bodyText = $('article p, .article-body p, .body p').map((i, el) => $(el).text()).get().join('\n\n');
            content = `${articleTitle}\n${subtitle}\n\n${bodyText}`;

            // Extract author from meta tag (prevents duplication from generic selectors)
            if (!author) {
                author = $('meta[name="author"]').attr('content') ||
                         $('meta[property="article:author"]').attr('content');

                // Clean up if we got the author
                if (author) {
                    author = author.trim();
                }
            }

            // Try to extract published date from meta tags or time element
            let publishedDate = $('meta[property="article:published_time"]').attr('content') ||
                               $('meta[name="publish-date"]').attr('content') ||
                               $('time[datetime]').first().attr('datetime');

            return {
                content: content.substring(0, maxLength),
                author: author,
                publishedDate: publishedDate
            };
        } else if (source === 'Aftenposten') {
            // Aftenposten: Extract what's available before paywall
            // This includes intro paragraphs and meta description
            const metaDescription = $('meta[name="description"]').attr('content') || '';
            const articleParagraphs = $('article p, .article-body p, [class*="article"] p')
                .map((i, el) => $(el).text().trim())
                .get()
                .filter(text => text.length > 20) // Filter out short snippets
                .join('\n\n');

            content = metaDescription ? `${metaDescription}\n\n${articleParagraphs}` : articleParagraphs;

            // Extract published date and author from JSON-LD structured data
            let publishedDate = null;
            try {
                const jsonLdScripts = $('script[type="application/ld+json"]');

                jsonLdScripts.each((i, el) => {
                    if (author && publishedDate) return; // Already found both
                    const jsonText = $(el).html();
                    const jsonData = JSON.parse(jsonText);

                    // Handle array of JSON-LD objects
                    const dataArray = Array.isArray(jsonData) ? jsonData : [jsonData];

                    for (const data of dataArray) {
                        if (data['@type'] === 'NewsArticle') {
                            // Extract author (only if not already found)
                            if (data.author && !author) {
                                const authors = Array.isArray(data.author) ? data.author : [data.author];
                                if (authors[0] && authors[0].name) {
                                    author = authors[0].name;
                                    // Add job title if available
                                    if (authors[0].jobTitle) {
                                        author = `${author}, ${authors[0].jobTitle}`;
                                    }
                                }
                            }

                            // Extract published date with time (better than RSS date-only)
                            if (data.datePublished && !publishedDate) {
                                publishedDate = data.datePublished;
                            }

                            if (author && publishedDate) break;
                        }
                    }
                });
            } catch (e) {
                // JSON-LD parsing failed, continue without it
            }

            return {
                content: content.substring(0, maxLength),
                author: author,
                publishedDate: publishedDate
            };
        } else if (source === 'Vårt Land') {
            // Vårt Land: Extract what's available before paywall (similar to Aftenposten)
            const metaDescription = $('meta[name="description"]').attr('content') || '';
            const articleParagraphs = $('article p, .article-body p, [class*="article"] p')
                .map((i, el) => $(el).text().trim())
                .get()
                .filter(text => {
                    // Exclude paywall prompts
                    if (text.includes('Allerede abonnent') ||
                        text.toLowerCase().includes('logg inn her')) {
                        return false;
                    }
                    return text.length > 20;
                })
                .join('\n\n');

            content = metaDescription ? `${metaDescription}\n\n${articleParagraphs}` : articleParagraphs;

            // Extract author from meta tag (primary) or .byline (fallback)
            if (!author) {
                author = $('meta[property="article:author"]').attr('content');

                if (!author) {
                    author = $('.byline').first().text().trim();
                }

                // Handle editorials - check if it's a "leder" (editorial)
                if (author === 'VÅRT LAND') {
                    const tags = $('meta[property="article:tag"]')
                        .map((i, el) => $(el).attr('content'))
                        .get();

                    if (tags.includes('leder')) {
                        author = 'Vårt Land, Lederartikkel';
                    }
                }
            }

            // Extract published date from meta tag
            const publishedDate = $('meta[property="article:published_time"]').attr('content');

            return {
                content: content.substring(0, maxLength),
                author: author,
                publishedDate: publishedDate
            };
        }

        // Return content and author for other sources
        return {
            content: content.substring(0, maxLength),
            author: author
        };
    } catch (error) {
        console.error(`   ⚠️  Could not fetch content from ${url}: ${error.message}`);
        return { content: '', author: null };
    }
}

async function scrapeVGMeninger() {
    try {
        const response = await fetch('https://www.vg.no/nyheter/meninger');
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        $('article').each((i, elem) => {
            if (i >= 100) return false;

            const $article = $(elem);
            const $link = $article.find('a[href*="/i/"]').first();
            const title = $link.find('h2, h3, .article-title').text().trim() || $link.attr('aria-label') || '';
            const url = $link.attr('href');

            if (title && url) {
                const fullUrl = url.startsWith('http') ? url : `https://www.vg.no${url}`;
                articles.push({
                    id: fullUrl,
                    title: title,
                    source: 'VG',
                    author: 'VG Meninger',
                    published_at: new Date().toISOString(),
                    url: fullUrl
                });
            }
        });

        console.log(`   VG: ${articles.length} articles`);
        return articles;
    } catch (error) {
        console.error(`   ⚠️  VG scraping failed: ${error.message}`);
        return [];
    }
}

async function scrapeNRKYtring() {
    try {
        const response = await fetch('https://www.nrk.no/ytring/');
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];
        const seen = new Set();

        // NRK Ytring uses article links with /ytring/ in the URL
        $('a[href*="/ytring/"]').each((i, elem) => {
            if (i >= 100) return false;

            let href = $(elem).attr('href');
            if (!href || href === '/ytring' || href === '/ytring/') return;

            // Make absolute URL
            if (!href.startsWith('http')) {
                href = 'https://www.nrk.no' + href;
            }

            // Skip duplicates
            if (seen.has(href)) return;
            seen.add(href);

            // Get title from link text or closest heading
            const title = $(elem).text().trim() ||
                         $(elem).find('h1, h2, h3').first().text().trim() ||
                         $(elem).closest('article').find('h1, h2, h3').first().text().trim();

            // Only add if we have a meaningful title (longer than 10 chars)
            if (title && title.length > 10) {
                articles.push({
                    id: href,
                    title: title,
                    source: 'NRK',
                    author: 'NRK Ytring',  // Will be updated by fetchFullArticle
                    published_at: new Date().toISOString(),
                    url: href
                });
            }
        });

        console.log(`   NRK: ${articles.length} articles`);
        return articles;
    } catch (error) {
        console.error(`   ⚠️  NRK scraping failed: ${error.message}`);
        return [];
    }
}

async function scrapeAftenposten() {
    try {
        const Parser = require('rss-parser');
        const parser = new Parser();

        const feed = await parser.parseURL('https://www.aftenposten.no/rss');
        const articles = [];

        for (const item of feed.items.slice(0, 100)) {
            const url = item.link || '';

            // Only include opinion/debate articles
            if (url.includes('/meninger/') || url.includes('/debatt/')) {
                articles.push({
                    id: item.guid || url,
                    title: item.title,
                    source: 'Aftenposten',
                    author: item.creator || 'Aftenposten',
                    published_at: item.isoDate || item.pubDate || new Date().toISOString(),
                    url: url,
                    excerpt: item.contentSnippet || ''
                });
            }
        }

        console.log(`   Aftenposten: ${articles.length} articles`);
        return articles;
    } catch (error) {
        console.error(`   ⚠️  Aftenposten scraping failed: ${error.message}`);
        return [];
    }
}

async function scrapeDagbladet() {
    try {
        const response = await fetch('https://www.dagbladet.no/meninger');
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        // Dagbladet uses article[data-from="xavier"] for article containers
        $('article[data-from="xavier"]').each((i, elem) => {
            if (i >= 100) return false;

            const $article = $(elem);
            const $link = $article.find('a[href*="/meninger/"]').first();
            const url = $link.attr('href');

            // Title is split across multiple .title spans inside .xavier-headline
            const title = $article.find('h2.xavier-headline .title')
                .map((i, el) => $(el).text().trim())
                .get()
                .join(' ');

            // Try to find excerpt/standfirst
            const excerpt = $article.find('.standfirst, .teaser-intro, .article-intro, p').first().text().trim();

            if (title && url) {
                const fullUrl = url.startsWith('http') ? url : `https://www.dagbladet.no${url}`;
                articles.push({
                    id: fullUrl,
                    title: title,
                    source: 'Dagbladet',
                    author: 'Dagbladet',  // Will be updated by fetchFullArticle
                    published_at: new Date().toISOString(),
                    url: fullUrl,
                    excerpt: excerpt || ''
                });
            }
        });

        console.log(`   Dagbladet: ${articles.length} articles`);
        return articles;
    } catch (error) {
        console.error(`   ⚠️  Dagbladet scraping failed: ${error.message}`);
        return [];
    }
}

async function scrapeVartLand() {
    try {
        const response = await fetch('https://www.vl.no/meninger');
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];
        const seen = new Set();

        $('a[href*="/meninger/"]').each((i, elem) => {
            if (i >= 100) return false;

            let href = $(elem).attr('href');
            if (!href || href === '/meninger' || href === '/meninger/') return;

            // Make absolute URL
            if (!href.startsWith('http')) {
                href = 'https://www.vl.no' + href;
            }

            // Skip duplicates
            if (seen.has(href)) return;
            seen.add(href);

            // Get title from link text or closest heading
            const title = $(elem).text().trim() ||
                         $(elem).find('h1, h2, h3').first().text().trim() ||
                         $(elem).closest('article').find('h1, h2, h3').first().text().trim();

            if (title && title.length > 10) {
                articles.push({
                    id: href,
                    title: title,
                    source: 'Vårt Land',
                    author: 'Vårt Land',  // Will be updated by fetchFullArticle
                    published_at: new Date().toISOString(),  // Will be updated by meta tag
                    url: href
                });
            }
        });

        console.log(`   Vårt Land: ${articles.length} articles`);
        return articles;
    } catch (error) {
        console.error(`   ⚠️  Vårt Land scraping failed: ${error.message}`);
        return [];
    }
}

async function scrapeKlassekampen() {
    try {
        const response = await fetch('https://klassekampen.no/meninger/kommentar');
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        // Klassekampen uses <a> tags with class containing "article-list__item"
        $('a[class*="article-list__item"]').each((i, elem) => {
            if (i >= 100) return false;

            const $article = $(elem);
            const title = $article.find('h3[class*="article-list__title"]').text().trim();
            let author = $article.find('span[class*="article-list__author"]').text().trim();
            const excerpt = $article.find('p[class*="article-list__preamble"]').text().trim();
            const date = $article.find('time[class*="article-list__date"]').text().trim();
            const url = $article.attr('href');

            // Clean author field: remove date suffix (e.g., "Aleksander Åsnes8. nov." → "Aleksander Åsnes")
            if (author) {
                author = author.replace(/\d+\.\s*(jan|feb|mar|apr|mai|jun|jul|aug|sep|okt|nov|des)\.?.*$/i, '').trim();
            }

            if (title && url) {
                const fullUrl = url.startsWith('http') ? url : `https://klassekampen.no${url}`;

                // Convert Norwegian date to ISO format (e.g. "16. okt." to current year)
                const currentYear = new Date().getFullYear();
                const dateStr = date.match(/\d+\.\s+\w+/) ? `${date} ${currentYear}` : new Date().toISOString();

                articles.push({
                    id: fullUrl,
                    title: title,
                    source: 'Klassekampen',
                    author: author || 'Klassekampen',
                    published_at: dateStr,
                    url: fullUrl,
                    excerpt: excerpt || ''
                });
            }
        });

        console.log(`   Klassekampen: ${articles.length} articles`);
        return articles;
    } catch (error) {
        console.error(`   ⚠️  Klassekampen scraping failed: ${error.message}`);
        return [];
    }
}

// ============================================
// DAILY SCRAPING
// ============================================

async function dailyScrape() {
    console.log('\n📰 SCRAPING ALL SOURCES...\n');

    const allScraped = [];

    // Scrape all sources in parallel
    // NOTE: Klassekampen REMOVED from sources due to persistent metadata quality issues
    const [vg, nrk, aftenposten, dagbladet, vartland] = await Promise.all([
        scrapeVGMeninger(),
        scrapeNRKYtring(),
        scrapeAftenposten(),
        scrapeDagbladet(),
        scrapeVartLand()
        // scrapeKlassekampen() // REMOVED - not in use
    ]);

    allScraped.push(...vg, ...nrk, ...aftenposten, ...dagbladet, ...vartland);

    console.log(`\n   Total scraped: ${allScraped.length} articles\n`);

    // Fetch full content (including pre-paywall content from Aftenposten)
    console.log('📥 FETCHING FULL CONTENT...\n');

    let fetchedCount = 0;
    for (const article of allScraped) {
        const result = await fetchFullArticle(article.url, article.source);
        article.content = result.content;

        // Update author if we found one from the page
        if (result.author && result.author.length > 0) {
            article.author = result.author;
        }

        // Update published date if we found one from the page (Aftenposten, Vårt Land)
        if (result.publishedDate) {
            article.published_at = result.publishedDate;
        }

        fetchedCount++;

        if (fetchedCount % 10 === 0) {
            console.log(`   Fetched ${fetchedCount}/${allScraped.length}...`);
        }

        // Rate limiting
        await sleep(300);
    }

    console.log(`   Fetched content for ${fetchedCount} articles\n`);

    // GENERATE EXCERPTS: Create excerpts from content if missing
    console.log('📝 GENERATING EXCERPTS...\n');
    let excerptsGenerated = 0;
    for (const article of allScraped) {
        if (!article.excerpt || article.excerpt.length < 20) {
            if (article.content && article.content.length > 50) {
                // Take first 200 chars and find the end of the sentence
                let excerpt = article.content.substring(0, 200);
                const lastPeriod = excerpt.lastIndexOf('.');
                const lastQuestion = excerpt.lastIndexOf('?');
                const lastExclamation = excerpt.lastIndexOf('!');
                const lastSentenceEnd = Math.max(lastPeriod, lastQuestion, lastExclamation);

                if (lastSentenceEnd > 50) {
                    excerpt = excerpt.substring(0, lastSentenceEnd + 1);
                }

                article.excerpt = excerpt.trim();
                excerptsGenerated++;
            }
        }
    }
    console.log(`   Generated ${excerptsGenerated} excerpts from content\n`);

    // VALIDATION: Check content quality by source
    console.log('✅ VALIDATING CONTENT QUALITY...\n');
    const contentStats = {};
    for (const article of allScraped) {
        if (!contentStats[article.source]) {
            contentStats[article.source] = { total: 0, withContent: 0, avgLength: 0 };
        }
        contentStats[article.source].total++;
        if (article.content && article.content.length > 100) {
            contentStats[article.source].withContent++;
            contentStats[article.source].avgLength += article.content.length;
        }
    }

    // Report and warn
    for (const [source, stats] of Object.entries(contentStats)) {
        const percentage = (stats.withContent / stats.total * 100).toFixed(0);
        const avgLen = stats.withContent > 0 ? Math.round(stats.avgLength / stats.withContent) : 0;

        if (percentage < 80) {
            console.warn(`   ⚠️  ${source}: Only ${percentage}% have content (${stats.withContent}/${stats.total})`);
        } else {
            console.log(`   ✓ ${source}: ${percentage}% have content, avg ${avgLen} chars`);
        }
    }
    console.log();

    // Store to database
    console.log('💾 STORING TO DATABASE...\n');

    const stats = {
        total: allScraped.length,
        new: 0,
        duplicates: 0,
        errors: 0
    };

    for (const article of allScraped) {
        try {
            const result = await db.insertArticle(article);

            if (result.success) {
                stats.new++;
            } else if (result.duplicate) {
                stats.duplicates++;
            }
        } catch (err) {
            console.error(`   ⚠️  Error inserting article "${article.title}": ${err.message}`);
            stats.errors++;
        }
    }

    console.log(`   ✅ New: ${stats.new}`);
    console.log(`   ↩️  Duplicates: ${stats.duplicates}`);
    if (stats.errors > 0) {
        console.log(`   ⚠️  Errors: ${stats.errors}`);
    }

    return stats;
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ============================================
// CLAUDE CLUSTERING
// ============================================

async function callAI(prompt, options = {}) {
    if (AI_PROVIDER === 'openai') {
        return await callOpenAI(prompt, options);
    } else {
        return await callClaude(prompt, options);
    }
}

async function callClaude(prompt, options = {}) {
    const model = options.model || CLAUDE_MODEL;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
            model: model,
            max_tokens: options.maxTokens || 8000,
            temperature: 0.2,
            messages: [{ role: 'user', content: prompt }]
        })
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Claude API error: ${error}`);
    }

    const data = await response.json();
    return data.content[0].text;
}

async function callOpenAI(prompt, options = {}) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${OPENAI_API_KEY}`
        },
        body: JSON.stringify({
            model: options.model || 'gpt-4o',
            max_tokens: options.maxTokens || 8000,
            temperature: 0.2,
            messages: [{ role: 'user', content: prompt }]
        })
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`OpenAI API error: ${error}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
}

async function loadFewShotExamples() {
    // Load approved debates (positive examples)
    const approved = await db.getAll(
        `SELECT
            id, title, event_context, event_date,
            (SELECT COUNT(*) FROM debate_articles WHERE debate_id = debates.id) as article_count
        FROM debates
        WHERE human_verdict = 'approved'
        ORDER BY reviewed_at DESC
        LIMIT 3`
    );

    // Load rejected debates (negative examples)
    const rejected = await db.getAll(
        `SELECT
            id, title, event_context, event_date, rejection_reason,
            (SELECT COUNT(*) FROM debate_articles WHERE debate_id = debates.id) as article_count
        FROM debates
        WHERE human_verdict = 'rejected'
        ORDER BY reviewed_at DESC
        LIMIT 2`
    );

    return { approved, rejected };
}

async function clusterWithClaude(newArticles, existingDebates) {
    console.log(`\n🤖 CLUSTERING WITH ${AI_PROVIDER.toUpperCase()}...\n`);
    console.log(`   New articles: ${newArticles.length}`);
    console.log(`   Existing debates: ${existingDebates.length}\n`);

    // Load few-shot learning examples
    const examples = await loadFewShotExamples();
    console.log(`   Few-shot examples: ${examples.approved.length} approved, ${examples.rejected.length} rejected\n`);

    const prompt = `Du er en ekspert på norske samfunnsdebatter. Du får:

1. ${newArticles.length} NYE artikler som nettopp er skrapt
2. ${existingDebates.length} EKSISTERENDE aktive debatter

Din oppgave er å bestemme:
- Hvilke nye artikler hører til eksisterende debatter?
- Hvilke nye artikler starter helt nye debatter?

---

**EKSISTERENDE DEBATTER:**

${existingDebates.map((d, i) => `
[DEBATT ${i}]
ID: ${d.id}
Tittel: "${d.title}"
Beskrivelse: ${d.description}
Hendelse: ${d.event_context || 'Ukjent'}
Dato: ${d.event_date || 'Ukjent'}
Antall artikler: ${d.article_count}
Siste artikkel: ${d.last_article_date?.substring(0, 10) || 'Ukjent'}
`).join('\n---\n')}

---

**NYE ARTIKLER:**

${newArticles.map((a, i) => `
[ARTIKKEL ${i}]
Dato: ${a.published_at.substring(0, 10)}
Kilde: ${a.source}
Tittel: "${a.title}"
Innhold (første 1200 tegn):
${a.content?.substring(0, 1200) || a.excerpt || 'Ingen innhold'}
`).join('\n---\n')}

---

**MATCHING-REGLER:**

1. **STRENG på hva som er SAMME debatt:**
   - Må diskutere SAMME spesifikke hendelse/sak
   - Må være innen 14 dager fra debatten
   - Kan bruke HELT ulike ord (f.eks. "budsjettbløff" og "løftebrudd" = samme sak)
   - **VIKTIG:** En artikkel kan matche SELV OM den diskuterer flere ting
     * Meta-kommentarer som nevner hendelsen sammen med andre saker SKAL MATCHES
     * Hvis Ingrid Olina Hovlands abortuttalelse nevnes i en artikkel om flere kontroversier → MATCH til abort-debatten
     * Fokuser på om den spesifikke hendelsen DISKUTERES, ikke om det er eneste tema

2. **EKSTREMT STRENG på hva som er NY debatt - EN DEBATT MÅ HA ET UTLØSENDE ØYEBLIKK:**

   En debatt er IKKE bare artikler om samme tema. En debatt er REAKSJONER på en SPESIFIKK HENDELSE.

   **KRAV til eventContext (trigger):**
   - MÅ være en KONKRET, DATERBAR hendelse som skjedde på et BESTEMT TIDSPUNKT
   - MÅ være noe som artiklene RESPONDERER PÅ eller DISKUTERER
   - Eksempler på GYLDIGE triggers:
     * "Ingrid Olina Hovland uttalte 28. okt at kvinner bør bære frem barn etter voldtekt"
     * "AP la frem statsbudsjett 15. okt med kutt i gratis ferge"
     * "Russiske jagerfly krenket norsk luftrom 6. november"
   - Eksempler på UGYLDIGE triggers (IKKE godta disse):
     * "Personlig betraktning om..." ❌ (ikke en hendelse)
     * "Opplevd diskriminering..." ❌ (generelt tema)
     * "Helsekonsekvenser for..." ❌ (generelt problem)
     * "Debatt om..." ❌ (ingen konkret hendelse)
     * "Økende autoritære tendenser..." ❌ (vag trend, ikke konkret hendelse)
     * "Situasjon i Gaza..." ❌ (pågående situasjon, ikke spesifikk hendelse)
     * "Utfordring med..." ❌ (generelt problem)

   **TEST: Kan du svare på disse spørsmålene?**
   - HVEM gjorde/sa noe? (person, organisasjon, regjering)
   - HVA skjedde konkret?
   - NÅR skjedde det? (dato eller tidsperiode)

   Hvis du IKKE kan svare på alle tre → Det er IKKE en debatt, bare artikler om samme tema.

   **Minimum krav:**
   - Minst 2-3 artikler som REAGERER på SAMME spesifikke hendelse
   - Artiklene må NEVNE eller DISKUTERE den spesifikke hendelsen (direkte eller indirekte)
   - IKKE bare artikler som tilfeldigvis handler om samme generelle tema
   - Hendelsen må ha skjedd i løpet av de siste 14 dagene
   - KUN MENINGSINNHOLD (kommentarer, kronikker, analyser) - IKKE nyhetsartikler
   - **IKKE opprett ny debatt hvis artiklene diskuterer eksisterende hendelser**

   **EKSEMPLER - GYLDIG vs UGYLDIG:**

   ✅ GYLDIG DEBATT:
   Artikkel 1: "KrFU-leder: Kvinner bør bære frem barn etter voldtekt"
   Artikkel 2: "Hovlands uttalelse er farlig"
   Artikkel 3: "Støtter Hovland - livet starter ved unnfangelse"
   → Trigger: Hovlands uttalelse i podkast 28. oktober
   → Alle tre diskuterer DENNE SPESIFIKKE UTTALELSEN

   ❌ UGYLDIG - Bare samme tema:
   Artikkel 1: "Roper «din jævla hundespiser»" (personlig opplevelse av rasisme)
   Artikkel 2: "De skjuler tro og navn for å få jobb" (diskriminering i arbeidslivet)
   → Ingen felles hendelse - bare to separate historier om rasisme
   → Disse kan IKKE grupperes som debatt

   ✅ GYLDIG DEBATT:
   Artikkel 1: "APs budsjettbløff"
   Artikkel 2: "Støre brøt valgløftene"
   Artikkel 3: "Forsvar for budsjettkuttene"
   → Trigger: APs statsbudsjett 15. oktober med kutt i gratis ferge
   → Alle tre reagerer på DETTE SPESIFIKKE BUDSJETTET

   ❌ UGYLDIG - Bare samme tema:
   Artikkel 1: "«Kroppen klarte ikke mer»" (personlig erfaring med utbrenthet)
   Artikkel 2: "Sikreste vei ut av jobben" (generelt om arbeidsbelastning)
   → Ingen felles hendelse - bare to meninger om arbeidsbelastning
   → Disse kan IKKE grupperes som debatt

3. **KONFIDENSSCORING:**
   - 0.95+: Helt sikker (nevner navn, dato, eller siterer andre artikler eksplisitt)
   - 0.85-0.95: Veldig sikker (samme hendelse, innen tidsvindu, klart relatert)
   - 0.70-0.85: Ganske sikker (samme tema + kontekst, men litt usikker)
   - 0.50-0.70: Usikker (mulig match, men krever vurdering)
   - <0.50: Ikke match

---

**FEW-SHOT EKSEMPLER - LÆR FRA TIDLIGERE BESLUTNINGER:**

${examples.approved.length > 0 ? `**GODKJENTE DEBATTER (gjør mer av dette!):**

${examples.approved.map(ex => `
✅ Godkjent debatt: "${ex.title}"
   Hendelse: ${ex.event_context || 'Ukjent'}
   Dato: ${ex.event_date || 'Ukjent'}
   Artikler: ${ex.article_count}
   → HVORFOR GODKJENT: Har konkret hendelse med WHO/WHAT/WHEN, artikler reagerer på samme spesifikke trigger
`).join('\n')}` : ''}

${examples.rejected.length > 0 ? `**AVVISTE DEBATTER (ikke gjør dette!):**

${examples.rejected.map(ex => {
    const reasonLabels = {
        'no_trigger': 'Ingen konkret hendelse - bare generelt tema',
        'vague_theme': 'Vagt/generelt tema - ikke spesifikt nok',
        'unrelated_articles': 'Urelaterte artikler - ikke samme hendelse',
        'duplicate': 'Duplikat av eksisterende debatt',
        'other': 'Annet'
    };
    return `
❌ Avvist debatt: "${ex.title}"
   Hendelse: ${ex.event_context || 'Ukjent'}
   Dato: ${ex.event_date || 'Ukjent'}
   Artikler: ${ex.article_count}
   → HVORFOR AVVIST: ${reasonLabels[ex.rejection_reason] || ex.rejection_reason || 'Ukjent grunn'}
`;
}).join('\n')}` : ''}

**VIKTIG:** Bruk disse eksemplene til å kalibrere din forståelse av hva som er en gyldig debatt!
Godkjente debatter viser hva vi VIL ha. Avviste debatter viser hva vi IKKE VIL ha.

---

**VIKTIG - ARTIKKEL-METADATA:**

For HVER artikkel du prosesserer, må du også ekstrahere:

1. **summary**: EN SETNING som oppsummerer artikkelens hovedbudskap
   - Maks 20 ord
   - Skal være klar og konsis
   - Fokuser på forfatterens hovedpoeng/argument
   - IKKE bare gjenta tittelen!

2. **author**: Forfatterens FULLE navn MED tittel/rolle som det vises i artikkelen - VELDIG VIKTIG:
   - Forfatteren står ALLTID helt i STARTEN av artikkelteksten (innen første 300 ord)
   - Vanlige mønstre i norske nyhetsartikler:
     * Med prefix: "Av: [Navn]" eller "Av [Navn]" etterfulgt av tittel/rolle
     * Uten prefix: "[Navn]" direkte etterfulgt av tittel/rolle
     * Eksempel: "Carline TrompKritiker og forfatter" → forfatter = "Carline Tromp, Kritiker og forfatter"
     * Eksempel: "Hanne SkartveitRedaktørOm Hanne..." → forfatter = "Hanne Skartveit, Redaktør"
     * Eksempel: "Eivind Bulie – Journalist" → forfatter = "Eivind Bulie, Journalist"
     * Eksempel: "Omar Svendsen-YagciLeder i Unge Venstre" → forfatter = "Omar Svendsen-Yagci, Leder i Unge Venstre"
   - ADVARSEL: Personer som NEVNES i artikkelen er IKKE forfatteren!
   - MØNSTER: Forfatternavnet kommer rett etter tittelen/ingressen, etterfulgt av tittel/rolle
   - LET etter et NAVN (2-3 ord med store forbokstaver) som står helt i starten
   - **VIKTIG: Inkluder tittel/rolle AKKURAT som den står i artikkelen**
   - **Format: "Fullt Navn, Tittel/rolle"**
   - **Eksempler på korrekt output:**
     * Input: "Hanne SkartveitRedaktørOm HanneLukkRedaktør..." → Output: "Hanne Skartveit, Redaktør"
     * Input: "Eivind Bulie\n\n – Journalist\n\n\nJournalist" → Output: "Eivind Bulie, Journalist"
     * Input: "Rania LouhibiStyremedlem for Foreningen for konservative studenter (FAKS)" → Output: "Rania Louhibi, Styremedlem for Foreningen for konservative studenter (FAKS)"
   - Hvis du ikke finner et klart forfattermønster, returner null

3. **publishedDate**: Publiseringsdato/tid i ISO-format (hvis synlig i teksten)

**OUTPUT FORMAT (JSON):**

{
  "articleMetadata": [
    {
      "index": 0,
      "summary": "Artikkelen argumenterer for at...",
      "author": "Erna Solberg",
      "publishedDate": "2024-11-02T14:30:00Z"
    }
  ],
  "matchedToExisting": [
    {
      "debateIndex": 0,
      "articleIndices": [2, 5, 8],
      "confidence": 0.92,
      "reasoning": "Alle tre artiklene diskuterer APs budsjettskandal fra 14. oktober..."
    }
  ],
  "newDebates": [
    {
      "title": "Kort tittel (maks 50 tegn)",
      "description": "Hva debatten handler om",
      "eventContext": "Konkret hendelse som utløste debatten",
      "eventDate": "YYYY-MM-DD",
      "articleIndices": [1, 4, 9],
      "confidence": 0.88,
      "reasoning": "Disse tre artiklene starter en ny debatt om..."
    }
  ],
  "unmatched": [0, 3, 6]
}

**VIKTIG:** Returner KUN JSON, ingen annen tekst.`;

    try {
        const response = await callAI(prompt);

        // Extract JSON from response - handle multiple formats
        let jsonText = response;

        // Try to extract from markdown code blocks first (```json ... ```)
        const codeBlockMatch = response.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
        if (codeBlockMatch) {
            jsonText = codeBlockMatch[1];
        } else {
            // Try to find JSON object directly
            const jsonMatch = response.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                jsonText = jsonMatch[0];
            } else {
                console.error('   ❌ Could not find JSON in AI response');
                console.error('   Response preview:', response.substring(0, 500));
                return { matchedToExisting: [], newDebates: [], articleMetadata: [] };
            }
        }

        const result = JSON.parse(jsonText);

        console.log(`   ✅ Matched ${result.matchedToExisting?.length || 0} to existing debates`);
        console.log(`   🆕 Found ${result.newDebates?.length || 0} new debates`);
        console.log(`   📝 Extracted metadata for ${result.articleMetadata?.length || 0} articles\n`);

        return {
            articleMetadata: result.articleMetadata || [],
            matchedToExisting: (result.matchedToExisting || []).map(m => ({
                debateId: existingDebates[m.debateIndex]?.id,
                articles: m.articleIndices.map(i => newArticles[i]),
                confidence: m.confidence,
                reasoning: m.reasoning
            })),
            newDebates: (result.newDebates || []).map(d => ({
                title: d.title,
                description: d.description,
                eventContext: d.eventContext,
                eventDate: d.eventDate,
                articles: d.articleIndices.map(i => newArticles[i]),
                confidence: d.confidence,
                reasoning: d.reasoning
            }))
        };

    } catch (error) {
        console.error('   ❌ Claude clustering failed:', error.message);
        return { matchedToExisting: [], newDebates: [], articleMetadata: [] };
    }
}

async function dailyCluster() {
    console.log('\n🔄 CLUSTERING...\n');

    // NEW: Get articles from time window (last 14 days) instead of is_processed flag
    // This allows new debates to pick up older articles and enables backfilling
    const newArticles = await db.getArticlesInTimeWindow(14);

    if (newArticles.length === 0) {
        console.log('   ℹ️  No articles in time window to process\n');
        return { updated: 0, created: 0 };
    }

    console.log(`   Found ${newArticles.length} articles in 14-day window\n`);

    // Get all active debates for context
    const activeDebates = await db.getActiveDebates();

    // FIX: Batch articles to avoid overwhelming Claude
    // Process in batches of 40 articles to keep prompt size manageable
    const BATCH_SIZE = 40;
    const batches = [];
    for (let i = 0; i < newArticles.length; i += BATCH_SIZE) {
        batches.push(newArticles.slice(i, i + BATCH_SIZE));
    }

    console.log(`   Processing ${batches.length} batches of ${BATCH_SIZE} articles\n`);

    // Run Claude clustering on each batch and aggregate results
    let allResults = {
        articleMetadata: [],
        matchedToExisting: [],
        newDebates: []
    };

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];
        const batchOffset = batchIndex * BATCH_SIZE;

        console.log(`   📦 Processing batch ${batchIndex + 1}/${batches.length} (${batch.length} articles)...`);

        const result = await clusterWithClaude(batch, activeDebates);

        // Fix article metadata indices to account for batching
        const fixedMetadata = result.articleMetadata.map(m => ({
            ...m,
            index: m.index + batchOffset,
            article: batch[m.index] // Store actual article reference for easier lookup
        }));

        // Merge results
        allResults.articleMetadata.push(...fixedMetadata);
        allResults.matchedToExisting.push(...result.matchedToExisting);
        allResults.newDebates.push(...result.newDebates);

        // Brief pause between batches to avoid rate limiting
        if (batchIndex < batches.length - 1) {
            await sleep(1000);
        }
    }

    console.log();

    const result = allResults;

    // Update articles with extracted metadata
    console.log('📝 UPDATING ARTICLE METADATA...\n');
    if (result.articleMetadata && result.articleMetadata.length > 0) {
        for (const metadata of result.articleMetadata) {
            const article = metadata.article || newArticles[metadata.index];
            if (!article) continue;

            try {
                // Update article with extracted metadata
                //  Note: We update author directly (not COALESCE) to allow Claude to extract from content
                await db.runQuery(
                    `UPDATE articles
                     SET excerpt = ?,
                         author = ?,
                         published_at = COALESCE(?, published_at)
                     WHERE id = ?`,
                    [
                        metadata.summary || article.excerpt,
                        metadata.author || article.author,  // Use Claude's extraction if available, otherwise keep existing
                        metadata.publishedDate,
                        article.id
                    ]
                );
            } catch (err) {
                console.error(`   ⚠️  Failed to update metadata for article ${article.id}: ${err.message}`);
            }
        }
        console.log(`   ✅ Updated metadata for ${result.articleMetadata.length} articles\n`);
    }

    // Process matched articles
    let updatedDebates = 0;
    const lowConfidenceMatches = [];

    for (const match of result.matchedToExisting) {
        if (!match.debateId) continue;

        // Check confidence threshold
        if (match.confidence < 0.75) {
            console.log(`   ⏳ Low confidence match (${match.confidence.toFixed(2)}) - saving for review`);
            lowConfidenceMatches.push(match);
            continue;
        }

        // Auto-add high confidence matches (with deduplication)
        let addedToThisDebate = 0;
        for (const article of match.articles) {
            // DEDUPLICATION: Skip if article already in debate
            const alreadyInDebate = await db.isArticleInDebate(article.id, match.debateId);
            if (alreadyInDebate) {
                continue; // Skip silently
            }

            const added = await db.addArticleToDebate(
                match.debateId,
                article.id,
                match.confidence,
                match.confidence >= 0.85 ? 'ai-auto' : 'ai-validated'
            );

            if (added) {
                addedToThisDebate++;
            }
        }

        // Only update stats and count if we actually added articles
        if (addedToThisDebate > 0) {
            await db.updateDebateStats(match.debateId);
            updatedDebates++;
        }
    }

    console.log(`   ✅ Updated ${updatedDebates} existing debates`);

    // Save low-confidence matches for review
    for (const match of lowConfidenceMatches) {
        for (const article of match.articles) {
            await db.savePendingMatch(
                article.id,
                match.debateId,
                match.confidence,
                match.reasoning
            );
        }
    }

    if (lowConfidenceMatches.length > 0) {
        console.log(`   ⚠️  ${lowConfidenceMatches.length} low-confidence matches saved for review\n`);
    } else {
        console.log();
    }

    // Process new debates
    let createdDebates = 0;
    for (const newDebate of result.newDebates) {
        // VALIDATION: Enforce minimum 2 articles per debate
        if (!newDebate.articles || newDebate.articles.length < 2) {
            console.log(`   ⚠️  Skipped debate "${newDebate.title}" - only ${newDebate.articles?.length || 0} article(s) (minimum 2 required)`);
            continue;
        }

        // VALIDATION: Check if eventContext describes a concrete, dateable event
        const eventContextLower = newDebate.eventContext?.toLowerCase() || '';
        const invalidPatterns = [
            // Personal stories (not events)
            'personlig betraktning',
            'personlig fortelling',
            'personlig erfaring',
            'opplevd',
            'helsekonsekvenser',

            // Generic themes/trends (not events)
            'generelt',
            'økende',
            'tendenser',
            'utvikling',
            'situasjon',
            'problem',
            'utfordring',

            // Meta-discussion without trigger
            'debatt om',
            'diskusjon om',
            'artikler som',
            'meninger om',
            'synspunkt på'
        ];

        const hasInvalidPattern = invalidPatterns.some(pattern =>
            eventContextLower.includes(pattern)
        );

        if (hasInvalidPattern) {
            console.log(`   ⚠️  Skipped debate "${newDebate.title}" - eventContext does not describe a specific trigger event (contains: "${eventContextLower.substring(0, 50)}...")`);
            continue;
        }

        // Check if eventDate is missing or vague
        if (!newDebate.eventDate || newDebate.eventDate === 'Ukjent' || newDebate.eventDate === '') {
            console.log(`   ⚠️  Skipped debate "${newDebate.title}" - missing concrete event date`);
            continue;
        }

        const status = newDebate.confidence >= 0.85 ? 'active' : 'pending';
        const createdBy = newDebate.confidence >= 0.85 ? 'ai-auto' : 'ai-suggested';

        await db.createDebate({
            title: newDebate.title,
            description: newDebate.description,
            eventContext: newDebate.eventContext,
            eventDate: newDebate.eventDate,
            status: status,
            createdBy: createdBy,
            confidence: newDebate.confidence,
            reasoning: newDebate.reasoning,
            articles: newDebate.articles
        });

        console.log(`   ${status === 'active' ? '✅' : '⏳'} Created debate: "${newDebate.title}" (${newDebate.articles.length} articles, confidence: ${newDebate.confidence.toFixed(2)})`);
        createdDebates++;
    }

    // Mark all articles as processed
    await db.markArticlesProcessed(newArticles.map(a => a.id));

    return { updated: updatedDebates, created: createdDebates };
}

// ============================================
// MAIN PIPELINE
// ============================================

async function runDailyPipeline() {
    const startTime = Date.now();

    console.log('═══════════════════════════════════════');
    console.log('  📅 DAILY SCRAPING & CLUSTERING');
    console.log(`  ${new Date().toISOString()}`);
    console.log('═══════════════════════════════════════');

    // Validate API key for selected provider
    if (AI_PROVIDER === 'openai' && !OPENAI_API_KEY) {
        console.error('\n❌ OPENAI_API_KEY not set!');
        console.error('   Add your OpenAI API key to .env file\n');
        process.exit(1);
    } else if (AI_PROVIDER === 'claude' && !ANTHROPIC_API_KEY) {
        console.error('\n❌ ANTHROPIC_API_KEY not set!');
        console.error('   Add your Claude API key to .env file\n');
        process.exit(1);
    }

    if (AI_PROVIDER === 'claude') {
        console.log(`   🤖 Using AI: ${CLAUDE_MODEL}\n`);
    } else {
        console.log(`   🤖 Using AI Provider: ${AI_PROVIDER.toUpperCase()}\n`);
    }

    try {
        // Initialize database
        await db.initializeDatabase();

        // Start processing log
        const runId = await db.startProcessingRun('daily-pipeline');

        // Step 1: Scrape
        const scrapeStats = await dailyScrape();

        // Step 2: Cluster
        const clusterStats = await dailyCluster();

        // Calculate duration
        const durationSeconds = Math.round((Date.now() - startTime) / 1000);

        // Complete processing log
        await db.completeProcessingRun(runId, {
            articlesProcessed: scrapeStats.new,
            debatesCreated: clusterStats.created,
            debatesUpdated: clusterStats.updated
        });

        console.log('\n═══════════════════════════════════════');
        console.log('  ✅ PIPELINE COMPLETE');
        console.log('═══════════════════════════════════════\n');
        console.log(`📊 Summary:`);
        console.log(`   Scraped: ${scrapeStats.total} articles (${scrapeStats.new} new)`);
        console.log(`   Created: ${clusterStats.created} debates`);
        console.log(`   Updated: ${clusterStats.updated} debates`);
        console.log(`   Duration: ${durationSeconds}s\n`);

        // Gather data for email report and pipeline stats
        console.log('📧 Preparing email report...\n');

        const [pendingDebates, lowConfidenceMatches, totalArticles] = await Promise.all([
            db.getPendingDebates(),
            db.getPendingMatches(),
            db.getOne('SELECT COUNT(*) as count FROM articles', [])
        ]);

        const activeDebatesCount = (await db.getActiveDebates()).length;

        // Save pipeline run statistics to database
        await db.savePipelineRun({
            articlesScraped: scrapeStats.total,
            articlesNew: scrapeStats.new,
            articlesDuplicate: scrapeStats.duplicates,
            articlesErrors: scrapeStats.errors,
            debatesUpdated: clusterStats.updated,
            debatesCreated: clusterStats.created,
            lowConfidenceMatches: lowConfidenceMatches.length,
            pendingDebates: pendingDebates.length,
            durationSeconds: durationSeconds,
            status: 'completed'
        });

        console.log('   ✅ Pipeline statistics saved to database\n');

        // Get updated/created debate details (simple version for now)
        const updatedDebates = []; // Would need to track which debates were updated
        const createdDebates = []; // Would need to track which debates were created

        // Send daily report email
        await sendDailyReport({
            scrapeStats,
            clusterStats,
            updatedDebates,
            createdDebates,
            pendingDebates,
            lowConfidenceMatches,
            totalArticles: totalArticles.count,
            activeDebatesCount
        });

        // Return result object for scheduler
        return {
            newArticles: scrapeStats.new,
            totalArticles: scrapeStats.total,
            newDebates: clusterStats.created,
            updatedDebates: clusterStats.updated,
            duration: durationSeconds,
            status: 'completed'
        };

    } catch (error) {
        console.error('\n❌ Pipeline failed:', error);
        // Return error result for scheduler
        return {
            newArticles: 0,
            totalArticles: 0,
            newDebates: 0,
            updatedDebates: 0,
            duration: 0,
            status: 'failed',
            error: error.message
        };
    }
}

// Run if called directly
if (require.main === module) {
    runDailyPipeline()
        .then(result => {
            if (result.status === 'failed') {
                process.exit(1);
            }
            process.exit(0);
        })
        .catch(error => {
            console.error('Fatal error:', error);
            process.exit(1);
        });
}

module.exports = {
    runDailyPipeline,
    dailyScrape,
    dailyCluster
};
