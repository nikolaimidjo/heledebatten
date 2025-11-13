/**
 * Forbedret Claude debatt-detektor v2
 * - Fjerner betalingsmur-medier (Aftenposten)
 * - Leser fullt innhold fra artikler
 * - Strengere krav til hva som kvalifiserer som debatt
 */

const fetch = require('node-fetch');
const fs = require('fs').promises;
const cheerio = require('cheerio');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

/**
 * Hent fullt innhold fra en artikkel
 */
async function fetchFullArticle(url, source) {
    try {
        const response = await fetch(url);
        const html = await response.text();
        const $ = cheerio.load(html);

        let content = '';

        if (source === 'NRK Ytring') {
            // NRK struktur
            content = $('.article-body p').map((i, el) => $(el).text()).get().join('\n\n');
        } else if (source === 'VG') {
            // VG struktur
            content = $('.article-body p, .article__body p').map((i, el) => $(el).text()).get().join('\n\n');
        } else if (source === 'Klassekampen') {
            // Klassekampen struktur
            content = $('.article-body p').map((i, el) => $(el).text()).get().join('\n\n');
        }

        // Begrens til 1000 tegn for å spare tokens
        return content.substring(0, 1000);
    } catch (error) {
        console.error(`Kunne ikke hente innhold fra ${url}:`, error.message);
        return '';
    }
}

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
            model: options.model || 'claude-3-5-haiku-20241022',
            max_tokens: options.maxTokens || 4000,
            temperature: 0.2, // Lavere temperatur for mer konsistent analyse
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

/**
 * Analyser artikler med Claude
 */
async function analyzeArticleBatch(articles, batchSize = 20) {
    console.log(`\n🤖 Analyserer ${articles.length} artikler med Claude...`);

    const articleSummaries = articles.slice(0, batchSize).map((a, i) => ({
        id: i,
        date: a.date.substring(0, 10),
        title: a.title,
        content: a.fullContent || a.excerpt || '',
        source: a.source
    }));

    const prompt = `Du er en ekspert på norske samfunnsdebatter. Din oppgave er å identifisere REELLE debatter - ikke bare tematiske overlapp.

**HVA ER EN REELL DEBATT?**

En REELL debatt må oppfylle ALLE disse kriteriene:

1. **Trigger-artikkel**: En spesifikk artikkel som setter ord på noe kontroversielt eller provoserende
2. **Respons eller kontekst**: Andre artikler som enten:
   - EKSPLISITT responderer på trigger-artikkelen
   - Gir kontekst eller bakgrunn til samme debatt (f.eks. forklarer fenomenet som diskuteres)
   - Diskuterer samme spesifikke sak fra ulike vinkler
3. **Uenighet/dialog/analyse**: Artikler som er uenige, støtter, nyanserer, analyserer eller bygger videre
4. **Samme spesifikke sak**: Ikke bare samme generelle tema (f.eks. "klima"), men samme konkrete sak (f.eks. "tradwives/husmødre" eller "APs budsjettløfter")
5. **Tett i tid**: Publisert innen 7-14 dager (4-6 dager mellom artikler er helt normalt)

**IKKE EN DEBATT:**
❌ Artikler om generelt samme tema (f.eks. flere om "Trump" eller "klima")
❌ Artikler som tilfeldigvis bruker samme ord, men diskuterer ulike saker
❌ Artikler spredt over lang tid
❌ Artikler som ikke refererer til hverandre

**EKSEMPEL 1 - REELL DEBATT med direkte respons:**
✅ Person A: "Husmødre er tilbake - og det er problematisk"
✅ Person B (3 dager senere): "Nei, unge kvinner har rett til å velge"
✅ Person C (5 dager senere): "Prisen for å velge annerledes"
→ Dette er en REELL debatt - artikler svarer på hverandre

**EKSEMPEL 2 - REELL DEBATT med ulike vinklinger og ulike ord:**
✅ 15. okt NRK: "Nå vil alle ta oppgjør med sløsinga"
✅ 18. okt NRK: "Vi kaster penger"
✅ 19. okt VG: "APs løftebrudd - de lovet gratis ferge"
✅ 19. okt VG: "Klart de måtte legge seg flate"
✅ 20. okt NRK: "Ubegripelig selvskading" (om budsjettbløffen)
→ Dette ER samme debatt selv om de bruker HELT ULIKE ORD!
→ "sløsing", "løftebrudd", "budsjettbløff", "selvskading" = SAMME SAK
→ Alle handler om: Regjeringens budsjettproblemer og APs brutte løfter
→ Publisert over 5 dager (15-20 okt) - helt normalt for en debatt

**EKSEMPEL 3 - IKKE DEBATT (bare tema):**
❌ Artikkel 1: "Klimapolitikk og elbiler"
❌ Artikkel 2: "Klimaendringer i Norge"
❌ Artikkel 3: "Plast i havet"
→ Dette er bare 3 klima-relaterte artikler, IKKE en debatt
→ De diskuterer ULIKE saker (elbil, klima, plast)

---

**ARTIKLER TIL ANALYSE:**

${articleSummaries.map(a => `
[${a.id}] ${a.date} | ${a.source}
TITTEL: "${a.title}"

INNHOLD:
${a.content.substring(0, 800)}
${a.content.length > 800 ? '...' : ''}
`).join('\n---\n')}

---

**OPPGAVE:**

Identifiser kun 1-4 REELLE debatter (hvis det finnes noen).

**VIKTIG:** Artikler kan være del av samme debatt selv om de bruker HELT ULIKE ORD!

Eksempler på ulike ord for SAMME sak:
- "løftebrudd", "budsjettbløff", "sløsing", "selvskading" → SAMME politiske skandale
- "husmødre", "tradwives", "husmorhæren", "kjønnsroller" → SAMME sosialt fenomen

Krav for at artikler skal grupperes sammen:
- Diskuterer samme KONKRETE HENDELSE eller SAK (f.eks. "APs budsjettskandal", "tradwives-bevegelsen")
- Publisert innen 7-14 dager (4-6 dager mellom artikler er helt normalt)
- Samme overordnede kontekst (politisk skandale, sosial bevegelse, etc.)

Vær STRENG på at det må være en spesifikk hendelse/sak, men VELDIG ÅPEN for ulike vinklinger, ordvalg og perspektiver!

For hver debatt du finner:
1. Forklar hvorfor det er en REELL debatt om en SPESIFIKK sak
2. Identifiser trigger-artikkelen (den som starter/introduserer saken)
3. Forklar hvordan andre artikler enten responderer ELLER diskuterer samme sak fra andre vinkler
4. Vis at artiklene er tett i tid

Returner JSON (INGEN annen tekst):
{
  "debates": [
    {
      "title": "Kort, spesifikk tittel (maks 50 tegn)",
      "description": "Hva debatten handler om",
      "theme": "hovedtema",
      "eventContext": "Hvilken HENDELSE eller SAK i virkeligheten artiklene diskuterer (1-2 setninger)",
      "eventDate": "YYYY-MM-DD (estimert dato for når hendelsen skjedde)",
      "articleIds": [0, 3, 7],
      "reasoning": "DETALJERT forklaring på hvorfor dette er en REELL debatt",
      "debateScore": 8
    }
  ]
}

**VIKTIG om eventContext:**
- Beskriv den FAKTISKE hendelsen/saken som utløste debatten
- Eksempel: "AP la frem statsbudsjett 14. oktober med kutt i gratis ferge til tross for valgløfter"
- Ikke bare si "debatt om budsjett", men HVILKEN konkret hendelse
- Hvis hendelsen ikke er tydelig fra artiklene, skriv "Debatt om [tema]"

debateScore (1-10):
- 9-10: Klar hendelse + eksplisitte responser
- 7-8: God debatt om spesifikk sak
- 5-6: Mulig debatt, litt usikker
- 1-4: Tvil, sannsynligvis bare tema

Returner kun debatter med score ≥ 7.`;

    console.log(`📤 Sender ${batchSize} artikler til Claude for analyse...`);

    try {
        const response = await callClaude(prompt);

        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.error('❌ Kunne ikke finne JSON i respons');
            return [];
        }

        const result = JSON.parse(jsonMatch[0]);
        console.log(`✅ Claude fant ${result.debates?.length || 0} REELLE debatter\n`);

        if (!result.debates) {
            return [];
        }

        // Map tilbake til artikler
        return result.debates
            .filter(d => d.debateScore >= 7) // Kun high-quality debates
            .map(debate => ({
                ...debate,
                articles: debate.articleIds.map(id => articles[id]).filter(Boolean)
            }));

    } catch (error) {
        console.error('❌ Feil ved Claude-analyse:', error.message);
        return [];
    }
}

/**
 * Hoved-funksjonen
 */
async function detectDebatesV2() {
    console.log('═══════════════════════════════════════');
    console.log('  🧠 CLAUDE DEBATT-DETEKTOR V2');
    console.log('  Strengere krav + fullt innhold');
    console.log('═══════════════════════════════════════\n');

    if (!ANTHROPIC_API_KEY) {
        console.error('❌ ANTHROPIC_API_KEY er ikke satt!');
        process.exit(1);
    }

    // Last artikler
    const raw = await fs.readFile('./scraped-archives.json', 'utf-8');
    const data = JSON.parse(raw);

    console.log(`📰 Lastet ${data.articles.length} artikler\n`);

    // Filtrer bort Aftenposten (betalingsmur)
    const freeArticles = data.articles.filter(a => a.source !== 'Aftenposten');
    console.log(`✂️  Fjernet ${data.articles.length - freeArticles.length} Aftenposten-artikler (betalingsmur)`);
    console.log(`📖 ${freeArticles.length} artikler gjenstår (NRK, VG, Klassekampen)\n`);

    // Hent fullt innhold for artikler (alle de nyeste for best mulig dekning)
    const recentArticles = freeArticles
        .sort((a, b) => new Date(b.date) - new Date(a.date));

    console.log('📥 Henter fullt innhold fra artikler...');
    for (const article of recentArticles) {
        console.log(`   - ${article.title.substring(0, 60)}...`);
        article.fullContent = await fetchFullArticle(article.url, article.source);
        await new Promise(resolve => setTimeout(resolve, 500)); // Rate limiting
    }

    console.log(`✅ Hentet innhold fra ${recentArticles.length} artikler\n`);

    // Analyser ALLE artikler sammen for bedre cross-referencing
    console.log('\n📦 Analyserer alle artikler i én batch for best mulig kontekst...\n');
    const allDebates = await analyzeArticleBatch(recentArticles, recentArticles.length);

    console.log('\n═══════════════════════════════════════');
    console.log(`✅ Totalt ${allDebates.length} REELLE debatter identifisert`);
    console.log('═══════════════════════════════════════\n');

    // Vis resultater
    console.log('📋 IDENTIFISERTE DEBATTER:\n');
    allDebates.forEach((debate, i) => {
        console.log(`${i + 1}. ${debate.title} (Score: ${debate.debateScore}/10)`);
        console.log(`   Tema: ${debate.theme}`);
        console.log(`   Artikler: ${debate.articles.length}`);
        console.log(`   Hendelse: "${debate.eventContext || 'N/A'}"`);
        console.log(`   Dato: ${debate.eventDate || 'Ukjent'}`);
        console.log(`   Begrunnelse: ${debate.reasoning}\n`);
    });

    // Lagre resultat
    const output = {
        detectedAt: new Date().toISOString(),
        method: 'Claude 3.5 Haiku v2 (med hendelseskontekst)',
        totalDebates: allDebates.length,
        debates: allDebates.map(d => ({
            title: d.title,
            description: d.description,
            theme: d.theme,
            summary: `${d.articles.length} artikler diskuterer ${d.theme}`,
            debateScore: d.debateScore,
            eventContext: d.eventContext || null,
            eventDate: d.eventDate || null,
            keywords: [],
            articles: d.articles.map(a => ({
                title: a.title,
                url: a.url,
                source: a.source,
                date: a.date
            })),
            reasoning: d.reasoning
        }))
    };

    await fs.writeFile('./claude-detected-debates-v2.json', JSON.stringify(output, null, 2));
    console.log(`💾 Lagret til claude-detected-debates-v2.json\n`);

    return allDebates;
}

if (require.main === module) {
    detectDebatesV2()
        .then(() => {
            console.log('🎉 Ferdig!\n');
            process.exit(0);
        })
        .catch(err => {
            console.error('❌ Fatal error:', err);
            process.exit(1);
        });
}

module.exports = { detectDebatesV2 };
