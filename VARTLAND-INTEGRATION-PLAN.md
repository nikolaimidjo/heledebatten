# Vårt Land Integration Plan

Based on thorough analysis of Vårt Land's structure and lessons learned from other sources.

---

## Analysis Summary

### ✅ What We Found

**URL Structure:**
- Listing page: `https://www.vl.no/meninger`
- Article pattern: `https://www.vl.no/meninger/[slug]/[numeric-id]`
- ~45 articles visible on listing page
- No RSS feed available

**Metadata Quality:**
- `<meta property="article:author">` - **ALWAYS PRESENT** ✅
- `<meta property="article:published_time">` - ALWAYS PRESENT ✅
- `<meta property="article:section">` - Always "meninger" ✅
- `<meta property="article:tag">` - Contains content type (leder, etc.)
- `<meta name="description">` - Good quality summaries ✅

**HTML Selectors:**
- `.byline` - Contains author name (same as meta tag)
- NO `.author` class
- Paywall after first paragraph ("Allerede abonnent? Logg inn her")

**Special Article Types:**
1. **Individual authors:** `article:author = "Andreas Bjørntvedt"`
2. **Editorials (Ledere):** `article:author = "VÅRT LAND"` + has `article:tag = "leder"`
3. No obvious group submissions (unlike VG)

---

## Lessons Learned from Other Sources

### From Aftenposten:
✅ **JSON-LD is reliable** - but Vårt Land uses `article:author` meta tag (even better!)
✅ **Paywalls are OK** - we can get enough content for AI clustering
✅ **Published dates from meta tags are accurate**

### From VG:
✅ **`article:author` meta tag is THE solution** - Vårt Land has this!
⚠️ **Watch for generic authors** - Vårt Land has "VÅRT LAND" for editorials
✅ **`.byline` class is reliable fallback**

### From NRK:
✅ **Standard HTML scraping works when structure is clean**
✅ **Multiple selectors provide resilience**

### From Dagbladet:
⚠️ **Web scraping (not RSS) requires more error handling**
⚠️ **Rate limiting is important**

---

## Integration Strategy

### 1. Scraping Articles from Listing Page

**Approach:** Web scraping (no RSS)

```javascript
// Fetch https://www.vl.no/meninger
// Find all: a[href*="/meninger/"]
// Filter: exclude /meninger itself, deduplicate
// Expected: 40-50 articles per run
```

**Advantages:**
- Simple selector: `a[href*="/meninger/"]`
- Clean URLs, easy to deduplicate
- No pagination needed (RSS-style: get what's on page)

**Error Handling:**
- Try-catch around fetch
- Continue on individual article failures
- Log errors but don't stop pipeline

### 2. Author Extraction

**Primary:** `<meta property="article:author">`

**Fallback:** `.byline` class

**Special Cases:**
```javascript
if (author === 'VÅRT LAND') {
    // Check if it's an editorial
    const tags = $('meta[property="article:tag"]')
        .map((i, el) => $(el).attr('content'))
        .get();

    if (tags.includes('leder')) {
        author = 'Vårt Land, Lederartikkel';
    }
}
```

**Why:**
- "VÅRT LAND" is generic (like "VG Meninger")
- But it's CORRECT for editorials
- Adding "Lederartikkel" clarifies it's an institutional voice

### 3. Content Extraction

**Challenge:** Paywall after first paragraph

**Strategy:**
```javascript
// 1. Get meta description (always available, good quality)
const metaDescription = $('meta[name="description"]').attr('content');

// 2. Get visible paragraphs before paywall
const paragraphs = $('article p, .article-body p')
    .map((i, el) => $(el).text().trim())
    .get()
    .filter(text => {
        // Exclude paywall prompts
        if (text.includes('Allerede abonnent') ||
            text.toLowerCase().includes('logg inn her')) {
            return false;
        }
        return text.length > 20;
    });

// 3. Combine
const content = metaDescription
    ? `${metaDescription}\n\n${paragraphs.join('\n\n')}`
    : paragraphs.join('\n\n');
```

**Why:**
- Meta description is always available (like Aftenposten)
- First paragraph before paywall gives more context
- Filtering out paywall text keeps AI focused on content

### 4. Published Date

**Primary:** `<meta property="article:published_time">`

**Format:** ISO 8601 (e.g., "2025-11-04T19:00:08.000Z")

**Advantage:** No time zone issues (unlike Aftenposten RSS)

---

## Potential Pitfalls & Solutions

### Pitfall 1: Generic "VÅRT LAND" Author

**Problem:** Editorials have `article:author = "VÅRT LAND"` (generic)

**Solution:** ✅ Check for `article:tag = "leder"` and label as "Vårt Land, Lederartikkel"

**Why it matters:**
- Editorials are INSTITUTIONAL voices (newspaper's opinion)
- Different from individual columnists
- Should be tracked as "Vårt Land, Lederartikkel" not just "Vårt Land"

### Pitfall 2: Paywall Limiting Content

**Problem:** Only first paragraph + meta description available

**Solution:** ✅ This is acceptable
- Meta description is high quality (60-100 chars)
- First paragraph gives context
- AI can cluster with this much content
- Same as Aftenposten (proven to work)

### Pitfall 3: No RSS Feed = Manual Article Discovery

**Problem:** Can't use RSS parser, need web scraping

**Solution:** ✅ Scrape `/meninger` page directly
- Similar to how we'd handle Dagbladet if its RSS was reliable
- Gets recent articles (40-50 at a time)
- Simple selector pattern

### Pitfall 4: Duplicate Detection

**Problem:** Same article might appear multiple times on page

**Solution:** ✅ Use Set() to track seen URLs during listing page scraping

**Existing protection:** Fingerprinting in database prevents DB duplicates

### Pitfall 5: Rate Limiting

**Problem:** Fetching listing page + individual articles = many requests

**Solution:** ✅ 300ms delay between requests (already in place)

**Math:**
- 1 listing page + 50 articles = 51 requests
- At 300ms each = 15.3 seconds total
- Acceptable for daily pipeline

### Pitfall 6: Website Structure Changes

**Problem:** Vårt Land might redesign (like they use Labrador CMS which updates)

**Solution:** ✅ Multiple fallbacks
1. `article:author` meta tag (most stable)
2. `.byline` class
3. AI extraction from content (last resort)

**Monitoring:** Log when fallbacks are used

---

## Code Changes Required

### File: `scrape-and-cluster.js`

**1. Add Vårt Land to RSS_FEEDS:**
```javascript
{
    name: 'Vårt Land',
    url: 'https://www.vl.no/meninger',
    type: 'web-scraping' // Not RSS
}
```

**2. Modify `scrapeSource()` to handle web scraping:**
```javascript
if (feed.type === 'web-scraping') {
    return await scrapeWebSource(feed);
} else {
    // Existing RSS logic
}
```

**3. Add `scrapeWebSource()` function:**
```javascript
async function scrapeWebSource(feed) {
    const response = await fetch(feed.url);
    const html = await response.text();
    const $ = cheerio.load(html);

    const articles = [];
    const seen = new Set();

    $('a[href*="/meninger/"]').each((i, el) => {
        let href = $(el).attr('href');
        if (!href || href === '/meninger' || href === '/meninger/') return;

        if (!href.startsWith('http')) {
            href = 'https://www.vl.no' + href;
        }

        if (seen.has(href)) return;
        seen.add(href);

        articles.push({
            link: href,
            source: feed.name
        });
    });

    return articles;
}
```

**4. Update `fetchFullArticle()` for Vårt Land:**
```javascript
} else if (source === 'Vårt Land') {
    // Meta description (always available)
    const metaDescription = $('meta[name="description"]').attr('content') || '';

    // Paragraphs before paywall
    const articleParagraphs = $('article p, .article-body p, [class*="article"] p')
        .map((i, el) => $(el).text().trim())
        .get()
        .filter(text => {
            if (text.includes('Allerede abonnent') ||
                text.toLowerCase().includes('logg inn her')) {
                return false;
            }
            return text.length > 20;
        })
        .join('\n\n');

    content = metaDescription
        ? `${metaDescription}\n\n${articleParagraphs}`
        : articleParagraphs;

    // Author from meta tag (primary) or byline (fallback)
    if (!author) {
        author = $('meta[property="article:author"]').attr('content');

        if (!author) {
            author = $('.byline').first().text().trim();
        }

        // Handle editorials
        if (author === 'VÅRT LAND') {
            const tags = $('meta[property="article:tag"]')
                .map((i, el) => $(el).attr('content'))
                .get();

            if (tags.includes('leder')) {
                author = 'Vårt Land, Lederartikkel';
            }
        }
    }
}
```

**5. Add Vårt Land to author selectors:**
```javascript
const authorSelectors = [
    '.byline',
    '.author',
    '[class*="byline"]',
    '[class*="author"]',
    '[rel="author"]',
    '.article-author',
    'meta[name="author"]',
    'meta[property="article:author"]'  // VG and Vårt Land use this!
];
```

---

## Testing Plan

### Phase 1: Isolated Testing
1. Run `test-vartland.js` to verify current analysis
2. Create `test-vartland-integration.js` to test scraping logic
3. Verify 40-50 articles found
4. Verify metadata extraction on 10 sample articles

### Phase 2: Integration Testing
1. Add Vårt Land to `scrape-and-cluster.js`
2. Run pipeline in test mode (console.log, no DB writes)
3. Verify:
   - Articles scraped successfully
   - Authors extracted correctly
   - Editorials labeled as "Lederartikkel"
   - Content quality sufficient for AI
   - No crashes or timeouts

### Phase 3: Live Testing
1. Run full pipeline with Vårt Land enabled
2. Check database for new articles
3. Verify no duplicates
4. Spot-check 5 articles manually

### Phase 4: Backfill
1. Create `update-vartland-authors.js` (if needed)
2. Check for any articles with missing/generic authors
3. Re-process if necessary

---

## Success Criteria

✅ 30-50 Vårt Land articles scraped per run
✅ >95% have proper authors (not NULL)
✅ Editorials labeled as "Vårt Land, Lederartikkel"
✅ No crashes or infinite loops
✅ Content quality sufficient for AI clustering (verified with test)
✅ Deduplication working correctly
✅ Rate limiting respected (300ms between requests)

---

## Rollback Plan

If integration fails:
1. Comment out Vårt Land from RSS_FEEDS array
2. Articles already in DB remain (no data loss)
3. Investigate logs
4. Fix issues
5. Re-enable

**Risk level:** LOW
- No changes to existing sources
- Vårt Land isolated in its own conditional blocks
- Database fingerprinting prevents duplicates

---

## Timeline Estimate

- Code changes: 20-30 minutes
- Testing: 10-15 minutes
- Documentation update: 5-10 minutes

**Total: ~45-55 minutes**

---

## Next Steps

1. ✅ Update `scrape-and-cluster.js` with Vårt Land logic
2. ✅ Test with sample URLs
3. ✅ Run full pipeline
4. ✅ Update `SCRAPING-STRATEGIES.md`
5. ✅ Create backfill script if needed
6. ✅ Monitor first few runs

---

## Open Questions

None! Analysis is complete and strategy is clear.
