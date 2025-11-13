/**
 * Script for å opprette seed-debatter basert på faktiske norske debatter
 * Kjør med: node seed-debates.js
 */

const fetch = require('node-fetch');

const DEBATES_TO_CREATE = [
    {
        title: "Likestilling i hjemmet",
        description: "Debatten om kvinners doble arbeidsbyrde, hjemmearbeid og sykefravær",
        summary: "En pågående debatt om hvorfor kvinner sykemeldes dobbelt så ofte som menn, og kvinners rolle som 'familiens prosjektleder' som tar ansvar for husarbeid, barnepass og koordinering på toppen av yrkesarbeid.",
        keywords: ["likestilling", "hjemmearbeid", "kvinne", "mann", "familie", "prosjektleder", "sykefravær", "dobbeltarbeid", "husarbeid", "barnepass"],
        tags: ["likestilling", "familie", "helse"]
    },
    {
        title: "Barn og naturopplevelser",
        description: "Diskusjonen om barns tilgang til natur og betydningen av naturopplevelser",
        summary: "En debatt om hvordan barn i dag vokser opp med mindre naturkontakt, og hva det betyr for deres utvikling når 'dyrene de er glad i bare er av plast og polyester'.",
        keywords: ["barn", "natur", "naturopplevelse", "barndom", "utendørs", "lek", "dyr", "miljø", "oppvekst"],
        tags: ["barn", "natur", "samfunn"]
    },
    {
        title: "Matsvinn og økonomi",
        description: "Debatten om matsvinn i norske husholdninger og økonomiske konsekvenser",
        summary: "Diskusjon om hvordan nordmenn kaster store mengder mat og penger, og hva det betyr for både privatøkonomi og miljø.",
        keywords: ["matsvinn", "økonomi", "kaste", "penger", "mat", "forbruk", "husholdning", "spare"],
        tags: ["økonomi", "miljø", "forbruk"]
    },
    {
        title: "Ytringsfrihet og teknologiselskaper",
        description: "Debatten om ytringsfrihets avhengighet av store teknologiselskaper",
        summary: "En pågående diskusjon om hvordan ytringsfrihet i dag er avhengig av beslutninger tatt av store teknologiselskaper som kontrollerer sosiale medier og digitale plattformer.",
        keywords: ["ytringsfrihet", "teknologi", "big tech", "facebook", "meta", "twitter", "x", "sensur", "sosiale medier", "plattform"],
        tags: ["medier", "teknologi", "politikk"]
    }
];

async function createDebates() {
    console.log('🌱 Starter oppretting av seed-debatter...\n');

    let successCount = 0;
    let errorCount = 0;

    for (const debate of DEBATES_TO_CREATE) {
        try {
            console.log(`📝 Oppretter: "${debate.title}"`);

            const response = await fetch('http://localhost:3000/api/admin/debates', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(debate)
            });

            const data = await response.json();

            if (data.success) {
                console.log(`   ✅ Opprettet med ID: ${data.debateId}`);
                successCount++;
            } else {
                console.log(`   ❌ Feil: ${data.error}`);
                errorCount++;
            }
        } catch (error) {
            console.log(`   ❌ Feil: ${error.message}`);
            errorCount++;
        }

        console.log('');
    }

    console.log('═══════════════════════════════════════');
    console.log(`✅ ${successCount} debatter opprettet`);
    console.log(`❌ ${errorCount} feilet`);
    console.log('═══════════════════════════════════════\n');
}

// Kjør scriptet
createDebates().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
