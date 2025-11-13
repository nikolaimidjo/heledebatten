/**
 * Migration Script: JSON → SQLite Database
 *
 * This script:
 * 1. Initializes the new SQLite database
 * 2. Migrates existing debates.json data
 * 3. Validates the migration
 */

const db = require('./database');
const path = require('path');

async function migrate() {
    console.log('═══════════════════════════════════════');
    console.log('  📦 MIGRATING TO DATABASE');
    console.log('═══════════════════════════════════════\n');

    try {
        // Step 1: Initialize database
        console.log('Step 1: Initializing database...');
        await db.initializeDatabase();
        console.log('✅ Database initialized\n');

        // Step 2: Check if debates.json exists
        const debatesJsonPath = path.join(__dirname, 'debates.json');
        const fs = require('fs').promises;

        let hasOldData = false;
        try {
            await fs.access(debatesJsonPath);
            hasOldData = true;
        } catch {
            console.log('ℹ️  No existing debates.json found - starting fresh\n');
        }

        // Step 3: Migrate if old data exists
        if (hasOldData) {
            console.log('Step 2: Migrating debates.json...');
            const result = await db.migrateFromJSON(debatesJsonPath);
            console.log(`✅ Migrated ${result.debates} debates and ${result.articles} articles\n`);

            // Step 4: Validate migration
            console.log('Step 3: Validating migration...');
            const debates = await db.getActiveDebates();
            console.log(`   Found ${debates.length} active debates in database`);

            for (const debate of debates.slice(0, 3)) {
                const articles = await db.getDebateArticles(debate.id);
                console.log(`   - "${debate.title}": ${articles.length} articles`);
            }

            console.log('\n✅ Migration validated\n');

            // Step 5: Backup old file
            const backupPath = path.join(__dirname, 'debates.json.backup');
            await fs.copyFile(debatesJsonPath, backupPath);
            console.log(`💾 Backed up debates.json to debates.json.backup\n`);
        } else {
            console.log('ℹ️  No migration needed - database is empty and ready for use\n');
        }

        console.log('═══════════════════════════════════════');
        console.log('  ✅ MIGRATION COMPLETE');
        console.log('═══════════════════════════════════════\n');

        console.log('Next steps:');
        console.log('1. Run: node scrape-and-cluster.js (to populate with articles)');
        console.log('2. Check: debates.db (SQLite database file)');
        console.log('3. Admin: http://localhost:3000/admin.html (after starting server)\n');

        process.exit(0);

    } catch (error) {
        console.error('\n❌ Migration failed:', error);
        process.exit(1);
    }
}

// Run migration
if (require.main === module) {
    migrate();
}

module.exports = { migrate };
