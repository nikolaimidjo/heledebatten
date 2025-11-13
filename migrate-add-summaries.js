/**
 * Database Migration: Add Summary Columns
 *
 * Adds columns for debate summaries without breaking existing functionality.
 * Safe to run multiple times (uses IF NOT EXISTS).
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, 'debates.db');

async function migrate() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH);

        console.log('🔄 Running database migration...\n');

        db.serialize(() => {
            // Add summary columns (backwards compatible - all nullable)
            const migrations = [
                {
                    name: 'debate_summary',
                    sql: `ALTER TABLE debates ADD COLUMN debate_summary TEXT`
                },
                {
                    name: 'key_perspectives',
                    sql: `ALTER TABLE debates ADD COLUMN key_perspectives TEXT`
                },
                {
                    name: 'representative_article_ids',
                    sql: `ALTER TABLE debates ADD COLUMN representative_article_ids TEXT`
                },
                {
                    name: 'last_summary_update',
                    sql: `ALTER TABLE debates ADD COLUMN last_summary_update TIMESTAMP`
                },
                {
                    name: 'articles_since_summary',
                    sql: `ALTER TABLE debates ADD COLUMN articles_since_summary INTEGER DEFAULT 0`
                }
            ];

            let completed = 0;
            let errors = 0;

            migrations.forEach((migration) => {
                db.run(migration.sql, (err) => {
                    if (err) {
                        // Column might already exist - that's fine
                        if (err.message.includes('duplicate column')) {
                            console.log(`   ℹ️  Column '${migration.name}' already exists (skipped)`);
                        } else {
                            console.error(`   ❌ Error adding '${migration.name}': ${err.message}`);
                            errors++;
                        }
                    } else {
                        console.log(`   ✅ Added column '${migration.name}'`);
                    }

                    completed++;

                    if (completed === migrations.length) {
                        db.close();

                        console.log('\n═══════════════════════════════════════');
                        if (errors === 0) {
                            console.log('✅ MIGRATION COMPLETE');
                            console.log('═══════════════════════════════════════\n');
                            console.log('The old clustering system still works exactly as before.');
                            console.log('New columns are ready for summary-based clustering.\n');
                            resolve();
                        } else {
                            console.log('⚠️  MIGRATION COMPLETED WITH ERRORS');
                            console.log('═══════════════════════════════════════\n');
                            reject(new Error(`${errors} migration(s) failed`));
                        }
                    }
                });
            });
        });
    });
}

// Run migration
migrate()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error('\n❌ Migration failed:', err.message);
        process.exit(1);
    });
