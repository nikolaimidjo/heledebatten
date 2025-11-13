/**
 * Generate Debate Summaries
 *
 * Creates rich summaries for all existing debates to be used
 * for summary-based clustering.
 */

require('dotenv').config({ override: true });

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fetch = require('node-fetch');

const DB_PATH = path.join(__dirname, 'debates.db');
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-3-5-haiku-20241022';

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function query(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function runQuery(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
            if (err) reject(err);
            else resolve(this);
        });
    });
}

async function callClaude(prompt) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
            model: CLAUDE_MODEL,
            max_tokens: 1000,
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

async function getDebateWithArticles(db, debateId) {
    const debate = (await query(db, `
        SELECT * FROM debates WHERE id = ?
    `, [debateId]))[0];

    const articles = await query(db, `
        SELECT a.id, a.title, a.author, a.excerpt, a.published_at
        FROM articles a
        JOIN debate_articles da ON da.article_id = a.id
        WHERE da.debate_id = ?
        ORDER BY a.published_at ASC
    `, [debateId]);

    return { ...debate, articles };
}

async function generateDebateSummary(db, debateId) {
    const debate = await getDebateWithArticles(db, debateId);

    if (debate.articles.length === 0) {
        console.log(`   ⚠️  Debate "${debate.title}" has no articles - skipping`);
        return null;
    }

    console.log(`\n📝 Generating summary for: "${debate.title}"`);
    console.log(`   Articles: ${debate.articles.length}`);
    console.log(`   Event: ${debate.event_context}`);

    // Generate debate summary
    const summaryPrompt = `Du skal lage et kort sammendrag av denne debatten for å hjelpe
matching av nye artikler til riktig debatt.

Debatt: "${debate.title}"
Utløsende hendelse: ${debate.event_context}
Dato: ${debate.event_date}

Artikler i debatten (${debate.articles.length} stk):
${debate.articles.map(a => `
- "${a.title}" av ${a.author || 'Ukjent'}
  ${a.excerpt || '(ingen sammendrag)'}
`).join('\n')}

Lag et sammendrag (200-300 ord) som inkluderer:
1. Hva som utløste debatten (konkret hendelse - HVEM gjorde/sa HVA og NÅR)
2. Hovedperspektivene som er representert i artiklene
3. Nøkkelpersoner/organisasjoner involvert
4. Hvordan debatten har utviklet seg (hvis synlig)

Skriv på norsk, som en nøytral oppsummering. Fokuser på KONKRETE DETALJER som vil hjelpe
å gjenkjenne om nye artikler handler om samme hendelse.`;

    const summary = await callClaude(summaryPrompt);
    console.log(`   ✅ Summary generated (${summary.length} chars)`);

    await sleep(1500); // Rate limiting

    // Extract key perspectives
    const perspectivesPrompt = `Basert på denne debatten:

${summary}

List 3-5 hovedperspektiver som JSON array (kun JSON, ingen annen tekst):
["perspektiv 1", "perspektiv 2", ...]

Eksempel: ["Kritikk fra kvinneorganisasjoner", "Støtte fra konservative kristne", "KrFs partipolitiske dilemma"]`;

    let perspectives = [];
    try {
        const perspectivesResponse = await callClaude(perspectivesPrompt);
        // Extract JSON from response
        const jsonMatch = perspectivesResponse.match(/\[[\s\S]*?\]/);
        if (jsonMatch) {
            perspectives = JSON.parse(jsonMatch[0]);
            console.log(`   ✅ Extracted ${perspectives.length} perspectives`);
        }
    } catch (err) {
        console.log(`   ⚠️  Could not extract perspectives: ${err.message}`);
    }

    await sleep(1500); // Rate limiting

    // Select representative articles (first, middle, last for diversity)
    const representativeIds = [];
    if (debate.articles.length >= 1) {
        representativeIds.push(debate.articles[0].id); // First article
    }
    if (debate.articles.length >= 3) {
        representativeIds.push(debate.articles[Math.floor(debate.articles.length / 2)].id); // Middle
    }
    if (debate.articles.length >= 2) {
        representativeIds.push(debate.articles[debate.articles.length - 1].id); // Last
    }

    // Update database
    await runQuery(db, `
        UPDATE debates
        SET debate_summary = ?,
            key_perspectives = ?,
            representative_article_ids = ?,
            last_summary_update = CURRENT_TIMESTAMP,
            articles_since_summary = 0
        WHERE id = ?
    `, [
        summary,
        JSON.stringify(perspectives),
        JSON.stringify(representativeIds),
        debateId
    ]);

    console.log(`   ✅ Saved to database`);

    return { summary, perspectives, representativeIds };
}

async function main() {
    console.log('═══════════════════════════════════════');
    console.log('  📚 GENERATING DEBATE SUMMARIES');
    console.log('═══════════════════════════════════════\n');

    const db = new sqlite3.Database(DB_PATH);

    try {
        // Get all debates with articles
        const debates = await query(db, `
            SELECT d.id, d.title, COUNT(da.article_id) as article_count
            FROM debates d
            LEFT JOIN debate_articles da ON d.id = da.debate_id
            WHERE d.status = 'active'
            GROUP BY d.id
            HAVING article_count >= 2
            ORDER BY d.created_at DESC
        `);

        console.log(`Found ${debates.length} active debates with 2+ articles\n`);

        let generated = 0;
        let skipped = 0;
        let errors = 0;

        for (const debate of debates) {
            try {
                const result = await generateDebateSummary(db, debate.id);
                if (result) {
                    generated++;
                } else {
                    skipped++;
                }
            } catch (err) {
                console.error(`   ❌ Error generating summary for "${debate.title}": ${err.message}`);
                errors++;
            }
        }

        console.log('\n═══════════════════════════════════════');
        console.log('  ✅ SUMMARY GENERATION COMPLETE');
        console.log('═══════════════════════════════════════\n');
        console.log(`   Generated: ${generated}`);
        console.log(`   Skipped: ${skipped}`);
        console.log(`   Errors: ${errors}\n`);

        // Show a sample summary
        if (generated > 0) {
            const sample = await query(db, `
                SELECT title, debate_summary, key_perspectives
                FROM debates
                WHERE debate_summary IS NOT NULL
                LIMIT 1
            `);

            if (sample.length > 0) {
                console.log('📄 Sample Summary:\n');
                console.log(`Debate: "${sample[0].title}"`);
                console.log(`\nSummary:\n${sample[0].debate_summary.substring(0, 300)}...\n`);
                console.log(`Perspectives: ${sample[0].key_perspectives}\n`);
            }
        }

    } catch (err) {
        console.error('\n❌ Generation failed:', err);
        process.exit(1);
    } finally {
        db.close();
    }
}

main();
