/**
 * Database Module - Adapter for SQLite or PostgreSQL
 *
 * This adapter automatically selects the correct database implementation:
 * - If DATABASE_URL is set → Use PostgreSQL (Supabase)
 * - If not → Use SQLite (local development)
 *
 * This allows the same code to work in both environments without changes.
 */

const useSQLite = !process.env.DATABASE_URL;

if (useSQLite) {
    console.log('🗄️  Using SQLite database (local development)');
    module.exports = require('./database-sqlite.js');
} else {
    console.log('🗄️  Using PostgreSQL database (Supabase)');
    module.exports = require('./database-postgres.js');
}
