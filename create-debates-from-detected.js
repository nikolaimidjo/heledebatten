/**
 * Upload detected debates to the system via API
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

async function uploadDebates() {
    console.log('═══════════════════════════════════════');
    console.log('  📤 UPLOAD DETECTED DEBATES');
    console.log('═══════════════════════════════════════\n');

    // Load detected debates
    const raw = await fs.readFile('./detected-debates.json', 'utf-8');
    const data = JSON.parse(raw);

    console.log(`Found ${data.totalDebates} debates to upload\n`);

    // Also add the husmor debate manually (since automatic detection missed it)
    const manualDebates = [
        {
            title: "Tradwives og Husmor-debatten",
            description: "Debatten om unge kvinner som ønsker tradisjonelle roller og å være husmødre. Diskusjon om tradwife-bevegelsen og generasjonskonflikter.",
            summary: "4 artikler fra NRK Ytring diskuterer tradwives, husmødre og unge kvinner som velger tradisjonelle roller",
            keywords: ["tradwife", "husmødre", "kvinner", "tradisjonelle", "roller", "unge", "generasjon"],
            tags: ["samfunn", "likestilling"],
            triggerArticle: {
                title: "Provoserende husmødre",
                url: "https://www.nrk.no/ytring/provoserende-husmodre-1.17589987",
                date: "2025-09-30"
            }
        }
    ];

    const allDebates = [...data.debates, ...manualDebates];

    let successCount = 0;
    let errorCount = 0;

    for (const debate of allDebates) {
        console.log(`📝 Oppretter: "${debate.title}"`);
        console.log(`   💡 ${debate.description.substring(0, 100)}...`);

        const debateData = {
            title: debate.title,
            description: debate.description,
            summary: debate.summary,
            keywords: debate.keywords || [],
            tags: debate.tags || []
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
        await new Promise(resolve => setTimeout(resolve, 200));
    }

    console.log('═══════════════════════════════════════');
    console.log(`✅ ${successCount} debatter opprettet`);
    console.log(`❌ ${errorCount} feilet`);
    console.log('═══════════════════════════════════════\n');
}

// Run if called directly
if (require.main === module) {
    uploadDebates()
        .then(() => {
            console.log('🎉 Done!\n');
            process.exit(0);
        })
        .catch(err => {
            console.error('Fatal error:', err);
            process.exit(1);
        });
}

module.exports = { uploadDebates };
