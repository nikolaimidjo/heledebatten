/**
 * AI-basert debatt-detektor
 * Bruker OpenAI API til å faktisk forstå artikkelinnhold og gruppere debatter
 */

const fetch = require('node-fetch');
const fs = require('fs').promises;

// Krever at du setter OPENAI_API_KEY som environment variable
// eller hardkoder den her (ikke commit til git!)
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || 'din-api-key-her';

/**
 * Kaller OpenAI API med en prompt
 */
async function callOpenAI(prompt, options = {}) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${OPENAI_API_KEY}`
        },
        body: JSON.stringify({
            model: options.model || 'gpt-4o-mini', // Billigere og raskere versjon
            messages: [
                {
                    role: 'system',
                    content: 'Du er en ekspert på norske samfunnsdebatter. Du analyserer debattinnlegg og identifiserer hvilke debatter de tilhører.'
                },
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: 0.3, // Lav temperatur for mer konsistent analyse
            max_tokens: options.maxTokens || 2000,
            response_format: options.json ? { type: "json_object" } : undefined
        })
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`OpenAI API error: ${error}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
}

/**
 * Analyser en batch av artikler og identifiser debatter
 */
async function analyzeArticleBatch(articles, batchSize = 20) {
    console.log(`\n🤖 Analyserer ${articles.length} artikler med AI...`);

    // Forbered artikkel-sammendrag for AI
    const articleSummaries = articles.slice(0, batchSize).map((a, i) => ({
        id: i,
        date: a.date.substring(0, 10),
        title: a.title,
        excerpt: a.excerpt || '',
        source: a.source,
        url: a.url
    }));

    const prompt = `Analyser følgende ${articleSummaries.length} norske debattartikler og identifiser REELLE debatter.

En REELL DEBATT oppstår når:
1. En trigger-artikkel setter ord på noe som engasjerer mange
2. Andre skribenter responderer med enighet eller uenighet
3. Artiklene diskuterer samme substansielle tema (ikke bare nevner samme ord)
4. Artiklene er publisert innen en kort tidsperiode (dager/uker)

ARTIKLER:
${articleSummaries.map(a => `
[${a.id}] ${a.date} - "${a.title}"
${a.excerpt.substring(0, 200)}
Kilde: ${a.source}
`).join('\n---\n')}

Oppgave:
1. Identifiser 3-8 REELLE debatter fra disse artiklene
2. For hver debatt, identifiser hvilken artikkel som startet debatten (trigger)
3. Grupper artikler som FAKTISK diskuterer samme tema (ikke bare deler nøkkelord)
4. Hver debatt må ha minst 2-3 artikler
5. Gi debatten en MENINGSFULL tittel som beskriver hva folk faktisk diskuterer

Returner resultatet som JSON i dette formatet:
{
  "debates": [
    {
      "title": "Kort, beskrivende tittel på debatten (maks 50 tegn)",
      "description": "1-2 setninger om hva debatten handler om",
      "theme": "hovedtemaet (f.eks. 'kjønnsroller', 'klima', 'politikk')",
      "triggerArticleId": 0,
      "articleIds": [0, 3, 7],
      "reasoning": "Hvorfor disse artiklene hører sammen i en debatt"
    }
  ]
}

VIKTIG: Returner kun gyldig JSON, ingen annen tekst.`;

    console.log(`📤 Sender ${batchSize} artikler til OpenAI...`);

    try {
        const response = await callOpenAI(prompt, { json: true });
        const result = JSON.parse(response);

        console.log(`✅ AI fant ${result.debates.length} debatter\n`);

        // Map article IDs tilbake til faktiske artikler
        return result.debates.map(debate => ({
            ...debate,
            articles: debate.articleIds.map(id => articles[id]).filter(Boolean),
            triggerArticle: articles[debate.triggerArticleId]
        }));

    } catch (error) {
        console.error('❌ Feil ved AI-analyse:', error.message);
        return [];
    }
}

/**
 * Berik en debatt med bedre metadata ved å spørre AI
 */
async function enrichDebateWithAI(debate) {
    const articleTitles = debate.articles.map(a => `- "${a.title}"`).join('\n');

    const prompt = `Du har identifisert en debatt med følgende artikler:

${articleTitles}

Nåværende tittel: "${debate.title}"
Nåværende beskrivelse: "${debate.description}"

Oppgave:
1. Forbedre tittelen hvis den kan bli mer presis eller fengende
2. Skriv en bedre beskrivelse (2-3 setninger) som forklarer hva debatten handler om
3. Foreslå 5-8 relevante nøkkelord

Returner som JSON:
{
  "title": "Forbedret tittel",
  "description": "Forbedret beskrivelse",
  "summary": "Kort oppsummering (1 setning)",
  "keywords": ["ord1", "ord2", "ord3"]
}`;

    try {
        const response = await callOpenAI(prompt, { json: true });
        return JSON.parse(response);
    } catch (error) {
        console.error('Feil ved berikelse:', error.message);
        return debate;
    }
}

/**
 * Hoved-funksjonen: Analyser alle artikler og finn debatter
 */
async function detectDebatesWithAI(inputFile = './scraped-archives.json', outputFile = './ai-detected-debates.json') {
    console.log('═══════════════════════════════════════');
    console.log('  🤖 AI-BASERT DEBATT-DETEKTOR');
    console.log('  Bruker OpenAI for semantisk forståelse');
    console.log('═══════════════════════════════════════');

    // Sjekk API key
    if (!OPENAI_API_KEY || OPENAI_API_KEY === 'din-api-key-her') {
        console.error('\n❌ FEIL: OPENAI_API_KEY er ikke satt!');
        console.log('\nKjør: export OPENAI_API_KEY="sk-..."');
        console.log('Eller rediger ai-debate-detector.js og legg inn API-nøkkelen.\n');
        process.exit(1);
    }

    // Last inn artikler
    const raw = await fs.readFile(inputFile, 'utf-8');
    const data = JSON.parse(raw);

    console.log(`\nLastet ${data.articles.length} artikler`);

    // Sorter artikler etter dato (nyeste først)
    const sortedArticles = [...data.articles].sort((a, b) =>
        new Date(b.date) - new Date(a.date)
    );

    // Analyser i batches (OpenAI har token-grenser)
    const batchSize = 30; // Analyser 30 artikler om gangen
    const allDebates = [];

    for (let i = 0; i < sortedArticles.length; i += batchSize) {
        const batch = sortedArticles.slice(i, i + batchSize);
        console.log(`\n📦 Batch ${Math.floor(i / batchSize) + 1}: Artikler ${i + 1}-${i + batch.length}`);

        const debates = await analyzeArticleBatch(batch, batchSize);
        allDebates.push(...debates);

        // Vent litt mellom API-kall for å unngå rate limiting
        if (i + batchSize < sortedArticles.length) {
            console.log('⏳ Venter 2 sekunder før neste batch...');
            await new Promise(resolve => setTimeout(resolve, 2000));
        }
    }

    console.log('\n═══════════════════════════════════════');
    console.log(`✅ Totalt ${allDebates.length} debatter identifisert`);
    console.log('═══════════════════════════════════════\n');

    // Vis resultater
    console.log('📋 IDENTIFISERTE DEBATTER:\n');
    allDebates.forEach((debate, i) => {
        console.log(`${i + 1}. ${debate.title}`);
        console.log(`   Tema: ${debate.theme}`);
        console.log(`   Artikler: ${debate.articles.length}`);
        console.log(`   Trigger: "${debate.triggerArticle?.title}"`);
        console.log(`   Begrunnelse: ${debate.reasoning}\n`);
    });

    // Lagre resultat
    const output = {
        detectedAt: new Date().toISOString(),
        method: 'OpenAI GPT-4o-mini',
        totalDebates: allDebates.length,
        debates: allDebates.map(d => ({
            title: d.title,
            description: d.description,
            theme: d.theme,
            summary: `${d.articles.length} artikler diskuterer ${d.theme}`,
            keywords: [], // Kan beriking med enrichDebateWithAI
            triggerArticle: d.triggerArticle ? {
                title: d.triggerArticle.title,
                url: d.triggerArticle.url,
                date: d.triggerArticle.date
            } : null,
            articles: d.articles.map(a => ({
                title: a.title,
                url: a.url,
                source: a.source,
                date: a.date
            })),
            reasoning: d.reasoning
        }))
    };

    await fs.writeFile(outputFile, JSON.stringify(output, null, 2));
    console.log(`💾 Lagret til ${outputFile}\n`);

    return allDebates;
}

// Kjør hvis dette er hovedfilen
if (require.main === module) {
    detectDebatesWithAI()
        .then(() => {
            console.log('🎉 Ferdig!\n');
            process.exit(0);
        })
        .catch(err => {
            console.error('❌ Fatal error:', err);
            process.exit(1);
        });
}

module.exports = { detectDebatesWithAI, analyzeArticleBatch, enrichDebateWithAI };
