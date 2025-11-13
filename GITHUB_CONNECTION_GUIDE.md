# How to Select Your Repository in Render

## Complete Guide: Connecting GitHub and Selecting Your Repo

---

## Starting Point

You've clicked "New +" → "Blueprint" (or "Web Service") in Render dashboard.

You're now on a page that needs you to connect a repository.

---

## Step 1: First Time Connection (If Never Connected GitHub Before)

### What You'll See:

A screen with this heading:
**"Connect a Repository"** or **"Select a Repository"**

Below that, you'll see buttons:
```
┌────────────────────────────┐
│  🐙 Connect GitHub         │  ← Click this
├────────────────────────────┤
│  🦊 Connect GitLab         │
├────────────────────────────┤
│  🪣 Connect Bitbucket      │
└────────────────────────────┘
```

### Action: Click "Connect GitHub"

---

## Step 2: GitHub Authorization Page

### You'll be redirected to GitHub

The page will say:
**"Render by Render would like permission to:"**

You'll see a list of permissions:
- Read access to code
- Read metadata
- Read and write access to administration, checks, and pull requests

### Two Options Will Appear:

```
○ All repositories
   Install Render on all current and future repositories

○ Only select repositories  ← Recommended for security
   Choose specific repositories
```

### Choose "Only select repositories"

---

## Step 3: Select Your Repository

### After choosing "Only select repositories":

A dropdown menu appears below:
```
┌─────────────────────────────────────┐
│ Select repositories          [▼]    │
└─────────────────────────────────────┘
```

### Click the dropdown

You'll see a list of ALL your GitHub repositories:
```
┌─────────────────────────────────────┐
│ 🔍 Search repositories...           │
├─────────────────────────────────────┤
│ ☐ my-first-project                  │
│ ☐ website-2023                      │
│ ☐ debatt-tidslinje          ← Find this one!
│ ☐ random-scripts                    │
│ ☐ portfolio-site                    │
│ ...                                 │
└─────────────────────────────────────┘
```

### Finding Your Repo:

**Option A: Scroll through the list**
- Repositories are usually alphabetically sorted
- Look for "debatt-tidslinje"

**Option B: Use the search box** (Faster!)
- Type "debatt" in the search box at the top
- The list filters to show only matching repos
- You should see "debatt-tidslinje"

### Select the repository:

Click the checkbox next to **"debatt-tidslinje"**
```
☑ debatt-tidslinje   ← Checked!
```

### Important:
- You can select multiple repositories if you want
- Only select debatt-tidslinje for now
- You can add more later in Settings

---

## Step 4: Complete GitHub Authorization

After selecting your repository, scroll down to find:

```
┌────────────────────────────────────┐
│                                    │
│  [Install & Authorize]             │  ← Click this button
│                                    │
└────────────────────────────────────┘
```

### Click "Install & Authorize"

This will:
1. Install Render app on your GitHub account
2. Grant permissions to access your repo
3. Redirect you back to Render

**Wait time:** 2-5 seconds while redirecting

---

## Step 5: Back in Render - Repository List

### You're redirected back to Render

Now you'll see a different screen with your connected repositories:

```
┌────────────────────────────────────────────┐
│  Your Repositories                         │
├────────────────────────────────────────────┤
│  🔍 Search repositories...                 │
├────────────────────────────────────────────┤
│  👤 YourGitHubUsername                     │
│  ├─ debatt-tidslinje                       │ ← Your repo!
│  │  main • Updated 2 hours ago             │
│  │  Node.js • Public                       │
│  │                                          │
│  │  [Connect] ────────────────────►         │ ← Click Connect
└────────────────────────────────────────────┘
```

### What the info means:
- **main** = your default branch
- **Updated 2 hours ago** = last commit time
- **Node.js** = Render detected it's a Node project
- **Public/Private** = repository visibility

### Action: Click "Connect" button

The button is on the right side of your repository row.

---

## Step 6: Repository Selected!

### After clicking "Connect":

**For Blueprint:**
- Render scans your repo for `render.yaml`
- Shows preview of what will be created
- You'll see "✓ Web Service: heledebatten"
- Click "Apply" to continue

**For Manual Web Service:**
- Render fills in some fields automatically
- Branch: main (auto-detected)
- Runtime: Node (auto-detected)
- You fill in the rest (name, region, etc.)
- Click "Create Web Service"

---

## Alternative: If Already Connected GitHub

If you connected GitHub to Render before:

### You'll skip the authorization

Instead, you go directly to repository selection:

```
┌────────────────────────────────────────────┐
│  Select a Repository                       │
├────────────────────────────────────────────┤
│  🔍 Search repositories...                 │
│                                            │
│  👤 YourGitHubUsername        [Configure]  │
│                                            │
│  Recently used:                            │
│  • my-other-project                        │
│  • another-site                            │
│                                            │
│  All repositories:                         │
│  • debatt-tidslinje            [Connect]   │ ← Click here
│  • portfolio                   [Connect]   │
│  • test-project                [Connect]   │
└────────────────────────────────────────────┘
```

### Just click "Connect" next to debatt-tidslinje

That's it! Skip to Step 6 above.

---

## Visual Flow Diagram

```
Start
  ↓
[Connect GitHub Button]
  ↓
GitHub Authorization Page
  ↓
"Only select repositories" ○
  ↓
[Dropdown Menu Opens]
  ↓
Type "debatt" in search
  ↓
☑ Check "debatt-tidslinje"
  ↓
[Install & Authorize]
  ↓
Redirect back to Render
  ↓
See your repo in list
  ↓
[Connect] button appears
  ↓
Click [Connect]
  ↓
Repository Selected! ✅
  ↓
Continue with setup
```

---

## Troubleshooting

### Problem: "No repositories found"

**Cause:** GitHub permissions not granted

**Solution:**
1. Go to GitHub.com
2. Click your profile picture (top right)
3. Settings → Applications
4. Find "Render" in "Installed GitHub Apps"
5. Click "Configure"
6. Grant access to repositories
7. Go back to Render and refresh

### Problem: "Can't find debatt-tidslinje in the list"

**Possible causes:**

**1. Repository name is different**
- Check on GitHub: github.com/YourUsername
- Look at your repositories
- Note the exact name (case-sensitive)

**2. Repository is in an organization**
- Look under organization name, not your personal account
- May need organization admin to grant Render access

**3. Repository is private and permissions not granted**
- Make sure you selected the repo in GitHub authorization
- Try disconnecting and reconnecting GitHub in Render

**Solution:**
1. Use the search box in Render
2. Type part of your repo name
3. If still not found, go to Render Settings → GitHub
4. Click "Manage repositories"
5. Add your repo to the list

### Problem: "Permission denied" error

**Cause:** Render doesn't have admin access

**Solution:**
1. Go to GitHub repo settings
2. Settings → Manage access
3. Make sure Render has "Write" permissions
4. If Render isn't listed, reinstall the Render GitHub app

### Problem: Multiple accounts (personal + work)

**Issue:** You have multiple GitHub accounts

**Solution:**
1. Make sure you're logged into the RIGHT GitHub account
2. In Render: Settings → Account → Connected Accounts
3. Disconnect GitHub
4. Log out of GitHub
5. Log into the CORRECT GitHub account
6. Go back to Render and reconnect

### Problem: Repository already connected to another Render account

**Error:** "This repository is already connected"

**Solution:**
- Each repo can only connect to ONE Render account
- Use a different Render account
- Or disconnect from the other account first

---

## Pro Tips

### Tip 1: Search is Your Friend
Don't scroll through hundreds of repos. Use the search box!

### Tip 2: Grant Access to Multiple Repos at Once
If you plan to deploy multiple projects:
- Select all repos you might use during GitHub authorization
- Saves time later

### Tip 3: Repository Name Must Match Exactly
- "debatt-tidslinje" ≠ "Debatt-Tidslinje" (case matters)
- "debatt-tidslinje" ≠ "debatt_tidslinje" (dash vs underscore)

### Tip 4: Check Repository Visibility
Render works with both public and private repos:
- Public repos: No extra steps
- Private repos: Need pro Render account (after free trial)

### Tip 5: Organization Repos Need Approval
If your repo is under a GitHub organization:
- Organization owner must approve Render app installation
- You might need to request access

---

## Quick Checklist

Before moving forward, verify:
- [ ] GitHub is connected to Render
- [ ] You can see "debatt-tidslinje" in the repository list
- [ ] The repository shows the correct branch (main)
- [ ] You clicked "Connect" button
- [ ] You're now on the setup page (Blueprint or Manual)

All checked? ✅ You're ready to continue!

---

## Still Confused?

### Can't see "Connect GitHub" button?
- Make sure you clicked "New +" → "Blueprint" or "Web Service"
- Look for a large button with GitHub logo
- It should be prominently displayed

### Connected but repo not showing?
- Click "Configure" or "Manage repositories" link
- Add your repo to the allowed list in GitHub
- Return to Render and refresh

### Wrong repository selected?
- Before clicking final "Apply" or "Create", you can go back
- Click browser back button
- Start repository selection again

### Need to reconnect GitHub?
1. Render Dashboard
2. Account Settings (top right, your profile picture)
3. Connected Accounts
4. GitHub → "Disconnect"
5. Start over from Step 1

---

## Next Steps

Once you've selected your repository:
- ✅ You're ready to configure your service
- ✅ Render knows where your code lives
- ✅ Continue with service settings (name, region, etc.)

**Go back to RENDER_SETUP_DETAILED.md Step 3.4** to continue setup!
