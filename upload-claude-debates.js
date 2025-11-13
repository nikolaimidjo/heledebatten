/**
 * Last opp Claude-identifiserte debatter til systemet
 */

const fetch = require('node-fetch');
const fs = require('fs').promises;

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

async function uploadClaudeDebates() {
    console.log('═══════════════════════════════════════');
    console.log('  📤 LAST OPP CLAUDE-DEBATTER');
    console.log('═══════════════════════════════════════\n');

    // Last Claude-detekterte debatter
    const raw = await fs.readFile('./claude-detected-debates.json', 'utf-8');
    const data = JSON.parse(raw);

    console.log(`Fant ${data.totalDebates} debatter fra Claude\n`);

    let successCount = 0;
    let errorCount = 0;

    for (const debate of data.debates) {
        console.log(`📝 Oppretter: "${debate.title}"`);
        console.log(`   💡 ${debate.description.substring(0, 80)}...`);
        console.log(`   📊 ${debate.articles.length} artikler`);

        const debateData = {
            title: debate.title,
            description: debate.description,
            summary: debate.summary,
            keywords: debate.keywords || [],
            tags: [debate.theme] // Bruk theme som tag
        };

        const result = await createDebate(debateData);

        if (result.success) {
            console.log(`   ✅ ID: ${result.debateId}`);
            successCount++;
        } else {
            console.log(`   ❌ Feil: ${result.error}`);
            errorCount++;
        }

        console.log('');

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 100));
    }

    console.log('═══════════════════════════════════════');
    console.log(`✅ ${successCount} debatter opprettet`);
    console.log(`❌ ${errorCount} feilet`);
    console.log('═══════════════════════════════════════\n');

    // Vis noen eksempler
    console.log('📋 EKSEMPLER PÅ OPPRETTEDE DEBATTER:\n');
    data.debates.slice(0, 5).forEach((debate, i) => {
        console.log(`${i + 1}. ${debate.title}`);
        console.log(`   Tema: ${debate.theme}`);
        console.log(`   Artikler: ${debate.articles.map(a => `"${a.title}"`).join(', ').substring(0, 100)}...\n`);
    });
}

uploadClaudeDebates()
    .then(() => {
        console.log('🎉 Ferdig!\n');
        process.exit(0);
    })
    .catch(err => {
        console.error('Fatal error:', err);
        process.exit(1);
    });
