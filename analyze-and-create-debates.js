/**
 * Analyser debattartikler og opprett debatter automatisk
 * Kjør med: node analyze-and-create-debates.js
 */

const fetch = require('node-fetch');

// Norske stoppord + meta-ord som ikke er debatt-emner
const STOP_WORDS = new Set([
    // Vanlige stoppord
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
    // Meta-ord om debatt og media
    'debatt', 'debattinnlegg', 'kronikk', 'kommentar', 'meninger',
    'ytring', 'leserbrev', 'leserinnlegg', 'innlegg', 'artikkel',
    // Aviser/kilder
    'klassekampen', 'aftenposten', 'dagbladet', 'nrk', 'vg'
]);

async function fetchAllArticles() {
    console.log('🔍 Henter alle debattartikler...\n');

    try {
        const response = await fetch('http://localhost:3000/api/admin/articles');
        const data = await response.json();

        if (data.success) {
            console.log(`✅ Hentet ${data.articles.length} artikler\n`);
            return data.articles;
        } else {
            throw new Error(data.error || 'Kunne ikke hente artikler');
        }
    } catch (error) {
        console.error('❌ Feil ved henting av artikler:', error.message);
        return [];
    }
}

function extractKeywords(text) {
    // Ekstraher ord og 2-3 ords fraser
    const words = text
        .toLowerCase()
        .replace(/[^\wæøå\s-]/g, ' ')
        .split(/\s+/)
        .filter(word => word.length > 3 && !STOP_WORDS.has(word));

    return words;
}

function findDebateTopics(articles) {
    console.log('📊 Analyserer artikler for å finne debatt-emner...\n');

    // Tell ord og fraser fra titler
    const wordFreq = {};
    const phraseFreq = {};
    const articlesByKeyword = {};

    articles.forEach(article => {
        const titleWords = extractKeywords(article.title);
        const excerptWords = extractKeywords(article.excerpt || '');

        // Tell enkeltord (med høyere vekt fra tittel)
        titleWords.forEach(word => {
            wordFreq[word] = (wordFreq[word] || 0) + 3; // Tittel vektes høyere

            if (!articlesByKeyword[word]) {
                articlesByKeyword[word] = [];
            }
            if (!articlesByKeyword[word].find(a => a.id === article.id)) {
                articlesByKeyword[word].push(article);
            }
        });

        excerptWords.forEach(word => {
            wordFreq[word] = (wordFreq[word] || 0) + 1;

            if (!articlesByKeyword[word]) {
                articlesByKeyword[word] = [];
            }
            if (!articlesByKeyword[word].find(a => a.id === article.id)) {
                articlesByKeyword[word].push(article);
            }
        });

        // Tell 2-ords fraser fra tittel
        for (let i = 0; i < titleWords.length - 1; i++) {
            const phrase = `${titleWords[i]} ${titleWords[i + 1]}`;
            phraseFreq[phrase] = (phraseFreq[phrase] || 0) + 2;

            if (!articlesByKeyword[phrase]) {
                articlesByKeyword[phrase] = [];
            }
            if (!articlesByKeyword[phrase].find(a => a.id === article.id)) {
                articlesByKeyword[phrase].push(article);
            }
        }

        // Tell 3-ords fraser fra tittel (kun hvis veldig relevante)
        for (let i = 0; i < titleWords.length - 2; i++) {
            const phrase = `${titleWords[i]} ${titleWords[i + 1]} ${titleWords[i + 2]}`;
            phraseFreq[phrase] = (phraseFreq[phrase] || 0) + 3;

            if (!articlesByKeyword[phrase]) {
                articlesByKeyword[phrase] = [];
            }
            if (!articlesByKeyword[phrase].find(a => a.id === article.id)) {
                articlesByKeyword[phrase].push(article);
            }
        }
    });

    // Finn emner med 3+ artikler
    const potentialDebates = [];

    // Sjekk både ord og fraser
    const allKeywords = { ...wordFreq, ...phraseFreq };

    for (const [keyword, freq] of Object.entries(allKeywords)) {
        const relatedArticles = articlesByKeyword[keyword] || [];

        // Krev minst 3 artikler for enkeltord, men 2 for fraser (mer spesifikke)
        const minArticles = keyword.includes(' ') ? 2 : 3;

        if (relatedArticles.length >= minArticles) {
            potentialDebates.push({
                keyword,
                frequency: freq,
                articleCount: relatedArticles.length,
                articles: relatedArticles,
                isPhrase: keyword.includes(' ')
            });
        }
    }

    // Sorter etter antall artikler, deretter frekvens
    potentialDebates.sort((a, b) => {
        if (b.articleCount !== a.articleCount) {
            return b.articleCount - a.articleCount;
        }
        return b.frequency - a.frequency;
    });

    return potentialDebates;
}

function generateDebateMetadata(topic) {
    const keyword = topic.keyword;
    const isPhrase = topic.isPhrase;

    // Generer tittel (Kapitalisér første bokstav)
    let title = keyword.split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');

    // Lag beskrivelse
    const description = `Debatten om ${keyword}`;

    // Lag sammendrag basert på artikler
    const sources = [...new Set(topic.articles.map(a => a.source))].join(', ');
    const summary = `${topic.articleCount} artikler fra ${sources} diskuterer ${keyword}.`;

    // Generer relaterte nøkkelord fra artikkel-titler
    const allWords = new Set();
    topic.articles.forEach(article => {
        const words = extractKeywords(article.title);
        words.forEach(w => allWords.add(w));
    });

    // Ta de mest relevante ordene
    const keywords = Array.from(allWords)
        .filter(w => w.length > 3)
        .slice(0, 15);

    // Legg til hovedemnet først
    if (isPhrase) {
        keyword.split(' ').forEach(w => {
            if (!keywords.includes(w)) {
                keywords.unshift(w);
            }
        });
    } else {
        if (!keywords.includes(keyword)) {
            keywords.unshift(keyword);
        }
    }

    return {
        title,
        description,
        summary,
        keywords: keywords.slice(0, 10), // Max 10 nøkkelord
        tags: []
    };
}

async function createDebate(debateData) {
    try {
        const response = await fetch('http://localhost:3000/api/admin/debates', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(debateData)
        });

        const data = await response.json();
        return data;
    } catch (error) {
        console.error('Feil ved opprettelse av debatt:', error.message);
        return { success: false, error: error.message };
    }
}

async function main() {
    console.log('═══════════════════════════════════════');
    console.log('  🤖 AUTOMATISK DEBATT-ANALYSE');
    console.log('═══════════════════════════════════════\n');

    // 1. Hent alle artikler
    const articles = await fetchAllArticles();

    if (articles.length === 0) {
        console.log('❌ Ingen artikler funnet. Avbryter.\n');
        return;
    }

    // 2. Analyser og finn potensielle debatter
    const topics = findDebateTopics(articles);

    console.log(`✅ Fant ${topics.length} potensielle debatt-emner med 3+ artikler\n`);

    if (topics.length === 0) {
        console.log('Ingen emner med nok artikler til å opprette debatter.\n');
        return;
    }

    // Vis topp 20 emner
    console.log('📋 TOPP DEBATT-EMNER:\n');
    console.log('Rang | Emne                              | Artikler | Frekvens');
    console.log('-----|-----------------------------------|----------|----------');

    topics.slice(0, 20).forEach((topic, index) => {
        const keyword = topic.keyword.padEnd(33);
        const articles = String(topic.articleCount).padStart(8);
        const freq = String(topic.frequency).padStart(8);
        console.log(`${String(index + 1).padStart(4)} | ${keyword} | ${articles} | ${freq}`);
    });

    console.log('\n');

    // 3. Opprett debatter for topp emner (max 10)
    console.log('🎯 Oppretter debatter for topp-emnene...\n');

    const topicsToCreate = topics.slice(0, 10);
    let successCount = 0;
    let errorCount = 0;

    for (const topic of topicsToCreate) {
        const debateData = generateDebateMetadata(topic);

        console.log(`📝 Oppretter: "${debateData.title}" (${topic.articleCount} artikler)`);

        const result = await createDebate(debateData);

        if (result.success) {
            console.log(`   ✅ ID: ${result.debateId}`);
            successCount++;
        } else {
            console.log(`   ❌ Feil: ${result.error}`);
            errorCount++;
        }

        // Liten pause mellom forespørsler
        await new Promise(resolve => setTimeout(resolve, 100));
    }

    console.log('\n═══════════════════════════════════════');
    console.log(`✅ ${successCount} debatter opprettet`);
    console.log(`❌ ${errorCount} feilet`);
    console.log('═══════════════════════════════════════\n');

    console.log('🎉 Ferdig! Åpne admin-panelet for å se debattene.\n');
}

// Kjør analysen
main().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
