/**
 * Database Module - PostgreSQL database for debate clustering system (Supabase)
 *
 * This is a PostgreSQL version of the SQLite database module.
 * It provides the same API but uses Postgres/Supabase instead of SQLite.
 */

const { Pool } = require('pg');
const crypto = require('crypto');

// PostgreSQL connection pool
let pool = null;

/**
 * Initialize database connection and create tables if needed
 */
async function initializeDatabase() {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
        throw new Error('DATABASE_URL environment variable is required for PostgreSQL');
    }

    pool = new Pool({
        connectionString,
        ssl: {
            rejectUnauthorized: false // Required for Supabase
        }
    });

    console.log('📊 Connected to PostgreSQL database');

    // Test connection
    try {
        await pool.query('SELECT NOW()');
        console.log('✅ PostgreSQL connection successful');
    } catch (err) {
        console.error('❌ PostgreSQL connection failed:', err);
        throw err;
    }

    // Create tables
    await createTables();

    return pool;
}

/**
 * Create all database tables
 */
async function createTables() {
    const tables = [
        // Articles table
        `CREATE TABLE IF NOT EXISTS articles (
            id TEXT PRIMARY KEY,
            url TEXT UNIQUE NOT NULL,
            fingerprint TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            source TEXT NOT NULL,
            author TEXT,
            published_at TIMESTAMP NOT NULL,
            scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            content TEXT,
            excerpt TEXT,
            status TEXT DEFAULT 'active',
            is_processed INTEGER DEFAULT 0,
            archived_at TIMESTAMP
        )`,

        // Indexes for articles
        `CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published_at)`,
        `CREATE INDEX IF NOT EXISTS idx_articles_fingerprint ON articles(fingerprint)`,
        `CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(status, is_processed)`,
        `CREATE INDEX IF NOT EXISTS idx_articles_source ON articles(source)`,

        // Debates table
        `CREATE TABLE IF NOT EXISTS debates (
            id TEXT PRIMARY KEY,
            slug TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            summary TEXT,
            event_context TEXT,
            event_date DATE,
            status TEXT DEFAULT 'pending',
            is_published INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            created_by TEXT,
            approved_at TIMESTAMP,
            approved_by TEXT,
            updated_at TIMESTAMP,
            article_count INTEGER DEFAULT 0,
            last_article_date TIMESTAMP,
            confidence_score REAL,
            reasoning TEXT
        )`,

        // Indexes for debates
        `CREATE INDEX IF NOT EXISTS idx_debates_status ON debates(status)`,
        `CREATE INDEX IF NOT EXISTS idx_debates_last_article ON debates(last_article_date)`,

        // Many-to-many: articles <-> debates
        `CREATE TABLE IF NOT EXISTS debate_articles (
            debate_id TEXT NOT NULL,
            article_id TEXT NOT NULL,
            added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            confidence REAL,
            method TEXT,
            PRIMARY KEY (debate_id, article_id),
            FOREIGN KEY (debate_id) REFERENCES debates(id) ON DELETE CASCADE,
            FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
        )`,

        // Indexes for debate_articles
        `CREATE INDEX IF NOT EXISTS idx_debate_articles_debate ON debate_articles(debate_id)`,
        `CREATE INDEX IF NOT EXISTS idx_debate_articles_article ON debate_articles(article_id)`,

        // Admin feedback for learning
        `CREATE TABLE IF NOT EXISTS admin_feedback (
            id SERIAL PRIMARY KEY,
            feedback_type TEXT NOT NULL,
            entity_id TEXT NOT NULL,
            details TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,

        `CREATE INDEX IF NOT EXISTS idx_admin_feedback_type ON admin_feedback(feedback_type)`,
        `CREATE INDEX IF NOT EXISTS idx_admin_feedback_created ON admin_feedback(created_at)`,

        // Low-confidence matches pending review
        `CREATE TABLE IF NOT EXISTS pending_matches (
            id SERIAL PRIMARY KEY,
            article_id TEXT NOT NULL,
            debate_id TEXT NOT NULL,
            confidence REAL NOT NULL,
            reasoning TEXT,
            status TEXT DEFAULT 'pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            reviewed_at TIMESTAMP,
            reviewed_by TEXT,
            FOREIGN KEY (article_id) REFERENCES articles(id),
            FOREIGN KEY (debate_id) REFERENCES debates(id)
        )`,

        `CREATE INDEX IF NOT EXISTS idx_pending_matches_status ON pending_matches(status)`,
        `CREATE INDEX IF NOT EXISTS idx_pending_matches_created ON pending_matches(created_at)`,

        // Processing log
        `CREATE TABLE IF NOT EXISTS processing_log (
            id SERIAL PRIMARY KEY,
            run_type TEXT NOT NULL,
            started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            completed_at TIMESTAMP,
            articles_processed INTEGER,
            debates_created INTEGER,
            debates_updated INTEGER,
            status TEXT,
            error_message TEXT
        )`,

        `CREATE INDEX IF NOT EXISTS idx_processing_log_type ON processing_log(run_type)`,
        `CREATE INDEX IF NOT EXISTS idx_processing_log_started ON processing_log(started_at)`,

        // Pipeline runs (detailed statistics for admin dashboard)
        `CREATE TABLE IF NOT EXISTS pipeline_runs (
            id SERIAL PRIMARY KEY,
            run_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            articles_scraped INTEGER DEFAULT 0,
            articles_new INTEGER DEFAULT 0,
            articles_duplicate INTEGER DEFAULT 0,
            articles_errors INTEGER DEFAULT 0,
            debates_updated INTEGER DEFAULT 0,
            debates_created INTEGER DEFAULT 0,
            low_confidence_matches INTEGER DEFAULT 0,
            pending_debates INTEGER DEFAULT 0,
            duration_seconds INTEGER,
            status TEXT DEFAULT 'completed'
        )`,

        `CREATE INDEX IF NOT EXISTS idx_pipeline_runs_run_at ON pipeline_runs(run_at)`
    ];

    for (const sql of tables) {
        await runQuery(sql);
    }

    console.log('✅ Database tables initialized');
}

/**
 * Helper: Run a query that doesn't return results
 * Converts SQLite-style ? placeholders to PostgreSQL $1, $2, etc.
 */
function runQuery(sql, params = []) {
    // Convert SQLite placeholders to PostgreSQL format
    let pgSql = sql;
    let paramIndex = 1;
    pgSql = pgSql.replace(/\?/g, () => `$${paramIndex++}`);

    return pool.query(pgSql, params).then(result => ({
        changes: result.rowCount,
        lastID: result.rows[0]?.id || null
    }));
}

/**
 * Helper: Get a single row
 */
async function getOne(sql, params = []) {
    // Convert SQLite placeholders to PostgreSQL format
    let pgSql = sql;
    let paramIndex = 1;
    pgSql = pgSql.replace(/\?/g, () => `$${paramIndex++}`);

    const result = await pool.query(pgSql, params);
    return result.rows[0] || null;
}

/**
 * Helper: Get multiple rows
 */
async function getAll(sql, params = []) {
    // Convert SQLite placeholders to PostgreSQL format
    let pgSql = sql;
    let paramIndex = 1;
    pgSql = pgSql.replace(/\?/g, () => `$${paramIndex++}`);

    const result = await pool.query(pgSql, params);
    return result.rows;
}

// ============================================
// ARTICLE OPERATIONS
// ============================================

/**
 * Generate unique fingerprint for article deduplication
 */
function generateFingerprint(url, title) {
    // Normalize title: remove punctuation, lowercase, trim
    const normalizedTitle = title.toLowerCase()
        .replace(/[^\wæøå\s]/g, '')
        .trim()
        .replace(/\s+/g, ' ');

    // Hash URL + normalized title
    return crypto.createHash('sha256')
        .update(url + '|' + normalizedTitle)
        .digest('hex')
        .substring(0, 32); // First 32 chars is enough
}

/**
 * Insert new article (or ignore if duplicate)
 */
async function insertArticle(article) {
    const fingerprint = generateFingerprint(article.url, article.title);
    const id = article.id || article.url;

    try {
        await runQuery(
            `INSERT INTO articles (
                id, url, fingerprint, title, source, author,
                published_at, content, excerpt, status, is_processed
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0)`,
            [
                id,
                article.url,
                fingerprint,
                article.title,
                article.source,
                article.author || null,
                article.published_at || article.date,
                article.content || article.fullContent || null,
                article.excerpt || article.summary || null
            ]
        );

        return { success: true, id, fingerprint };
    } catch (err) {
        if (err.code === '23505') { // PostgreSQL unique violation
            // Duplicate - already exists
            return { success: false, duplicate: true, fingerprint };
        }
        throw err;
    }
}

/**
 * Get unprocessed articles (for clustering)
 * DEPRECATED: Use getArticlesInTimeWindow() instead
 */
async function getUnprocessedArticles(limit = null) {
    let sql = `
        SELECT * FROM articles
        WHERE is_processed = 0
        AND status = 'active'
        ORDER BY published_at DESC
    `;

    if (limit) {
        sql += ` LIMIT ${limit}`;
    }

    return await getAll(sql);
}

/**
 * Get articles from a time window (NEW: for time-based clustering)
 */
async function getArticlesInTimeWindow(days = 14, limit = null) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    let sql = `
        SELECT * FROM articles
        WHERE status = 'active'
        AND published_at >= ?
        ORDER BY published_at DESC
    `;

    if (limit) {
        sql += ` LIMIT ${limit}`;
    }

    return await getAll(sql, [cutoffDate.toISOString()]);
}

/**
 * Mark articles as processed
 */
async function markArticlesProcessed(articleIds) {
    if (articleIds.length === 0) return;

    const placeholders = articleIds.map((_, i) => `$${i + 1}`).join(',');
    const sql = `UPDATE articles SET is_processed = 1 WHERE id IN (${placeholders})`;

    await pool.query(sql, articleIds);
}

/**
 * Get article by fingerprint
 */
async function getArticleByFingerprint(fingerprint) {
    return await getOne(
        'SELECT * FROM articles WHERE fingerprint = ?',
        [fingerprint]
    );
}

/**
 * Archive old articles (older than 6 months)
 */
async function archiveOldArticles() {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const result = await runQuery(
        `UPDATE articles
         SET status = 'archived',
             archived_at = CURRENT_TIMESTAMP
         WHERE published_at < ?
         AND status = 'active'`,
        [sixMonthsAgo.toISOString()]
    );

    console.log(`📦 Archived ${result.changes} articles older than 6 months`);
    return result.changes;
}

// ============================================
// DEBATE OPERATIONS
// ============================================

/**
 * Create a new debate
 */
async function createDebate(debate) {
    let baseSlug = generateSlug(debate.title);
    let slug = baseSlug;
    let counter = 1;

    // Check for slug collisions and add counter if needed
    let existing = await getOne('SELECT id FROM debates WHERE slug = ?', [slug]);
    while (existing) {
        slug = `${baseSlug}-${counter}`;
        existing = await getOne('SELECT id FROM debates WHERE slug = ?', [slug]);
        counter++;
    }

    const id = `${slug}-${Date.now()}`;

    await runQuery(
        `INSERT INTO debates (
            id, slug, title, description, summary,
            event_context, event_date, status, created_by,
            confidence_score, reasoning
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            id,
            slug,
            debate.title,
            debate.description,
            debate.summary || debate.description,
            debate.eventContext || debate.event_context || null,
            debate.eventDate || debate.event_date || null,
            debate.status || 'pending',
            debate.createdBy || debate.created_by || 'ai-auto',
            debate.confidence || debate.confidence_score || null,
            debate.reasoning || null
        ]
    );

    // Add articles if provided
    if (debate.articles && debate.articles.length > 0) {
        for (const article of debate.articles) {
            await addArticleToDebate(
                id,
                article.id || article.url,
                debate.confidence || 0.8,
                'ai-auto'
            );
        }

        // Update debate stats
        await updateDebateStats(id);
    }

    return id;
}

/**
 * Generate URL-friendly slug from title
 */
function generateSlug(title) {
    return title.toLowerCase()
        .replace(/æ/g, 'ae')
        .replace(/ø/g, 'o')
        .replace(/å/g, 'a')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .substring(0, 50); // Max 50 chars
}

/**
 * Get all active debates (for clustering context)
 */
async function getActiveDebates() {
    const oneMonthAgo = new Date();
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);

    return await getAll(
        `SELECT * FROM debates
         WHERE status = 'active'
         AND created_at >= ?
         ORDER BY last_article_date DESC NULLS LAST`,
        [oneMonthAgo.toISOString()]
    );
}

/**
 * Get all pending debates (for admin review)
 */
async function getPendingDebates() {
    return await getAll(
        `SELECT * FROM debates
         WHERE status = 'pending'
            OR (status = 'active' AND is_published = 0)
         ORDER BY created_at DESC`
    );
}

/**
 * Get debate by ID
 */
async function getDebateById(debateId) {
    return await getOne(
        'SELECT * FROM debates WHERE id = ?',
        [debateId]
    );
}

/**
 * Add article to debate (many-to-many relationship)
 */
async function addArticleToDebate(debateId, articleId, confidence = 0.8, method = 'ai-auto') {
    try {
        await runQuery(
            `INSERT INTO debate_articles (debate_id, article_id, confidence, method)
             VALUES (?, ?, ?, ?)`,
            [debateId, articleId, confidence, method]
        );
        return true;
    } catch (err) {
        if (err.code === '23505') { // PostgreSQL unique violation
            // Already linked
            return false;
        }
        throw err;
    }
}

/**
 * Update debate statistics (article count, last article date)
 */
async function updateDebateStats(debateId) {
    await runQuery(
        `UPDATE debates SET
            article_count = (
                SELECT COUNT(*) FROM debate_articles WHERE debate_id = ?
            ),
            last_article_date = (
                SELECT MAX(a.published_at)
                FROM debate_articles da
                JOIN articles a ON da.article_id = a.id
                WHERE da.debate_id = ?
            ),
            updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [debateId, debateId, debateId]
    );
}

/**
 * Get articles for a debate
 */
async function getDebateArticles(debateId) {
    return await getAll(
        `SELECT a.*, da.confidence, da.method, da.added_at
         FROM articles a
         JOIN debate_articles da ON a.id = da.article_id
         WHERE da.debate_id = ?
         ORDER BY a.published_at ASC`,
        [debateId]
    );
}

/**
 * Check if an article is already in a debate
 */
async function isArticleInDebate(articleId, debateId) {
    const result = await getOne(
        `SELECT 1 FROM debate_articles
         WHERE article_id = ? AND debate_id = ?`,
        [articleId, debateId]
    );
    return !!result;
}

/**
 * Approve a pending debate (admin action)
 */
async function approveDebate(debateId, approvedBy = 'admin') {
    const debate = await getDebateById(debateId);

    if (!debate) {
        return { success: false, error: 'Debatt ikke funnet' };
    }

    if (debate.status !== 'pending' && !(debate.status === 'active' && debate.is_published === 0)) {
        return { success: false, error: 'Kun pending eller upubliserte aktive debatter kan godkjennes' };
    }

    await runQuery(
        `UPDATE debates
         SET status = 'active',
             is_published = 1,
             approved_at = CURRENT_TIMESTAMP,
             approved_by = ?
         WHERE id = ?`,
        [approvedBy, debateId]
    );

    await logAdminFeedback('approve_debate', debateId, {
        confidence_was: debate.confidence_score,
        reasoning: debate.reasoning
    });

    return { success: true };
}

/**
 * Reject a pending debate (admin action)
 */
async function rejectDebate(debateId, reason = null) {
    const debate = await getDebateById(debateId);

    if (!debate) {
        return { success: false, error: 'Debatt ikke funnet' };
    }

    if (debate.status !== 'pending' && !(debate.status === 'active' && debate.is_published === 0)) {
        return { success: false, error: 'Kun pending eller upubliserte aktive debatter kan avvises' };
    }

    await runQuery(
        `UPDATE debates
         SET status = 'rejected',
             approved_at = CURRENT_TIMESTAMP,
             approved_by = 'admin'
         WHERE id = ?`,
        [debateId]
    );

    await logAdminFeedback('reject_debate', debateId, {
        reason,
        confidence_was: debate.confidence_score,
        what_was_wrong: reason
    });

    return { success: true };
}

/**
 * Archive inactive debates (no articles in 6 months)
 */
async function archiveInactiveDebates() {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const result = await runQuery(
        `UPDATE debates
         SET status = 'archived'
         WHERE last_article_date < ?
         AND status = 'active'`,
        [sixMonthsAgo.toISOString()]
    );

    console.log(`📦 Archived ${result.changes} inactive debates`);
    return result.changes;
}

// ============================================
// PENDING MATCHES (LOW CONFIDENCE)
// ============================================

/**
 * Store a low-confidence match for admin review
 */
async function savePendingMatch(articleId, debateId, confidence, reasoning) {
    await runQuery(
        `INSERT INTO pending_matches (article_id, debate_id, confidence, reasoning)
         VALUES (?, ?, ?, ?)`,
        [articleId, debateId, confidence, reasoning]
    );
}

/**
 * Get all pending matches for review
 */
async function getPendingMatches() {
    return await getAll(
        `SELECT pm.*,
                a.title as article_title, a.source, a.url, a.published_at,
                d.title as debate_title, d.description as debate_description
         FROM pending_matches pm
         JOIN articles a ON pm.article_id = a.id
         JOIN debates d ON pm.debate_id = d.id
         WHERE pm.status = 'pending'
         ORDER BY pm.created_at DESC`
    );
}

/**
 * Approve a pending match (add article to debate)
 */
async function approvePendingMatch(matchId, approvedBy = 'admin') {
    const match = await getOne(
        'SELECT * FROM pending_matches WHERE id = ?',
        [matchId]
    );

    if (!match) {
        return { success: false, error: 'Match not found' };
    }

    await addArticleToDebate(match.debate_id, match.article_id, match.confidence, 'admin-approved');
    await updateDebateStats(match.debate_id);

    await runQuery(
        `UPDATE pending_matches
         SET status = 'approved', reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ?
         WHERE id = ?`,
        [approvedBy, matchId]
    );

    await logAdminFeedback('approve_match', matchId, {
        confidence_was: match.confidence,
        reasoning: match.reasoning
    });

    return { success: true };
}

/**
 * Reject a pending match
 */
async function rejectPendingMatch(matchId, reason = null) {
    await runQuery(
        `UPDATE pending_matches
         SET status = 'rejected', reviewed_at = CURRENT_TIMESTAMP, reviewed_by = 'admin'
         WHERE id = ?`,
        [matchId]
    );

    const match = await getOne('SELECT * FROM pending_matches WHERE id = ?', [matchId]);
    await logAdminFeedback('reject_match', matchId, {
        confidence_was: match?.confidence,
        reason: reason
    });

    return { success: true };
}

// ============================================
// ADMIN FEEDBACK / LEARNING
// ============================================

/**
 * Log admin feedback for learning
 */
async function logAdminFeedback(feedbackType, entityId, details = {}) {
    await runQuery(
        `INSERT INTO admin_feedback (feedback_type, entity_id, details)
         VALUES (?, ?, ?)`,
        [feedbackType, entityId, JSON.stringify(details)]
    );
}

/**
 * Get admin feedback statistics (for improving prompts)
 */
async function getAdminFeedbackStats(days = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const feedback = await getAll(
        `SELECT * FROM admin_feedback
         WHERE created_at > ?
         ORDER BY created_at DESC`,
        [cutoffDate.toISOString()]
    );

    const stats = {
        high_confidence_approved: 0,
        high_confidence_rejected: 0,
        medium_confidence_approved: 0,
        medium_confidence_rejected: 0,
        total_approved: 0,
        total_rejected: 0
    };

    for (const f of feedback) {
        const details = JSON.parse(f.details);
        const conf = details.confidence_was || 0;

        if (f.feedback_type === 'approve_debate') {
            stats.total_approved++;
            if (conf >= 0.85) stats.high_confidence_approved++;
            else stats.medium_confidence_approved++;
        } else if (f.feedback_type === 'reject_debate') {
            stats.total_rejected++;
            if (conf >= 0.85) stats.high_confidence_rejected++;
            else stats.medium_confidence_rejected++;
        }
    }

    stats.high_confidence_accuracy = stats.high_confidence_approved + stats.high_confidence_rejected > 0
        ? stats.high_confidence_approved / (stats.high_confidence_approved + stats.high_confidence_rejected)
        : 0;

    stats.medium_confidence_accuracy = stats.medium_confidence_approved + stats.medium_confidence_rejected > 0
        ? stats.medium_confidence_approved / (stats.medium_confidence_approved + stats.medium_confidence_rejected)
        : 0;

    return stats;
}

// ============================================
// PROCESSING LOG
// ============================================

/**
 * Start a processing run
 */
async function startProcessingRun(runType) {
    const result = await pool.query(
        `INSERT INTO processing_log (run_type, status)
         VALUES ($1, 'running')
         RETURNING id`,
        [runType]
    );

    return result.rows[0].id;
}

/**
 * Complete a processing run
 */
async function completeProcessingRun(runId, stats = {}) {
    await runQuery(
        `UPDATE processing_log
         SET completed_at = CURRENT_TIMESTAMP,
             status = 'completed',
             articles_processed = ?,
             debates_created = ?,
             debates_updated = ?
         WHERE id = ?`,
        [
            stats.articlesProcessed || 0,
            stats.debatesCreated || 0,
            stats.debatesUpdated || 0,
            runId
        ]
    );
}

/**
 * Fail a processing run
 */
async function failProcessingRun(runId, errorMessage) {
    await runQuery(
        `UPDATE processing_log
         SET completed_at = CURRENT_TIMESTAMP,
             status = 'failed',
             error_message = ?
         WHERE id = ?`,
        [errorMessage, runId]
    );
}

// ============================================
// PIPELINE RUNS (DAILY STATISTICS)
// ============================================

/**
 * Save pipeline run statistics
 */
async function savePipelineRun(stats) {
    const result = await pool.query(
        `INSERT INTO pipeline_runs (
            articles_scraped, articles_new, articles_duplicate, articles_errors,
            debates_updated, debates_created, low_confidence_matches,
            pending_debates, duration_seconds, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id`,
        [
            stats.articlesScraped || 0,
            stats.articlesNew || 0,
            stats.articlesDuplicate || 0,
            stats.articlesErrors || 0,
            stats.debatesUpdated || 0,
            stats.debatesCreated || 0,
            stats.lowConfidenceMatches || 0,
            stats.pendingDebates || 0,
            stats.durationSeconds || 0,
            stats.status || 'completed'
        ]
    );
    return result.rows[0].id;
}

/**
 * Get latest pipeline run
 */
async function getLatestPipelineRun() {
    return await getOne(
        `SELECT * FROM pipeline_runs
         ORDER BY run_at DESC
         LIMIT 1`
    );
}

/**
 * Get pipeline run history (last N runs)
 */
async function getPipelineRunHistory(limit = 10) {
    return await getAll(
        `SELECT * FROM pipeline_runs
         ORDER BY run_at DESC
         LIMIT ?`,
        [limit]
    );
}

// ============================================
// MIGRATION FROM OLD JSON FORMAT
// ============================================

/**
 * Migrate existing debates.json to database
 */
async function migrateFromJSON(debatesJsonPath) {
    const fs = require('fs').promises;

    try {
        const data = await fs.readFile(debatesJsonPath, 'utf8');
        const debatesData = JSON.parse(data);

        console.log(`📦 Migrating ${debatesData.debates?.length || 0} debates from JSON...`);

        let migratedDebates = 0;
        let migratedArticles = 0;

        for (const debate of debatesData.debates || []) {
            const debateId = await createDebate({
                title: debate.title,
                description: debate.description,
                summary: debate.summary,
                eventContext: debate.eventContext,
                eventDate: debate.eventDate,
                status: debate.status || 'active',
                createdBy: debate.createdBy || 'migration',
                articles: []
            });

            migratedDebates++;

            if (debate.articles && Array.isArray(debate.articles)) {
                for (const article of debate.articles) {
                    const articleResult = await insertArticle({
                        id: article.url,
                        url: article.url,
                        title: article.title,
                        source: article.source,
                        author: article.author,
                        published_at: article.date,
                        excerpt: article.title,
                        is_processed: 1
                    });

                    await addArticleToDebate(
                        debateId,
                        article.url,
                        0.9,
                        'migration'
                    );

                    migratedArticles++;
                }

                await updateDebateStats(debateId);
            }
        }

        console.log(`✅ Migration complete: ${migratedDebates} debates, ${migratedArticles} articles`);
        return { debates: migratedDebates, articles: migratedArticles };

    } catch (err) {
        console.error('❌ Migration failed:', err.message);
        throw err;
    }
}

// ============================================
// EXPORTS
// ============================================

module.exports = {
    // Database lifecycle
    initializeDatabase,

    // Article operations
    insertArticle,
    getUnprocessedArticles,
    getArticlesInTimeWindow,
    markArticlesProcessed,
    getArticleByFingerprint,
    archiveOldArticles,
    generateFingerprint,

    // Debate operations
    createDebate,
    getActiveDebates,
    getPendingDebates,
    getDebateById,
    addArticleToDebate,
    updateDebateStats,
    getDebateArticles,
    isArticleInDebate,
    approveDebate,
    rejectDebate,
    archiveInactiveDebates,

    // Pending matches
    savePendingMatch,
    getPendingMatches,
    approvePendingMatch,
    rejectPendingMatch,

    // Admin feedback
    logAdminFeedback,
    getAdminFeedbackStats,

    // Processing log
    startProcessingRun,
    completeProcessingRun,
    failProcessingRun,

    // Pipeline runs
    savePipelineRun,
    getLatestPipelineRun,
    getPipelineRunHistory,

    // Migration
    migrateFromJSON,

    // Helpers
    runQuery,
    getOne,
    getAll
};
