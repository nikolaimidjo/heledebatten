/**
 * Intelligent debate detection using temporal clustering and semantic similarity
 * Understands debates as: trigger article → response articles
 */

const fs = require('fs').promises;

// Norwegian stop words
const STOP_WORDS = new Set([
    'og', 'i', 'på', 'er', 'det', 'en', 'til', 'av', 'for', 'med',
    'har', 'om', 'som', 'fra', 'de', 'ikke', 'den', 'seg', 'kan',
    'skal', 'men', 'å', 'vi', 'han', 'hun', 'var', 'ett', 'der',
    'være', 'bli', 'blir', 'ble', 'eller', 'når', 'også', 'alle',
    'vil', 'måtte', 'få', 'mer', 'nå', 'her', 'disse', 'dette',
    'hva', 'hvem', 'hvor', 'hvorfor', 'sin', 'sitt', 'sine',
    'meg', 'deg', 'oss', 'dem', 'deres', 'min', 'mitt', 'mine',
    'din', 'ditt', 'dine', 'vår', 'vårt', 'våre', 'etter', 'bare',
    'godt', 'nye', 'stor', 'store', 'største', 'første', 'andre', 'må', 'ha',
    'hadde', 'kunne', 'ville', 'skulle', 'burde', 'måtte', 'dette',
    'denne', 'disse', 'inn', 'ut', 'opp', 'ned', 'over',
    'under', 'ved', 'uten', 'før', 'etter', 'mens', 'siden',
    'så', 'da', 'hvis', 'enn', 'noe', 'noen', 'hvert', 'hver',
    'alt', 'altså', 'altid', 'aldri', 'samme', 'selv',
    'både', 'enten', 'verken', 'gjør', 'gjøre', 'gjort', 'sier',
    'sagt', 'bedre', 'verre', 'flere', 'mange', 'mener', 'tenker',
    'debatt', 'debattinnlegg', 'kronikk', 'kommentar', 'meninger',
    'ytring', 'leserbrev', 'leserinnlegg', 'innlegg', 'artikkel'
]);

// Extract keywords from text
function extractKeywords(text) {
    return text
        .toLowerCase()
        .replace(/[^\wæøå\s-]/g, ' ')
        .split(/\s+/)
        .filter(word => word.length > 3 && !STOP_WORDS.has(word));
}

// Calculate similarity between two articles based on shared keywords
function calculateSimilarity(article1, article2) {
    const keywords1 = new Set(extractKeywords(`${article1.title} ${article1.excerpt}`));
    const keywords2 = new Set(extractKeywords(`${article2.title} ${article2.excerpt}`));

    const intersection = new Set([...keywords1].filter(x => keywords2.has(x)));
    const union = new Set([...keywords1, ...keywords2]);

    if (union.size === 0) return 0;

    // Jaccard similarity
    return intersection.size / union.size;
}

// Calculate days between two dates
function daysBetween(date1, date2) {
    const d1 = new Date(date1);
    const d2 = new Date(date2);
    const diffMs = Math.abs(d2 - d1);
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

// Group articles by time windows (7-day windows)
function groupByTimeWindow(articles, windowDays = 14) {
    // Sort articles by date
    const sorted = [...articles].sort((a, b) => new Date(a.date) - new Date(b.date));

    const windows = [];
    let currentWindow = [];
    let windowStart = null;

    for (const article of sorted) {
        const articleDate = new Date(article.date);

        if (!windowStart) {
            windowStart = articleDate;
            currentWindow = [article];
        } else {
            const daysSinceStart = daysBetween(windowStart, articleDate);

            if (daysSinceStart <= windowDays) {
                currentWindow.push(article);
            } else {
                if (currentWindow.length > 0) {
                    windows.push({
                        start: windowStart,
                        articles: currentWindow
                    });
                }
                windowStart = articleDate;
                currentWindow = [article];
            }
        }
    }

    if (currentWindow.length > 0) {
        windows.push({
            start: windowStart,
            articles: currentWindow
        });
    }

    return windows;
}

// Find clusters of similar articles within a time window
function findClusters(articles, minSimilarity = 0.08, minArticles = 3) {
    const clusters = [];
    const used = new Set();

    for (let i = 0; i < articles.length; i++) {
        if (used.has(i)) continue;

        const cluster = [articles[i]];
        const clusterIndices = new Set([i]);

        // Find similar articles
        for (let j = i + 1; j < articles.length; j++) {
            if (used.has(j)) continue;

            const similarity = calculateSimilarity(articles[i], articles[j]);

            if (similarity >= minSimilarity) {
                cluster.push(articles[j]);
                clusterIndices.add(j);
            }
        }

        // If cluster has enough articles, save it
        if (cluster.length >= minArticles) {
            clusterIndices.forEach(idx => used.add(idx));
            clusters.push(cluster);
        }
    }

    return clusters;
}

// Generate debate metadata from cluster
function generateDebateMetadata(cluster) {
    // Extract all keywords from cluster
    const allKeywords = {};

    cluster.forEach(article => {
        const keywords = extractKeywords(`${article.title} ${article.excerpt}`);
        keywords.forEach(kw => {
            allKeywords[kw] = (allKeywords[kw] || 0) + 1;
        });
    });

    // Sort by frequency
    const sortedKeywords = Object.entries(allKeywords)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 15)
        .map(([kw]) => kw);

    // Generate title from top keywords (2-3 words)
    const titleWords = sortedKeywords.slice(0, 3);
    const title = titleWords
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' og ');

    // Find trigger article (earliest in cluster)
    const triggerArticle = cluster.reduce((earliest, article) =>
        new Date(article.date) < new Date(earliest.date) ? article : earliest
    );

    // Generate description
    const sources = [...new Set(cluster.map(a => a.source))];
    const description = `Debatten startet med \"${triggerArticle.title}\" og har ${cluster.length} innlegg fra ${sources.join(', ')}.`;

    // Generate summary
    const summary = `${cluster.length} artikler diskuterer ${titleWords.join(', ')}`;

    return {
        title,
        description,
        summary,
        keywords: sortedKeywords.slice(0, 10),
        tags: [],
        triggerArticle: {
            title: triggerArticle.title,
            url: triggerArticle.url,
            date: triggerArticle.date
        },
        articles: cluster.map(a => ({
            title: a.title,
            url: a.url,
            source: a.source,
            date: a.date
        })),
        stats: {
            articleCount: cluster.length,
            sources: sources,
            firstArticle: new Date(triggerArticle.date).toISOString(),
            lastArticle: new Date(cluster[cluster.length - 1].date).toISOString()
        }
    };
}

// Main debate detection function
async function detectDebates(inputFile = './scraped-archives.json', outputFile = './detected-debates.json') {
    console.log('═══════════════════════════════════════');
    console.log('  🔍 INTELLIGENT DEBATE DETECTOR');
    console.log('  (Temporal clustering + semantic similarity)');
    console.log('═══════════════════════════════════════\n');

    // Load articles
    const raw = await fs.readFile(inputFile, 'utf-8');
    const data = JSON.parse(raw);

    console.log(`Loaded ${data.articles.length} articles\n`);

    // Group by time windows
    console.log('📅 Grouping articles by time windows (14 days)...\n');
    const timeWindows = groupByTimeWindow(data.articles, 14);

    console.log(`Found ${timeWindows.length} time windows:\n`);
    timeWindows.slice(0, 5).forEach((window, i) => {
        const start = window.start.toISOString().split('T')[0];
        console.log(`  Window ${i + 1}: ${start} (${window.articles.length} articles)`);
    });
    console.log('');

    // Find clusters within each time window
    console.log('🔗 Finding debate clusters...\n');

    const allDebates = [];

    for (const window of timeWindows) {
        const clusters = findClusters(window.articles, 0.15, 3);

        if (clusters.length > 0) {
            console.log(`  Window ${window.start.toISOString().split('T')[0]}: ${clusters.length} debate(s)`);

            clusters.forEach(cluster => {
                const debate = generateDebateMetadata(cluster);
                allDebates.push(debate);
            });
        }
    }

    console.log(`\n✅ Found ${allDebates.length} debates total\n`);

    // Show top debates
    console.log('📋 TOP DEBATES:\n');
    console.log('Rank | Title                                  | Articles | Date Range');
    console.log('-----|----------------------------------------|----------|------------------');

    allDebates
        .sort((a, b) => b.articles.length - a.articles.length)
        .slice(0, 15)
        .forEach((debate, i) => {
            const title = debate.title.substring(0, 38).padEnd(38);
            const count = String(debate.articles.length).padStart(8);
            const start = new Date(debate.stats.firstArticle).toISOString().split('T')[0];
            const end = new Date(debate.stats.lastArticle).toISOString().split('T')[0];
            const dateRange = start === end ? start : `${start} → ${end}`;

            console.log(`${String(i + 1).padStart(4)} | ${title} | ${count} | ${dateRange}`);
        });

    console.log('\n');

    // Save results
    const output = {
        detectedAt: new Date().toISOString(),
        totalDebates: allDebates.length,
        debates: allDebates
    };

    await fs.writeFile(outputFile, JSON.stringify(output, null, 2));

    console.log(`💾 Saved to ${outputFile}\n`);

    // Show sample debate details
    if (allDebates.length > 0) {
        console.log('📰 SAMPLE DEBATE DETAILS:\n');
        const sample = allDebates[0];
        console.log(`Tittel: ${sample.title}`);
        console.log(`Beskrivelse: ${sample.description}`);
        console.log(`Trigger: ${sample.triggerArticle.title}`);
        console.log(`Artikler i debatten:`);
        sample.articles.slice(0, 5).forEach(a => {
            console.log(`  - ${a.title} (${a.source})`);
        });
        console.log('');
    }

    return allDebates;
}

// Run if called directly
if (require.main === module) {
    detectDebates()
        .then(() => {
            console.log('🎉 Done!\n');
            process.exit(0);
        })
        .catch(err => {
            console.error('Fatal error:', err);
            process.exit(1);
        });
}

module.exports = { detectDebates, calculateSimilarity, extractKeywords };
