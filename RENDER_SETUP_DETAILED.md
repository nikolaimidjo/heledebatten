# Render.com Setup - Detailed Step 3 Guide

## Step 3: Create New Web Service (Detailed Walkthrough)

After you've signed up and logged into Render.com, follow these exact steps:

---

## Method 1: Using Blueprint (Easiest - Recommended)

### 3.1: Access Dashboard
After logging in, you'll see your Render Dashboard.
- Look for a blue button in the top right that says **"New +"**
- Click it

### 3.2: Select Blueprint
From the dropdown menu, you'll see several options:
- Web Service
- Static Site
- Private Service
- Background Worker
- Cron Job
- **Blueprint** ← Click this one

### 3.3: Connect Repository
You'll see a screen titled "Create a new Blueprint Instance"

**First time:**
1. Click **"Connect a repository"** button
2. You'll see options:
   - **Connect GitHub** (recommended)
   - Connect GitLab
   - Connect Bitbucket

3. Click **"Connect GitHub"**
4. GitHub will ask for permissions:
   - "Render would like to access your repositories"
   - You can choose:
     - **"All repositories"** (easier)
     - **"Only select repositories"** (more secure - select debatt-tidslinje)

5. Click **"Install & Authorize"**

**If already connected:**
1. You'll see a list of your repositories
2. Use the search box to find "debatt-tidslinje"
3. Click on your repository

### 3.4: Configure Blueprint
After selecting your repository:

1. **Render will scan your repository** and find `render.yaml`
2. You'll see a preview showing:
   ```
   Services to create:
   ✓ Web Service: heledebatten
     - Region: Frankfurt
     - Environment: Node
     - Plan: Free
   ```

3. **Important**: Look for any errors or warnings
   - If it says "render.yaml found" ✅ - you're good
   - If not, check that render.yaml is in your root directory

4. Click the blue **"Apply"** button at the bottom

### 3.5: What Happens Next
After clicking Apply:

1. **Service Creation** (5-10 seconds)
   - Render creates your web service
   - Sets up environment
   - Configures networking

2. **You're redirected** to your service dashboard
   - You'll see: "heledebatten" (or your service name)
   - Status will show: "Creating..."

3. **STOP HERE** - Don't deploy yet!
   - You need to add environment variables first
   - Go to **Step 4** in main DEPLOYMENT.md

---

## Method 2: Manual Setup (Alternative)

If Blueprint doesn't work or you prefer manual setup:

### 3.1: Access Dashboard
- Click **"New +"** button (top right)

### 3.2: Select Web Service
- Click **"Web Service"** from dropdown

### 3.3: Connect Repository
Same as Method 1, Step 3.3 above

### 3.4: Configure Service Manually

You'll see a form with many fields. Fill them out:

#### **1. General**
- **Name**: `heledebatten`
  - This will be your URL: heledebatten.onrender.com
  - Must be unique across all Render
  - Use lowercase, numbers, and hyphens only

- **Region**: Select **"Frankfurt (EU Central)"**
  - Dropdown menu with all regions
  - Frankfurt is closest to Norway
  - Reduces latency for Norwegian users

- **Branch**: `main`
  - Or whatever your default branch is called
  - Type it exactly as it appears in GitHub

- **Root Directory**: (leave blank)
  - Only needed if your code is in a subdirectory
  - Your code is in the root, so leave empty

#### **2. Build & Deploy**
- **Runtime**: Auto-detected as **"Node"**
  - Should show "Node" automatically
  - If not, select from dropdown

- **Build Command**: `npm install`
  - This installs all dependencies
  - Exactly as written (no quotes)

- **Start Command**: `npm start`
  - This runs your server
  - Exactly as written (no quotes)

#### **3. Plan**
- Select **"Free"**
  - Click the Free plan option
  - You'll see: "$0/month"
  - Includes 750 hours/month

#### **4. Advanced (Expand this section)**
Click "Advanced" to reveal more options:

- **Auto-Deploy**: YES (toggle ON)
  - Automatically deploys when you push to GitHub
  - Recommended for easy updates

- **Health Check Path**: `/`
  - Leave as default
  - Render will check this URL to verify app is running

#### **5. Environment Variables (SKIP for now)**
- Don't add variables yet
- We'll add them in Step 4
- Click **"Create Web Service"**

### 3.5: Initial Deploy Starts
After clicking "Create Web Service":

1. Render immediately starts building
2. You'll see build logs scrolling:
   ```
   ==> Cloning from https://github.com/...
   ==> Running build command 'npm install'
   ==> Installing dependencies...
   ```

3. **This will FAIL** - that's OK!
   - Missing environment variables
   - We'll add them next in Step 4

---

## Visual Guide: What You'll See

### Dashboard After Creating Service

```
┌─────────────────────────────────────────────┐
│ heledebatten                          [•]   │  ← Your service name
├─────────────────────────────────────────────┤
│ Status: Building...                         │
│                                             │
│ [Events] [Logs] [Environment] [Settings]   │  ← Navigation tabs
│                                             │
│ Build Logs:                                 │
│ > Installing dependencies                   │
│ > npm install                               │
│ > ...                                       │
└─────────────────────────────────────────────┘
```

### Navigation Tabs Explained

**Events**: Timeline of deployments and changes
**Logs**: Real-time application output (errors, console.log)
**Environment**: Where you add API keys (Step 4)
**Settings**: Service configuration, domains, etc.

---

## Common Issues at This Step

### Issue 1: "Repository not found"
**Solution**:
- Go to GitHub Settings → Applications → Render
- Grant access to the repository
- Try connecting again

### Issue 2: "Blueprint file invalid"
**Solution**:
- Check that `render.yaml` is in the root directory
- Verify YAML formatting (no tabs, only spaces)
- Use Method 2 (Manual Setup) instead

### Issue 3: "Name already taken"
**Solution**:
- Choose a different service name
- Try: `heledebatten-no`, `heledebatten-test`, etc.
- The name must be globally unique

### Issue 4: "Region not available"
**Solution**:
- If Frankfurt isn't available, choose:
- Second choice: Oregon (US West)
- Third choice: Ohio (US East)

### Issue 5: Build starts immediately
**Solution**:
- Let it fail (it's missing API keys)
- Go to Environment tab
- Add your keys (Step 4)
- Click "Manual Deploy" to retry

---

## What NOT to Do

❌ **Don't click "Manual Deploy" yet**
   - Wait until environment variables are added

❌ **Don't close the browser**
   - Keep the tab open while setting up

❌ **Don't add API keys in render.yaml**
   - They should ONLY be in the dashboard
   - Never commit secrets to Git

❌ **Don't worry if first build fails**
   - Expected without environment variables
   - We'll fix it in Step 4

---

## Next Step

After completing Step 3, you should have:
- ✅ Service created in Render dashboard
- ✅ Connected to your GitHub repository
- ✅ Build may have started (and possibly failed)
- ✅ Ready to add environment variables

**Now go to Step 4** in DEPLOYMENT.md to add your API keys.

---

## Quick Checklist

Before moving to Step 4, verify:
- [ ] You can see your service in Render dashboard
- [ ] Service name is correct (e.g., "heledebatten")
- [ ] Region is set to Frankfurt (or closest to you)
- [ ] Repository is connected
- [ ] You can see the "Environment" tab

If all checked ✅, proceed to **Step 4: Configure Environment Variables**

---

## Still Stuck?

### Can't find the "New +" button?
- Make sure you're on the Dashboard page
- Look in the top-right corner
- It's a blue button with a plus icon

### Service created but can't find it?
- Go to Dashboard: https://dashboard.render.com
- Look under "Web Services" section
- Should see "heledebatten" (or your service name)

### Need to start over?
1. Go to your service dashboard
2. Click "Settings" (bottom of left menu)
3. Scroll to bottom
4. Click "Delete Web Service"
5. Start Step 3 again

### Want to switch from Blueprint to Manual?
- You can't switch after creation
- Delete the service and recreate manually
- Or just continue - Blueprint works the same way

---

## Pro Tips

💡 **Bookmark your service URL**
   After creation: https://dashboard.render.com/web/[service-id]

💡 **Enable notifications**
   Settings → Notifications → Enable email alerts for deploy failures

💡 **Check the Events tab**
   Shows complete history of all deployments and changes

💡 **Build logs are your friend**
   If something fails, the build log usually tells you exactly what's wrong

---

## Visual Summary

```
Step 3 Flow:

1. Dashboard
   ↓
2. Click "New +" → Blueprint
   ↓
3. Connect GitHub Repository
   ↓
4. Select "debatt-tidslinje"
   ↓
5. Render detects render.yaml
   ↓
6. Click "Apply"
   ↓
7. Service Created! ✅
   ↓
8. Go to Step 4 (Add Environment Variables)
```

---

That's it! Once you've completed these steps, you're ready to add your API keys and deploy.
