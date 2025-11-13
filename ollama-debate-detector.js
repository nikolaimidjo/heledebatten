/**
 * Lokal AI-basert debatt-detektor med Ollama
 * Krever at Ollama er installert og kjører lokalt
 * Gratis, privat, ingen API-nøkler
 */

const fetch = require('node-fetch');
const fs = require('fs').promises;

/**
 * Kaller Ollama API (lokalt)
 */
async function callOllama(prompt, options = {}) {
    try {
        const response = await fetch('http://localhost:11434/api/generate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: options.model || 'llama3.1', // Kan også bruke 'mistral', 'gemma2', etc.
                prompt: prompt,
                stream: false,
                options: {
                    temperature: 0.3,
                    num_predict: 2000
                }
            })
        });

        if (!response.ok) {
            throw new Error(`Ollama API error: ${response.statusText}`);
        }

        const data = await response.json();
        return data.response;

    } catch (error) {
        if (error.code === 'ECONNREFUSED') {
            throw new Error('Ollama er ikke tilgjengelig. Sjekk at den kjører på http://localhost:11434');
        }
        throw error;
    }
}

/**
 * Sjekk om Ollama kjører og hvilke modeller som er tilgjengelige
 */
async function checkOllama() {
    try {
        const response = await fetch('http://localhost:11434/api/tags');
        if (!response.ok) {
            return { running: false, models: [] };
        }
        const data = await response.json();
        return {
            running: true,
            models: data.models.map(m => m.name)
        };
    } catch (error) {
        return { running: false, models: [] };
    }
}

/**
 * Analyser artikler med Ollama
 */
async function analyzeArticleBatch(articles, batchSize = 20) {
    console.log(`\n🤖 Analyserer ${articles.length} artikler med lokal AI...`);

    const articleSummaries = articles.slice(0, batchSize).map((a, i) => ({
        id: i,
        date: a.date.substring(0, 10),
        title: a.title,
        excerpt: (a.excerpt || '').substring(0, 200),
        source: a.source
    }));

    const prompt = `Du er en ekspert på norske samfunnsdebatter. Analyser følgende ${articleSummaries.length} debattartikler og identifiser REELLE debatter.

En REELL DEBATT oppstår når:
1. En trigger-artikkel setter ord på noe som engasjerer mange
2. Andre skribenter responderer med enighet eller uenighet
3. Artiklene diskuterer samme substansielle tema
4. Artiklene er publisert innen kort tid

ARTIKLER:
${articleSummaries.map(a => `[${a.id}] ${a.date} - "${a.title}"
${a.excerpt}
Kilde: ${a.source}`).join('\n\n')}

Oppgave:
Identifiser 3-8 REELLE debatter fra disse artiklene. Hver debatt må ha minst 2-3 artikler.

Returner kun gyldig JSON i dette formatet (INGEN annen tekst):
{
  "debates": [
    {
      "title": "Kort tittel på debatten",
      "description": "Hva debatten handler om",
      "theme": "hovedtema",
      "triggerArticleId": 0,
      "articleIds": [0, 3, 7],
      "reasoning": "Hvorfor disse hører sammen"
    }
  ]
}`;

    console.log(`📤 Sender til Ollama...`);

    try {
        const response = await callOllama(prompt);

        // Ollama kan returnere tekst før/etter JSON, så vi må ekstrahere det
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.error('❌ Kunne ikke finne JSON i respons');
            console.log('Respons:', response.substring(0, 500));
            return [];
        }

        const result = JSON.parse(jsonMatch[0]);
        console.log(`✅ AI fant ${result.debates?.length || 0} debatter\n`);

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
        console.error('❌ Feil ved AI-analyse:', error.message);
        return [];
    }
}

/**
 * Hoved-funksjonen
 */
async function detectDebatesWithOllama(inputFile = './scraped-archives.json', outputFile = './ollama-detected-debates.json') {
    console.log('═══════════════════════════════════════');
    console.log('  🦙 OLLAMA-BASERT DEBATT-DETEKTOR');
    console.log('  Lokal AI - Gratis og Privat');
    console.log('═══════════════════════════════════════\n');

    // Sjekk at Ollama kjører
    const status = await checkOllama();

    if (!status.running) {
        console.error('❌ Ollama kjører ikke!\n');
        console.log('For å installere og kjøre Ollama:\n');
        console.log('1. Installer: https://ollama.com/download');
        console.log('2. Start Ollama-appen');
        console.log('3. Last ned en modell: ollama pull llama3.1');
        console.log('4. Kjør dette scriptet på nytt\n');
        process.exit(1);
    }

    console.log('✅ Ollama kjører');
    console.log(`📦 Tilgjengelige modeller: ${status.models.join(', ')}\n`);

    if (status.models.length === 0) {
        console.log('⚠️  Ingen modeller installert. Anbefaler:');
        console.log('   ollama pull llama3.1      (4.7 GB, rask og god)');
        console.log('   ollama pull mistral       (4.1 GB, god på norsk)');
        console.log('   ollama pull gemma2        (5.4 GB, veldig god)\n');
        process.exit(1);
    }

    // Last artikler
    const raw = await fs.readFile(inputFile, 'utf-8');
    const data = JSON.parse(raw);

    console.log(`Lastet ${data.articles.length} artikler\n`);

    const sortedArticles = [...data.articles].sort((a, b) =>
        new Date(b.date) - new Date(a.date)
    );

    // Analyser i batches (mindre batches for lokal AI)
    const batchSize = 25;
    const allDebates = [];

    for (let i = 0; i < sortedArticles.length; i += batchSize) {
        const batch = sortedArticles.slice(i, i + batchSize);
        console.log(`\n📦 Batch ${Math.floor(i / batchSize) + 1}: Artikler ${i + 1}-${i + batch.length}`);

        const debates = await analyzeArticleBatch(batch, batchSize);
        allDebates.push(...debates);

        // Kort pause mellom batches
        if (i + batchSize < sortedArticles.length) {
            console.log('⏳ Venter 1 sekund...');
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
    }

    console.log('\n═══════════════════════════════════════');
    console.log(`✅ Totalt ${allDebates.length} debatter identifisert`);
    console.log('═══════════════════════════════════════\n');

    // Vis resultater
    console.log('📋 IDENTIFISERTE DEBATTER:\n');
    allDebates.forEach((debate, i) => {
        console.log(`${i + 1}. ${debate.title}`);
        console.log(`   Artikler: ${debate.articles.length}`);
        console.log(`   Trigger: "${debate.triggerArticle?.title || 'N/A'}"`);
        console.log(`   Begrunnelse: ${debate.reasoning}\n`);
    });

    // Lagre
    const output = {
        detectedAt: new Date().toISOString(),
        method: 'Ollama (lokal LLM)',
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
    });

    await fs.writeFile(outputFile, JSON.stringify(output, null, 2));
    console.log(`💾 Lagret til ${outputFile}\n`);

    return allDebates;
}

if (require.main === module) {
    detectDebatesWithOllama()
        .then(() => {
            console.log('🎉 Ferdig!\n');
            process.exit(0);
        })
        .catch(err => {
            console.error('❌ Fatal error:', err);
            process.exit(1);
        });
}

module.exports = { detectDebatesWithOllama, checkOllama };
