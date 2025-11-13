#!/bin/bash

echo "Testing email configuration..."
echo ""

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
