#!/bin/bash

# Quick test script for OpenAI

echo "═══════════════════════════════════════════════════════════"
echo "  🧪 OPENAI TEST SETUP"
echo "═══════════════════════════════════════════════════════════"
echo ""

# Check if OPENAI_API_KEY is set
if grep -q "OPENAI_API_KEY=sk-proj-" .env; then
    echo "✅ OpenAI API key found in .env"
else
    echo "❌ OpenAI API key not set in .env"
    echo ""
    echo "To set up:"
    echo "1. Get API key from https://platform.openai.com/api-keys"
    echo "2. Edit .env file"
    echo "3. Replace: OPENAI_API_KEY=your-openai-api-key-here"
    echo "4. With: OPENAI_API_KEY=sk-proj-YOUR-ACTUAL-KEY"
    echo ""
    exit 1
fi

# Check current AI_PROVIDER
CURRENT_PROVIDER=$(grep "^AI_PROVIDER=" .env | cut -d'=' -f2)
echo "Current AI_PROVIDER: $CURRENT_PROVIDER"
echo ""

if [ "$CURRENT_PROVIDER" != "openai" ]; then
    echo "⚠️  AI_PROVIDER is set to '$CURRENT_PROVIDER'"
    echo ""
    read -p "Switch to OpenAI for testing? (y/n) " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        # Backup .env
        cp .env .env.backup
        echo "✅ Backed up .env to .env.backup"
        
        # Change to OpenAI
        sed -i.tmp 's/^AI_PROVIDER=.*/AI_PROVIDER=openai/' .env && rm .env.tmp
        echo "✅ Changed AI_PROVIDER to openai"
        echo ""
    else
        echo "Cancelled."
        exit 0
    fi
fi

# Backup database
if [ -f debates.db ]; then
    BACKUP_NAME="debates-backup-$(date +%Y%m%d-%H%M%S).db"
    cp debates.db "$BACKUP_NAME"
    echo "✅ Backed up database to $BACKUP_NAME"
    echo ""
fi

echo "═══════════════════════════════════════════════════════════"
echo "  🚀 READY TO TEST"
echo "═══════════════════════════════════════════════════════════"
echo ""
echo "Run: node scrape-and-cluster.js"
echo ""
echo "After testing, to restore:"
echo "  1. Restore .env: cp .env.backup .env"
echo "  2. Restore DB: cp $BACKUP_NAME debates.db"
echo ""

