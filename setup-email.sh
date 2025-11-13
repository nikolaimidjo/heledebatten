#!/bin/bash

echo "════════════════════════════════════════════════════════"
echo "  📧 Email Notification Setup"
echo "════════════════════════════════════════════════════════"
echo ""
echo "Email configured for: nikolaimidjo@gmail.com"
echo ""
echo "To complete setup, you need to generate a Gmail App Password:"
echo ""
echo "1️⃣  Open this URL in your browser:"
echo "   https://myaccount.google.com/security"
echo ""
echo "2️⃣  Enable '2-Step Verification' if not already enabled"
echo ""
echo "3️⃣  Then open this URL:"
echo "   https://myaccount.google.com/apppasswords"
echo ""
echo "4️⃣  Select:"
echo "   - App: Mail"
echo "   - Device: Other (Custom name)"
echo "   - Name it: Debatt-Tidslinje"
echo ""
echo "5️⃣  Click 'Generate' and copy the 16-character password"
echo "   (it looks like: abcd efgh ijkl mnop)"
echo ""
echo "6️⃣  Run this command to save it:"
echo ""

read -p "   Paste your App Password (remove spaces): " app_password

if [ -z "$app_password" ]; then
    echo ""
    echo "❌ No password entered. Exiting."
    exit 1
fi

# Remove spaces from password
app_password=$(echo "$app_password" | tr -d ' ')

# Update .env file
if [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    sed -i '' "s/SMTP_PASS=YOUR_APP_PASSWORD_HERE/SMTP_PASS=$app_password/" .env
else
    # Linux
    sed -i "s/SMTP_PASS=YOUR_APP_PASSWORD_HERE/SMTP_PASS=$app_password/" .env
fi

echo ""
echo "✅ Email configuration complete!"
echo ""
echo "Testing email connection..."
echo ""

# Test email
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

echo ""
echo "════════════════════════════════════════════════════════"
echo "  Setup complete!"
echo "════════════════════════════════════════════════════════"
