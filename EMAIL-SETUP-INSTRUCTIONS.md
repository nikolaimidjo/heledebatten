# Email Setup - Final Step

## Status: Almost Complete! 🎉

The email notification system is fully implemented and configured for **nikolaimidjo@gmail.com**.

You just need to complete one final step: **Generate a Gmail App Password**

## Quick Setup (Recommended)

Run this interactive setup script:

```bash
bash setup-email.sh
```

This script will:
1. Guide you through generating a Gmail App Password
2. Automatically update your .env file
3. Test the email connection by sending a test report

## Manual Setup (Alternative)

If you prefer to do it manually:

### Step 1: Generate App Password

1. Open https://myaccount.google.com/security
2. Enable "2-Step Verification" if not already enabled
3. Open https://myaccount.google.com/apppasswords
4. Select:
   - App: **Mail**
   - Device: **Other (Custom name)**
   - Name it: **Debatt-Tidslinje**
5. Click "Generate"
6. Copy the 16-character password (format: `abcd efgh ijkl mnop`)

### Step 2: Update .env File

1. Open `.env` file
2. Replace `YOUR_APP_PASSWORD_HERE` with your App Password (remove spaces)
3. Save the file

### Step 3: Test Email

```bash
node -e "
require('dotenv').config();
const { sendDailyReport } = require('./email-notifications');
sendDailyReport({
    scrapeStats: { total: 10, new: 5, duplicates: 5, errors: 0 },
    clusterStats: { updated: 2, created: 1 },
    updatedDebates: [{title: 'Test Debate', newArticleCount: 2}],
    createdDebates: [{title: 'New Test Debate', confidence: 0.88, status: 'active'}],
    pendingDebates: [],
    lowConfidenceMatches: [],
    totalArticles: 1247,
    activeDebatesCount: 12
}).then(result => {
    if (result.success) {
        console.log('✅ Test email sent successfully!');
        console.log('📧 Check your inbox: nikolaimidjo@gmail.com');
    } else {
        console.log('❌ Failed to send email:', result.reason || result.error);
    }
    process.exit(0);
}).catch(err => {
    console.log('❌ Error:', err.message);
    process.exit(1);
});
"
```

## What Happens Next

Once configured, you'll receive:

1. **Daily Reports** after each pipeline run with:
   - Scraping statistics
   - Clustering results
   - Low-confidence matches needing review
   - Database statistics

2. **Low-Confidence Alerts** when articles with 65-75% confidence are found

## Troubleshooting

### "Invalid credentials" error
- Make sure you're using the **App Password**, not your regular Gmail password
- Remove spaces from the App Password

### "Less secure app access" error
- Ensure 2-Step Verification is enabled
- Generate a new App Password

### No email received
- Check spam folder
- Verify SMTP_USER and ADMIN_EMAIL are both nikolaimidjo@gmail.com
- Check console for error messages

## Need Help?

See the full documentation in `NOTIFICATION-SYSTEM.md`
