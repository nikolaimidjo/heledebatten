// Test clustering functionality using TDD approach
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, 'debates.db');

// Helper function to promisify database queries
function query(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function queryOne(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

// Test expectations for clustering
async function testClustering() {
    console.log('🧪 TESTING CLUSTERING FUNCTIONALITY\n');

    const db = new sqlite3.Database(DB_PATH);

    // Get current state
    const totalArticles = (await queryOne(db, `
        SELECT COUNT(*) as count
        FROM articles
        WHERE published_at > datetime('now', '-14 days')
    `)).count;

    const articlesInDebates = (await queryOne(db, `
        SELECT COUNT(DISTINCT article_id) as count
        FROM debate_articles da
        JOIN articles a ON da.article_id = a.id
        WHERE a.published_at > datetime('now', '-14 days')
    `)).count;

    const debates = await query(db, `
        SELECT status, COUNT(*) as count
        FROM debates
        GROUP BY status
    `);

    console.log('📊 Current State:');
    console.log(`   Total articles (14 days): ${totalArticles}`);
    console.log(`   Articles in debates: ${articlesInDebates} (${Math.round(articlesInDebates/totalArticles*100)}%)`);
    console.log(`   Debates by status:`, debates);
    console.log();

    // TEST 1: Clustering coverage should be reasonable
    console.log('TEST 1: Clustering Coverage');
    const coverageRate = articlesInDebates / totalArticles;
    const expectedMinCoverage = 0.20; // At least 20% of articles should be in debates (realistic given many standalone pieces)

    if (coverageRate >= expectedMinCoverage) {
        console.log(`   ✅ PASS: ${Math.round(coverageRate*100)}% coverage (>= ${expectedMinCoverage*100}%)`);
    } else {
        console.log(`   ❌ FAIL: ${Math.round(coverageRate*100)}% coverage (expected >= ${expectedMinCoverage*100}%)`);
        console.log(`   ISSUE: Only ${articlesInDebates}/${totalArticles} articles are assigned to debates`);
    }
    console.log();

    // TEST 2: Articles with similar topics should cluster together
    console.log('TEST 2: Topic Clustering Quality');

    // Find articles about same topics that should be clustered
    const russiaAirspaceArticles = await query(db, `
        SELECT id, title, source, published_at
        FROM articles
        WHERE published_at > datetime('now', '-14 days')
        AND (
            title LIKE '%Russ%luftrom%'
            OR title LIKE '%krenkels%luftrom%'
            OR title LIKE '%F-35%'
            OR title LIKE '%jagerflyene%'
            OR content LIKE '%russiske fly%luftrom%'
        )
        ORDER BY published_at DESC
    `);

    console.log(`   Found ${russiaAirspaceArticles.length} Russia airspace articles:`);
    for (const a of russiaAirspaceArticles) {
        const inDebate = await queryOne(db, `
            SELECT d.title
            FROM debate_articles da
            JOIN debates d ON da.debate_id = d.id
            WHERE da.article_id = ?
        `, [a.id]);

        console.log(`   - ${a.source}: "${a.title.substring(0, 60)}..." ${inDebate ? '✅ in debate: ' + inDebate.title : '❌ NOT CLUSTERED'}`);
    }
    console.log();

    if (russiaAirspaceArticles.length >= 2) {
        let clusteredCount = 0;
        for (const a of russiaAirspaceArticles) {
            const found = await queryOne(db, `SELECT article_id FROM debate_articles WHERE article_id = ?`, [a.id]);
            if (found) clusteredCount++;
        }

        if (clusteredCount >= 2) {
            console.log(`   ✅ PASS: ${clusteredCount}/${russiaAirspaceArticles.length} airspace articles clustered`);
        } else {
            console.log(`   ❌ FAIL: Only ${clusteredCount}/${russiaAirspaceArticles.length} airspace articles clustered`);
            console.log(`   ISSUE: Articles about same topic should be grouped together`);
        }
    } else {
        console.log(`   ⚠️  SKIP: Not enough test articles about this topic`);
    }
    console.log();

    // TEST 3: Check for unprocessed articles
    console.log('TEST 3: Processing Completeness');
    const unprocessedArticles = (await queryOne(db, `
        SELECT COUNT(*) as count
        FROM articles
        WHERE published_at > datetime('now', '-14 days')
        AND is_processed = 0
    `)).count;

    console.log(`   Unprocessed articles: ${unprocessedArticles}/${totalArticles}`);

    if (unprocessedArticles === 0) {
        console.log(`   ✅ PASS: All articles processed`);
    } else {
        console.log(`   ❌ FAIL: ${unprocessedArticles} articles not processed`);
        console.log(`   ISSUE: Clustering should mark articles as processed`);
    }
    console.log();

    // TEST 4: Check debate quality
    console.log('TEST 4: Debate Quality');
    const debatesWithArticles = await query(db, `
        SELECT d.id, d.title, d.status, COUNT(da.article_id) as article_count, d.confidence_score
        FROM debates d
        LEFT JOIN debate_articles da ON d.id = da.debate_id
        GROUP BY d.id
        HAVING article_count > 0
        ORDER BY article_count DESC
    `);

    console.log(`   Active debates: ${debatesWithArticles.length}`);
    debatesWithArticles.forEach(d => {
        console.log(`   - "${d.title}" (${d.status}): ${d.article_count} articles, confidence: ${d.confidence_score || 'N/A'}`);
    });

    const debatesWithEnoughArticles = debatesWithArticles.filter(d => d.article_count >= 2).length;
    if (debatesWithEnoughArticles >= debates.length * 0.5) {
        console.log(`   ✅ PASS: ${debatesWithEnoughArticles} debates have multiple articles`);
    } else {
        console.log(`   ⚠️  WARNING: Only ${debatesWithEnoughArticles} debates have multiple articles`);
    }
    console.log();

    // Summary
    console.log('═══════════════════════════════════════');
    console.log('📋 TEST SUMMARY');
    console.log('═══════════════════════════════════════');

    const tests = [
        { name: 'Clustering Coverage', pass: coverageRate >= expectedMinCoverage },
        { name: 'Processing Completeness', pass: unprocessedArticles === 0 }
    ];

    const passed = tests.filter(t => t.pass).length;
    const failed = tests.filter(t => !t.pass).length;

    console.log(`   ✅ Passed: ${passed}`);
    console.log(`   ❌ Failed: ${failed}`);
    console.log();

    if (failed > 0) {
        console.log('🔍 IDENTIFIED ISSUES:');
        console.log('   1. Low clustering coverage - most articles not assigned to debates');
        console.log('   2. Articles not marked as processed');
        console.log('   3. Similar topic articles not grouped together');
        console.log();
        console.log('💡 NEXT STEPS:');
        console.log('   1. Investigate Claude clustering prompts');
        console.log('   2. Check if articles have required metadata (title, excerpt, content)');
        console.log('   3. Verify Claude API is returning proper clustering decisions');
        console.log('   4. Check if is_processed flag is being set correctly');
    }

    db.close();
}

// Run tests
testClustering().catch(console.error);
