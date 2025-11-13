require('dotenv').config({ override: true });
const fetch = require('node-fetch');
const db = require('./database');

async function cleanAuthorNames() {
    await db.initializeDatabase();

    const messyAuthors = await db.getAll(
        `SELECT id, title, author
         FROM articles
         WHERE author LIKE '%Redaktør%'
            OR author LIKE '%Journalist%'
            OR author LIKE '%Styremedlem%'
            OR author LIKE '%Kommentator%'
            OR LENGTH(author) > 40`
    );

    console.log(`\nFound ${messyAuthors.length} articles with messy author names\n`);

    for (const article of messyAuthors) {
        const prompt = `Extract only the person's full name (first and last name) from this text:

"${article.author}"

Return ONLY the name, nothing else. Examples:
- Input: "Hanne SkartveitRedaktørOm Hanne..." → Output: Hanne Skartveit
- Input: "Eivind Bulie – Journalist" → Output: Eivind Bulie
- Input: "Rania LouhibiStyremedlem..." → Output: Rania Louhibi`;

        try {
            const response = await fetch('https://api.anthropic.com/v1/messages', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': process.env.ANTHROPIC_API_KEY,
                    'anthropic-version': '2023-06-01'
                },
                body: JSON.stringify({
                    model: 'claude-3-5-haiku-20241022',
                    max_tokens: 100,
                    messages: [{ role: 'user', content: prompt }]
                })
            });

            if (!response.ok) {
                console.error(`⚠️  API error for ${article.title}`);
                continue;
            }

            const data = await response.json();
            const cleanName = data.content[0].text.trim();

            if (cleanName && cleanName.length < 50 && cleanName.split(' ').length >= 2) {
                await db.runQuery('UPDATE articles SET author = ? WHERE id = ?', [cleanName, article.id]);
                console.log(`✅ ${article.author.substring(0, 40)}... → ${cleanName}`);
            } else {
                console.log(`⚠️  Skipped: ${article.author.substring(0, 40)}...`);
            }
        } catch (error) {
            console.error(`❌ Error processing ${article.title}: ${error.message}`);
        }

        await new Promise(r => setTimeout(r, 500));
    }

    console.log(`\n✅ Done cleaning ${messyAuthors.length} author names\n`);
    process.exit(0);
}

cleanAuthorNames();
