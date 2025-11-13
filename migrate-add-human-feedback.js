/**
 * Database Migration: Add Human Feedback Columns
 *
 * Adds columns for human review/approval workflow
 * Safe to run multiple times (uses IF NOT EXISTS pattern)
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, 'debates.db');

async function migrate() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH);

        console.log('🔄 Running database migration...\n');

        db.serialize(() => {
            const migrations = [
                {
                    name: 'human_verdict',
                    sql: `ALTER TABLE debates ADD COLUMN human_verdict TEXT CHECK(human_verdict IN ('approved', 'rejected', NULL))`
                },
                {
                    name: 'rejection_reason',
                    sql: `ALTER TABLE debates ADD COLUMN rejection_reason TEXT CHECK(rejection_reason IN ('no_trigger', 'vague_theme', 'unrelated_articles', 'duplicate', 'other', NULL))`
                },
                {
                    name: 'reviewed_at',
                    sql: `ALTER TABLE debates ADD COLUMN reviewed_at TIMESTAMP`
                },
                {
                    name: 'reviewed_by',
                    sql: `ALTER TABLE debates ADD COLUMN reviewed_by TEXT`
                }
            ];

            let completed = 0;
            let errors = 0;

            migrations.forEach((migration) => {
                db.run(migration.sql, (err) => {
                    if (err) {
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
                            console.log('Database ready for human feedback workflow.\n');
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
