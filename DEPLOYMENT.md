# heledebatten.no - Deployment Guide for Render.com

## Prerequisites

Before you start, make sure you have:
- Your code pushed to a Git repository (GitHub, GitLab, or Bitbucket)
- Your API keys ready:
  - `ANTHROPIC_API_KEY` (for Claude AI)
  - `OPENAI_API_KEY` (for GPT models)

---

## Step 1: Prepare Your Code

All preparation files have been created:
- ✅ `.gitignore` - Updated to exclude sensitive files
- ✅ `server.js` - Updated to use dynamic PORT
- ✅ `render.yaml` - Render.com configuration file

### Commit and Push Changes

```bash
git add .
git commit -m "Prepare for Render.com deployment"
git push origin main
```

---

## Step 2: Create Render.com Account

1. Go to https://render.com
2. Click "Get Started for Free"
3. Sign up with:
   - GitHub (recommended - easiest integration)
   - GitLab
   - Email

---

## Step 3: Create New Web Service

### Option A: Using render.yaml (Recommended)

1. Click "New +" button in dashboard
2. Select "Blueprint"
3. Choose "Connect a repository"
4. Authorize Render to access your repository
5. Select your `debatt-tidslinje` repository
6. Render will automatically detect `render.yaml`
7. Click "Apply"

### Option B: Manual Setup

1. Click "New +" button in dashboard
2. Select "Web Service"
3. Connect your repository
4. Configure settings:
   - **Name**: `heledebatten` (or your choice)
   - **Region**: Frankfurt (closest to Norway)
   - **Branch**: `main`
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Plan**: Free

---

## Step 4: Configure Environment Variables

1. In your web service dashboard, go to "Environment" tab
2. Add the following environment variables:

```
NODE_ENV = production
ANTHROPIC_API_KEY = sk-ant-api03-... (your key)
OPENAI_API_KEY = sk-proj-... (your key)
```

3. Click "Save Changes"

---

## Step 5: Add Persistent Disk (for SQLite Database)

1. Go to "Disks" tab in your service dashboard
2. Click "Add Disk"
3. Configure:
   - **Name**: `data`
   - **Mount Path**: `/opt/render/project/src`
   - **Size**: 1 GB (free tier)
4. Click "Create Disk"

**Important**: The database files will be stored on this persistent disk so they survive deployments.

---

## Step 6: Deploy

1. Render will automatically start deploying
2. You can monitor the build logs in real-time
3. Wait for "Live" status (usually 2-5 minutes)

### What Happens During Deployment:
```
1. Installing dependencies (npm install)
2. Building application
3. Starting server (npm start)
4. Health check
5. ✅ LIVE
```

---

## Step 7: Access Your Site

Once deployed, your site will be available at:
```
https://heledebatten.onrender.com
```

(Replace `heledebatten` with your chosen service name)

---

## Step 8: Verify Deployment

Test these URLs:

1. **Frontend**:
   - https://your-app.onrender.com/

2. **API Articles**:
   - https://your-app.onrender.com/api/articles/stream

3. **API Debates**:
   - https://your-app.onrender.com/api/debates/top

4. **Admin Panel**:
   - https://your-app.onrender.com/admin.html

---

## Troubleshooting

### Build Fails

**Check build logs** for errors:
- Missing dependencies? Run `npm install` locally first
- Node version mismatch? Render uses Node 18 by default

### App Crashes After Deploy

**Check application logs**:
1. Go to "Logs" tab in Render dashboard
2. Look for error messages
3. Common issues:
   - Missing environment variables
   - Database connection issues
   - Port binding errors

### Database Issues

If database isn't persisting:
1. Verify disk is mounted at `/opt/render/project/src`
2. Check that SQLite files are being created
3. Restart service if needed

### Slow First Request

Render free tier "spins down" after 15 minutes of inactivity.
- First request after inactivity takes 30-60 seconds
- Subsequent requests are fast
- Upgrade to paid plan ($7/month) to keep always running

---

## Custom Domain Setup (Optional)

### After Testing, Add Your Domain:

1. Go to "Settings" tab
2. Scroll to "Custom Domains"
3. Click "Add Custom Domain"
4. Enter: `heledebatten.no` or `www.heledebatten.no`
5. Follow DNS configuration instructions
6. Render will automatically provision SSL certificate

### DNS Configuration:
```
Type: CNAME
Name: www (or @)
Value: heledebatten.onrender.com
```

Wait 5-60 minutes for DNS propagation.

---

## Maintenance

### Updating Your App

Push changes to GitHub:
```bash
git add .
git commit -m "Update feature"
git push origin main
```

Render automatically deploys on every push to `main` branch.

### Manual Deploy

In Render dashboard:
1. Click "Manual Deploy"
2. Select branch
3. Click "Deploy"

### View Logs

Real-time logs available in dashboard:
- Build logs
- Application logs
- Error logs

### Scaling (Paid Plans)

If traffic grows:
1. Upgrade to Starter plan ($7/month)
2. Add more instances
3. Upgrade disk size
4. Add Redis caching

---

## Cost Breakdown

### Free Tier Includes:
- ✅ 750 hours/month (1 service running 24/7)
- ✅ 1 GB persistent disk
- ✅ Automatic HTTPS
- ✅ Continuous deployment
- ⚠️  Spins down after 15 min inactivity

### Starter Plan ($7/month):
- ✅ Always running (no spin down)
- ✅ Better performance
- ✅ More disk space
- ✅ Priority support

---

## Monitoring

### Health Checks

Render automatically monitors your app:
- HTTP health checks every 30 seconds
- Automatic restarts on failures
- Email alerts on downtime

### Application Metrics

View in dashboard:
- CPU usage
- Memory usage
- Request count
- Response times

---

## Security Checklist

- ✅ Environment variables (not in code)
- ✅ HTTPS enabled automatically
- ✅ Database on persistent disk
- ✅ `.gitignore` excludes sensitive files
- ✅ API keys stored securely

---

## Next Steps

1. **Test thoroughly** on Render URL
2. **Set up custom domain** (optional)
3. **Monitor logs** for first 24 hours
4. **Set up cron jobs** for automated scraping (if needed)
5. **Consider upgrading** if traffic is high

---

## Support

- **Render Docs**: https://render.com/docs
- **Render Community**: https://community.render.com
- **Status Page**: https://status.render.com

---

## Backup Strategy

### Database Backups

Your SQLite database is on a persistent disk, but consider:

1. **Manual backups**:
   - Download via SSH (available in Render dashboard)
   - Schedule weekly downloads

2. **Automated backups** (future):
   - Add cron job to copy database to cloud storage
   - Use Render's backup services (paid plans)

---

## Success! 🎉

Your app is now live and accessible worldwide at:
**https://heledebatten.onrender.com**

Monitor initial traffic and enjoy your deployed application!
