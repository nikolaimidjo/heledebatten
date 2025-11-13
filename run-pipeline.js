/**
 * heleDEBATTEN - Automatisert innhentings- og clustering-pipeline
 *
 * Dette scriptet:
 * 1. Henter artikler fra RSS/scraping (VG, NRK, Aftenposten, Klassekampen, Dagbladet, Nettavisen)
 * 2. Lagrer artikler i SQLite database
 * 3. Kjører GPT-4 AI-analyse for clustering
 * 4. Oppdaterer debates i database
 *
 * Kan kjøres både manuelt og via scheduler
 */

const fetch = require('node-fetch');
const Parser = require('rss-parser');
const cheerio = require('cheerio');
const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');

// Import database module
const db = require('./database.js');

// Import clustering-modul
const { clusterArticles } = require('./claude-clustering.js');

const parser = new Parser();

// AI Provider (for logging)
const AI_PROVIDER = process.env.AI_PROVIDER || 'openai';

// ============================================
// CONFIGURATION
// ============================================

const LOGS_DIR = path.join(__dirname, 'logs');

const MEDIA_SOURCES = {
    vg: {
        rss: 'https://www.vg.no/rss/feed/',
        meninger: 'https://www.vg.no/nyheter/meninger'
    },
    nrk: {
        rss: 'https://www.nrk.no/toppsaker.rss',
        ytring: 'https://www.nrk.no/ytring'
    },
    aftenposten: {
        rss: 'https://www.aftenposten.no/rss',
        meninger: 'https://www.aftenposten.no/meninger'
    },
    dagbladet: {
        meninger: 'https://www.dagbladet.no/meninger'
    },
    klassekampen: {
        meninger: 'https://klassekampen.no/meninger/kommentar'
    },
    nettavisen: {
        meninger: 'https://www.nettavisen.no/meninger/'
    }
};

const DEBATE_KEYWORDS = [
    'debatt', 'kronikk', 'meninger', 'kommentar', 'ytring',
    'leserbrev', 'leserinnlegg', 'si din mening', 'min mening',
    'debattinnlegg', 'synspunkt', 'innlegg', 'analyser'
];

// Seksjoner som skal ekskluderes fra scraping (ikke debatt-innhold)
const EXCLUDED_SECTIONS = [
    '/urix/',           // NRK internasjonal nyheter
    '/sport/',          // Sport
    '/nyheter/',        // Generelle nyheter
    '/kultur/',         // Kulturstoff som ikke er debatt
    '/underholdning/',  // Underholdning
    '/livsstil/',       // Livsstil
    '/mat/',            // Mat og drikke
    '/reise/',          // Reise
    '/okonomi/',        // Økonominyheter (ikke debatt)
    '/teknologi/',      // Teknologi-nyheter
    '/vitenskap/'       // Vitenskapsnyheter
];

// ============================================
// UTILITY FUNCTIONS
// ============================================

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Funksjon for å sjekke om en artikkel er en debattartikkel
function isDebateArticle(item) {
    const title = (item.title || '').toLowerCase();
    const content = (item.contentSnippet || item.content || item.summary || '').toLowerCase();
    const url = (item.link || item.url || '').toLowerCase();
    const categories = item.categories || [];

    // FØRST: Ekskluder ikke-debatt seksjoner (uansett om de har debatt-nøkkelord)
    if (EXCLUDED_SECTIONS.some(section => url.includes(section))) {
        return false;
    }

    // Sjekk om URL inneholder debatt-relaterte nøkkelord
    const urlHasDebateKeyword = DEBATE_KEYWORDS.some(keyword => url.includes(keyword));

    // Sjekk om kategorier inneholder debatt-relaterte ord
    const categoryHasDebateKeyword = categories.some(cat => {
        const catStr = typeof cat === 'string' ? cat : (cat._ || cat.name || String(cat));
        return DEBATE_KEYWORDS.some(keyword => catStr.toLowerCase().includes(keyword));
    });

    // Sjekk om tittel eller innhold inneholder debatt-nøkkelord
    const contentHasDebateKeyword = DEBATE_KEYWORDS.some(keyword =>
        title.includes(keyword) || content.includes(keyword)
    );

    return urlHasDebateKeyword || categoryHasDebateKeyword || contentHasDebateKeyword;
}

function log(message, level = 'info') {
    const timestamp = new Date().toISOString();
    const prefix = {
        info: '✅',
        error: '❌',
        warn: '⚠️',
        progress: '🔄'
    }[level] || 'ℹ️';

    console.log(`${prefix} [${timestamp}] ${message}`);
}

async function ensureLogsDir() {
    try {
        await fs.mkdir(LOGS_DIR, { recursive: true });
    } catch (error) {
        // Directory exists, ignore
    }
}

async function writeLog(content) {
    await ensureLogsDir();
    const date = new Date().toISOString().split('T')[0];
    const logFile = path.join(LOGS_DIR, `pipeline-${date}.log`);
    const timestamp = new Date().toISOString();
    await fs.appendFile(logFile, `[${timestamp}] ${content}\n`);
}

// ============================================
// SCRAPING FUNCTIONS
// ============================================

async function scrapeVGMeninger() {
    try {
        log('Henter fra VG Meninger...', 'progress');
        const response = await fetch(MEDIA_SOURCES.vg.meninger);
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        $('article').each((i, elem) => {
            if (i >= 10) return false;

            const $article = $(elem);
            const $link = $article.find('a[href*="/i/"]').first();
            const title = $link.find('h2, h3, .article-title').text().trim() || $link.attr('aria-label') || '';
            const url = $link.attr('href');

            // Prøv å finne ingress/standfirst
            const excerpt = $article.find('.standfirst, .teaser-intro, .article-intro, p').first().text().trim();

            if (title && url) {
                const fullUrl = url.startsWith('http') ? url : `https://www.vg.no${url}`;
                articles.push({
                    id: uuidv4(),
                    title: title,
                    url: fullUrl,
                    source: 'VG',
                    author: 'VG Meninger',
                    published_at: new Date().toISOString(),
                    summary: excerpt.substring(0, 200) || title.substring(0, 200),
                    fetched_at: new Date().toISOString(),
                    in_debate: null
                });
            }
        });

        log(`VG: ${articles.length} artikler hentet`, 'info');
        return articles;
    } catch (error) {
        log(`VG scraping feilet: ${error.message}`, 'error');
        return [];
    }
}

async function scrapeNRKYtring() {
    try {
        log('Henter fra NRK Ytring...', 'progress');
        const response = await fetch(MEDIA_SOURCES.nrk.ytring);
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        $('article, .article, [class*="article"]').each((i, elem) => {
            if (i >= 10) return false;

            const $article = $(elem);
            const $link = $article.find('a[href*="/ytring/"]').first();
            const title = $link.find('h2, h3, .title').text().trim() || $link.attr('aria-label') || '';
            const url = $link.attr('href');
            const excerpt = $article.find('p, .standfirst').first().text().trim();

            if (title && url) {
                const fullUrl = url.startsWith('http') ? url : `https://www.nrk.no${url}`;
                articles.push({
                    id: uuidv4(),
                    title: title,
                    url: fullUrl,
                    source: 'NRK',
                    author: 'NRK Ytring',
                    published_at: new Date().toISOString(),
                    summary: excerpt.substring(0, 200) || title.substring(0, 200),
                    fetched_at: new Date().toISOString(),
                    in_debate: null
                });
            }
        });

        log(`NRK: ${articles.length} artikler hentet`, 'info');
        return articles;
    } catch (error) {
        log(`NRK scraping feilet: ${error.message}`, 'error');
        return [];
    }
}

async function scrapeAftenpostenMeninger() {
    try {
        log('Henter fra Aftenposten Meninger...', 'progress');
        const response = await fetch(MEDIA_SOURCES.aftenposten.meninger);
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        $('article.teaser.opinion').each((i, elem) => {
            if (i >= 10) return false;

            const $article = $(elem);
            const title = $article.attr('data-pulse-teaser-title');
            const url = $article.attr('data-pulse-url');
            const timestamp = $article.attr('data-timestamp');
            const author = $article.find('.author, .byline').text().trim() || 'Aftenposten';
            const excerpt = $article.find('.teaser-intro, .teaser-text').text().trim() || title;

            if (title && url) {
                articles.push({
                    id: uuidv4(),
                    title: title,
                    url: url,
                    source: 'Aftenposten',
                    author: author,
                    published_at: timestamp || new Date().toISOString(),
                    summary: excerpt.substring(0, 200),
                    fetched_at: new Date().toISOString(),
                    in_debate: null
                });
            }
        });

        log(`Aftenposten: ${articles.length} artikler hentet`, 'info');
        return articles;
    } catch (error) {
        log(`Aftenposten scraping feilet: ${error.message}`, 'error');
        return [];
    }
}

async function scrapeKlassekampenMeninger() {
    try {
        log('Henter fra Klassekampen...', 'progress');
        const response = await fetch(MEDIA_SOURCES.klassekampen.meninger);
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        $('a[class*="article-list__item"]').each((i, elem) => {
            if (i >= 10) return false;

            const $article = $(elem);
            const title = $article.find('h3[class*="article-list__title"]').text().trim();
            const author = $article.find('span[class*="article-list__author"]').text().trim();
            const excerpt = $article.find('p[class*="article-list__preamble"]').text().trim();
            const url = $article.attr('href');

            if (title && url) {
                const fullUrl = url.startsWith('http') ? url : `https://klassekampen.no${url}`;
                articles.push({
                    id: uuidv4(),
                    title: title,
                    url: fullUrl,
                    source: 'Klassekampen',
                    author: author || 'Klassekampen',
                    published_at: new Date().toISOString(),
                    summary: excerpt.substring(0, 200) || title.substring(0, 200),
                    fetched_at: new Date().toISOString(),
                    in_debate: null
                });
            }
        });

        log(`Klassekampen: ${articles.length} artikler hentet`, 'info');
        return articles;
    } catch (error) {
        log(`Klassekampen scraping feilet: ${error.message}`, 'error');
        return [];
    }
}

async function scrapeDagbladetMeninger() {
    try {
        log('Henter fra Dagbladet Meninger...', 'progress');
        const response = await fetch(MEDIA_SOURCES.dagbladet.meninger);
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        $('article[data-from="xavier"]').each((i, elem) => {
            if (i >= 10) return false;

            const $article = $(elem);
            const $link = $article.find('a[href*="/meninger/"]').first();
            const url = $link.attr('href');
            const title = $article.find('h2.xavier-headline .title').map((i, el) => $(el).text().trim()).get().join(' ');

            // Prøv å finne ingress/standfirst
            const excerpt = $article.find('.standfirst, .teaser-intro, .article-intro, p').first().text().trim();

            if (title && url) {
                const fullUrl = url.startsWith('http') ? url : `https://www.dagbladet.no${url}`;
                articles.push({
                    id: uuidv4(),
                    title: title,
                    url: fullUrl,
                    source: 'Dagbladet',
                    author: 'Dagbladet Meninger',
                    published_at: new Date().toISOString(),
                    summary: excerpt.substring(0, 200) || title.substring(0, 200),
                    fetched_at: new Date().toISOString(),
                    in_debate: null
                });
            }
        });

        log(`Dagbladet: ${articles.length} artikler hentet`, 'info');
        return articles;
    } catch (error) {
        log(`Dagbladet scraping feilet: ${error.message}`, 'error');
        return [];
    }
}

async function scrapeNettavisenMeninger() {
    try {
        log('Henter fra Nettavisen Meninger...', 'progress');
        const response = await fetch(MEDIA_SOURCES.nettavisen.meninger);
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        $('article, a[href*="/meninger/"]').each((i, elem) => {
            if (i >= 10) return false;

            const $elem = $(elem);
            let $link, title, url, excerpt = '';

            if ($elem.is('article')) {
                $link = $elem.find('a[href*="/meninger/"]').first();
                url = $link.attr('href');
                title = $link.find('h2, h3, .title').text().trim() || $link.text().trim();
                excerpt = $elem.find('.standfirst, .teaser-intro, .article-intro, p').first().text().trim();
            } else {
                url = $elem.attr('href');
                title = $elem.find('h2, h3, .title').text().trim() || $elem.text().trim();
                excerpt = $elem.find('.standfirst, .teaser-intro, .article-intro, p').first().text().trim();
            }

            if (title && url && url.includes('/meninger/')) {
                const fullUrl = url.startsWith('http') ? url : `https://www.nettavisen.no${url}`;
                articles.push({
                    id: uuidv4(),
                    title: title,
                    url: fullUrl,
                    source: 'Nettavisen',
                    author: 'Nettavisen Meninger',
                    published_at: new Date().toISOString(),
                    summary: excerpt.substring(0, 200) || title.substring(0, 200),
                    fetched_at: new Date().toISOString(),
                    in_debate: null
                });
            }
        });

        log(`Nettavisen: ${articles.length} artikler hentet`, 'info');
        return articles;
    } catch (error) {
        log(`Nettavisen scraping feilet: ${error.message}`, 'error');
        return [];
    }
}

async function fetchFromRSS(sourceKey, sourceName) {
    try {
        log(`Henter fra ${sourceName} RSS...`, 'progress');
        const feedUrl = MEDIA_SOURCES[sourceKey].rss;
        const feed = await parser.parseURL(feedUrl);

        // Filter kun debattartikler (ekskluder nyheter, sport, URIX, etc.)
        const debateItems = feed.items.filter(item => isDebateArticle(item));

        log(`   Filtrerte ${feed.items.length} artikler → ${debateItems.length} debattartikler`, 'info');

        const articles = debateItems
            .slice(0, 10)
            .map(item => ({
                id: uuidv4(),
                title: item.title || 'Uten tittel',
                url: item.link || '#',
                source: sourceName,
                author: item.creator || item['dc:creator'] || 'Ukjent',
                published_at: item.pubDate || item.isoDate || new Date().toISOString(),
                summary: (item.contentSnippet || item.content || '').substring(0, 200),
                fetched_at: new Date().toISOString(),
                in_debate: null
            }));

        log(`${sourceName} RSS: ${articles.length} debattartikler hentet`, 'info');
        return articles;
    } catch (error) {
        log(`${sourceName} RSS feilet: ${error.message}`, 'error');
        return [];
    }
}

// ============================================
// DATABASE INITIALIZATION
// ============================================

let dbInitialized = false;

async function ensureDatabase() {
    if (!dbInitialized) {
        await db.initializeDatabase();
        dbInitialized = true;
    }
}

// ============================================
// MAIN PIPELINE
// ============================================

async function runPipeline() {
    const startTime = Date.now();

    log('═══════════════════════════════════════', 'info');
    log('  heleDEBATTEN - PIPELINE START', 'info');
    log('═══════════════════════════════════════', 'info');

    await writeLog('Pipeline started');

    // Initialize database
    await ensureDatabase();

    // Initialize statistics
    const stats = {
        articlesScraped: 0,
        articlesNew: 0,
        articlesDuplicate: 0,
        articlesErrors: 0,
        debatesCreated: 0,
        debatesUpdated: 0,
        lowConfidenceMatches: 0,
        pendingDebates: 0,
        durationSeconds: 0,
        status: 'completed'
    };

    // STEP 1: Fetch articles from all sources
    log('\n📥 STEG 1: Henter artikler fra alle kilder...', 'info');

    const allNewArticles = [];

    // VG scraping
    const vgArticles = await scrapeVGMeninger();
    allNewArticles.push(...vgArticles);
    await sleep(3000);

    // NRK scraping
    const nrkArticles = await scrapeNRKYtring();
    allNewArticles.push(...nrkArticles);
    await sleep(3000);

    // NRK RSS
    const nrkRssArticles = await fetchFromRSS('nrk', 'NRK');
    allNewArticles.push(...nrkRssArticles);
    await sleep(3000);

    // Aftenposten scraping
    const apArticles = await scrapeAftenpostenMeninger();
    allNewArticles.push(...apArticles);
    await sleep(3000);

    // Klassekampen scraping
    const kkArticles = await scrapeKlassekampenMeninger();
    allNewArticles.push(...kkArticles);
    await sleep(3000);

    // Dagbladet scraping
    const dbArticles = await scrapeDagbladetMeninger();
    allNewArticles.push(...dbArticles);
    await sleep(3000);

    // Nettavisen scraping
    const naArticles = await scrapeNettavisenMeninger();
    allNewArticles.push(...naArticles);

    stats.articlesScraped = allNewArticles.length;
    log(`\n📊 Totalt ${allNewArticles.length} artikler hentet`, 'info');
    await writeLog(`Fetched ${allNewArticles.length} articles from all sources`);

    // STEP 2: Save to database (automatic deduplication)
    log('\n💾 STEG 2: Lagrer artikler i database...', 'info');

    let newCount = 0;
    let duplicateCount = 0;
    let errorCount = 0;

    for (const article of allNewArticles) {
        try {
            const result = await db.insertArticle(article);
            if (result.success) {
                newCount++;
            } else if (result.duplicate) {
                duplicateCount++;
            }
        } catch (error) {
            errorCount++;
            log(`   ⚠️  Feil ved lagring av artikkel: ${error.message}`, 'warn');
        }
    }

    stats.articlesNew = newCount;
    stats.articlesDuplicate = duplicateCount;
    stats.articlesErrors = errorCount;

    log(`🔍 Filtrerte bort ${duplicateCount} duplikater`, 'info');
    log(`✨ ${newCount} nye unike artikler lagret`, 'info');
    if (errorCount > 0) {
        log(`⚠️  ${errorCount} feil ved lagring`, 'warn');
    }

    await writeLog(`Saved ${newCount} new articles, ${duplicateCount} duplicates, ${errorCount} errors`);

    // STEP 3: Run AI clustering
    const providerName = AI_PROVIDER === 'openai' ? 'GPT-4' : 'Claude';
    log(`\n🤖 STEG 3: Kjører AI-analyse (${providerName})...`, 'info');

    try {
        // Get articles from last 14 days from database
        const recentArticles = await db.getArticlesInTimeWindow(14);

        log(`   📅 Analyserer ${recentArticles.length} artikler fra siste 14 dager`, 'info');

        const clusteringResult = await clusterArticles(recentArticles);

        stats.debatesCreated = clusteringResult.newDebates || 0;
        stats.debatesUpdated = clusteringResult.updatedDebates || 0;
        stats.lowConfidenceMatches = clusteringResult.lowConfidenceMatches || 0;
        stats.pendingDebates = clusteringResult.pendingDebates || 0;

        log(`✅ ${providerName} fant ${stats.debatesCreated} nye debatter`, 'info');
        log(`📝 ${stats.debatesUpdated} debatter oppdatert`, 'info');
        if (stats.lowConfidenceMatches > 0) {
            log(`⚠️  ${stats.lowConfidenceMatches} lav-konfidensmatches venter på godkjenning`, 'warn');
        }

        await writeLog(`${providerName}: ${stats.debatesCreated} new debates, ${stats.debatesUpdated} updated, ${stats.lowConfidenceMatches} low confidence`);

    } catch (error) {
        log(`AI clustering feilet: ${error.message}`, 'error');
        await writeLog(`ERROR: AI clustering failed - ${error.message}`);
        stats.status = 'partial';
        stats.articlesErrors++;
    }

    // Calculate duration and save pipeline run
    stats.durationSeconds = Math.floor((Date.now() - startTime) / 1000);

    try {
        await db.savePipelineRun(stats);
    } catch (error) {
        log(`⚠️  Kunne ikke lagre pipeline-statistikk: ${error.message}`, 'warn');
    }

    // Summary
    const duration = stats.durationSeconds;

    const finalProviderName = AI_PROVIDER === 'openai' ? 'GPT-4' : 'Claude';

    log('\n═══════════════════════════════════════', 'info');
    log('  PIPELINE FULLFØRT', 'info');
    log('═══════════════════════════════════════', 'info');
    log(`✅ Hentet ${stats.articlesScraped} artikler`, 'info');
    log(`💾 Lagret ${stats.articlesNew} nye artikler`, 'info');
    log(`🔍 ${finalProviderName} fant ${stats.debatesCreated} nye debatter`, 'info');
    log(`📝 ${stats.debatesUpdated} debatter oppdatert`, 'info');
    log(`⏰ Ferdig på ${duration} sekunder`, 'info');
    log('═══════════════════════════════════════\n', 'info');

    await writeLog(`Pipeline completed in ${duration}s`);

    return {
        newArticles: stats.articlesNew,
        totalArticles: stats.articlesScraped,
        newDebates: stats.debatesCreated,
        updatedDebates: stats.debatesUpdated,
        duration: duration,
        status: stats.status
    };
}

// ============================================
// EXECUTION
// ============================================

if (require.main === module) {
    runPipeline()
        .then(result => {
            if (result.error) {
                process.exit(1);
            }
            process.exit(0);
        })
        .catch(error => {
            log(`Fatal error: ${error.message}`, 'error');
            writeLog(`FATAL ERROR: ${error.message}`);
            process.exit(1);
        });
}

module.exports = { runPipeline };
