// Global state
let claudeDebates = [];
let systemDebates = [];
let pendingDebates = [];
let allDebatesData = []; // For "Alle debatter" tab
let allArticles = []; // All articles from curated-articles.json
let filteredArticles = []; // Filtered articles for display
let currentDebateFilter = 'all'; // Filter for debates tab

// Load Claude-detected debates
async function loadClaudeDebates() {
    try {
        const response = await fetch('/claude-detected-debates-v2.json');
        const data = await response.json();
        claudeDebates = data.debates || [];
        return claudeDebates;
    } catch (error) {
        console.error('Feil ved lasting av Claude-debatter:', error);
        return [];
    }
}

// Load system debates (those currently in debates.json)
async function loadSystemDebates() {
    try {
        const response = await fetch('http://localhost:3000/api/debates');
        const data = await response.json();

        if (data.success) {
            systemDebates = data.debates;
        }
        return systemDebates;
    } catch (error) {
        console.error('Feil ved lasting av system-debatter:', error);
        return [];
    }
}

// Load pending debates (from automated pipeline)
async function loadPendingDebates() {
    try {
        const response = await fetch('http://localhost:3000/api/admin/debates/pending');
        const data = await response.json();

        if (data.success) {
            pendingDebates = data.debates || [];
        }
        return pendingDebates;
    } catch (error) {
        console.error('Feil ved lasting av pending debatter:', error);
        return [];
    }
}

// Update statistics and counts
function updateStats() {
    const totalDebates = claudeDebates.length;
    const publishedDebates = systemDebates.filter(d => d.status === 'active').length;
    const totalArticles = claudeDebates.reduce((sum, d) => sum + d.articles.length, 0);
    const pendingCount = pendingDebates.length;

    // Update old stat elements if they exist
    const totalDebatesEl = document.getElementById('total-debates');
    const publishedDebatesEl = document.getElementById('published-debates');
    const totalArticlesEl = document.getElementById('total-articles');
    const pendingDebatesEl = document.getElementById('pending-debates');

    if (totalDebatesEl) totalDebatesEl.textContent = totalDebates;
    if (publishedDebatesEl) publishedDebatesEl.textContent = publishedDebates;
    if (totalArticlesEl) totalArticlesEl.textContent = totalArticles;
    if (pendingDebatesEl) pendingDebatesEl.textContent = pendingCount;

    // Update tab counts
    const pendingCountEl = document.getElementById('pending-count');
    const debatesCountEl = document.getElementById('debates-count');
    const articlesCountEl = document.getElementById('articles-count');

    if (pendingCountEl) pendingCountEl.textContent = pendingCount;
    if (debatesCountEl) debatesCountEl.textContent = allDebatesData.length;
    if (articlesCountEl) articlesCountEl.textContent = allArticles.length;

    // Update review page badge count (fetch from review API)
    updateReviewBadgeCount();
}

// Update the review page badge with pending count from review endpoint
async function updateReviewBadgeCount() {
    try {
        const response = await fetch('http://localhost:3000/api/debates/review');
        const data = await response.json();

        if (data.success && data.debates) {
            const reviewPendingCount = data.debates.pending ? data.debates.pending.length : 0;
            const reviewBadgeEl = document.getElementById('review-pending-badge');

            if (reviewBadgeEl) {
                reviewBadgeEl.textContent = reviewPendingCount;

                // Highlight badge if there are pending items
                if (reviewPendingCount > 0) {
                    reviewBadgeEl.style.background = '#f44336';
                    reviewBadgeEl.style.animation = 'pulse 2s infinite';
                } else {
                    reviewBadgeEl.style.background = 'rgba(255,255,255,0.3)';
                    reviewBadgeEl.style.animation = 'none';
                }
            }
        }
    } catch (error) {
        console.error('Error fetching review badge count:', error);
    }
}

// Display pending debates from automated pipeline
function displayPendingDebates() {
    const container = document.getElementById('pending-debates-container');

    if (!container) return; // Element doesn't exist in HTML yet

    if (pendingDebates.length === 0) {
        container.innerHTML = '<p style="color: #999; text-align: center; padding: 2rem;">Ingen debatter venter på godkjenning</p>';
        return;
    }

    // Sort by creation date (newest first)
    const sortedDebates = [...pendingDebates].sort((a, b) =>
        new Date(b.createdAt) - new Date(a.createdAt)
    );

    const html = sortedDebates.map((debate, index) => createPendingDebateHTML(debate, index)).join('');
    container.innerHTML = html;
}

// Create HTML for a pending debate
function createPendingDebateHTML(debate, index) {
    // Determine status badge based on debate status and is_published
    const isPending = debate.status === 'pending';
    const isUnpublishedActive = debate.status === 'active' && debate.is_published === 0;

    let statusBadge;
    if (isPending) {
        statusBadge = '<span style="background: #ff9800; color: white; padding: 0.2rem 0.6rem; border-radius: 12px; font-size: 0.8rem; margin-left: 0.5rem; font-weight: bold;">⏳ VENTER</span>';
    } else if (isUnpublishedActive) {
        statusBadge = '<span style="background: #4caf50; color: white; padding: 0.2rem 0.6rem; border-radius: 12px; font-size: 0.8rem; margin-left: 0.5rem; font-weight: bold;">✓ AKTIV (upublisert)</span>';
    } else {
        statusBadge = '';
    }

    return `
        <div class="debate-cluster pending-debate" id="pending-debate-${index}">
            <div class="debate-cluster-header" onclick="togglePendingDebate(${index})">
                <div class="debate-cluster-info">
                    <div class="debate-cluster-title">
                        ${debate.title}
                        ${statusBadge}
                    </div>
                    <div style="color: #555; font-size: 0.9rem; margin: 0.5rem 0; line-height: 1.4;">
                        ${debate.description}
                    </div>
                    <div class="debate-cluster-meta">
                        <span class="debate-theme-tag">#${debate.tags?.[0] || 'Ukjent'}</span>
                        <span class="debate-article-count">${debate.stats?.articleCount || debate.articles?.length || 0} artikler</span>
                        <span style="color: #999; font-size: 0.85rem;">Opprettet: ${new Date(debate.createdAt).toLocaleDateString('nb-NO')}</span>
                    </div>
                </div>
                <div class="expand-icon">▼</div>
            </div>

            <div class="debate-cluster-content">
                <div class="debate-cluster-inner">
                    ${debate.summary ? `
                        <div class="debate-summary">
                            <strong>Oppsummering:</strong> ${debate.summary}
                        </div>
                    ` : ''}

                    ${debate.eventContext ? `
                        <div style="margin-bottom: 1.5rem;">
                            <div style="font-weight: bold; color: #333; margin-bottom: 0.5rem; font-size: 0.95rem;">
                                🔥 Hendelse som utløste debatten:
                            </div>
                            <div style="background: #fff3e0; padding: 1rem; border-radius: 5px; border-left: 3px solid #ff9800;">
                                <div style="color: #333; margin-bottom: 0.5rem; line-height: 1.5;">
                                    ${debate.eventContext}
                                </div>
                                ${debate.eventDate ? `
                                    <div style="font-size: 0.85rem; color: #999;">
                                        📅 ${new Date(debate.eventDate).toLocaleDateString('nb-NO')}
                                    </div>
                                ` : ''}
                            </div>
                        </div>
                    ` : ''}

                    <div class="debate-articles">
                        <div class="debate-articles-title">
                            📰 Artikler i debatten (${debate.articles?.length || 0})
                        </div>
                        ${(debate.articles || []).map(article => `
                            <div class="debate-article-item">
                                <div class="debate-article-title">${article.title}</div>
                                <div class="debate-article-meta">
                                    <span>${article.source}</span>
                                    <span>${new Date(article.date).toLocaleDateString('nb-NO')}</span>
                                </div>
                                <a href="${article.url}" target="_blank" class="debate-article-link">
                                    Les artikkel →
                                </a>
                            </div>
                        `).join('')}
                    </div>

                    <div class="debate-actions" style="display: flex; gap: 1rem;">
                        <button class="publish-btn" onclick="approvePendingDebate('${debate.id}')">
                            ✅ Godkjenn og publiser
                        </button>
                        <button class="unpublish-btn" onclick="rejectPendingDebate('${debate.id}')">
                            ❌ Avvis
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// Toggle pending debate expansion
function togglePendingDebate(index) {
    const cluster = document.getElementById(`pending-debate-${index}`);
    if (cluster) {
        cluster.classList.toggle('expanded');
    }
}

// Approve a pending debate
async function approvePendingDebate(debateId) {
    const debate = pendingDebates.find(d => d.id === debateId);

    if (!debate) {
        alert('Kunne ikke finne debatt');
        return;
    }

    if (!confirm(`Godkjenn og publiser debatten "${debate.title}"?`)) {
        return;
    }

    try {
        const response = await fetch(`http://localhost:3000/api/admin/debates/${debateId}/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        const data = await response.json();

        if (data.success) {
            alert(`✅ "${debate.title}" er godkjent og publisert!`);
            // Reload all data to update UI
            await Promise.all([
                loadPendingDebates(),
                loadSystemDebates()
            ]);
            updateStats();
            displayPendingDebates();
            displayDebates();
        } else {
            alert('Feil: ' + (data.error || 'Kunne ikke godkjenne debatt'));
        }
    } catch (error) {
        console.error('Feil ved godkjenning:', error);
        alert('Kunne ikke godkjenne debatt');
    }
}

// Reject a pending debate
async function rejectPendingDebate(debateId) {
    const debate = pendingDebates.find(d => d.id === debateId);

    if (!debate) {
        alert('Kunne ikke finne debatt');
        return;
    }

    if (!confirm(`Avvis debatten "${debate.title}"? Den vil ikke vises på forsiden.`)) {
        return;
    }

    try {
        const response = await fetch(`http://localhost:3000/api/admin/debates/${debateId}/reject`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        const data = await response.json();

        if (data.success) {
            alert(`❌ "${debate.title}" er avvist`);
            // Reload pending debates to update UI
            await loadPendingDebates();
            updateStats();
            displayPendingDebates();
        } else {
            alert('Feil: ' + (data.error || 'Kunne ikke avvise debatt'));
        }
    } catch (error) {
        console.error('Feil ved avvisning:', error);
        alert('Kunne ikke avvise debatt');
    }
}

// Display debates as expandable clusters
function displayDebates() {
    const container = document.getElementById('debates-container');

    if (claudeDebates.length === 0) {
        container.innerHTML = '<p style="color: #999;">Ingen debatter funnet. Kjør Claude-detektoren på nytt for å oppdage debatter.</p>';
        return;
    }

    // Sort debates: first by number of articles (descending), then by latest article date (newest first)
    const sortedDebates = [...claudeDebates].sort((a, b) => {
        // First priority: number of articles
        if (b.articles.length !== a.articles.length) {
            return b.articles.length - a.articles.length;
        }

        // Second priority: latest article date
        const latestDateA = Math.max(...a.articles.map(art => new Date(art.date).getTime()));
        const latestDateB = Math.max(...b.articles.map(art => new Date(art.date).getTime()));
        return latestDateB - latestDateA;
    });

    const html = sortedDebates.map((debate, index) => createDebateClusterHTML(debate, index)).join('');
    container.innerHTML = html;
}

// Create HTML for a debate cluster
function createDebateClusterHTML(debate, index) {
    // Check if this debate is already published
    const isPublished = systemDebates.some(d =>
        d.title.toLowerCase() === debate.title.toLowerCase()
    );

    const publishBtn = isPublished
        ? `<button class="unpublish-btn" onclick="unpublishDebate('${debate.title}')">
             📤 Fjern fra forsiden
           </button>`
        : `<button class="publish-btn" onclick="publishDebate(${index})">
             ✅ Publiser til forsiden
           </button>`;

    // Score badge color
    const scoreColor = debate.debateScore >= 9 ? '#4caf50' :
                       debate.debateScore >= 7 ? '#2196F3' : '#ff9800';

    return `
        <div class="debate-cluster" id="debate-cluster-${index}">
            <div class="debate-cluster-header" onclick="toggleDebateCluster(${index})">
                <div class="debate-cluster-info">
                    <div class="debate-cluster-title">
                        ${debate.title}
                        ${debate.debateScore ? `<span style="background: ${scoreColor}; color: white; padding: 0.2rem 0.6rem; border-radius: 12px; font-size: 0.8rem; margin-left: 0.5rem; font-weight: bold;">⭐ ${debate.debateScore}/10</span>` : ''}
                    </div>
                    <div style="color: #555; font-size: 0.9rem; margin: 0.5rem 0; line-height: 1.4;">
                        ${debate.description}
                    </div>
                    <div class="debate-cluster-meta">
                        <span class="debate-theme-tag">#${debate.theme}</span>
                        <span class="debate-article-count">${debate.articles.length} artikler</span>
                    </div>
                </div>
                <div class="expand-icon">▼</div>
            </div>

            <div class="debate-cluster-content">
                <div class="debate-cluster-inner">
                    ${debate.summary ? `
                        <div class="debate-summary">
                            <strong>Oppsummering:</strong> ${debate.summary}
                        </div>
                    ` : ''}

                    ${debate.reasoning ? `
                        <div class="debate-summary" style="border-left-color: #764ba2;">
                            <strong>AI-analyse:</strong> ${debate.reasoning}
                        </div>
                    ` : ''}

                    ${debate.eventContext ? `
                        <div style="margin-bottom: 1.5rem;">
                            <div style="font-weight: bold; color: #333; margin-bottom: 0.5rem; font-size: 0.95rem;">
                                🔥 Hendelse som utløste debatten:
                            </div>
                            <div style="background: #fff3e0; padding: 1rem; border-radius: 5px; border-left: 3px solid #ff9800;">
                                <div style="color: #333; margin-bottom: 0.5rem; line-height: 1.5;">
                                    ${debate.eventContext}
                                </div>
                                ${debate.eventDate ? `
                                    <div style="font-size: 0.85rem; color: #999;">
                                        📅 ${new Date(debate.eventDate).toLocaleDateString('nb-NO')}
                                    </div>
                                ` : ''}
                            </div>
                        </div>
                    ` : ''}

                    <div class="debate-articles">
                        <div class="debate-articles-title">
                            📰 Artikler i debatten (${debate.articles.length})
                        </div>
                        ${debate.articles.map(article => `
                            <div class="debate-article-item">
                                <div class="debate-article-title">${article.title}</div>
                                <div class="debate-article-meta">
                                    <span>${article.source}</span>
                                    <span>${new Date(article.date).toLocaleDateString('nb-NO')}</span>
                                </div>
                                <a href="${article.url}" target="_blank" class="debate-article-link">
                                    Les artikkel →
                                </a>
                            </div>
                        `).join('')}
                    </div>

                    <div class="debate-actions">
                        ${publishBtn}
                    </div>
                </div>
            </div>
        </div>
    `;
}

// Toggle debate cluster expansion
function toggleDebateCluster(index) {
    const cluster = document.getElementById(`debate-cluster-${index}`);
    if (cluster) {
        cluster.classList.toggle('expanded');
    }
}

// Publish debate to front page
async function publishDebate(index) {
    const debate = claudeDebates[index];

    if (!debate) {
        alert('Kunne ikke finne debatt');
        return;
    }

    const debateData = {
        title: debate.title,
        description: debate.description,
        summary: debate.summary,
        keywords: debate.keywords || [],
        tags: [debate.theme],
        eventContext: debate.eventContext || null,
        eventDate: debate.eventDate || null,
        articles: debate.articles || []
    };

    try {
        const response = await fetch('http://localhost:3000/api/admin/debates', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(debateData)
        });

        const data = await response.json();

        if (data.success) {
            alert(`✅ "${debate.title}" er nå publisert på forsiden!`);
            // Reload to update publish status
            await loadSystemDebates();
            displayDebates();
        } else {
            alert('Feil: ' + (data.error || 'Kunne ikke publisere debatt'));
        }
    } catch (error) {
        console.error('Feil ved publisering:', error);
        alert('Kunne ikke publisere debatt');
    }
}

// Unpublish debate from front page
async function unpublishDebate(title) {
    // Find the debate in system
    const debate = systemDebates.find(d => d.title.toLowerCase() === title.toLowerCase());

    if (!debate) {
        alert('Kunne ikke finne debatt i systemet');
        return;
    }

    if (!confirm(`Er du sikker på at du vil fjerne "${title}" fra forsiden?`)) {
        return;
    }

    try {
        const response = await fetch(`http://localhost:3000/api/admin/debates/${debate.id}/archive`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        const data = await response.json();

        if (data.success) {
            alert(`📦 "${title}" er fjernet fra forsiden`);
            // Reload to update publish status
            await loadSystemDebates();
            displayDebates();
        } else {
            alert('Feil: ' + (data.error || 'Kunne ikke fjerne debatt'));
        }
    } catch (error) {
        console.error('Feil ved fjerning:', error);
        alert('Kunne ikke fjerne debatt');
    }
}

// ============================================
// TAB NAVIGATION
// ============================================

function switchTab(tabName) {
    // Hide all tab contents
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.style.display = 'none';
    });

    // Remove active class from all tab buttons
    document.querySelectorAll('.filter-tabs > .filter-tab').forEach(btn => {
        btn.classList.remove('active');
    });

    // Show selected tab
    const tabContent = document.getElementById(`tab-${tabName}`);
    if (tabContent) {
        tabContent.style.display = 'block';
    }

    // Add active class to clicked tab button
    const activeBtn = document.querySelector(`.filter-tabs > .filter-tab[data-tab="${tabName}"]`);
    if (activeBtn) {
        activeBtn.classList.add('active');
    }

    // Load data for the tab if needed
    if (tabName === 'articles' && allArticles.length === 0) {
        loadArticles();
    } else if (tabName === 'debates' && allDebatesData.length === 0) {
        loadAllDebates();
    }
}

// ============================================
// ARTICLES TAB
// ============================================

// Load all articles from curated-articles.json
async function loadArticles() {
    try {
        const articlesContainer = document.getElementById('articles-container');
        articlesContainer.innerHTML = '<p style="text-align: center; padding: 2rem; color: #999;">Laster artikler...</p>';

        const response = await fetch('/curated-articles.json');
        const data = await response.json();

        // Get articles array from the data structure
        allArticles = (data.articles || []).sort((a, b) =>
            new Date(b.published_at) - new Date(a.published_at)
        );

        console.log(`✅ Lastet ${allArticles.length} artikler`);

        // Build article-to-debate map
        const articleDebateMap = {};
        allDebatesData.forEach(debate => {
            if (debate.articles) {
                debate.articles.forEach(article => {
                    articleDebateMap[article.url] = debate;
                });
            }
        });

        // Add debate info to articles
        allArticles = allArticles.map(article => ({
            ...article,
            inDebate: articleDebateMap[article.url] || null
        }));

        // Populate source filter
        populateSourceFilter();

        // Display articles
        filteredArticles = [...allArticles];
        displayArticles();

        // Setup search
        setupArticleSearch();
    } catch (error) {
        console.error('Feil ved lasting av artikler:', error);
        const articlesContainer = document.getElementById('articles-container');
        articlesContainer.innerHTML = '<p style="color: #f44336; text-align: center; padding: 2rem;">Kunne ikke laste artikler</p>';
    }
}

// Populate source filter dropdown
function populateSourceFilter() {
    const sourceFilter = document.getElementById('source-filter');
    if (!sourceFilter) return;

    const sources = [...new Set(allArticles.map(a => a.source))].sort();

    // Keep "Alle kilder" option and add sources
    sourceFilter.innerHTML = '<option value="all">Alle kilder</option>' +
        sources.map(source => `<option value="${source}">${source}</option>`).join('');
}

// Setup article search
function setupArticleSearch() {
    const searchInput = document.getElementById('article-search');
    if (!searchInput) return;

    searchInput.addEventListener('input', (e) => {
        filterArticles();
    });
}

// Filter articles based on search and filters
function filterArticles() {
    const searchTerm = document.getElementById('article-search')?.value.toLowerCase() || '';
    const sourceFilter = document.getElementById('source-filter')?.value || 'all';
    const debateFilter = document.getElementById('debate-filter')?.value || 'all';

    filteredArticles = allArticles.filter(article => {
        // Search filter
        const matchesSearch = article.title.toLowerCase().includes(searchTerm);

        // Source filter
        const matchesSource = sourceFilter === 'all' || article.source === sourceFilter;

        // Debate filter
        let matchesDebate = true;
        if (debateFilter === 'in-debate') {
            matchesDebate = article.inDebate !== null;
        } else if (debateFilter === 'not-in-debate') {
            matchesDebate = article.inDebate === null;
        }

        return matchesSearch && matchesSource && matchesDebate;
    });

    displayArticles();
}

// Display articles
function displayArticles() {
    const container = document.getElementById('articles-container');
    if (!container) return;

    if (filteredArticles.length === 0) {
        container.innerHTML = '<p style="color: #999; text-align: center; padding: 2rem;">Ingen artikler funnet</p>';
        return;
    }

    const html = filteredArticles.map(article => {
        // Parse the date correctly
        let date;
        try {
            date = new Date(article.published_at).toLocaleDateString('nb-NO', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
            });
        } catch (e) {
            date = 'Ukjent dato';
        }

        const debateStatus = article.inDebate
            ? `<span class="article-debate-status in-debate">I debatt: ${article.inDebate.title}</span>`
            : `<span class="article-debate-status not-in-debate">Ikke i debatt</span>`;

        // Get summary - truncate if too long
        const summary = article.summary || '';
        const shortSummary = summary.length > 120 ? summary.substring(0, 120) + '...' : summary;

        return `
            <div class="article-list-item" style="padding: 0.8rem;">
                <div style="display: flex; justify-content: space-between; align-items: start; gap: 1rem; margin-bottom: 0.4rem;">
                    <div style="flex: 1;">
                        <div style="font-size: 1rem; font-weight: 600; margin-bottom: 0.3rem;">
                            <a href="${article.url}" target="_blank" style="color: #333; text-decoration: none;">${article.title}</a>
                        </div>
                        ${shortSummary ? `<div style="font-size: 0.85rem; color: #666; margin-bottom: 0.3rem;">${shortSummary}</div>` : ''}
                        <div style="display: flex; gap: 0.8rem; font-size: 0.8rem; color: #999;">
                            <span style="font-weight: 600; color: #667eea;">${article.source}</span>
                            <span>${date}</span>
                        </div>
                    </div>
                    ${debateStatus}
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = html;
}

// ============================================
// ALL DEBATES TAB
// ============================================

// Load all debates (regardless of status)
async function loadAllDebates() {
    try {
        const response = await fetch('/debates.json');
        const data = await response.json();
        allDebatesData = data.debates || [];

        console.log(`✅ Lastet ${allDebatesData.length} debatter totalt`);

        filterDebates('active'); // Show only active by default
    } catch (error) {
        console.error('Feil ved lasting av alle debatter:', error);
    }
}

// Filter debates by status
function filterDebates(status) {
    currentDebateFilter = status;

    // Update active button
    document.querySelectorAll('#tab-debates .filter-tab[data-status]').forEach(btn => {
        btn.classList.remove('active');
        if (btn.getAttribute('data-status') === status) {
            btn.classList.add('active');
        }
    });

    // Filter debates
    let filtered = allDebatesData;
    if (status !== 'all') {
        filtered = allDebatesData.filter(d => d.status === status);
    }

    // Sort by latest article (newest first)
    filtered.sort((a, b) => {
        const dateA = new Date(a.stats?.lastArticle || a.createdAt);
        const dateB = new Date(b.stats?.lastArticle || b.createdAt);
        return dateB - dateA;
    });

    // Update debate count in tab header to show active count
    const debatesCountEl = document.getElementById('debates-count');
    if (debatesCountEl) {
        const activeCount = allDebatesData.filter(d => d.status === 'active').length;
        debatesCountEl.textContent = activeCount;
    }

    displayAllDebates(filtered);
}

// Display all debates
function displayAllDebates(debates) {
    const container = document.getElementById('all-debates-container');
    if (!container) return;

    if (debates.length === 0) {
        container.innerHTML = '<p style="color: #999; text-align: center; padding: 2rem;">Ingen debatter funnet</p>';
        return;
    }

    const html = debates.map((debate, index) => {
        const statusClass = `status-${debate.status}`;
        const statusText = {
            'active': 'Aktiv',
            'pending': 'Venter',
            'rejected': 'Avvist',
            'archived': 'Arkivert'
        }[debate.status] || debate.status;

        return `
            <div class="debate-cluster" id="all-debate-${index}">
                <div class="debate-cluster-header" onclick="toggleAllDebate(${index})">
                    <div class="debate-cluster-info">
                        <div class="debate-cluster-title">
                            ${debate.title}
                            <span class="status-badge ${statusClass}">${statusText}</span>
                        </div>
                        <div style="color: #555; font-size: 0.9rem; margin: 0.5rem 0;">
                            ${debate.description}
                        </div>
                        <div class="debate-cluster-meta">
                            ${debate.tags && debate.tags[0] ? `<span class="debate-theme-tag">#${debate.tags[0]}</span>` : ''}
                            <span class="debate-article-count">${debate.stats?.articleCount || 0} artikler</span>
                            <span style="color: #999; font-size: 0.85rem;">Siste: ${new Date(debate.stats?.lastArticle || debate.createdAt).toLocaleDateString('nb-NO')}</span>
                        </div>
                    </div>
                    <div class="expand-icon">▼</div>
                </div>

                <div class="debate-cluster-content">
                    <div class="debate-cluster-inner">
                        <div class="debate-articles">
                            <div class="debate-articles-title">
                                📰 Artikler i debatten (${debate.articles?.length || 0})
                            </div>
                            ${(debate.articles || []).map(article => `
                                <div class="debate-article-item">
                                    <div class="debate-article-title">${article.title}</div>
                                    <div class="debate-article-meta">
                                        <span>${article.source}</span>
                                        <span>${new Date(article.date).toLocaleDateString('nb-NO')}</span>
                                    </div>
                                    <a href="${article.url}" target="_blank" class="debate-article-link">
                                        Les artikkel →
                                    </a>
                                </div>
                            `).join('')}
                        </div>

                        <div class="debate-actions">
                            ${debate.status === 'pending' ? `
                                <button class="publish-btn" onclick="approvePendingDebate('${debate.id}')">
                                    ✅ Godkjenn
                                </button>
                                <button class="unpublish-btn" onclick="rejectPendingDebate('${debate.id}')">
                                    ❌ Avvis
                                </button>
                            ` : debate.status === 'active' ? `
                                <button class="unpublish-btn" onclick="archiveDebateById('${debate.id}')">
                                    📦 Arkiver
                                </button>
                            ` : ''}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = html;
}

// Toggle debate expansion in "All debates" tab
function toggleAllDebate(index) {
    const cluster = document.getElementById(`all-debate-${index}`);
    if (cluster) {
        cluster.classList.toggle('expanded');
    }
}

// Archive debate by ID
async function archiveDebateById(debateId) {
    const debate = allDebatesData.find(d => d.id === debateId);
    if (!debate) return;

    if (!confirm(`Arkiver "${debate.title}"?`)) return;

    try {
        const response = await fetch(`http://localhost:3000/api/admin/debates/${debateId}/archive`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        const data = await response.json();

        if (data.success) {
            alert(`📦 "${debate.title}" er arkivert`);
            await loadAllDebates();
            filterDebates(currentDebateFilter);
        } else {
            alert('Feil: ' + (data.error || 'Kunne ikke arkivere'));
        }
    } catch (error) {
        console.error('Feil ved arkivering:', error);
        alert('Kunne ikke arkivere debatt');
    }
}

// ============================================
// PIPELINE STATISTICS
// ============================================

// Load and display latest pipeline run
async function loadPipelineStats() {
    try {
        const response = await fetch('http://localhost:3000/api/admin/pipeline/latest');
        const data = await response.json();

        if (!data.success || !data.run) {
            displayNoPipelineData();
            return;
        }

        displayPipelineStats(data.run);
    } catch (error) {
        console.error('Error loading pipeline stats:', error);
        displayNoPipelineData();
    }
}

// Display pipeline statistics
function displayPipelineStats(run) {
    const statusEl = document.getElementById('pipeline-status');
    const contentEl = document.getElementById('pipeline-content');

    if (!statusEl || !contentEl) return;

    // Format run date
    const runDate = new Date(run.run_at);
    const formattedDate = runDate.toLocaleString('nb-NO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });

    // Update status badge
    statusEl.style.background = run.status === 'completed' ? '#4caf50' : '#f44336';
    statusEl.style.color = 'white';
    statusEl.textContent = formattedDate;

    // Create stats display with expandable sections
    const html = `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 1rem; margin-bottom: 1.5rem;">
            <!-- Scraped Articles Card -->
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 1.2rem; border-radius: 8px; cursor: pointer; transition: all 0.2s;"
                 onclick="togglePipelineSection('scraped')"
                 onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 4px 12px rgba(102,126,234,0.4)'"
                 onmouseout="this.style.transform=''; this.style.boxShadow=''">
                <div style="font-size: 0.85rem; opacity: 0.9; margin-bottom: 0.3rem;">📰 ARTIKLER SCRAPED</div>
                <div style="font-size: 2rem; font-weight: bold;">${run.articles_scraped}</div>
                <div style="font-size: 0.8rem; opacity: 0.85; margin-top: 0.3rem;">
                    <span style="color: #c8ffd4;">✓ ${run.articles_new} nye</span> •
                    <span style="opacity: 0.7;">${run.articles_duplicate} duplikater</span>
                </div>
                <div style="font-size: 0.75rem; opacity: 0.7; margin-top: 0.5rem;">Klikk for å se detaljer ▼</div>
            </div>

            <!-- Debates Card -->
            <div style="background: linear-gradient(135deg, #4caf50 0%, #45a049 100%); color: white; padding: 1.2rem; border-radius: 8px; cursor: pointer; transition: all 0.2s;"
                 onclick="togglePipelineSection('debates')"
                 onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 4px 12px rgba(76,175,80,0.4)'"
                 onmouseout="this.style.transform=''; this.style.boxShadow=''">
                <div style="font-size: 0.85rem; opacity: 0.9; margin-bottom: 0.3rem;">🔄 DEBATTER</div>
                <div style="font-size: 2rem; font-weight: bold;">${run.debates_updated + run.debates_created}</div>
                <div style="font-size: 0.8rem; opacity: 0.85; margin-top: 0.3rem;">
                    ${run.debates_updated} oppdatert • ${run.debates_created} opprettet
                </div>
                <div style="font-size: 0.75rem; opacity: 0.7; margin-top: 0.5rem;">Klikk for å se detaljer ▼</div>
            </div>

            <!-- Attention Needed Card -->
            <div style="background: linear-gradient(135deg, #ff9800 0%, #f57c00 100%); color: white; padding: 1.2rem; border-radius: 8px; cursor: pointer; transition: all 0.2s;"
                 onclick="togglePipelineSection('attention')"
                 onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 4px 12px rgba(255,152,0,0.4)'"
                 onmouseout="this.style.transform=''; this.style.boxShadow=''">
                <div style="font-size: 0.85rem; opacity: 0.9; margin-bottom: 0.3rem;">⚠️ KREVER OPPMERKSOMHET</div>
                <div style="font-size: 2rem; font-weight: bold;">${run.low_confidence_matches + run.pending_debates}</div>
                <div style="font-size: 0.8rem; opacity: 0.85; margin-top: 0.3rem;">
                    ${run.low_confidence_matches} lav-konfidans • ${run.pending_debates} pending
                </div>
                <div style="font-size: 0.75rem; opacity: 0.7; margin-top: 0.5rem;">Klikk for å se detaljer ▼</div>
            </div>

            <!-- Duration Card -->
            <div style="background: linear-gradient(135deg, #2196F3 0%, #1976D2 100%); color: white; padding: 1.2rem; border-radius: 8px;">
                <div style="font-size: 0.85rem; opacity: 0.9; margin-bottom: 0.3rem;">⏱️ VARIGHET</div>
                <div style="font-size: 2rem; font-weight: bold;">${run.duration_seconds}s</div>
                <div style="font-size: 0.8rem; opacity: 0.85; margin-top: 0.3rem;">
                    ${run.articles_errors > 0 ? `<span style="color: #ffcdd2;">⚠ ${run.articles_errors} feil</span>` : '<span style="color: #c8ffd4;">✓ Ingen feil</span>'}
                </div>
            </div>
        </div>

        <!-- Expandable Sections -->
        <div id="pipeline-section-scraped" style="display: none; margin-bottom: 1rem; background: #f5f5f5; border-radius: 8px; padding: 1.5rem; border: 2px solid #667eea;">
            <div style="font-weight: bold; margin-bottom: 1rem; color: #667eea;">📰 Scrapede artikler</div>
            <div id="pipeline-scraped-content">Laster...</div>
        </div>

        <div id="pipeline-section-debates" style="display: none; margin-bottom: 1rem; background: #f5f5f5; border-radius: 8px; padding: 1.5rem; border: 2px solid #4caf50;">
            <div style="font-weight: bold; margin-bottom: 1rem; color: #4caf50;">🔄 Debatter</div>
            <div id="pipeline-debates-content">Laster...</div>
        </div>

        <div id="pipeline-section-attention" style="display: none; margin-bottom: 1rem; background: #f5f5f5; border-radius: 8px; padding: 1.5rem; border: 2px solid #ff9800;">
            <div style="font-weight: bold; margin-bottom: 1rem; color: #ff9800;">⚠️ Krever oppmerksomhet</div>
            <div id="pipeline-attention-content">Laster...</div>
        </div>

        ${run.low_confidence_matches > 0 || run.pending_debates > 0 ? `
            <div style="background: #fff3e0; border-left: 4px solid #ff9800; padding: 1rem; border-radius: 5px;">
                <div style="font-weight: bold; color: #e65100; margin-bottom: 0.5rem;">
                    👀 Handling kreves
                </div>
                <div style="color: #555; font-size: 0.9rem;">
                    ${run.low_confidence_matches > 0 ? `Det er ${run.low_confidence_matches} artikkel(er) med lav konfidans som trenger manuell gjennomgang.` : ''}
                    ${run.pending_debates > 0 ? `Det er ${run.pending_debates} debatt(er) som venter på godkjenning.` : ''}
                </div>
            </div>
        ` : ''}
    `;

    contentEl.innerHTML = html;
}

// Toggle pipeline section expansion
async function togglePipelineSection(section) {
    const sectionEl = document.getElementById(`pipeline-section-${section}`);
    const contentEl = document.getElementById(`pipeline-${section}-content`);

    if (!sectionEl || !contentEl) return;

    // Toggle visibility
    if (sectionEl.style.display === 'none') {
        sectionEl.style.display = 'block';

        // Load data if not already loaded
        if (contentEl.innerHTML === 'Laster...') {
            await loadPipelineSectionData(section, contentEl);
        }
    } else {
        sectionEl.style.display = 'none';
    }
}

// Load detailed data for a pipeline section
async function loadPipelineSectionData(section, contentEl) {
    try {
        if (section === 'scraped') {
            // Get recent articles from last run
            const response = await fetch('http://localhost:3000/api/articles/stream?limit=100');
            const data = await response.json();

            if (data.success && data.articles) {
                // Group by source
                const bySource = {};
                data.articles.forEach(article => {
                    if (!bySource[article.source]) {
                        bySource[article.source] = [];
                    }
                    bySource[article.source].push(article);
                });

                let html = '';
                Object.keys(bySource).sort().forEach(source => {
                    html += `
                        <div style="margin-bottom: 1.5rem;">
                            <div style="font-weight: 600; color: #667eea; margin-bottom: 0.75rem;">${source} (${bySource[source].length})</div>
                            ${bySource[source].slice(0, 10).map(article => `
                                <div style="background: white; padding: 0.75rem; margin-bottom: 0.5rem; border-radius: 5px; border-left: 3px solid #667eea;">
                                    <div style="font-weight: 500; font-size: 0.9rem; margin-bottom: 0.3rem;">
                                        <a href="${article.url}" target="_blank" style="color: #333; text-decoration: none;">${article.title}</a>
                                    </div>
                                    <div style="font-size: 0.8rem; color: #999;">
                                        ${article.author} • ${new Date(article.date).toLocaleDateString('nb-NO')}
                                    </div>
                                </div>
                            `).join('')}
                            ${bySource[source].length > 10 ? `<div style="font-size: 0.85rem; color: #999; margin-top: 0.5rem;">... og ${bySource[source].length - 10} flere</div>` : ''}
                        </div>
                    `;
                });

                contentEl.innerHTML = html;
            } else {
                contentEl.innerHTML = '<p style="color: #999;">Ingen artikler funnet</p>';
            }
        } else if (section === 'debates') {
            // Get updated debates from the latest pipeline run
            const response = await fetch('http://localhost:3000/api/admin/pipeline/updated-debates');
            const data = await response.json();

            if (data.success && data.updatedDebates && data.updatedDebates.length > 0) {
                const html = data.updatedDebates.map(debate => `
                    <div style="background: white; padding: 1rem; margin-bottom: 1rem; border-radius: 5px; border-left: 3px solid #4caf50;">
                        <div style="font-weight: 600; margin-bottom: 0.5rem; color: #333;">${debate.debateTitle}</div>
                        <div style="font-size: 0.85rem; color: #666; margin-bottom: 0.75rem;">${debate.debateDescription}</div>
                        <div style="font-size: 0.8rem; color: #4caf50; font-weight: 600; margin-bottom: 0.5rem;">
                            ✓ ${debate.articlesAdded.length} ${debate.articlesAdded.length === 1 ? 'artikkel' : 'artikler'} lagt til
                        </div>
                        <div style="margin-left: 1rem;">
                            ${debate.articlesAdded.map(article => `
                                <div style="background: #f5f5f5; padding: 0.6rem; margin-bottom: 0.4rem; border-radius: 4px;">
                                    <div style="font-size: 0.85rem; font-weight: 500; margin-bottom: 0.2rem;">
                                        <a href="${article.url}" target="_blank" style="color: #333; text-decoration: none;">${article.title}</a>
                                    </div>
                                    <div style="font-size: 0.75rem; color: #999;">
                                        ${article.source} • ${article.author} • ${new Date(article.publishedAt).toLocaleDateString('nb-NO')}
                                        ${article.confidence ? ` • ${(article.confidence * 100).toFixed(0)}% konfidans` : ''}
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `).join('');

                contentEl.innerHTML = html;
            } else {
                contentEl.innerHTML = '<p style="color: #999;">Ingen debatter ble oppdatert i denne kjøringen</p>';
            }
        } else if (section === 'attention') {
            // Get pending matches
            const response = await fetch('http://localhost:3000/api/admin/pending-matches');
            const data = await response.json();

            if (data.success && data.matches) {
                const html = data.matches.map(match => `
                    <div style="background: white; padding: 1rem; margin-bottom: 0.75rem; border-radius: 5px; border-left: 3px solid #ff9800;">
                        <div style="font-weight: 500; font-size: 0.9rem; margin-bottom: 0.5rem;">${match.article_title}</div>
                        <div style="font-size: 0.85rem; color: #666; margin-bottom: 0.3rem;">→ ${match.debate_title}</div>
                        <div style="font-size: 0.8rem; color: #999;">Konfidans: ${(match.confidence_score * 100).toFixed(0)}% • ${match.match_reason}</div>
                    </div>
                `).join('');

                contentEl.innerHTML = html || '<p style="color: #999;">Ingen pending matches</p>';
            } else {
                contentEl.innerHTML = '<p style="color: #999;">Ingen pending matches</p>';
            }
        }
    } catch (error) {
        console.error('Error loading pipeline section data:', error);
        contentEl.innerHTML = '<p style="color: #f44336;">Kunne ikke laste data</p>';
    }
}

// Display message when no pipeline data
function displayNoPipelineData() {
    const statusEl = document.getElementById('pipeline-status');
    const contentEl = document.getElementById('pipeline-content');

    if (!statusEl || !contentEl) return;

    statusEl.style.background = '#e0e0e0';
    statusEl.style.color = '#666';
    statusEl.textContent = 'Ingen data';

    contentEl.innerHTML = `
        <div style="text-align: center; padding: 2rem; color: #999;">
            <div style="font-size: 3rem; margin-bottom: 1rem;">📊</div>
            <div style="font-weight: bold; margin-bottom: 0.5rem;">Ingen pipeline-kjøringer ennå</div>
            <div style="font-size: 0.9rem;">Kjør <code style="background: #f5f5f5; padding: 0.2rem 0.5rem; border-radius: 3px;">node scrape-and-cluster.js</code> for å starte første kjøring</div>
        </div>
    `;
}

// ============================================
// INITIALIZATION
// ============================================

// Initialize on page load
document.addEventListener('DOMContentLoaded', async function() {
    console.log('🔄 Laster debatter...');

    // Load all debate types and pipeline stats in parallel
    await Promise.all([
        loadClaudeDebates(),
        loadSystemDebates(),
        loadPendingDebates(),
        loadAllDebates(),
        loadPipelineStats()
    ]);

    console.log(`✅ Lastet ${claudeDebates.length} Claude-debatter, ${systemDebates.length} system-debatter, og ${pendingDebates.length} pending debatter`);

    // Update UI
    updateStats();
    displayPendingDebates();
    displayDebates();
});
