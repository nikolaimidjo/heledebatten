# Vercel + Supabase Deployment Guide

## Complete step-by-step guide to deploy your app on Vercel with Supabase PostgreSQL database

---

## Overview

This guide will help you:
1. Create a free Supabase PostgreSQL database
2. Deploy your app to Vercel
3. Connect them together
4. Verify everything works

**Time needed:** ~30 minutes
**Cost:** $0 (both have generous free tiers)

---

## Part 1: Set Up Supabase Database (10 minutes)

### Step 1.1: Create Supabase Account

1. Go to https://supabase.com
2. Click **"Start your project"**
3. Sign in with GitHub (easiest) or create an account
4. You'll be taken to your Supabase dashboard

### Step 1.2: Create a New Project

1. Click **"New Project"**
2. Fill in the details:
   - **Name**: `heledebatten` (or any name you like)
   - **Database Password**: Create a strong password (SAVE THIS!)
   - **Region**: Select **"Europe (Frankfurt)"** (closest to Norway)
   - **Pricing Plan**: Free

3. Click **"Create new project"**

**Wait 2-3 minutes** for your database to be provisioned. You'll see a setup progress screen.

### Step 1.3: Get Your Database Connection String

Once your project is ready:

1. In the left sidebar, click **"Project Settings"** (gear icon at bottom)
2. Click **"Database"** tab
3. Scroll down to **"Connection string"**
4. Select **"URI"** mode (not Session)
5. You'll see something like:
   ```
   postgresql://postgres:[YOUR-PASSWORD]@db.xxx.supabase.co:5432/postgres
   ```

6. **Important**: Replace `[YOUR-PASSWORD]` with the password you created in Step 1.2

7. **Copy this entire connection string** - you'll need it for Vercel

**Example:**
```
postgresql://postgres:MySecret123@db.abcdefgh.supabase.co:5432/postgres
```

### Step 1.4: Verify Database is Ready

1. In the left sidebar, click **"Table Editor"**
2. You should see an empty database (no tables yet - that's fine!)
3. Tables will be created automatically when your app first runs

---

## Part 2: Deploy to Vercel (15 minutes)

### Step 2.1: Create Vercel Account

1. Go to https://vercel.com
2. Click **"Start Deploying"**
3. Sign up with GitHub (strongly recommended)
4. Authorize Vercel to access your repositories

### Step 2.2: Import Your Repository

1. From Vercel dashboard, click **"Add New... → Project"**
2. You'll see a list of your GitHub repositories
3. Find **"heledebatten"** (or your repository name)
4. Click **"Import"**

### Step 2.3: Configure Your Project

On the configuration screen:

1. **Framework Preset**: Should auto-detect as **"Other"** (that's correct)
2. **Root Directory**: Leave as `.` (default)
3. **Build Command**: Leave empty or use `npm install`
4. **Output Directory**: Leave as `public` (or empty)
5. **Install Command**: Leave as `npm install`

### Step 2.4: Add Environment Variables (CRITICAL STEP!)

Still on the same configuration page, scroll down to **"Environment Variables"**:

Click **"Add"** and enter these THREE variables:

**Variable 1:**
- **Name**: `DATABASE_URL`
- **Value**: Paste your Supabase connection string from Step 1.3
- Example: `postgresql://postgres:MySecret123@db.abcdefgh.supabase.co:5432/postgres`

**Variable 2:**
- **Name**: `ANTHROPIC_API_KEY`
- **Value**: Your Anthropic API key (from your .env file)

**Variable 3:**
- **Name**: `OPENAI_API_KEY`
- **Value**: Your OpenAI API key (from your .env file)

### Step 2.5: Deploy!

1. Click the blue **"Deploy"** button
2. Vercel will:
   - Clone your repository
   - Install dependencies
   - Build your app
   - Deploy it to a URL

**Wait 2-5 minutes** for the deployment to complete.

### Step 2.6: Check Deployment Status

You'll see a build log with lines like:
```
Cloning repository...
Installing dependencies...
Running "npm install"
Build completed
Deploying...
✅ Deployment completed
```

If you see **"✅ Deployment completed"**, you're ready!

If you see errors, check:
- DATABASE_URL is correct
- API keys are set
- No syntax errors in build log

---

## Part 3: Verify Everything Works (5 minutes)

### Step 3.1: Visit Your Live App

1. Vercel will show you a URL like: `https://heledebatten.vercel.app`
2. Click **"Visit"** or copy the URL to your browser
3. You should see your homepage!

### Step 3.2: Check Database Tables Were Created

1. Go back to Supabase dashboard
2. Click **"Table Editor"** in the left sidebar
3. You should now see tables:
   - `articles`
   - `debates`
   - `debate_articles`
   - `admin_feedback`
   - `pending_matches`
   - `processing_log`
   - `pipeline_runs`

If you see these tables, **your database is working!**

### Step 3.3: Test Article Scraping

Option 1: Wait for scheduled scrape (runs automatically)

Option 2: Manually trigger (if you have an admin endpoint)

### Step 3.4: View Database Contents

In Supabase:
1. Click on any table (e.g., `articles`)
2. You can view, edit, and query your data directly
3. Use the SQL Editor for complex queries

---

## Part 4: Custom Domain (Optional)

### Step 4.1: Add Your Domain

If you own `heledebatten.no`:

1. In Vercel, go to your project
2. Click **"Settings" → "Domains"**
3. Click **"Add"**
4. Enter: `heledebatten.no`
5. Follow DNS configuration instructions

### Step 4.2: Configure DNS

At your domain registrar (e.g., Namecheap, GoDaddy):

Add a CNAME record:
```
Type: CNAME
Name: @ (or leave blank for root domain)
Value: cname.vercel-dns.com
```

Or use A record:
```
Type: A
Name: @
Value: 76.76.21.21
```

Wait 15-60 minutes for DNS propagation.

---

## Troubleshooting

### Error: "Cannot connect to database"

**Solution:**
1. Go to Vercel → Settings → Environment Variables
2. Check DATABASE_URL is correct
3. Make sure you replaced `[YOUR-PASSWORD]` with actual password
4. Redeploy: Deployments → ... menu → Redeploy

### Error: "Missing module 'pg'"

**Solution:**
1. Check that package.json includes `"pg": "^8.11.3"`
2. Commit and push the change to GitHub
3. Vercel will auto-redeploy

### Tables not appearing in Supabase

**Solution:**
1. Visit your Vercel app URL to trigger initialization
2. Check Vercel logs: Go to Deployment → Logs
3. Look for "✅ Database tables initialized"
4. Refresh Supabase Table Editor

### App loads but no articles

**Solution:**
1. This is normal on first deploy (database is empty)
2. Wait for first scraping run (scheduled via cron)
3. Or manually run scrapers via admin panel

### "Module not found" errors

**Solution:**
1. Delete node_modules locally: `rm -rf node_modules`
2. Run `npm install` to reinstall
3. Commit package-lock.json changes
4. Push to GitHub

---

## Monitoring & Maintenance

### View Application Logs

**Vercel:**
1. Go to your project
2. Click **"Deployments"**
3. Click on a deployment
4. Click **"Functions"** to see logs

### View Database Activity

**Supabase:**
1. Click **"Reports"** in sidebar
2. View database performance, queries, errors
3. Set up alerts for issues

### Database Backups

**Free tier:**
- Supabase creates automated backups
- Stored for 7 days
- Download via: Project Settings → Backup

**Recommended:**
- Upgrade to Pro ($25/month) for daily backups
- Or set up manual export cron job

---

## Rolling Back (If Something Goes Wrong)

### Option 1: Rollback in Vercel

1. Go to Vercel → Deployments
2. Find a working deployment
3. Click ... menu → "Promote to Production"

### Option 2: Switch Back to SQLite Locally

1. Checkout main branch:
   ```bash
   git checkout main
   ```

2. Your local app still uses SQLite

3. No data loss locally

### Option 3: Revert Git Changes

```bash
git checkout main
git branch -D vercel-postgres  # Delete the branch
```

Everything reverts to how it was before.

---

## Costs & Limits

### Supabase Free Tier
- ✅ 500MB database storage
- ✅ Unlimited API requests
- ✅ Up to 50,000 monthly active users
- ✅ 7-day log retention
- ⚠️  Database pauses after 1 week of inactivity

### Vercel Free Tier
- ✅ 100GB bandwidth/month
- ✅ Unlimited deployments
- ✅ Serverless functions included
- ✅ Automatic HTTPS
- ⚠️  Function timeout: 10 seconds

**For your use case:** Free tier is plenty for thousands of articles and moderate traffic.

---

## Next Steps After Deployment

1. ✅ Test all functionality on live site
2. ✅ Set up monitoring alerts
3. ✅ Configure custom domain (optional)
4. ✅ Set up automated backups
5. ✅ Monitor database growth

---

## Quick Commands Reference

### Deploy new changes:
```bash
git add .
git commit -m "Your changes"
git push origin vercel-postgres
```

Vercel auto-deploys on push!

### Check local app still works:
```bash
# Switch back to main branch
git checkout main

# Run locally (uses SQLite)
npm start
```

### View which database you're using:
Check server startup logs:
- `🗄️  Using SQLite database` = Local development
- `🗄️  Using PostgreSQL database` = Supabase/Production

---

## Support

**Vercel Docs:** https://vercel.com/docs
**Supabase Docs:** https://supabase.com/docs
**Your Repository:** Check DEPLOYMENT_COMPARISON.md for alternatives

---

## Success Checklist

Before considering deployment complete:

- [ ] Supabase project created
- [ ] Database connection string copied
- [ ] Vercel project created
- [ ] All 3 environment variables set (DATABASE_URL, ANTHROPIC_API_KEY, OPENAI_API_KEY)
- [ ] Deployment successful (green checkmark)
- [ ] App loads at Vercel URL
- [ ] Database tables created in Supabase
- [ ] Can view data in Supabase Table Editor
- [ ] Article scraping works
- [ ] Admin panel accessible

All checked? **You're live! 🎉**
