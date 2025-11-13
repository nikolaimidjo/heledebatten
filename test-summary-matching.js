/**
 * Retrospective Test: Summary-Based Matching
 *
 * Tests whether summary-based matching can reproduce the existing
 * article-to-debate assignments.
 *
 * Methodology:
 * 1. Take articles already assigned to debates
 * 2. Ask Claude to match them using ONLY debate summaries
 * 3. Compare results with actual assignments
 * 4. Report accuracy metrics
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
            max_tokens: 4000,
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

async function testSummaryMatching(db) {
    console.log('═══════════════════════════════════════');
    console.log('  🧪 TESTING SUMMARY-BASED MATCHING');
    console.log('═══════════════════════════════════════\n');

    // Get debates with summaries
    const debates = await query(db, `
        SELECT id, title, event_context, event_date, debate_summary,
               key_perspectives, representative_article_ids
        FROM debates
        WHERE status = 'active' AND debate_summary IS NOT NULL
        ORDER BY created_at DESC
    `);

    console.log(`Loaded ${debates.length} debates with summaries\n`);

    // Get articles assigned to debates (ground truth)
    const assignedArticles = await query(db, `
        SELECT a.id, a.title, a.content, a.excerpt, a.published_at,
               da.debate_id, d.title as debate_title
        FROM articles a
        JOIN debate_articles da ON da.article_id = a.id
        JOIN debates d ON d.id = da.debate_id
        WHERE d.status = 'active'
        ORDER BY RANDOM()
        LIMIT 30
    `);

    console.log(`Testing with ${assignedArticles.length} articles\n`);

    // Test each article batch
    const BATCH_SIZE = 10;
    let totalTests = 0;
    let correctMatches = 0;
    let incorrectMatches = 0;
    let noMatches = 0;

    for (let i = 0; i < assignedArticles.length; i += BATCH_SIZE) {
        const batch = assignedArticles.slice(i, i + BATCH_SIZE);

        console.log(`\n📦 Testing batch ${Math.floor(i/BATCH_SIZE) + 1}/${Math.ceil(assignedArticles.length/BATCH_SIZE)} (${batch.length} articles)...\n`);

        // Create prompt with summaries
        const prompt = `Du er en ekspert på norske samfunnsdebatter. Du får:

1. ${batch.length} artikler som skal matches til debatter
2. ${debates.length} eksisterende debatter (med sammendrag)

Din oppgave er å bestemme hvilke artikler som hører til hvilke debatter.

---

**EKSISTERENDE DEBATTER (med sammendrag):**

${debates.map((d, i) => {
    const perspectives = d.key_perspectives ? JSON.parse(d.key_perspectives) : [];
    return `
[DEBATT ${i}]
ID: ${d.id}
Tittel: "${d.title}"
Hendelse: ${d.event_context}
Dato: ${d.event_date}

Sammendrag:
${d.debate_summary}

Hovedperspektiver: ${perspectives.join(', ')}
`;
}).join('\n---\n')}

---

**ARTIKLER SOM SKAL MATCHES:**

${batch.map((a, i) => `
[ARTIKKEL ${i}]
ID: ${a.id}
Dato: ${a.published_at.substring(0, 10)}
Tittel: "${a.title}"
Innhold (første 1200 tegn):
${a.content?.substring(0, 1200) || a.excerpt || 'Ingen innhold'}
`).join('\n---\n')}

---

**MATCHING-REGLER:**

1. Match artikkel til debatt BARE hvis den diskuterer SAMME spesifikke hendelse
2. Hendelsen må være KONKRET og DATERBAR (HVEM gjorde/sa HVA, NÅR)
3. Artikkel kan matche SELV OM den diskuterer flere ting
4. Hvis artikkel ikke passer til noen debatt → merk som "no_match"

**OUTPUT FORMAT (JSON):**

{
  "matches": [
    {
      "articleIndex": 0,
      "articleId": 123,
      "debateIndex": 2,
      "debateId": 456,
      "confidence": 0.90,
      "reasoning": "Kort forklaring"
    }
  ],
  "noMatches": [1, 3, 5]
}

**VIKTIG:** Returner KUN JSON, ingen annen tekst.`;

        try {
            const response = await callClaude(prompt);

            // Extract JSON
            let jsonText = response;
            const codeBlockMatch = response.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
            if (codeBlockMatch) {
                jsonText = codeBlockMatch[1];
            } else {
                const jsonMatch = response.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    jsonText = jsonMatch[0];
                }
            }

            const result = JSON.parse(jsonText);

            // Compare with ground truth
            for (let j = 0; j < batch.length; j++) {
                const article = batch[j];
                const actualDebateId = article.debate_id;

                // Find predicted match for this article
                const predictedMatch = result.matches?.find(m => m.articleIndex === j);

                totalTests++;

                if (predictedMatch) {
                    if (predictedMatch.debateId === actualDebateId) {
                        correctMatches++;
                        console.log(`   ✅ "${article.title.substring(0, 50)}..." → Correct (${article.debate_title})`);
                    } else {
                        incorrectMatches++;
                        const predictedDebate = debates.find(d => d.id === predictedMatch.debateId);
                        console.log(`   ❌ "${article.title.substring(0, 50)}..." → Wrong`);
                        console.log(`      Actual: ${article.debate_title}`);
                        console.log(`      Predicted: ${predictedDebate?.title || 'Unknown'}`);
                        console.log(`      Reason: ${predictedMatch.reasoning}`);
                    }
                } else if (result.noMatches?.includes(j)) {
                    noMatches++;
                    console.log(`   ⚠️  "${article.title.substring(0, 50)}..." → No match (should be: ${article.debate_title})`);
                } else {
                    noMatches++;
                    console.log(`   ⚠️  "${article.title.substring(0, 50)}..." → Missing in response`);
                }
            }

            await sleep(2000); // Rate limiting

        } catch (err) {
            console.error(`   ❌ Error processing batch: ${err.message}`);
        }
    }

    // Calculate metrics
    const accuracy = correctMatches / totalTests;
    const precisionIfMatched = correctMatches / (correctMatches + incorrectMatches);
    const recall = correctMatches / totalTests;

    console.log('\n═══════════════════════════════════════');
    console.log('  📊 TEST RESULTS');
    console.log('═══════════════════════════════════════\n');
    console.log(`Total articles tested: ${totalTests}`);
    console.log(`Correct matches: ${correctMatches} (${(accuracy * 100).toFixed(1)}%)`);
    console.log(`Incorrect matches: ${incorrectMatches} (${(incorrectMatches/totalTests * 100).toFixed(1)}%)`);
    console.log(`No matches: ${noMatches} (${(noMatches/totalTests * 100).toFixed(1)}%)`);
    console.log();
    console.log(`Accuracy (correct/total): ${(accuracy * 100).toFixed(1)}%`);
    console.log(`Precision (correct/attempted): ${(precisionIfMatched * 100).toFixed(1)}%`);
    console.log(`Recall: ${(recall * 100).toFixed(1)}%`);
    console.log();

    // Interpretation
    console.log('📋 INTERPRETATION:\n');
    if (accuracy >= 0.80) {
        console.log('✅ EXCELLENT: Summary-based matching achieves ≥80% accuracy');
        console.log('   → Safe to proceed with implementation');
    } else if (accuracy >= 0.65) {
        console.log('⚠️  GOOD: Summary-based matching achieves 65-80% accuracy');
        console.log('   → Consider hybrid approach or further optimization');
    } else if (accuracy >= 0.50) {
        console.log('⚠️  MODERATE: Summary-based matching achieves 50-65% accuracy');
        console.log('   → Recommend hybrid approach (summaries for filtering, full context for matching)');
    } else {
        console.log('❌ POOR: Summary-based matching achieves <50% accuracy');
        console.log('   → Summaries alone are insufficient, stick with window-based approach');
    }

    console.log();
}

async function main() {
    const db = new sqlite3.Database(DB_PATH);

    try {
        await testSummaryMatching(db);
    } catch (err) {
        console.error('\n❌ Test failed:', err);
        process.exit(1);
    } finally {
        db.close();
    }
}

main();
