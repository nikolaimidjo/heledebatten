/**
 * AI-basert debatt-detektor med Claude (Anthropic)
 * Bruker Claude API for semantisk forståelse
 */

const fetch = require('node-fetch');
const fs = require('fs').promises;

// Krever ANTHROPIC_API_KEY som environment variable
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'din-api-key-her';

/**
 * Kaller Claude API
 */
async function callClaude(prompt, options = {}) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
            model: options.model || 'claude-3-5-haiku-20241022', // Billig og rask
            max_tokens: options.maxTokens || 4000,
            temperature: 0.3,
            messages: [
                {
                    role: 'user',
                    content: prompt
                }
            ]
        })
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Claude API error: ${error}`);
    }

    const data = await response.json();
    return data.content[0].text;
}

/**
 * Analyser artikler med Claude
 */
async function analyzeArticleBatch(articles, batchSize = 30) {
    console.log(`\n🤖 Analyserer ${articles.length} artikler med Claude...`);

    const articleSummaries = articles.slice(0, batchSize).map((a, i) => ({
        id: i,
        date: a.date.substring(0, 10),
        title: a.title,
        excerpt: (a.excerpt || '').substring(0, 250),
        source: a.source
    }));

    const prompt = `Du er en ekspert på norske samfunnsdebatter. Analyser følgende ${articleSummaries.length} norske debattartikler og identifiser REELLE debatter.

En REELL DEBATT oppstår når:
1. En trigger-artikkel setter ord på noe som engasjerer mange andre skribenter
2. Andre skribenter responderer med enighet eller uenighet
3. Artiklene diskuterer samme substansielle tema (ikke bare nevner samme ord)
4. Artiklene er publisert innen en kort tidsperiode (dager/uker)

VIKTIG: Fokuser på INNHOLD og KONTEKST, ikke bare nøkkelord. For eksempel:
- Artikler om "husmødre" og "tradwives" hører sammen selv om de bruker forskjellige ord
- Artikler som svarer på hverandre hører sammen selv om de er uenige

ARTIKLER:
${articleSummaries.map(a => `
[${a.id}] ${a.date} - "${a.title}"
${a.excerpt}
Kilde: ${a.source}
`).join('\n---\n')}

Oppgave:
1. Identifiser 3-8 REELLE debatter fra disse artiklene
2. For hver debatt, identifiser hvilken artikkel som startet debatten (trigger)
3. Grupper artikler som FAKTISK diskuterer samme tema basert på innhold
4. Hver debatt må ha minst 2-3 artikler
5. Gi debatten en MENINGSFULL tittel som beskriver hva folk faktisk diskuterer

Returner resultatet som JSON i dette formatet (INGEN annen tekst):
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

VIKTIG: Returner kun gyldig JSON, ingen annen tekst før eller etter.`;

    console.log(`📤 Sender ${batchSize} artikler til Claude...`);

    try {
        const response = await callClaude(prompt);

        // Claude kan returnere tekst før/etter JSON, så vi må ekstrahere det
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.error('❌ Kunne ikke finne JSON i respons');
            console.log('Respons:', response.substring(0, 500));
            return [];
        }

        const result = JSON.parse(jsonMatch[0]);
        console.log(`✅ Claude fant ${result.debates?.length || 0} debatter\n`);

        if (!result.debates) {
            return [];
        }

        // Map article IDs tilbake til faktiske artikler
        return result.debates.map(debate => ({
            ...debate,
            articles: debate.articleIds.map(id => articles[id]).filter(Boolean),
            triggerArticle: articles[debate.triggerArticleId]
        }));

    } catch (error) {
        console.error('❌ Feil ved Claude-analyse:', error.message);
        return [];
    }
}

/**
 * Hoved-funksjonen
 */
async function detectDebatesWithClaude(inputFile = './scraped-archives.json', outputFile = './claude-detected-debates.json') {
    console.log('═══════════════════════════════════════');
    console.log('  🧠 CLAUDE-BASERT DEBATT-DETEKTOR');
    console.log('  Bruker Anthropic Claude for semantisk forståelse');
    console.log('═══════════════════════════════════════\n');

    // Sjekk API key
    if (!ANTHROPIC_API_KEY || ANTHROPIC_API_KEY === 'din-api-key-her') {
        console.error('❌ FEIL: ANTHROPIC_API_KEY er ikke satt!\n');
        console.log('Få API-nøkkel fra: https://console.anthropic.com/settings/keys');
        console.log('\nKjør: export ANTHROPIC_API_KEY="sk-ant-..."');
        console.log('Eller rediger claude-debate-detector.js og legg inn API-nøkkelen.\n');
        process.exit(1);
    }

    // Last inn artikler
    const raw = await fs.readFile(inputFile, 'utf-8');
    const data = JSON.parse(raw);

    console.log(`Lastet ${data.articles.length} artikler\n`);

    // Sorter artikler etter dato (nyeste først)
    const sortedArticles = [...data.articles].sort((a, b) =>
        new Date(b.date) - new Date(a.date)
    );

    // Analyser i batches
    const batchSize = 30;
    const allDebates = [];

    for (let i = 0; i < sortedArticles.length; i += batchSize) {
        const batch = sortedArticles.slice(i, i + batchSize);
        console.log(`\n📦 Batch ${Math.floor(i / batchSize) + 1}: Artikler ${i + 1}-${i + batch.length}`);

        const debates = await analyzeArticleBatch(batch, batchSize);
        allDebates.push(...debates);

        // Vent litt mellom API-kall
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
        console.log(`   Trigger: "${debate.triggerArticle?.title || 'N/A'}"`);
        console.log(`   Begrunnelse: ${debate.reasoning}\n`);
    });

    // Lagre resultat
    const output = {
        detectedAt: new Date().toISOString(),
        method: 'Claude 3.5 Haiku (Anthropic)',
        totalDebates: allDebates.length,
        debates: allDebates.map(d => ({
            title: d.title,
            description: d.description,
            theme: d.theme,
            summary: `${d.articles.length} artikler diskuterer ${d.theme}`,
            keywords: [],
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
    detectDebatesWithClaude()
        .then(() => {
            console.log('🎉 Ferdig!\n');
            process.exit(0);
        })
        .catch(err => {
            console.error('❌ Fatal error:', err);
            process.exit(1);
        });
}

module.exports = { detectDebatesWithClaude, analyzeArticleBatch };
