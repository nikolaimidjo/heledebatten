/**
 * Email Notification Module
 *
 * Sends daily pipeline reports and low-confidence alerts
 */

const nodemailer = require('nodemailer');

// Email configuration from environment variables
const EMAIL_CONFIG = {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
};

const RECIPIENT_EMAIL = process.env.ADMIN_EMAIL;

/**
 * Create email transporter
 */
function createTransporter() {
    if (!EMAIL_CONFIG.auth.user || !EMAIL_CONFIG.auth.pass) {
        console.warn('⚠️  Email credentials not configured. Set SMTP_USER and SMTP_PASS environment variables.');
        return null;
    }

    return nodemailer.createTransport(EMAIL_CONFIG);
}

/**
 * Send daily pipeline report
 */
async function sendDailyReport(reportData) {
    const transporter = createTransporter();
    if (!transporter || !RECIPIENT_EMAIL) {
        console.log('📧 Email not configured - skipping daily report');
        return { success: false, reason: 'not_configured' };
    }

    const {
        scrapeStats,
        clusterStats,
        updatedDebates,
        createdDebates,
        pendingDebates,
        lowConfidenceMatches,
        totalArticles,
        activeDebatesCount
    } = reportData;

    const subject = `📊 Daily Clustering Report - ${new Date().toLocaleDateString('no-NO')}`;

    const html = `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .section { background: #f9f9f9; padding: 15px; margin: 10px 0; border-radius: 4px; border-left: 4px solid #667eea; }
        .stat { display: flex; justify-content: space-between; padding: 5px 0; }
        .stat-label { font-weight: bold; }
        .stat-value { color: #667eea; }
        .warning { background: #fff3cd; border-left-color: #ffc107; }
        .success { background: #d4edda; border-left-color: #28a745; }
        .debate-item { background: white; padding: 10px; margin: 5px 0; border-radius: 4px; border: 1px solid #ddd; }
        .confidence { display: inline-block; padding: 2px 8px; border-radius: 12px; font-size: 12px; font-weight: bold; }
        .confidence-high { background: #d4edda; color: #155724; }
        .confidence-medium { background: #fff3cd; color: #856404; }
        .confidence-low { background: #f8d7da; color: #721c24; }
        .button { display: inline-block; padding: 10px 20px; background: #667eea; color: white; text-decoration: none; border-radius: 4px; margin: 5px; }
        .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>📊 Daily Clustering Report</h1>
            <p>${new Date().toLocaleString('no-NO', { dateStyle: 'full', timeStyle: 'short' })}</p>
        </div>

        <div class="section">
            <h2>📰 Scraping Results</h2>
            <div class="stat">
                <span class="stat-label">Total Scraped:</span>
                <span class="stat-value">${scrapeStats.total} articles</span>
            </div>
            <div class="stat">
                <span class="stat-label">New Articles:</span>
                <span class="stat-value">${scrapeStats.new} articles</span>
            </div>
            <div class="stat">
                <span class="stat-label">Duplicates:</span>
                <span class="stat-value">${scrapeStats.duplicates} articles</span>
            </div>
        </div>

        <div class="section ${clusterStats.updated + clusterStats.created > 0 ? 'success' : ''}">
            <h2>🔄 Clustering Results</h2>
            <div class="stat">
                <span class="stat-label">Updated Debates:</span>
                <span class="stat-value">${clusterStats.updated}</span>
            </div>
            <div class="stat">
                <span class="stat-label">New Debates Created:</span>
                <span class="stat-value">${clusterStats.created}</span>
            </div>
        </div>

        ${updatedDebates.length > 0 ? `
        <div class="section">
            <h3>✅ Updated Debates</h3>
            ${updatedDebates.map(d => `
            <div class="debate-item">
                <strong>${d.title}</strong><br>
                <small>+${d.newArticleCount} articles</small>
            </div>
            `).join('')}
        </div>
        ` : ''}

        ${createdDebates.length > 0 ? `
        <div class="section">
            <h3>🆕 New Debates</h3>
            ${createdDebates.map(d => `
            <div class="debate-item">
                <strong>${d.title}</strong>
                <span class="confidence ${
                    d.confidence >= 0.85 ? 'confidence-high' :
                    d.confidence >= 0.75 ? 'confidence-medium' :
                    'confidence-low'
                }">${(d.confidence * 100).toFixed(0)}%</span><br>
                <small>${d.status === 'active' ? '✅ Auto-published' : '⏳ Pending review'}</small>
            </div>
            `).join('')}
        </div>
        ` : ''}

        ${lowConfidenceMatches.length > 0 ? `
        <div class="section warning">
            <h3>⚠️ Low-Confidence Matches (${lowConfidenceMatches.length})</h3>
            <p>These matches need manual review:</p>
            ${lowConfidenceMatches.slice(0, 5).map(m => `
            <div class="debate-item">
                <strong>"${m.article_title}"</strong> (${m.source})<br>
                → Possible match: "${m.debate_title}"<br>
                <span class="confidence confidence-low">${(m.confidence * 100).toFixed(0)}%</span>
                <small>${m.reasoning}</small>
            </div>
            `).join('')}
            ${lowConfidenceMatches.length > 5 ? `<p><em>...and ${lowConfidenceMatches.length - 5} more</em></p>` : ''}
        </div>
        ` : ''}

        ${pendingDebates.length > 0 ? `
        <div class="section warning">
            <h3>⏳ Pending Review (${pendingDebates.length} debates)</h3>
            ${pendingDebates.map(d => `
            <div class="debate-item">
                <strong>${d.title}</strong><br>
                <span class="confidence confidence-medium">${d.confidence_score ? (d.confidence_score * 100).toFixed(0) + '%' : 'N/A'}</span>
                <small>${d.article_count} articles</small>
            </div>
            `).join('')}
        </div>
        ` : ''}

        <div class="section">
            <h2>💾 Database Statistics</h2>
            <div class="stat">
                <span class="stat-label">Total Articles:</span>
                <span class="stat-value">${totalArticles}</span>
            </div>
            <div class="stat">
                <span class="stat-label">Active Debates:</span>
                <span class="stat-value">${activeDebatesCount}</span>
            </div>
            <div class="stat">
                <span class="stat-label">Pending Reviews:</span>
                <span class="stat-value">${pendingDebates.length + lowConfidenceMatches.length}</span>
            </div>
        </div>

        <div style="text-align: center; margin: 30px 0;">
            <a href="http://localhost:3000/admin.html" class="button">Open Admin Panel</a>
        </div>

        <div class="footer">
            <p>Generated by Debatt-Tidslinje Clustering System</p>
            <p>Next run: Tomorrow at 6:00 AM</p>
        </div>
    </div>
</body>
</html>
    `;

    const text = `
Daily Clustering Report - ${new Date().toLocaleDateString('no-NO')}
═══════════════════════════════════════

📰 SCRAPING:
  Scraped: ${scrapeStats.total} articles
  New: ${scrapeStats.new}
  Duplicates: ${scrapeStats.duplicates}

🔄 CLUSTERING:
  Updated: ${clusterStats.updated} debates
  Created: ${clusterStats.created} debates

⚠️  LOW-CONFIDENCE MATCHES: ${lowConfidenceMatches.length}
⏳ PENDING REVIEW: ${pendingDebates.length} debates

💾 DATABASE:
  Total Articles: ${totalArticles}
  Active Debates: ${activeDebatesCount}

🔗 Admin Panel: http://localhost:3000/admin.html
    `;

    try {
        await transporter.sendMail({
            from: `"Debatt-Tidslinje" <${EMAIL_CONFIG.auth.user}>`,
            to: RECIPIENT_EMAIL,
            subject: subject,
            text: text,
            html: html
        });

        console.log(`📧 Daily report sent to ${RECIPIENT_EMAIL}`);
        return { success: true };
    } catch (error) {
        console.error('❌ Failed to send email:', error.message);
        return { success: false, error: error.message };
    }
}

/**
 * Send immediate low-confidence alert
 */
async function sendLowConfidenceAlert(match) {
    const transporter = createTransporter();
    if (!transporter || !RECIPIENT_EMAIL) {
        return { success: false, reason: 'not_configured' };
    }

    const subject = `⚠️ Low-Confidence Match: "${match.article_title}"`;

    const html = `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .alert { background: #fff3cd; border-left: 4px solid #ffc107; padding: 20px; border-radius: 4px; }
        .button { display: inline-block; padding: 10px 20px; background: #667eea; color: white; text-decoration: none; border-radius: 4px; margin: 5px; }
        .button-approve { background: #28a745; }
        .button-reject { background: #dc3545; }
    </style>
</head>
<body>
    <div class="container">
        <div class="alert">
            <h2>⚠️ Low-Confidence Match Detected</h2>

            <h3>Article:</h3>
            <p><strong>${match.article_title}</strong><br>
            Source: ${match.source} | Date: ${new Date(match.published_at).toLocaleDateString('no-NO')}</p>

            <h3>Possible Match:</h3>
            <p><strong>${match.debate_title}</strong><br>
            ${match.debate_description}</p>

            <h3>Confidence: ${(match.confidence * 100).toFixed(0)}%</h3>
            <p><em>${match.reasoning}</em></p>

            <div style="margin-top: 20px;">
                <a href="${match.url}" class="button">View Article</a>
                <a href="http://localhost:3000/admin.html#pending-matches" class="button">Review in Admin</a>
            </div>
        </div>
    </div>
</body>
</html>
    `;

    try {
        await transporter.sendMail({
            from: `"Debatt-Tidslinje" <${EMAIL_CONFIG.auth.user}>`,
            to: RECIPIENT_EMAIL,
            subject: subject,
            html: html
        });

        return { success: true };
    } catch (error) {
        console.error('❌ Failed to send alert:', error.message);
        return { success: false, error: error.message };
    }
}

module.exports = {
    sendDailyReport,
    sendLowConfidenceAlert
};
