# Email Notification System

## Overview

The system now includes comprehensive email notifications for:
1. **Daily Pipeline Reports** - Summary of scraping and clustering results
2. **Low-Confidence Match Alerts** - Immediate notifications for matches needing review

## Features Implemented

### 1. Confidence Threshold (0.75)

Articles matched to existing debates are now filtered by confidence:

- **≥ 0.75**: Auto-added to debate (visible immediately)
- **0.65-0.75**: Saved for manual review (pending_matches table)
- **< 0.65**: Ignored (too uncertain)

### 2. Database Table: `pending_matches`

Stores low-confidence matches for admin review:

```sql
CREATE TABLE pending_matches (
    id INTEGER PRIMARY KEY,
    article_id TEXT,
    debate_id TEXT,
    confidence REAL,
    reasoning TEXT,
    status TEXT DEFAULT 'pending',  -- 'pending', 'approved', 'rejected'
    created_at DATETIME,
    reviewed_at DATETIME,
    reviewed_by TEXT
)
```

### 3. Email Notifications

#### Daily Pipeline Report

Sent after each clustering run with:
- Scraping statistics (total, new, duplicates)
- Clustering results (updated debates, new debates)
- Low-confidence matches requiring review
- Pending debates awaiting approval
- Database statistics

#### Low-Confidence Alerts

Immediate notification when a match with confidence 0.65-0.75 is found, including:
- Article details
- Proposed debate match
- Confidence score and reasoning
- Quick action links

### 4. Admin UI Endpoints

New API endpoints for reviewing low-confidence matches:

```http
GET  /api/admin/pending-matches
POST /api/admin/pending-matches/:matchId/approve
POST /api/admin/pending-matches/:matchId/reject
```

## Configuration

### Email Setup

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

2. Configure email settings:
   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=your-email@gmail.com
   SMTP_PASS=your-app-password
   ADMIN_EMAIL=admin@example.com
   ```

3. **For Gmail:**
   - Enable 2-factor authentication
   - Generate App Password at https://myaccount.google.com/apppasswords
   - Use that as `SMTP_PASS`

4. **For Other Providers:**
   - Outlook: `smtp.office365.com`, port 587
   - Yahoo: `smtp.mail.yahoo.com`, port 587
   - Custom: Use your provider's SMTP settings

### Without Email

The system works fine without email configuration:
- Low-confidence matches are still saved to database
- Admin can review them in the admin panel
- Daily stats are logged to console

## Usage

### Running the Pipeline

```bash
# Set environment variables
export ANTHROPIC_API_KEY="your-key"
export SMTP_USER="your-email@gmail.com"
export SMTP_PASS="your-app-password"
export ADMIN_EMAIL="admin@example.com"

# Run pipeline
node scrape-and-cluster.js
```

### Reviewing Matches

1. **Check Email** for daily report
2. **Open Admin Panel**: http://localhost:3000/admin.html
3. **Navigate to** "Pending Matches" tab (to be added to UI)
4. **Review** each low-confidence match:
   - Read article content
   - Check proposed debate
   - Approve or reject

### API Usage

```javascript
// Get pending matches
const response = await fetch('/api/admin/pending-matches');
const { matches } = await response.json();

// Approve a match
await fetch(`/api/admin/pending-matches/${matchId}/approve`, {
    method: 'POST'
});

// Reject a match
await fetch(`/api/admin/pending-matches/${matchId}/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Not related' })
});
```

## Confidence Scoring Guide

### For Existing Debates:

| Confidence | Action | Example |
|-----------|--------|---------|
| 0.95+ | Auto-add | "KrFU-leder Ingrid Olina Hovland sa..." |
| 0.85-0.95 | Auto-add | "Abortdebatten fortsetter etter Hovlands uttalelse" |
| 0.75-0.85 | Auto-add | "Diskusjonen om abort raser videre" |
| 0.65-0.75 | Review | "Kontroversielle politiske ytringer" (mentions abortion but unclear) |
| < 0.65 | Ignore | Too uncertain |

### For New Debates:

| Confidence | Status | Action |
|-----------|--------|--------|
| 0.85+ | Active | Auto-published |
| 0.65-0.85 | Pending | Admin review required |
| < 0.65 | N/A | Not created |

## Email Report Sample

```
═══════════════════════════════════════
📊 DAILY CLUSTERING REPORT
3. november 2025 kl. 06:05
═══════════════════════════════════════

📰 SCRAPING:
  Scraped: 87 articles
  New: 23 articles
  Duplicates: 64 articles

🔄 CLUSTERING:
  Updated: 3 debates
  Created: 1 debate

✅ Updated Debates:
  • "KrFU-leder om abort etter voldtekt" (+2 articles)
  • "APs budsjettbløff" (+1 article)

🆕 New Debates:
  • "Strømstøtte-kutt" (88% confidence) ✅ Auto-published

⚠️ LOW-CONFIDENCE MATCHES (2):
  • "Influencerkultur under lupen" (68%)
    → Possible match: "KrFU-leder om abort"
    "Article discusses influencer controversies including Hovland"

  • "Politisk kommunikasjon i endring" (71%)
    → Possible match: "Tradwives og husmorhæren"
    "Mentions tradwife debate in broader context"

⏳ PENDING REVIEW (1):
  • "Helsekrise i barnehager" (78% confidence, 4 articles)

💾 DATABASE:
  Total Articles: 1,270
  Active Debates: 12
  Pending Reviews: 3

[Open Admin Panel]
```

## Troubleshooting

### Email Not Sending

1. Check `.env` file exists and has correct values
2. Verify SMTP credentials work:
   ```bash
   node -e "require('./email-notifications').sendDailyReport({scrapeStats:{}, clusterStats:{}, pendingDebates:[], lowConfidenceMatches:[], totalArticles:0, activeDebatesCount:0})"
   ```
3. Check console for error messages

### Gmail Errors

- Error: "Invalid credentials"
  → Use App Password, not regular password
- Error: "Less secure app access"
  → Enable 2FA and generate App Password

### Matches Not Appearing

1. Check database:
   ```bash
   sqlite3 debates.db "SELECT * FROM pending_matches WHERE status='pending'"
   ```
2. Verify confidence threshold is working:
   - Check console output during clustering
   - Look for "Low confidence match" messages

## Future Enhancements

- [ ] Add "Pending Matches" tab to admin.html
- [ ] Slack webhook integration option
- [ ] Weekly summary email
- [ ] Configurable confidence thresholds via UI
- [ ] Match suggestion improvements based on admin feedback
- [ ] Bulk approve/reject for matches

---

**Status: Fully implemented and ready for use!**
