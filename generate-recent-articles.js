/**
 * Generate Recent Articles Stream
 *
 * Creates a JSON file with the most recent debate articles from the last 48 hours.
 * Includes debate indicators for articles that are part of published debates.
 */

const db = require('./database');
const fs = require('fs');
const path = require('path');

function getRelativeTime(publishedAt) {
    if (!publishedAt) return 'Nylig';

    const now = new Date();
    const published = new Date(publishedAt);
    const diffMs = now - published;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) {
        return `${diffMins}m`;
    } else if (diffHours < 24) {
        return `${diffHours}t`;
    } else if (diffDays === 1) {
        return '1d';
    } else {
        return `${diffDays}d`;
    }
}

async function generateRecentArticles() {
    console.log('\n📰 Generating recent articles stream...\n');

    await db.initializeDatabase();

    // Get the 100 most recent articles with debate information
    const articles = await db.getAll(`
        SELECT
            a.id,
            a.title,
            a.author,
            a.excerpt,
            a.source,
            a.published_at,
            a.url,
            d.id as debate_id,
            d.title as debate_title
        FROM articles a
        LEFT JOIN debate_articles da ON a.id = da.article_id
        LEFT JOIN debates d ON da.debate_id = d.id AND d.is_published = 1
        ORDER BY a.published_at DESC
        LIMIT 100
    `);

    console.log(`   Found ${articles.length} most recent articles\n`);

    // Format articles for frontend
    const formattedArticles = articles.map(article => ({
        id: article.id,
        title: article.title,
        author: article.author,
        summary: article.excerpt,
        source: article.source,
        publishedAt: article.published_at,
        relativeTime: getRelativeTime(article.published_at),
        url: article.url,
        debate: article.debate_id ? {
            id: article.debate_id,
            title: article.debate_title
        } : null
    }));

    const output = {
        generated: new Date().toISOString(),
        articles: formattedArticles
    };

    // Write to public JSON file
    const outputPath = path.join(__dirname, 'recent-articles.json');
    fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));

    console.log(`✅ Generated recent-articles.json with ${formattedArticles.length} articles`);

    // Show preview
    console.log('\n📋 Preview:\n');
    formattedArticles.slice(0, 5).forEach(article => {
        console.log(`   ${article.source} • ${article.relativeTime}`);
        console.log(`   ${article.title.substring(0, 50)}...`);
        console.log(`   ${article.author || 'Ukjent forfatter'}`);
        if (article.debate) {
            console.log(`   [📊 ${article.debate.title}]`);
        }
        console.log('');
    });

    console.log('✅ Done!\n');
}

if (require.main === module) {
    generateRecentArticles()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('❌ Error:', err);
            process.exit(1);
        });
}

module.exports = { generateRecentArticles };
