const express = require('express');
const cors = require('cors');
const Parser = require('rss-parser');
const parser = new Parser();
const cheerio = require('cheerio');
const fetch = require('node-fetch');
const fs = require('fs').promises;
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

// Database-fil for kuraterte artikler (legacy - keeping for now)
const CURATED_DB_FILE = path.join(__dirname, 'curated-articles.json');
const DEBATES_DB_FILE = path.join(__dirname, 'debates.json');

// Tillat CORS så frontend kan snakke med backend
app.use(cors());
app.use(express.json());

// Serve statiske filer (HTML, CSS, JS)
app.use(express.static(__dirname));

// URLer for norske medier - både RSS og meningssider for scraping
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
        rss: 'https://www.dagbladet.no/rss',
        meninger: 'https://www.dagbladet.no/meninger'
    },
    klassekampen: {
        meninger: 'https://klassekampen.no/meninger/kommentar'
    }
};

// Nøkkelord som indikerer at en artikkel er en debattartikkel
const DEBATE_KEYWORDS = [
    'debatt', 'kronikk', 'meninger', 'kommentar', 'ytring',
    'leserbrev', 'leserinnlegg', 'si din mening', 'min mening',
    'debattinnlegg', 'synspunkt', 'innlegg', 'analyser'
];

// Temaer/debatter med nøkkelord for å kategorisere artikler
// Forbedret versjon med synonymer, fraser og vekting
const DEBATE_THEMES = {
    statsbudsjett: {
        keywords: [
            'statsbudsjett', 'budsjett', 'skatt', 'skatteøkning', 'skattelette',
            'offentlige utgifter', 'finanspolitikk', 'stoltenberg', 'økonomi',
            'inntektsskatt', 'formuesskatt', 'bomring', 'avgift', 'toll',
            'statskassen', 'nasjonalbudsjett', 'revidert nasjonalbudsjett'
        ],
        phrases: [
            'statsbudsjett', 'offentlige utgifter', 'skatte og avgift',
            'budsjettkutt', 'budsjettforslag', 'finanspolitikk'
        ],
        title: 'Statsbudsjettet 2026',
        description: 'Diskusjonen rundt regjeringens budsjettforslag',
        weight: { title: 3, excerpt: 2, content: 1 }
    },
    klima: {
        keywords: [
            'klima', 'klimaendring', 'klimakrise', 'klimamål', 'klimaavtale',
            'miljø', 'miljøvern', 'miljøpolitikk', 'utslipp', 'co2', 'karbon',
            'forurensing', 'forurens', 'grønn', 'bærekraft', 'bærekraftig',
            'global oppvarming', 'fossil', 'fornybar', 'vindkraft', 'solenergi',
            'paris-avtalen', 'parisavtalen', 'null utslipp', 'klimagass'
        ],
        phrases: [
            'global oppvarming', 'grønne skiftet', 'grønt skifte',
            'klima og miljø', 'null utslipp', 'paris-avtalen',
            'klimaendringer', 'klimakrise', 'fornybar energi'
        ],
        excludeKeywords: ['arbeidsmiljø', 'studiemiljø', 'oppvekstmiljø'],
        title: 'Klimapolitikk',
        description: 'Debatten om Norges klimatiltak og miljøpolitikk',
        weight: { title: 3, excerpt: 2, content: 1 }
    },
    generasjonZ: {
        keywords: [
            'generasjon z', 'gen z', 'ungdom', 'unge', 'ungdommer', 'tenåring',
            'sosiale medier', 'tiktok', 'instagram', 'snapchat', 'skjerm',
            'skjermtid', 'mobilbruk', 'digital', 'nettmobbing', 'psykisk helse unge'
        ],
        phrases: [
            'generasjon z', 'gen z', 'sosiale medier', 'psykisk helse',
            'skjermtid', 'digital oppvekst'
        ],
        title: 'Generasjon Z og samfunnet',
        description: 'Diskusjonen om den nye generasjonen og samfunnsendring',
        weight: { title: 3, excerpt: 2, content: 1 }
    },
    narkotika: {
        keywords: [
            'narkotika', 'narkotikapolitikk', 'rus', 'ruspolitikk', 'rusmiddel',
            'avkriminalisering', 'cannabis', 'hasj', 'marihuana', 'kokain',
            'heroin', 'amfetamin', 'dopning', 'rusavhengig', 'rusbehandling',
            'sprøyteromsordning', 'sprøyterom'
        ],
        phrases: [
            'narkotikapolitikk', 'avkriminalisering', 'rusreform',
            'sprøyterom', 'rusbehandling'
        ],
        title: 'Narkotikapolitikk',
        description: 'Debatten om norsk narkotikapolitikk',
        weight: { title: 3, excerpt: 2, content: 1 }
    },
    helse: {
        keywords: [
            'helse', 'helsevesen', 'helsepolitikk', 'sykehus', 'helseforetak',
            'sykepleier', 'lege', 'fastlege', 'helsetjeneste', 'pasient',
            'behandling', 'akutt', 'ambulanse', 'operasjon', 'medisin',
            'helsekø', 'ventetid', 'psykiatri', 'psykisk helse'
        ],
        phrases: [
            'psykisk helse', 'fastlege', 'helse norge', 'sykehus',
            'helsetjeneste', 'pasientbehandling'
        ],
        title: 'Helsepolitikk',
        description: 'Diskusjonen om norsk helsesektor',
        weight: { title: 3, excerpt: 2, content: 1 }
    },
    arbeidsliv: {
        keywords: [
            'arbeid', 'arbeidsliv', 'arbeidsmarked', 'jobb', 'jobbe',
            'ansatt', 'arbeidsgiver', 'arbeidstaker', 'lønn', 'lønnsforhandling',
            'streik', 'tariff', 'fagforening', 'lo', 'nho', 'permisjon',
            'arbeidstid', 'overtid', 'pensjonsalder', 'pensjon'
        ],
        phrases: [
            'arbeidsliv', 'arbeidsmarked', 'lønnsforhandling',
            'tariffavtale', 'arbeidsforhold'
        ],
        excludeKeywords: ['arbeidsmiljø'], // Dette håndteres i klima
        title: 'Arbeidslivspolitikk',
        description: 'Debatten om norsk arbeidsliv',
        weight: { title: 3, excerpt: 2, content: 1 }
    },
    utdanning: {
        keywords: [
            'skole', 'grunnskole', 'videregående', 'utdanning', 'utdanningspolitikk',
            'student', 'universitet', 'høyskole', 'lærer', 'elev', 'fagskole',
            'studielån', 'karakterpress', 'eksamen', 'sensur', 'fag',
            'læreplan', 'klasserom', 'undervisning', 'skolepolitikk'
        ],
        phrases: [
            'høyere utdanning', 'grunnskole', 'videregående skole',
            'studielån', 'kunnskapsskole'
        ],
        title: 'Utdanningspolitikk',
        description: 'Diskusjonen om norsk utdanningssystem',
        weight: { title: 3, excerpt: 2, content: 1 }
    },
    innvandring: {
        keywords: [
            'innvandring', 'innvandringspolitikk', 'asyl', 'asylsøker',
            'flyktning', 'integrer', 'integrering', 'utlending', 'utlendingsdirektoratet',
            'grense', 'grensekontroll', 'statsborgerskap', 'arbeidsinnvandring',
            'familiegjenforening', 'returavtale'
        ],
        phrases: [
            'innvandringspolitikk', 'asylsøker', 'flyktning',
            'integrering', 'arbeidsinnvandring'
        ],
        title: 'Innvandringspolitikk',
        description: 'Debatten om innvandring og integrering',
        weight: { title: 3, excerpt: 2, content: 1 }
    },
    gaza: {
        keywords: [
            'gaza', 'israel', 'palestina', 'palestinsk', 'israelsk',
            'midtøsten', 'hamas', 'vestbredden', 'jerulasem', 'tel aviv',
            'netanyahu', 'okkupert', 'okkupasjon', 'bosetting'
        ],
        phrases: [
            'gaza-stripen', 'israel-palestina', 'midtøsten-konflikt',
            'gaza-krigen'
        ],
        title: 'Gaza-konflikten',
        description: 'Norske stemmer om situasjonen i Gaza',
        weight: { title: 3, excerpt: 2, content: 1 }
    },
    uncategorized: {
        keywords: [],
        phrases: [],
        title: 'Ukategorisert',
        description: 'Artikler som ikke matcher noen eksisterende debatt - kan være nye debatter som bør opprettes',
        weight: { title: 1, excerpt: 1, content: 1 },
        isSpecial: true // Marker som spesiell kategori
    }
};

// Funksjon for å scrape VG meninger
async function scrapeVGMeninger() {
    try {
        const response = await fetch(MEDIA_SOURCES.vg.meninger);
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        // VG bruker <article> tags for artikler
        $('article').each((i, elem) => {
            if (i >= 10) return false; // Hent maks 10 artikler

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
                    date: new Date().toISOString(),
                    excerpt: getFirstSentence('Debattinnlegg fra VG'),
                    url: fullUrl,
                    categories: ['meninger']
                });
            }
        });

        console.log(`VG scraping: Fant ${articles.length} artikler`);
        return articles;
    } catch (error) {
        console.error('Feil ved scraping av VG:', error.message);
        return [];
    }
}

// Funksjon for å scrape Klassekampen meninger
async function scrapeKlassekampenMeninger() {
    try {
        const response = await fetch(MEDIA_SOURCES.klassekampen.meninger);
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        // Klassekampen bruker <a> tags med klassen "Styles_article-list__item__"
        $('a[class*="article-list__item"]').each((i, elem) => {
            if (i >= 10) return false; // Hent maks 10 artikler

            const $article = $(elem);
            const title = $article.find('h3[class*="article-list__title"]').text().trim();
            const author = $article.find('span[class*="article-list__author"]').text().trim();
            const excerpt = $article.find('p[class*="article-list__preamble"]').text().trim();
            const date = $article.find('time[class*="article-list__date"]').text().trim();
            const url = $article.attr('href');

            if (title && url) {
                const fullUrl = url.startsWith('http') ? url : `https://klassekampen.no${url}`;

                // Konverter norsk dato til ISO format (f.eks. "16. okt." til dagens år)
                const currentYear = new Date().getFullYear();
                const dateStr = date.match(/\d+\.\s+\w+/) ? `${date} ${currentYear}` : new Date().toISOString();

                articles.push({
                    id: fullUrl,
                    title: title,
                    source: 'Klassekampen',
                    author: author || 'Klassekampen',
                    date: dateStr,
                    excerpt: getFirstSentence(excerpt || 'Debattinnlegg fra Klassekampen'),
                    url: fullUrl,
                    categories: ['meninger', 'kommentar']
                });
            }
        });

        console.log(`Klassekampen scraping: Fant ${articles.length} artikler`);
        return articles;
    } catch (error) {
        console.error('Feil ved scraping av Klassekampen:', error.message);
        return [];
    }
}

// Funksjon for å scrape Aftenposten meninger
async function scrapeAftenpostenMeninger() {
    try {
        const response = await fetch(MEDIA_SOURCES.aftenposten.meninger);
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        // Aftenposten bruker <article> tags med data-pulse attributter
        $('article.teaser.opinion').each((i, elem) => {
            if (i >= 10) return false; // Hent maks 10 artikler

            const $article = $(elem);
            const title = $article.attr('data-pulse-teaser-title');
            const url = $article.attr('data-pulse-url');
            const timestamp = $article.attr('data-timestamp');

            // Hent forfatter og ingress fra article-innholdet
            const author = $article.find('.author, .byline').text().trim() || 'Aftenposten';
            const excerpt = $article.find('.teaser-intro, .teaser-text').text().trim() || title;

            if (title && url) {
                articles.push({
                    id: url,
                    title: title,
                    source: 'Aftenposten',
                    author: author,
                    date: timestamp || new Date().toISOString(),
                    excerpt: getFirstSentence(excerpt),
                    url: url,
                    categories: ['meninger', 'debatt']
                });
            }
        });

        console.log(`Aftenposten scraping: Fant ${articles.length} artikler`);
        return articles;
    } catch (error) {
        console.error('Feil ved scraping av Aftenposten:', error.message);
        return [];
    }
}

// Funksjon for å scrape NRK Ytring
async function scrapeNRKYtring() {
    try {
        const response = await fetch(MEDIA_SOURCES.nrk.ytring);
        const html = await response.text();
        const $ = cheerio.load(html);
        const articles = [];

        // NRK bruker ulike strukturer, prøv å finne artikler
        $('article, .article, [class*="article"]').each((i, elem) => {
            if (i >= 10) return false; // Hent maks 10 artikler

            const $article = $(elem);
            const $link = $article.find('a[href*="/ytring/"]').first();
            const title = $link.find('h2, h3, .title').text().trim() || $link.attr('aria-label') || '';
            const url = $link.attr('href');
            const excerpt = $article.find('p, .standfirst').first().text().trim();

            if (title && url) {
                const fullUrl = url.startsWith('http') ? url : `https://www.nrk.no${url}`;
                articles.push({
                    id: fullUrl,
                    title: title,
                    source: 'NRK',
                    author: 'NRK Ytring',
                    date: new Date().toISOString(),
                    excerpt: getFirstSentence(excerpt || 'Ytring fra NRK'),
                    url: fullUrl,
                    categories: ['ytring', 'debatt']
                });
            }
        });

        console.log(`NRK scraping: Fant ${articles.length} artikler`);
        return articles;
    } catch (error) {
        console.error('Feil ved scraping av NRK:', error.message);
        return [];
    }
}

// Funksjon for å sjekke om en artikkel er en debattartikkel
function isDebateArticle(item) {
    const title = (item.title || '').toLowerCase();
    const content = (item.contentSnippet || item.content || '').toLowerCase();
    const url = (item.link || '').toLowerCase();
    const categories = item.categories || [];

    // FØRST: Ekskluder ikke-debatt seksjoner (uansett om de har debatt-nøkkelord)
    const excludedSections = [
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

    // Hvis URL inneholder ekskluderte seksjoner, returner false
    if (excludedSections.some(section => url.includes(section))) {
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

// Hjelpefunksjon for å forkorte tekst til første setning
function getFirstSentence(text) {
    if (!text) return 'Ingen sammendrag tilgjengelig';

    // Finn første setning (avsluttes med . ! eller ?)
    const match = text.match(/^[^.!?]*[.!?]/);
    if (match) {
        return match[0].trim();
    }

    // Hvis ingen punktum, ta maks 150 tegn og legg til ...
    if (text.length > 150) {
        return text.substring(0, 150).trim() + '...';
    }

    return text.trim();
}

// Hjelpefunksjon for å normalisere artikler til vårt format
function normalizeArticle(item, source) {
    const excerpt = item.contentSnippet || item.content || 'Ingen sammendrag tilgjengelig';

    return {
        id: item.guid || item.link,
        title: item.title || 'Uten tittel',
        source: source,
        author: item.creator || item['dc:creator'] || 'Ukjent forfatter',
        date: item.pubDate || item.isoDate || new Date().toISOString(),
        excerpt: getFirstSentence(excerpt),
        url: item.link || '#',
        categories: item.categories || []
    };
}

// Hjelpefunksjon for å matche fraser i tekst
function matchPhrases(text, phrases) {
    if (!phrases || phrases.length === 0) return 0;

    const lowerText = text.toLowerCase();
    let matchCount = 0;

    for (const phrase of phrases) {
        if (lowerText.includes(phrase.toLowerCase())) {
            matchCount++;
        }
    }

    return matchCount;
}

// Hjelpefunksjon for å matche nøkkelord i tekst
function matchKeywords(text, keywords) {
    if (!keywords || keywords.length === 0) return 0;

    const lowerText = text.toLowerCase();
    let matchCount = 0;

    for (const keyword of keywords) {
        if (lowerText.includes(keyword.toLowerCase())) {
            matchCount++;
        }
    }

    return matchCount;
}

// Hjelpefunksjon for å sjekke om tekst inneholder ekskluderte ord
function hasExcludedKeywords(text, excludeKeywords) {
    if (!excludeKeywords || excludeKeywords.length === 0) return false;

    const lowerText = text.toLowerCase();

    for (const keyword of excludeKeywords) {
        if (lowerText.includes(keyword.toLowerCase())) {
            return true;
        }
    }

    return false;
}

// Funksjon for å finne hvilket tema en artikkel tilhører
// Forbedret versjon med vektet matching
function categorizeArticle(article) {
    const titleText = (article.title || '').toLowerCase();
    const excerptText = (article.excerpt || '').toLowerCase();

    let bestMatch = null;
    let bestScore = 0;
    const minScore = 2; // Krever minimum 2 poeng for match

    for (const [themeId, theme] of Object.entries(DEBATE_THEMES)) {
        // Sjekk først om artikkelen inneholder ekskluderte ord
        if (theme.excludeKeywords) {
            const titleHasExcluded = hasExcludedKeywords(titleText, theme.excludeKeywords);
            const excerptHasExcluded = hasExcludedKeywords(excerptText, theme.excludeKeywords);

            if (titleHasExcluded || excerptHasExcluded) {
                continue; // Hopp over dette temaet
            }
        }

        // Beregn score for nøkkelord
        const titleKeywordMatches = matchKeywords(titleText, theme.keywords);
        const excerptKeywordMatches = matchKeywords(excerptText, theme.keywords);

        // Beregn score for fraser (gir høyere vekt enn enkeltord)
        const titlePhraseMatches = matchPhrases(titleText, theme.phrases);
        const excerptPhraseMatches = matchPhrases(excerptText, theme.phrases);

        // Hent vekter (bruk default hvis ikke definert)
        const weights = theme.weight || { title: 3, excerpt: 2, content: 1 };

        // Beregn total score
        // Fraser gir dobbel verdi av enkeltord
        const titleScore = (titleKeywordMatches + titlePhraseMatches * 2) * weights.title;
        const excerptScore = (excerptKeywordMatches + excerptPhraseMatches * 2) * weights.excerpt;

        const totalScore = titleScore + excerptScore;

        // Oppdater beste match hvis denne scoren er høyere
        if (totalScore >= minScore && totalScore > bestScore) {
            bestScore = totalScore;
            bestMatch = {
                themeId,
                matchCount: titleKeywordMatches + excerptKeywordMatches + titlePhraseMatches + excerptPhraseMatches,
                score: totalScore,
                titleMatches: titleKeywordMatches + titlePhraseMatches,
                excerptMatches: excerptKeywordMatches + excerptPhraseMatches
            };
        }
    }

    return bestMatch;
}

// Hjelpefunksjon for å laste kuraterte artikler
async function loadCuratedArticles() {
    try {
        const data = await fs.readFile(CURATED_DB_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        // Hvis filen ikke finnes, returner tom database
        return {};
    }
}

// Hjelpefunksjon for å lagre kuraterte artikler
async function saveCuratedArticles(curatedData) {
    try {
        await fs.writeFile(CURATED_DB_FILE, JSON.stringify(curatedData, null, 2), 'utf8');
        return true;
    } catch (error) {
        console.error('Feil ved lagring av kuraterte artikler:', error);
        return false;
    }
}

// Hjelpefunksjon for å laste debatter
async function loadDebates() {
    try {
        const data = await fs.readFile(DEBATES_DB_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        // Hvis filen ikke finnes, returner tom struktur
        return { debates: [] };
    }
}

// Hjelpefunksjon for å lagre debatter
async function saveDebates(debatesData) {
    try {
        await fs.writeFile(DEBATES_DB_FILE, JSON.stringify(debatesData, null, 2), 'utf8');
        return true;
    } catch (error) {
        console.error('Feil ved lagring av debatter:', error);
        return false;
    }
}

// Hjelpefunksjon for å matche artikkel mot debatt (keyword-based)
function matchArticleToDebate(article, debate) {
    const titleText = (article.title || '').toLowerCase();
    const excerptText = (article.excerpt || '').toLowerCase();

    if (!debate.keywords || debate.keywords.length === 0) {
        return { matches: false, score: 0 };
    }

    // Tell hvor mange nøkkelord som matcher
    const titleMatches = debate.keywords.filter(keyword =>
        titleText.includes(keyword.toLowerCase())
    ).length;

    const excerptMatches = debate.keywords.filter(keyword =>
        excerptText.includes(keyword.toLowerCase())
    ).length;

    // Vektet score (tittel viktigere enn excerpt)
    const score = (titleMatches * 3) + (excerptMatches * 2);

    // Krever minst 2 poeng for match
    return {
        matches: score >= 2,
        score: score,
        titleMatches,
        excerptMatches
    };
}

// Hjelpefunksjon for å merge artikler med kuraterte data
async function mergeWithCuratedData(articles) {
    const curated = await loadCuratedArticles();

    return articles.map(article => {
        // Finn foreslått debatt basert på innhold
        const suggestedCategory = categorizeArticle(article);

        return {
            ...article,
            status: curated[article.id]?.status || 'pending',
            debate: curated[article.id]?.debate || null,
            debateId: curated[article.id]?.debateId || null,
            tags: curated[article.id]?.tags || [],
            suggestedDebate: suggestedCategory?.themeId || 'uncategorized',
            matchScore: suggestedCategory?.score || 0,
            matchDetails: suggestedCategory ? {
                titleMatches: suggestedCategory.titleMatches,
                excerptMatches: suggestedCategory.excerptMatches
            } : null,
            curatedAt: curated[article.id]?.curatedAt || null
        };
    });
}

// Funksjon for å finne trending topics fra artikler
function detectTrendingTopics(articles, hoursBack = 48) {
    // Filtrer artikler fra siste X timer
    const cutoffTime = Date.now() - (hoursBack * 60 * 60 * 1000);
    const recentArticles = articles.filter(article => {
        const articleDate = new Date(article.date);
        return articleDate >= cutoffTime;
    });

    if (recentArticles.length === 0) {
        return [];
    }

    // Norske stoppord som skal ignoreres
    const stopWords = new Set([
        'og', 'i', 'på', 'er', 'det', 'en', 'til', 'av', 'for', 'med',
        'har', 'om', 'som', 'fra', 'de', 'ikke', 'den', 'seg', 'kan',
        'skal', 'men', 'å', 'vi', 'han', 'hun', 'var', 'ett', 'der',
        'være', 'bli', 'blir', 'ble', 'eller', 'når', 'også', 'alle',
        'vil', 'måtte', 'få', 'mer', 'nå', 'her', 'få', 'disse', 'disse',
        'dette', 'den', 'det', 'disse', 'hva', 'hvem', 'hvor', 'hvorfor',
        'sin', 'sitt', 'sine', 'meg', 'deg', 'oss', 'dem', 'deres',
        'min', 'mitt', 'mine', 'din', 'ditt', 'dine', 'vår', 'vårt', 'våre',
        'etter', 'bare', 'godt', 'nye', 'stor', 'store', 'første', 'andre',
        'må', 'ha', 'hadde', 'kunne', 'ville', 'skulle', 'burde', 'måtte'
    ]);

    // Tell ordfrekvens fra titler
    const wordFrequency = {};
    const phraseFrequency = {}; // For 2-ords fraser

    recentArticles.forEach(article => {
        const title = article.title.toLowerCase();
        const words = title
            .replace(/[^\wæøå\s]/g, ' ') // Behold norske tegn
            .split(/\s+/)
            .filter(word => word.length > 3 && !stopWords.has(word));

        // Tell enkeltord
        words.forEach(word => {
            wordFrequency[word] = (wordFrequency[word] || 0) + 1;
        });

        // Tell 2-ords fraser
        for (let i = 0; i < words.length - 1; i++) {
            const phrase = `${words[i]} ${words[i + 1]}`;
            phraseFrequency[phrase] = (phraseFrequency[phrase] || 0) + 1;
        }
    });

    // Finn ord som forekommer i minst 3 artikler eller 15% av artiklene
    const minOccurrences = Math.max(3, Math.floor(recentArticles.length * 0.15));

    const trendingWords = Object.entries(wordFrequency)
        .filter(([word, count]) => count >= minOccurrences)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([word, count]) => ({
            word,
            count,
            percentage: Math.round((count / recentArticles.length) * 100)
        }));

    const trendingPhrases = Object.entries(phraseFrequency)
        .filter(([phrase, count]) => count >= Math.max(2, Math.floor(recentArticles.length * 0.1)))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([phrase, count]) => ({
            phrase,
            count,
            percentage: Math.round((count / recentArticles.length) * 100)
        }));

    return {
        words: trendingWords,
        phrases: trendingPhrases,
        totalArticles: recentArticles.length,
        timeframe: `${hoursBack} timer`,
        analyzedAt: new Date().toISOString()
    };
}

// Funksjon for å gruppere artikler i debatter og finne de mest aktuelle
function groupArticlesByDebate(articles) {
    const debates = {};

    // Grupper artikler etter tema
    articles.forEach(article => {
        const category = categorizeArticle(article);
        if (category && category.themeId !== 'uncategorized') {
            if (!debates[category.themeId]) {
                debates[category.themeId] = {
                    id: category.themeId,
                    title: DEBATE_THEMES[category.themeId].title,
                    description: DEBATE_THEMES[category.themeId].description,
                    articles: [],
                    engagement: 0,
                    latestDate: null
                };
            }

            debates[category.themeId].articles.push(article);
            debates[category.themeId].engagement += category.matchCount;

            // Oppdater siste dato
            const articleDate = new Date(article.date);
            if (!debates[category.themeId].latestDate || articleDate > debates[category.themeId].latestDate) {
                debates[category.themeId].latestDate = articleDate;
            }
        }
    });

    // Konverter til array og sorter etter engasjement og aktualitet
    const debateArray = Object.values(debates)
        .map(debate => ({
            ...debate,
            articleCount: debate.articles.length,
            // Kombiner antall artikler og aktualitet for scoring
            score: debate.articles.length * 10 + debate.engagement
        }))
        .sort((a, b) => b.score - a.score);

    return debateArray;
}

// Endpoint for å hente alle artikler
app.get('/api/articles', async (req, res) => {
    try {
        const allArticles = [];

        // Hent fra VG - bruk scraping for å få meningsartikler
        try {
            const vgArticles = await scrapeVGMeninger();
            allArticles.push(...vgArticles);
        } catch (err) {
            console.error('Feil ved henting fra VG:', err.message);
        }

        // Hent fra NRK - både RSS og scraping
        try {
            const nrkFeed = await parser.parseURL(MEDIA_SOURCES.nrk.rss);
            const nrkDebateArticles = nrkFeed.items
                .filter(item => isDebateArticle(item))
                .slice(0, 10)
                .map(item => normalizeArticle(item, 'NRK'));
            allArticles.push(...nrkDebateArticles);
            console.log(`NRK RSS: Fant ${nrkDebateArticles.length} debattartikler av ${nrkFeed.items.length} totalt`);
        } catch (err) {
            console.error('Feil ved henting fra NRK RSS:', err.message);
        }

        // Hent også fra NRK Ytring via scraping
        try {
            const nrkScrapedArticles = await scrapeNRKYtring();
            allArticles.push(...nrkScrapedArticles);
        } catch (err) {
            console.error('Feil ved scraping av NRK:', err.message);
        }

        // Hent fra Aftenposten - både RSS og scraping
        try {
            const apFeed = await parser.parseURL(MEDIA_SOURCES.aftenposten.rss);
            const apDebateArticles = apFeed.items
                .filter(item => isDebateArticle(item))
                .slice(0, 10)
                .map(item => normalizeArticle(item, 'Aftenposten'));
            allArticles.push(...apDebateArticles);
            console.log(`Aftenposten RSS: Fant ${apDebateArticles.length} debattartikler av ${apFeed.items.length} totalt`);
        } catch (err) {
            console.error('Feil ved henting fra Aftenposten RSS:', err.message);
        }

        // Hent også fra Aftenposten Meninger via scraping
        try {
            const apScrapedArticles = await scrapeAftenpostenMeninger();
            allArticles.push(...apScrapedArticles);
        } catch (err) {
            console.error('Feil ved scraping av Aftenposten:', err.message);
        }

        // Hent fra Klassekampen - bruk scraping
        try {
            const kkArticles = await scrapeKlassekampenMeninger();
            allArticles.push(...kkArticles);
        } catch (err) {
            console.error('Feil ved henting fra Klassekampen:', err.message);
        }

        // Dagbladet RSS feed er ikke tilgjengelig for øyeblikket
        // Kommentert ut inntil vi finner riktig URL
        // try {
        //     const dbFeed = await parser.parseURL(RSS_FEEDS.dagbladet.feed);
        //     const dbArticles = dbFeed.items.slice(0, 10).map(item => normalizeArticle(item, 'Dagbladet'));
        //     allArticles.push(...dbArticles);
        // } catch (err) {
        //     console.error('Feil ved henting fra Dagbladet:', err.message);
        // }

        // Sorter etter dato (nyeste først)
        allArticles.sort((a, b) => new Date(b.date) - new Date(a.date));

        res.json({
            success: true,
            count: allArticles.length,
            articles: allArticles
        });

    } catch (error) {
        console.error('Feil ved henting av artikler:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke hente artikler'
        });
    }
});

// Hent artikkel-strøm (alle artikler, uavhengig av debatt)
// VIKTIG: Denne må komme FØR /:source ruten!
app.get('/api/articles/stream', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const offset = parseInt(req.query.offset) || 0;
        const source = req.query.source; // Filtrer etter kilde

        // Build query based on filters
        let query = `
            SELECT
                id,
                fingerprint,
                title,
                url,
                source,
                author,
                excerpt,
                published_at,
                scraped_at,
                status
            FROM articles
            WHERE 1=1
            AND source != 'Klassekampen'
        `;
        const params = [];

        // Filter by source if specified
        if (source) {
            query += ` AND source = ?`;
            params.push(source);
        }

        // Order by published date (newest first)
        query += ` ORDER BY published_at DESC`;

        // Get total count
        let countQuery = `SELECT COUNT(*) as total FROM articles WHERE 1=1 AND source != 'Klassekampen'`;
        if (source) {
            countQuery += ` AND source = ?`;
        }
        const countResult = await db.getOne(countQuery, source ? [source] : []);
        const total = countResult.total;

        // Add pagination
        query += ` LIMIT ? OFFSET ?`;
        params.push(limit, offset);

        // Execute query
        const articles = await db.getAll(query, params);

        // Format articles for response
        const formattedArticles = articles.map(article => ({
            id: article.url,
            title: article.title,
            source: article.source,
            author: article.author,
            date: article.published_at,
            excerpt: article.excerpt || 'Ingen sammendrag tilgjengelig',
            url: article.url,
            status: article.status || 'pending'
        }));

        res.json({
            success: true,
            total,
            limit,
            offset,
            hasMore: (offset + limit) < total,
            articles: formattedArticles
        });

    } catch (error) {
        console.error('Feil ved henting av artikkel-strøm:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke hente artikkel-strøm'
        });
    }
});

// Endpoint for å hente artikler fra en spesifikk kilde
app.get('/api/articles/:source', async (req, res) => {
    const source = req.params.source.toLowerCase();

    try {
        let feedUrl;
        let sourceName;

        switch(source) {
            case 'vg':
                feedUrl = MEDIA_SOURCES.vg.rss;
                sourceName = 'VG';
                break;
            case 'nrk':
                feedUrl = MEDIA_SOURCES.nrk.rss;
                sourceName = 'NRK';
                break;
            case 'aftenposten':
                feedUrl = MEDIA_SOURCES.aftenposten.rss;
                sourceName = 'Aftenposten';
                break;
            case 'dagbladet':
                feedUrl = MEDIA_SOURCES.dagbladet.rss;
                sourceName = 'Dagbladet';
                break;
            default:
                return res.status(404).json({
                    success: false,
                    error: 'Ukjent kilde'
                });
        }

        const feed = await parser.parseURL(feedUrl);
        const articles = feed.items.slice(0, 20).map(item => normalizeArticle(item, sourceName));

        res.json({
            success: true,
            source: sourceName,
            count: articles.length,
            articles: articles
        });

    } catch (error) {
        console.error(`Feil ved henting fra ${source}:`, error);
        res.status(500).json({
            success: false,
            error: `Kunne ikke hente artikler fra ${source}`
        });
    }
});

// Endpoint for å hente topp debatter (for forsiden)
// VIKTIG: Denne må komme FØR /:debateId ruten!
// Viser KUN publiserte debatter i redaktørstyrt rekkefølge
app.get('/api/debates/top', async (req, res) => {
    try {
        // Hent KUN publiserte debatter, sortert etter publish_order
        const debates = await db.getAll(
            `SELECT * FROM debates
             WHERE status = 'active' AND is_published = 1
             ORDER BY publish_order ASC`
        );

        // Berik med artikler
        const debatesWithArticles = await Promise.all(
            debates.map(async (debate) => {
                const articles = await db.getDebateArticles(debate.id);
                return {
                    id: debate.id,
                    // Use published fields if available, otherwise fall back to AI-generated
                    title: debate.published_title || debate.title,
                    description: debate.published_summary || debate.description,
                    imageUrl: debate.image_url,
                    articleCount: debate.article_count,
                    latestDate: debate.last_article_date,
                    articles: articles.map(a => ({
                        title: a.title,
                        source: a.source,
                        author: a.author,
                        url: a.url,
                        published_at: a.published_at
                    }))
                };
            })
        );

        res.json({
            success: true,
            count: debatesWithArticles.length,
            debates: debatesWithArticles
        });

    } catch (error) {
        console.error('Feil ved henting av topp debatter:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke hente topp debatter'
        });
    }
});

// ============================================
// HUMAN FEEDBACK / REVIEW API
// ============================================
// VIKTIG: Denne må komme FØR /:debateId ruten!

// Get debates grouped by human review status (pending/approved/rejected)
app.get('/api/debates/review', async (req, res) => {
    try {
        // Get debates grouped by human_verdict
        // ONLY show debates that NEED review OR have been reviewed
        // Exclude debates that are already published on the front page without review
        const allDebates = await db.getAll(
            `SELECT
                d.*,
                (SELECT COUNT(*) FROM debate_articles WHERE debate_id = d.id) as article_count
            FROM debates d
            WHERE (
                -- Include debates that need review (pending, not published)
                (d.status IN ('active', 'pending') AND d.is_published = 0 AND d.human_verdict IS NULL)
                -- OR include debates that have been reviewed (approved or rejected)
                OR d.human_verdict IS NOT NULL
            )
            ORDER BY d.created_at DESC`
        );

        // Group by human_verdict
        const grouped = {
            pending: [],
            approved: [],
            rejected: []
        };

        // Fetch articles for each debate and categorize
        for (const debate of allDebates) {
            const articles = await db.getDebateArticles(debate.id);

            const debateWithArticles = {
                id: debate.id,
                title: debate.title,
                description: debate.description,
                event_context: debate.event_context,
                event_date: debate.event_date,
                confidence: debate.confidence,
                article_count: debate.article_count,
                created_at: debate.created_at,
                human_verdict: debate.human_verdict,
                rejection_reason: debate.rejection_reason,
                reviewed_at: debate.reviewed_at,
                reviewed_by: debate.reviewed_by,
                articles: articles.map(a => ({
                    id: a.id,
                    title: a.title,
                    source: a.source,
                    author: a.author,
                    url: a.url,
                    published_at: a.published_at,
                    excerpt: a.excerpt
                }))
            };

            // Categorize based on human_verdict
            if (debate.human_verdict === 'approved') {
                grouped.approved.push(debateWithArticles);
            } else if (debate.human_verdict === 'rejected') {
                grouped.rejected.push(debateWithArticles);
            } else {
                // NULL or undefined = pending
                grouped.pending.push(debateWithArticles);
            }
        }

        res.json({
            success: true,
            debates: grouped
        });

    } catch (error) {
        console.error('Error fetching debates for review:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke hente debatter for review'
        });
    }
});

// Approve a debate (human review)
app.post('/api/debates/:debateId/approve', async (req, res) => {
    try {
        const debateId = req.params.debateId;
        const { reviewedBy } = req.body;

        // Check if debate exists
        const debate = await db.getDebateById(debateId);
        if (!debate) {
            return res.status(404).json({
                success: false,
                error: 'Debatt ikke funnet'
            });
        }

        // Update human_verdict to approved
        await db.runQuery(
            `UPDATE debates
             SET human_verdict = 'approved',
                 reviewed_at = CURRENT_TIMESTAMP,
                 reviewed_by = ?
             WHERE id = ?`,
            [reviewedBy || 'admin', debateId]
        );

        res.json({
            success: true,
            message: 'Debatt godkjent'
        });

    } catch (error) {
        console.error('Error approving debate:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke godkjenne debatt'
        });
    }
});

// Reject a debate (human review)
app.post('/api/debates/:debateId/reject', async (req, res) => {
    try {
        const debateId = req.params.debateId;
        const { reason, reviewedBy } = req.body;

        // Check if debate exists
        const debate = await db.getDebateById(debateId);
        if (!debate) {
            return res.status(404).json({
                success: false,
                error: 'Debatt ikke funnet'
            });
        }

        // Validate rejection reason
        const validReasons = ['no_trigger', 'vague_theme', 'unrelated_articles', 'duplicate', 'other'];
        if (reason && !validReasons.includes(reason)) {
            return res.status(400).json({
                success: false,
                error: 'Ugyldig rejection_reason'
            });
        }

        // Update human_verdict to rejected
        await db.runQuery(
            `UPDATE debates
             SET human_verdict = 'rejected',
                 rejection_reason = ?,
                 reviewed_at = CURRENT_TIMESTAMP,
                 reviewed_by = ?
             WHERE id = ?`,
            [reason || null, reviewedBy || 'admin', debateId]
        );

        res.json({
            success: true,
            message: 'Debatt avvist'
        });

    } catch (error) {
        console.error('Error rejecting debate:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke avvise debatt'
        });
    }
});

// Undo verdict (move back to pending)
app.post('/api/debates/:debateId/undo-verdict', async (req, res) => {
    try {
        const debateId = req.params.debateId;

        // Check if debate exists
        const debate = await db.getDebateById(debateId);
        if (!debate) {
            return res.status(404).json({
                success: false,
                error: 'Debatt ikke funnet'
            });
        }

        // Clear human_verdict and related fields
        await db.runQuery(
            `UPDATE debates
             SET human_verdict = NULL,
                 rejection_reason = NULL,
                 reviewed_at = NULL,
                 reviewed_by = NULL
             WHERE id = ?`,
            [debateId]
        );

        res.json({
            success: true,
            message: 'Vurdering angret - debatt flyttet tilbake til pending'
        });

    } catch (error) {
        console.error('Error undoing verdict:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke angre vurdering'
        });
    }
});

// ============================================
// ADMIN API ENDPOINTS
// ============================================

// Hent trending topics
app.get('/api/admin/trending', async (req, res) => {
    try {
        const allArticles = [];

        // Hent fra alle kilder
        try {
            const vgArticles = await scrapeVGMeninger();
            allArticles.push(...vgArticles);
        } catch (err) {
            console.error('Feil ved henting fra VG:', err.message);
        }

        try {
            const nrkFeed = await parser.parseURL(MEDIA_SOURCES.nrk.rss);
            const nrkDebateArticles = nrkFeed.items
                .filter(item => isDebateArticle(item))
                .slice(0, 10)
                .map(item => normalizeArticle(item, 'NRK'));
            allArticles.push(...nrkDebateArticles);
        } catch (err) {
            console.error('Feil ved henting fra NRK RSS:', err.message);
        }

        try {
            const nrkScrapedArticles = await scrapeNRKYtring();
            allArticles.push(...nrkScrapedArticles);
        } catch (err) {
            console.error('Feil ved scraping av NRK:', err.message);
        }

        try {
            const apFeed = await parser.parseURL(MEDIA_SOURCES.aftenposten.rss);
            const apDebateArticles = apFeed.items
                .filter(item => isDebateArticle(item))
                .slice(0, 10)
                .map(item => normalizeArticle(item, 'Aftenposten'));
            allArticles.push(...apDebateArticles);
        } catch (err) {
            console.error('Feil ved henting fra Aftenposten RSS:', err.message);
        }

        try {
            const apScrapedArticles = await scrapeAftenpostenMeninger();
            allArticles.push(...apScrapedArticles);
        } catch (err) {
            console.error('Feil ved scraping av Aftenposten:', err.message);
        }

        try {
            const kkArticles = await scrapeKlassekampenMeninger();
            allArticles.push(...kkArticles);
        } catch (err) {
            console.error('Feil ved henting fra Klassekampen:', err.message);
        }

        // Analyser trending topics
        const hoursBack = parseInt(req.query.hours) || 48;
        const trending = detectTrendingTopics(allArticles, hoursBack);

        res.json({
            success: true,
            trending
        });

    } catch (error) {
        console.error('Feil ved henting av trending topics:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke hente trending topics'
        });
    }
});

// Hent alle artikler for admin (med kuratert status)
app.get('/api/admin/articles', async (req, res) => {
    try {
        const allArticles = [];

        // Hent fra alle kilder (samme som /api/articles)
        try {
            const vgArticles = await scrapeVGMeninger();
            allArticles.push(...vgArticles);
        } catch (err) {
            console.error('Feil ved henting fra VG:', err.message);
        }

        try {
            const nrkFeed = await parser.parseURL(MEDIA_SOURCES.nrk.rss);
            const nrkDebateArticles = nrkFeed.items
                .filter(item => isDebateArticle(item))
                .slice(0, 10)
                .map(item => normalizeArticle(item, 'NRK'));
            allArticles.push(...nrkDebateArticles);
        } catch (err) {
            console.error('Feil ved henting fra NRK RSS:', err.message);
        }

        try {
            const nrkScrapedArticles = await scrapeNRKYtring();
            allArticles.push(...nrkScrapedArticles);
        } catch (err) {
            console.error('Feil ved scraping av NRK:', err.message);
        }

        try {
            const apFeed = await parser.parseURL(MEDIA_SOURCES.aftenposten.rss);
            const apDebateArticles = apFeed.items
                .filter(item => isDebateArticle(item))
                .slice(0, 10)
                .map(item => normalizeArticle(item, 'Aftenposten'));
            allArticles.push(...apDebateArticles);
        } catch (err) {
            console.error('Feil ved henting fra Aftenposten RSS:', err.message);
        }

        try {
            const apScrapedArticles = await scrapeAftenpostenMeninger();
            allArticles.push(...apScrapedArticles);
        } catch (err) {
            console.error('Feil ved scraping av Aftenposten:', err.message);
        }

        try {
            const kkArticles = await scrapeKlassekampenMeninger();
            allArticles.push(...kkArticles);
        } catch (err) {
            console.error('Feil ved henting fra Klassekampen:', err.message);
        }

        // Merge med kuratert data
        const articlesWithStatus = await mergeWithCuratedData(allArticles);

        // Sorter etter dato (nyeste først)
        articlesWithStatus.sort((a, b) => new Date(b.date) - new Date(a.date));

        res.json({
            success: true,
            count: articlesWithStatus.length,
            articles: articlesWithStatus
        });

    } catch (error) {
        console.error('Feil ved henting av admin artikler:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke hente artikler for admin'
        });
    }
});

// Godkjenn artikkel
app.post('/api/admin/approve', async (req, res) => {
    try {
        const { articleId, debate } = req.body;

        if (!articleId || !debate) {
            return res.status(400).json({
                success: false,
                error: 'articleId og debate er påkrevd'
            });
        }

        const curated = await loadCuratedArticles();
        curated[articleId] = {
            status: 'approved',
            debate: debate,
            curatedAt: new Date().toISOString()
        };

        await saveCuratedArticles(curated);

        res.json({
            success: true,
            message: 'Artikkel godkjent'
        });

    } catch (error) {
        console.error('Feil ved godkjenning:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke godkjenne artikkel'
        });
    }
});

// Avvis artikkel
app.post('/api/admin/reject', async (req, res) => {
    try {
        const { articleId } = req.body;

        if (!articleId) {
            return res.status(400).json({
                success: false,
                error: 'articleId er påkrevd'
            });
        }

        const curated = await loadCuratedArticles();
        curated[articleId] = {
            status: 'rejected',
            curatedAt: new Date().toISOString()
        };

        await saveCuratedArticles(curated);

        res.json({
            success: true,
            message: 'Artikkel avvist'
        });

    } catch (error) {
        console.error('Feil ved avvisning:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke avvise artikkel'
        });
    }
});

// ============================================
// DEBATE API ENDPOINTS
// ============================================

// Hent alle debatter
app.get('/api/debates', async (req, res) => {
    try {
        const activeDebates = await db.getActiveDebates();

        res.json({
            success: true,
            count: activeDebates.length,
            debates: activeDebates
        });
    } catch (error) {
        console.error('Feil ved henting av debatter:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke hente debatter'
        });
    }
});

// Hent én debatt med alle artikler
app.get('/api/debates/:debateId', async (req, res) => {
    try {
        const debateId = req.params.debateId;

        const debate = await db.getDebateById(debateId);

        if (!debate) {
            return res.status(404).json({
                success: false,
                error: 'Debatt ikke funnet'
            });
        }

        const articles = await db.getDebateArticles(debateId);

        // Returner debatten med lagrede artikler
        res.json({
            success: true,
            debate: {
                ...debate,
                articles: articles,
                articleCount: articles.length
            }
        });

    } catch (error) {
        console.error('Feil ved henting av debatt:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke hente debatt'
        });
    }
});

// Opprett ny debatt (admin) - DATABASE VERSION
app.post('/api/admin/debates', async (req, res) => {
    try {
        const { title, description, summary, eventContext, eventDate, articles } = req.body;

        if (!title || !description) {
            return res.status(400).json({
                success: false,
                error: 'title og description er påkrevd'
            });
        }

        // Create debate using database function
        const debateData = {
            title,
            description,
            summary: summary || description,
            eventContext: eventContext || null,
            eventDate: eventDate || null,
            status: 'active',
            createdBy: 'admin-manual',
            confidence: 1.0, // Manual creation = 100% confidence
            reasoning: 'Manually created by admin',
            articles: [] // Will add separately
        };

        const debateId = await db.createDebate(debateData);

        // Add articles if provided
        if (articles && Array.isArray(articles) && articles.length > 0) {
            for (const article of articles) {
                // Check if article exists in database
                const existingArticle = await db.getOne(
                    'SELECT id FROM articles WHERE url = ?',
                    [article.url || article.id]
                );

                if (existingArticle) {
                    // Add to debate
                    await db.addArticleToDebate(
                        debateId,
                        existingArticle.id,
                        1.0,
                        'admin-manual'
                    );
                }
            }

            // Update debate stats
            await db.updateDebateStats(debateId);
        }

        // Fetch and return the created debate
        const createdDebate = await db.getDebateById(debateId);
        const debateArticles = await db.getDebateArticles(debateId);

        res.json({
            success: true,
            debateId: debateId,
            debate: {
                ...createdDebate,
                articles: debateArticles
            }
        });

    } catch (error) {
        console.error('Feil ved opprettelse av debatt:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke opprette debatt'
        });
    }
});

// Rediger debatt (admin) - DATABASE VERSION
app.put('/api/admin/debates/:debateId', async (req, res) => {
    try {
        const debateId = req.params.debateId;
        const {
            title, description, summary, published_title, published_summary,
            image_url, image_credit, image_alt,
            event_context, event_date,
            pinned, display_order, is_published
        } = req.body;

        // Check if debate exists
        const debate = await db.getDebateById(debateId);
        if (!debate) {
            return res.status(404).json({
                success: false,
                error: 'Debatt ikke funnet'
            });
        }

        // Build UPDATE query dynamically based on provided fields
        const updates = [];
        const params = [];

        if (title !== undefined) {
            updates.push('title = ?');
            params.push(title);
        }
        if (description !== undefined) {
            updates.push('description = ?');
            params.push(description);
        }
        if (summary !== undefined) {
            updates.push('summary = ?');
            params.push(summary);
        }
        if (published_title !== undefined) {
            updates.push('published_title = ?');
            params.push(published_title);
        }
        if (published_summary !== undefined) {
            updates.push('published_summary = ?');
            params.push(published_summary);
        }
        if (image_url !== undefined) {
            updates.push('image_url = ?');
            params.push(image_url);
        }
        if (image_credit !== undefined) {
            updates.push('image_credit = ?');
            params.push(image_credit);
        }
        if (image_alt !== undefined) {
            updates.push('image_alt = ?');
            params.push(image_alt);
        }
        if (event_context !== undefined) {
            updates.push('event_context = ?');
            params.push(event_context);
        }
        if (event_date !== undefined) {
            updates.push('event_date = ?');
            params.push(event_date);
        }
        if (pinned !== undefined) {
            updates.push('pinned = ?');
            params.push(pinned ? 1 : 0);
        }
        if (display_order !== undefined) {
            updates.push('display_order = ?');
            params.push(display_order);
        }
        if (is_published !== undefined) {
            updates.push('is_published = ?');
            params.push(is_published ? 1 : 0);
        }

        // Always update updated_at
        updates.push('updated_at = CURRENT_TIMESTAMP');

        if (updates.length === 1) { // Only updated_at
            return res.json({
                success: true,
                message: 'Ingen endringer å lagre'
            });
        }

        // Execute update
        params.push(debateId); // For WHERE clause
        await db.runQuery(
            `UPDATE debates SET ${updates.join(', ')} WHERE id = ?`,
            params
        );

        // Return updated debate
        const updatedDebate = await db.getDebateById(debateId);

        res.json({
            success: true,
            debate: updatedDebate
        });

    } catch (error) {
        console.error('Feil ved redigering av debatt:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke redigere debatt'
        });
    }
});

// Arkiver debatt (admin) - DATABASE VERSION
app.post('/api/admin/debates/:debateId/archive', async (req, res) => {
    try {
        const debateId = req.params.debateId;

        // Check if debate exists
        const debate = await db.getDebateById(debateId);
        if (!debate) {
            return res.status(404).json({
                success: false,
                error: 'Debatt ikke funnet'
            });
        }

        // Archive the debate
        await db.runQuery(
            `UPDATE debates
             SET status = 'archived'
             WHERE id = ?`,
            [debateId]
        );

        res.json({
            success: true,
            message: 'Debatt arkivert'
        });

    } catch (error) {
        console.error('Feil ved arkivering av debatt:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke arkivere debatt'
        });
    }
});

// Koble artikkel til debatt (admin) - DATABASE VERSION
app.post('/api/admin/articles/:articleId/assign', async (req, res) => {
    try {
        const articleId = req.params.articleId;
        const { debateId } = req.body;

        if (!debateId) {
            return res.status(400).json({
                success: false,
                error: 'debateId er påkrevd'
            });
        }

        // Check if article exists in database
        const article = await db.getOne(
            'SELECT id FROM articles WHERE url = ? OR id = ?',
            [articleId, articleId]
        );

        if (!article) {
            return res.status(404).json({
                success: false,
                error: 'Artikkel ikke funnet i databasen'
            });
        }

        // Check if debate exists
        const debate = await db.getDebateById(debateId);
        if (!debate) {
            return res.status(404).json({
                success: false,
                error: 'Debatt ikke funnet'
            });
        }

        // Add article to debate
        const added = await db.addArticleToDebate(
            debateId,
            article.id,
            1.0, // Manual assignment = 100% confidence
            'admin-manual'
        );

        if (added) {
            // Update debate stats
            await db.updateDebateStats(debateId);

            res.json({
                success: true,
                message: 'Artikkel koblet til debatt'
            });
        } else {
            res.json({
                success: true,
                message: 'Artikkel var allerede koblet til debatten'
            });
        }

    } catch (error) {
        console.error('Feil ved kobling av artikkel:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke koble artikkel til debatt'
        });
    }
});

// Legg til tags på artikkel (admin) - DATABASE VERSION
// Note: For now, keeping tags in curated-articles.json since the database
// doesn't have a tags table yet. This is lower priority than fixing the core workflow.
// TODO: Add proper tags table to database in future migration
app.post('/api/admin/articles/:articleId/tags', async (req, res) => {
    try {
        const articleId = req.params.articleId;
        const { tags } = req.body;

        if (!tags || !Array.isArray(tags)) {
            return res.status(400).json({
                success: false,
                error: 'tags må være en array'
            });
        }

        const curated = await loadCuratedArticles();

        if (!curated[articleId]) {
            curated[articleId] = {};
        }

        curated[articleId].tags = tags;
        curated[articleId].curatedAt = new Date().toISOString();

        await saveCuratedArticles(curated);

        res.json({
            success: true,
            message: 'Tags lagret'
        });

    } catch (error) {
        console.error('Feil ved lagring av tags:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke lagre tags'
        });
    }
});

// ============================================
// ADMIN API - PENDING DEBATES (NEW)
// ============================================

// Hent alle pending debatter (fra auto-pipeline)
app.get('/api/admin/debates/pending', async (req, res) => {
    try {
        const pendingDebates = await db.getPendingDebates();

        // Berik med artikler for hver debatt
        const debatesWithArticles = await Promise.all(
            pendingDebates.map(async (debate) => {
                const articles = await db.getDebateArticles(debate.id);
                return {
                    ...debate,
                    articles: articles
                };
            })
        );

        res.json({
            success: true,
            count: debatesWithArticles.length,
            debates: debatesWithArticles
        });
    } catch (error) {
        console.error('Feil ved henting av pending debatter:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke hente pending debatter'
        });
    }
});

// Godkjenn en pending debatt
app.post('/api/admin/debates/:debateId/approve', async (req, res) => {
    try {
        const debateId = req.params.debateId;

        const result = await db.approveDebate(debateId, 'admin');

        if (!result.success) {
            return res.status(404).json({
                success: false,
                error: result.error || 'Kunne ikke godkjenne debatt'
            });
        }

        res.json({
            success: true,
            message: 'Debatt godkjent og publisert'
        });

    } catch (error) {
        console.error('Feil ved godkjenning av debatt:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke godkjenne debatt'
        });
    }
});

// Avvis en pending debatt
app.post('/api/admin/debates/:debateId/reject', async (req, res) => {
    try {
        const debateId = req.params.debateId;

        const result = await db.rejectDebate(debateId, 'admin');

        if (!result.success) {
            return res.status(404).json({
                success: false,
                error: result.error || 'Kunne ikke avvise debatt'
            });
        }

        res.json({
            success: true,
            message: 'Debatt avvist'
        });

    } catch (error) {
        console.error('Feil ved avvisning av debatt:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke avvise debatt'
        });
    }
});

// ============================================
// PUBLISHING API (Editorial Control)
// ============================================

// Get all debates (published and unpublished) for admin
app.get('/api/admin/debates', async (req, res) => {
    try {
        const debates = await db.getAll('SELECT * FROM debates WHERE status = ? ORDER BY created_at DESC', ['active']);

        res.json(debates);
    } catch (error) {
        console.error('Error fetching debates for admin:', error);
        res.status(500).json({
            success: false,
            error: 'Could not fetch debates'
        });
    }
});

// Publish a debate (or update published fields)
app.post('/api/admin/debates/:debateId/publish', async (req, res) => {
    try {
        const debateId = req.params.debateId;
        const { published_title, published_summary, image_url } = req.body;

        // Get current debate to check highest publish_order
        const maxOrderResult = await db.getOne(
            'SELECT MAX(publish_order) as max_order FROM debates WHERE is_published = 1'
        );
        const nextOrder = (maxOrderResult?.max_order || 0) + 1;

        // Update debate with published fields
        await db.runQuery(
            `UPDATE debates
             SET is_published = 1,
                 publish_order = COALESCE(publish_order, ?),
                 published_title = ?,
                 published_summary = ?,
                 image_url = ?,
                 published_at = COALESCE(published_at, CURRENT_TIMESTAMP),
                 published_by = 'admin'
             WHERE id = ?`,
            [nextOrder, published_title, published_summary, image_url, debateId]
        );

        res.json({
            success: true,
            message: 'Debate published'
        });
    } catch (error) {
        console.error('Error publishing debate:', error);
        res.status(500).json({
            success: false,
            error: 'Could not publish debate'
        });
    }
});

// Unpublish a debate
app.post('/api/admin/debates/:debateId/unpublish', async (req, res) => {
    try {
        const debateId = req.params.debateId;

        await db.runQuery(
            `UPDATE debates
             SET is_published = 0,
                 publish_order = NULL
             WHERE id = ?`,
            [debateId]
        );

        res.json({
            success: true,
            message: 'Debate unpublished'
        });
    } catch (error) {
        console.error('Error unpublishing debate:', error);
        res.status(500).json({
            success: false,
            error: 'Could not unpublish debate'
        });
    }
});

// Reorder published debates
app.post('/api/admin/debates/reorder', async (req, res) => {
    try {
        const { order } = req.body; // Array of {id, order}

        if (!Array.isArray(order)) {
            return res.status(400).json({
                success: false,
                error: 'order must be an array'
            });
        }

        // Update each debate's publish_order
        for (const item of order) {
            await db.runQuery(
                'UPDATE debates SET publish_order = ? WHERE id = ?',
                [item.order, item.id]
            );
        }

        res.json({
            success: true,
            message: 'Order updated'
        });
    } catch (error) {
        console.error('Error reordering debates:', error);
        res.status(500).json({
            success: false,
            error: 'Could not reorder debates'
        });
    }
});

// ============================================
// PIPELINE STATISTICS API
// ============================================

// Get latest pipeline run statistics
app.get('/api/admin/pipeline/latest', async (req, res) => {
    try {
        const latestRun = await db.getLatestPipelineRun();

        if (!latestRun) {
            return res.json({
                success: true,
                run: null,
                message: 'No pipeline runs yet'
            });
        }

        res.json({
            success: true,
            run: latestRun
        });
    } catch (error) {
        console.error('Error fetching latest pipeline run:', error);
        res.status(500).json({
            success: false,
            error: 'Could not fetch pipeline statistics'
        });
    }
});

// Get pipeline run history
app.get('/api/admin/pipeline/history', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const history = await db.getPipelineRunHistory(limit);

        res.json({
            success: true,
            count: history.length,
            runs: history
        });
    } catch (error) {
        console.error('Error fetching pipeline history:', error);
        res.status(500).json({
            success: false,
            error: 'Could not fetch pipeline history'
        });
    }
});

// Get details about articles added to debates in latest pipeline run
app.get('/api/admin/pipeline/updated-debates', async (req, res) => {
    try {
        const latestRun = await db.getLatestPipelineRun();

        if (!latestRun || latestRun.debates_updated === 0) {
            return res.json({
                success: true,
                updatedDebates: []
            });
        }

        // Get all articles added in the time window of this pipeline run
        // We'll look for articles added within +/- 5 minutes of the pipeline run time
        // Note: SQLite stores dates as text without timezone, so we need to work with the string directly
        const runTime = latestRun.run_at; // Keep as string: "2025-11-06 20:04:36"

        // Parse the datetime string manually to add/subtract minutes
        const runDate = new Date(runTime + 'Z'); // Add 'Z' to treat as UTC
        const timeWindowStart = new Date(runDate.getTime() - 5 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19);
        const timeWindowEnd = new Date(runDate.getTime() + latestRun.duration_seconds * 1000 + 5 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19);

        // Query to get debates that had articles added during this time window
        const updatedDebatesQuery = `
            SELECT
                d.id as debate_id,
                d.title as debate_title,
                d.description as debate_description,
                COUNT(DISTINCT da.article_id) as articles_added
            FROM debates d
            JOIN debate_articles da ON d.id = da.debate_id
            WHERE da.added_at BETWEEN ? AND ?
            GROUP BY d.id
            ORDER BY articles_added DESC
        `;

        const updatedDebates = await db.getAll(updatedDebatesQuery, [timeWindowStart, timeWindowEnd]);

        // For each debate, get the articles that were added
        const debatesWithArticles = await Promise.all(
            updatedDebates.map(async (debate) => {
                const articlesQuery = `
                    SELECT
                        a.id,
                        a.title,
                        a.url,
                        a.source,
                        a.author,
                        a.published_at,
                        a.excerpt,
                        da.confidence,
                        da.method,
                        da.added_at
                    FROM articles a
                    JOIN debate_articles da ON a.id = da.article_id
                    WHERE da.debate_id = ?
                    AND da.added_at BETWEEN ? AND ?
                    ORDER BY da.added_at DESC
                `;

                const articles = await db.getAll(articlesQuery, [debate.debate_id, timeWindowStart, timeWindowEnd]);

                return {
                    debateId: debate.debate_id,
                    debateTitle: debate.debate_title,
                    debateDescription: debate.debate_description,
                    articlesAdded: articles.map(a => ({
                        id: a.id,
                        title: a.title,
                        url: a.url,
                        source: a.source,
                        author: a.author,
                        publishedAt: a.published_at,
                        excerpt: a.excerpt,
                        confidence: a.confidence,
                        method: a.method,
                        addedAt: a.added_at
                    }))
                };
            })
        );

        res.json({
            success: true,
            updatedDebates: debatesWithArticles,
            runTime: latestRun.run_at
        });

    } catch (error) {
        console.error('Error fetching updated debates:', error);
        res.status(500).json({
            success: false,
            error: 'Could not fetch updated debates'
        });
    }
});

// ============================================
// UNSPLASH IMAGE SEARCH API
// ============================================

// Proxy endpoint for image search using Picsum Photos
app.get('/api/unsplash/search', async (req, res) => {
    try {
        const query = req.query.q;
        const perPage = parseInt(req.query.per_page) || 15;

        if (!query) {
            return res.status(400).json({
                success: false,
                error: 'Query parameter is required'
            });
        }

        // Use Lorem Picsum for random placeholder images (no API key needed)
        // Each image will have a unique seed based on the query + index
        const baseSeed = query.toLowerCase().replace(/\s+/g, '-');
        const results = Array.from({ length: perPage }, (_, i) => ({
            id: `picsum-${baseSeed}-${i}`,
            urls: {
                regular: `https://picsum.photos/seed/${baseSeed}-${i}/800/600`,
                small: `https://picsum.photos/seed/${baseSeed}-${i}/400/300`
            },
            alt_description: query,
            user: {
                name: 'Lorem Picsum',
                links: {
                    html: 'https://picsum.photos'
                }
            }
        }));

        res.json({
            success: true,
            results,
            total: perPage
        });

    } catch (error) {
        console.error('Error generating image results:', error);
        res.status(500).json({
            success: false,
            error: 'Could not generate images'
        });
    }
});

// ============================================
// PENDING MATCHES API
// ============================================

// Get all pending matches
app.get('/api/admin/pending-matches', async (req, res) => {
    try {
        const matches = await db.getPendingMatches();

        res.json({
            success: true,
            count: matches.length,
            matches: matches
        });
    } catch (error) {
        console.error('Feil ved henting av pending matches:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke hente pending matches'
        });
    }
});

// Approve a pending match
app.post('/api/admin/pending-matches/:matchId/approve', async (req, res) => {
    try {
        const matchId = parseInt(req.params.matchId);

        const result = await db.approvePendingMatch(matchId, 'admin');

        if (!result.success) {
            return res.status(404).json({
                success: false,
                error: result.error || 'Kunne ikke godkjenne match'
            });
        }

        res.json({
            success: true,
            message: 'Match godkjent og artikkel lagt til debatt'
        });

    } catch (error) {
        console.error('Feil ved godkjenning av match:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke godkjenne match'
        });
    }
});

// Reject a pending match
app.post('/api/admin/pending-matches/:matchId/reject', async (req, res) => {
    try {
        const matchId = parseInt(req.params.matchId);
        const { reason } = req.body;

        const result = await db.rejectPendingMatch(matchId, reason);

        if (!result.success) {
            return res.status(404).json({
                success: false,
                error: result.error || 'Kunne ikke avvise match'
            });
        }

        res.json({
            success: true,
            message: 'Match avvist'
        });

    } catch (error) {
        console.error('Feil ved avvisning av match:', error);
        res.status(500).json({
            success: false,
            error: 'Kunne ikke avvise match'
        });
    }
});

// Start serveren
async function startServer() {
    // Initialize database first
    await db.initializeDatabase();

    app.listen(PORT, () => {
        console.log(`🚀 Server kjører på http://localhost:${PORT}`);
        console.log(`📰 API tilgjengelig på http://localhost:${PORT}/api/articles`);
        console.log(`🔥 Topp debatter på http://localhost:${PORT}/api/debates/top`);
        console.log(`🔧 Admin panel på http://localhost:${PORT}/admin.html`);
    });
}

startServer().catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
});
