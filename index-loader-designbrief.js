// Hent og vis debatter på forsiden - Design Brief Implementation

async function loadTopDebates() {
    try {
        const response = await fetch('http://localhost:3000/api/debates/top');
        const data = await response.json();

        if (data.success && data.debates.length > 0) {
            allDebatesForAdmin = data.debates; // Store for admin selector

            // Store debate data in map for layout transformation
            debatesDataMap = {};
            data.debates.forEach(debate => {
                debatesDataMap[debate.id] = debate;
            });

            displayDebates(data.debates);

            // Update admin selector if in admin mode
            if (document.getElementById('admin-edit-panel')?.style.display !== 'none') {
                populateDebateSelector();
            }
        } else {
            console.error('Ingen debatter funnet');
            showEmptyState();
        }
    } catch (error) {
        console.error('Feil ved lasting av debatter:', error);
        showErrorState();
    }
}

function showEmptyState() {
    const loadingEl = document.querySelector('.loading');
    if (loadingEl) {
        loadingEl.outerHTML = `
            <div class="empty-state">
                <h2>Ingen godkjente debatter ennå</h2>
                <p>Artikler må godkjennes i admin-panelet før de vises her.</p>
                <a href="admin.html" class="cta-button">Gå til admin-panel →</a>
            </div>
        `;
    }
}

function showErrorState() {
    const loadingEl = document.querySelector('.loading');
    if (loadingEl) {
        loadingEl.outerHTML = `
            <div class="empty-state">
                <h2>Kunne ikke laste debatter</h2>
                <p>Det oppstod en feil ved lasting av data. Prøv igjen senere.</p>
            </div>
        `;
    }
}

// Vis debattene på siden - Design Brief Layout
function displayDebates(debates) {
    const loadingEl = document.querySelector('.loading');

    if (debates.length === 0) {
        showEmptyState();
        return;
    }

    // Inject toggle buttons into header
    const headerToggle = document.getElementById('header-view-toggle');
    if (headerToggle) {
        headerToggle.innerHTML = `
            <button class="toggle-btn active" data-view="curated">Kuraterte debatter</button>
            <button class="toggle-btn" data-view="all">Alle debattartikler</button>
        `;
    }

    // CURATED DEBATES VIEW - Flat structure for easy drag-and-drop
    let html = '<div id="curated-view" class="view-container active">';

    // Render all debates as direct children - first one gets featured styling
    debates.slice(0, 6).forEach((debate, index) => {
        if (index === 0) {
            // FEATURED DEBATE (first one) - direct child with data-debate-id
            html += createFeaturedDebateCard(debate);
        } else {
            // REGULAR DEBATES - direct children with data-debate-id
            html += createDebateCardWithId(debate);
        }
    });

    // Close curated view
    html += '</div>'; // End #curated-view

    // ALL ARTICLES VIEW
    html += `
        <div id="all-view" class="view-container">
            <div class="all-articles-stream">
                <div class="stream-loading">Laster artikler...</div>
            </div>
        </div>
    `;

    // Erstatt loading med innhold
    if (loadingEl) {
        loadingEl.outerHTML = html;
    }

    // Set up toggle functionality
    setupViewToggle();

    // Load recent articles for "all" view
    loadRecentArticles();
}

// Lag standard debatt-kort
function createDebateCard(debate) {
    return `
        <a href="debate.html?id=${debate.id}" class="debate-card">
            <!-- Image or placeholder - 4:3 -->
            <div class="card-image-placeholder">
                <div class="aspect-ratio-4-3">
                    ${debate.imageUrl ? `
                        <img src="${debate.imageUrl}" alt="${debate.title}" class="card-debate-image">
                    ` : `
                        <div class="placeholder-content">
                            <div class="placeholder-icon">📊</div>
                            <div class="placeholder-text">Illustrasjon kommer</div>
                        </div>
                    `}
                </div>
            </div>

            <!-- Card content -->
            <div class="card-content">
                <div class="card-status">
                    <span class="status-dot active"></span>
                    <span class="status-text">AKTIV</span>
                </div>

                <h3 class="card-title">${debate.title}</h3>

                <div class="card-meta">
                    <span>${debate.articleCount} artikler</span>
                    <span>•</span>
                    <span>${formatDate(debate.latestDate)}</span>
                </div>
            </div>
        </a>
    `;
}

// Lag featured debatt-kort med data-debate-id for reordering
function createFeaturedDebateCard(debate) {
    return `
        <div class="featured-debate-wrapper" data-debate-id="${debate.id}">
            <a href="debate.html?id=${debate.id}" class="featured-debate-card">
                <div class="featured-flex-container">
                    <!-- Image left side -->
                    <div class="featured-image-wrapper">
                        ${debate.imageUrl ? `
                            <img src="${debate.imageUrl}" alt="${debate.title}" class="featured-debate-image">
                        ` : `
                            <div class="featured-image-placeholder">
                                <div class="placeholder-content">
                                    <div class="placeholder-icon">📰</div>
                                    <div class="placeholder-text">Illustrasjon kommer</div>
                                </div>
                            </div>
                        `}
                    </div>

                    <!-- White content area right side -->
                    <div class="featured-content-area">
                        <h1 class="featured-content-title">${debate.title}</h1>
                        <p class="featured-content-summary">${debate.description}</p>

                        <div class="featured-content-meta">
                            <div class="meta-stat">
                                <span class="meta-number">${debate.articleCount}</span>
                                <span class="meta-label">artikler</span>
                            </div>
                            <div class="meta-stat">
                                <span class="meta-number">${debate.articles ? new Set(debate.articles.map(a => a.source)).size : '—'}</span>
                                <span class="meta-label">medier</span>
                            </div>
                            <div class="meta-stat">
                                <span class="meta-number">${formatDate(debate.latestDate)}</span>
                                <span class="meta-label">siste artikkel</span>
                            </div>
                        </div>

                        ${generateSourceBadges(debate)}
                    </div>
                </div>
            </a>
        </div>
    `;
}

// Lag debatt-kort med data-debate-id for reordering
function createDebateCardWithId(debate) {
    return `
        <div class="debate-card-wrapper" data-debate-id="${debate.id}">
            <a href="debate.html?id=${debate.id}" class="debate-card">
                <!-- Image or placeholder - 4:3 -->
                <div class="card-image-placeholder">
                    <div class="aspect-ratio-4-3">
                        ${debate.imageUrl ? `
                            <img src="${debate.imageUrl}" alt="${debate.title}" class="card-debate-image">
                        ` : `
                            <div class="placeholder-content">
                                <div class="placeholder-icon">📊</div>
                                <div class="placeholder-text">Illustrasjon kommer</div>
                            </div>
                        `}
                    </div>
                </div>

                <!-- Card content -->
                <div class="card-content">
                    <h3 class="card-title">${debate.title}</h3>

                    <div class="card-meta">
                        <span>${debate.articleCount} artikler</span>
                        <span>•</span>
                        <span>${formatDate(debate.latestDate)}</span>
                    </div>

                    ${generateSourceBadges(debate)}
                </div>
            </a>
        </div>
    `;
}

// Formater dato
function formatDate(dateString) {
    if (!dateString) return 'Ingen dato';

    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffHours < 1) {
        return 'Akkurat nå';
    } else if (diffHours < 24) {
        return `${diffHours} timer siden`;
    } else if (diffDays === 1) {
        return 'I går';
    } else if (diffDays < 7) {
        return `${diffDays} dager siden`;
    } else {
        return date.toLocaleDateString('no-NO', {
            day: 'numeric',
            month: 'short'
        });
    }
}

// Generate source badges HTML for debate cards
function generateSourceBadges(debate) {
    if (!debate.articles || debate.articles.length === 0) {
        return '';
    }

    // Extract unique sources
    const sources = [...new Set(debate.articles.map(a => a.source))];

    // Generate badge HTML
    const badges = sources.map(source =>
        `<span class="source-badge source-${source.toLowerCase()}">${source}</span>`
    ).join('');

    return `<div class="card-sources">${badges}</div>`;
}

// Setup view toggle functionality
function setupViewToggle() {
    const toggleBtns = document.querySelectorAll('.toggle-btn');
    const curatedView = document.getElementById('curated-view');
    const allView = document.getElementById('all-view');

    toggleBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const view = btn.dataset.view;

            // Update button states
            toggleBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Toggle views
            if (view === 'curated') {
                curatedView.classList.add('active');
                allView.classList.remove('active');
            } else {
                curatedView.classList.remove('active');
                allView.classList.add('active');
            }
        });
    });
}

// Load recent articles stream
async function loadRecentArticles() {
    try {
        const response = await fetch('http://localhost:3000/api/articles/stream?limit=50');
        const data = await response.json();

        if (data.success && data.articles && data.articles.length > 0) {
            // Transform API data to match expected format
            const formattedArticles = data.articles.map(article => ({
                id: article.id,
                title: article.title,
                author: article.author,
                summary: article.excerpt,
                source: article.source,
                publishedAt: article.date, // API returns 'date' field, not 'published_at'
                url: article.url,
                debate: article.debate || null
            }));
            displayAllArticles(formattedArticles);
        } else {
            showNoArticles();
        }
    } catch (error) {
        console.error('Error loading recent articles:', error);
        showNoArticles();
    }
}

function displayAllArticles(articles) {
    const streamContainer = document.querySelector('.all-articles-stream');
    if (!streamContainer) return;

    let html = '<div class="articles-list">';

    // Show all articles in a list layout
    articles.forEach(article => {
        // Format date/time nicely
        let dateTime = 'Ukjent dato';
        if (article.publishedAt) {
            const date = new Date(article.publishedAt);
            if (!isNaN(date.getTime())) {
                dateTime = date.toLocaleString('no-NO', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });
            }
        }

        const debateBadge = article.debate
            ? `<span class="article-list-debate">📊 ${article.debate.title}</span>`
            : '';

        html += `
            <a href="${article.url}" target="_blank" class="article-list-item">
                <div class="article-list-meta">
                    <span class="article-list-source">${article.source}</span>
                    <span class="article-list-separator">•</span>
                    <span class="article-list-date">${dateTime}</span>
                    ${debateBadge}
                </div>
                <h3 class="article-list-title">${article.title}</h3>
                <div class="article-list-author">${article.author || 'Ukjent forfatter'}</div>
                <p class="article-list-summary">${article.summary || ''}</p>
            </a>
        `;
    });

    html += '</div>';

    streamContainer.innerHTML = html;
}

function showNoArticles() {
    const streamContainer = document.querySelector('.all-articles-stream');
    if (!streamContainer) return;

    streamContainer.innerHTML = `
        <div class="stream-empty">
            Ingen artikler funnet
        </div>
    `;
}

// Admin Edit Functionality
let allDebatesForAdmin = [];
let debatesDataMap = {}; // Map of debate ID to full debate data for layout transformation

let sortableInstance = null;
let isReorderMode = false;

function enableAdminEditMode() {
    const editPanel = document.getElementById('admin-edit-panel');
    const selector = document.getElementById('debate-selector');
    const modeToggle = document.getElementById('admin-mode-toggle');

    if (!editPanel || !selector || !modeToggle) return;

    // Show the admin panel
    editPanel.style.display = 'block';

    // Populate dropdown when debates are loaded
    populateDebateSelector();

    // Handle selection
    selector.addEventListener('change', (e) => {
        const debateId = e.target.value;
        if (debateId) {
            debateEditorModal.open(debateId, () => {
                // Reload debates after editing
                loadTopDebates();
                // Reset selector
                selector.value = '';
            });
        }
    });

    // Handle mode toggle
    modeToggle.addEventListener('click', toggleReorderMode);

    // Handle save order button
    const saveOrderBtn = document.getElementById('save-order-btn');
    if (saveOrderBtn) {
        saveOrderBtn.addEventListener('click', saveDebateOrder);
    }
}

function toggleReorderMode() {
    isReorderMode = !isReorderMode;

    const editModeContent = document.getElementById('edit-mode-content');
    const reorderModeContent = document.getElementById('reorder-mode-content');
    const modeToggle = document.getElementById('admin-mode-toggle');
    const panelTitle = document.getElementById('admin-panel-title');

    if (isReorderMode) {
        // Switch to reorder mode
        editModeContent.style.display = 'none';
        reorderModeContent.style.display = 'block';
        modeToggle.textContent = '✏️ Tilbake til redigering';
        panelTitle.textContent = '🔀 Endre rekkefølge';
        enableDragAndDrop();
    } else {
        // Switch to edit mode
        editModeContent.style.display = 'block';
        reorderModeContent.style.display = 'none';
        modeToggle.textContent = '🔀 Endre rekkefølge';
        panelTitle.textContent = '✏️ Rediger debatt';
        disableDragAndDrop();
    }
}

// Transform a regular debate card wrapper to featured layout
function transformToFeatured(wrapperElement) {
    const debateId = parseInt(wrapperElement.getAttribute('data-debate-id'));
    const debate = debatesDataMap[debateId];

    if (!debate) {
        console.error('Debate data not found for ID:', debateId);
        return;
    }

    console.log('Transforming to featured:', debateId, debate);

    // Replace wrapper class
    wrapperElement.className = 'featured-debate-wrapper';
    if (isReorderMode) {
        wrapperElement.classList.add('reorder-mode');
    }

    // Replace inner HTML with featured layout (use camelCase field names from API)
    wrapperElement.innerHTML = `
        <a href="debate.html?id=${debate.id}" class="featured-debate-card">
            <div class="featured-flex-container">
                <!-- Image left side -->
                <div class="featured-image-wrapper">
                    ${debate.imageUrl ? `
                        <img src="${debate.imageUrl}" alt="${debate.title}" class="featured-debate-image">
                    ` : `
                        <div class="featured-image-placeholder">
                            <div class="placeholder-content">
                                <div class="placeholder-icon">📰</div>
                                <div class="placeholder-text">Illustrasjon kommer</div>
                            </div>
                        </div>
                    `}
                </div>

                <!-- White content area right side -->
                <div class="featured-content-area">
                    <h1 class="featured-content-title">${debate.title}</h1>
                    <p class="featured-content-summary">${debate.description}</p>

                    <div class="featured-content-meta">
                        <div class="meta-stat">
                            <span class="meta-number">${debate.articleCount || 0}</span>
                            <span class="meta-label">artikler</span>
                        </div>
                        <div class="meta-stat">
                            <span class="meta-number">${debate.articles ? new Set(debate.articles.map(a => a.source)).size : '—'}</span>
                            <span class="meta-label">medier</span>
                        </div>
                        <div class="meta-stat">
                            <span class="meta-number">${formatDate(debate.latestDate)}</span>
                            <span class="meta-label">siste artikkel</span>
                        </div>
                    </div>

                    ${generateSourceBadges(debate)}
                </div>
            </div>
        </a>
    `;

    // Re-attach click prevention if in reorder mode
    if (isReorderMode) {
        const links = wrapperElement.querySelectorAll('a');
        links.forEach(link => {
            link.addEventListener('click', preventNavigation);
        });
    }
}

// Transform a featured debate wrapper to regular layout
function transformToRegular(wrapperElement) {
    const debateId = parseInt(wrapperElement.getAttribute('data-debate-id'));
    const debate = debatesDataMap[debateId];

    if (!debate) {
        console.error('Debate data not found for ID:', debateId);
        return;
    }

    console.log('Transforming to regular:', debateId, debate);

    // Replace wrapper class
    wrapperElement.className = 'debate-card-wrapper';
    if (isReorderMode) {
        wrapperElement.classList.add('reorder-mode');
    }

    // Replace inner HTML with regular layout (use camelCase field names from API)
    wrapperElement.innerHTML = `
        <a href="debate.html?id=${debate.id}" class="debate-card">
            <!-- Image or placeholder - 4:3 -->
            <div class="card-image-placeholder">
                <div class="aspect-ratio-4-3">
                    ${debate.imageUrl ? `
                        <img src="${debate.imageUrl}" alt="${debate.title}" class="card-debate-image">
                    ` : `
                        <div class="placeholder-content">
                            <div class="placeholder-icon">📊</div>
                            <div class="placeholder-text">Illustrasjon kommer</div>
                        </div>
                    `}
                </div>
            </div>

            <!-- Card content -->
            <div class="card-content">
                <h3 class="card-title">${debate.title}</h3>

                <div class="card-meta">
                    <span>${debate.articleCount || 0} artikler</span>
                    <span>•</span>
                    <span>${formatDate(debate.latestDate)}</span>
                </div>

                ${generateSourceBadges(debate)}
            </div>
        </a>
    `;

    // Re-attach click prevention if in reorder mode
    if (isReorderMode) {
        const links = wrapperElement.querySelectorAll('a');
        links.forEach(link => {
            link.addEventListener('click', preventNavigation);
        });
    }
}

function enableDragAndDrop() {
    // Get the curated view container
    const curatedView = document.getElementById('curated-view');
    if (!curatedView) return;

    // Add reorder-mode class to all elements with data-debate-id
    const debateElements = curatedView.querySelectorAll('[data-debate-id]');
    debateElements.forEach(element => {
        element.classList.add('reorder-mode');
        // Prevent navigation when in reorder mode on the links inside
        const links = element.querySelectorAll('a');
        links.forEach(link => {
            link.addEventListener('click', preventNavigation);
        });
    });

    // Initialize Sortable on the curated view - all debates are now direct children
    sortableInstance = Sortable.create(curatedView, {
        animation: 150,
        ghostClass: 'sortable-ghost',
        dragClass: 'sortable-drag',
        // No filter needed - all direct children with data-debate-id are draggable
        onEnd: function(evt) {
            console.log('Debate moved from', evt.oldIndex, 'to', evt.newIndex);

            // After drag ends, ensure correct layout for position 0
            const allDebateElements = curatedView.querySelectorAll('[data-debate-id]');

            allDebateElements.forEach((element, index) => {
                const isFeatured = element.classList.contains('featured-debate-wrapper');

                if (index === 0) {
                    // Position 0 must be featured
                    if (!isFeatured) {
                        transformToFeatured(element);
                    }
                } else {
                    // All other positions must be regular
                    if (isFeatured) {
                        transformToRegular(element);
                    }
                }
            });
        }
    });
}

function disableDragAndDrop() {
    // Remove reorder-mode class from all cards
    const curatedView = document.getElementById('curated-view');
    if (!curatedView) return;

    const allCards = curatedView.querySelectorAll('.featured-debate-card, .debate-card');
    allCards.forEach(card => {
        card.classList.remove('reorder-mode');
        card.removeEventListener('click', preventNavigation);
    });

    // Destroy sortable instance
    if (sortableInstance) {
        sortableInstance.destroy();
        sortableInstance = null;
    }
}

function preventNavigation(e) {
    if (isReorderMode) {
        e.preventDefault();
        e.stopPropagation();
    }
}

async function saveDebateOrder() {
    const curatedView = document.getElementById('curated-view');
    if (!curatedView) {
        console.error('curated-view not found');
        return;
    }

    // Get all elements with data-debate-id in current order
    const debateElements = curatedView.querySelectorAll('[data-debate-id]');
    console.log('Found debate elements:', debateElements.length);

    // Extract debate IDs and assign order - use string IDs to match database
    const order = [];
    debateElements.forEach((element, index) => {
        const id = element.getAttribute('data-debate-id');
        console.log(`Element ${index}: debate-id = ${id}, class = ${element.className}`);
        if (id) {
            // Send as string ID and numeric order value
            order.push({ id: id, order: index });
        }
    });

    console.log('Saving order:', JSON.stringify(order, null, 2));

    try {
        const response = await fetch('http://localhost:3000/api/admin/debates/reorder', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order })
        });

        console.log('Response status:', response.status);
        const result = await response.json();
        console.log('Response data:', result);

        if (result.success) {
            // Show success notification
            showNotification('Rekkefølge lagret!', 'success');
            // Reload debates to reflect new order
            await loadTopDebates();
            // Exit reorder mode
            toggleReorderMode();
        } else {
            console.error('Save failed:', result.error);
            alert('Kunne ikke lagre rekkefølge: ' + (result.error || 'Ukjent feil'));
        }
    } catch (error) {
        console.error('Error saving order:', error);
        alert('Nettverksfeil ved lagring av rekkefølge');
    }
}

function showNotification(message, type) {
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 16px 24px;
        background: ${type === 'success' ? '#10b981' : '#ef4444'};
        color: white;
        border-radius: 8px;
        box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        z-index: 10000;
        animation: slideIn 0.3s ease;
    `;
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => {
        notification.remove();
    }, 3000);
}

function populateDebateSelector() {
    const selector = document.getElementById('debate-selector');
    if (!selector || allDebatesForAdmin.length === 0) return;

    // Clear existing options except first
    selector.innerHTML = '<option value="">Velg en debatt...</option>';

    // Add all debates
    allDebatesForAdmin.forEach((debate, index) => {
        const option = document.createElement('option');
        option.value = debate.id;
        option.textContent = `${index + 1}. ${debate.title}`;
        selector.appendChild(option);
    });
}

// Check if admin mode is enabled (simple check - you can add auth later)
function checkAdminMode() {
    // For now, enable if URL contains ?admin=true or localStorage has admin flag
    const urlParams = new URLSearchParams(window.location.search);
    const hasAdminParam = urlParams.has('admin');
    const hasAdminStorage = localStorage.getItem('admin') === 'true';

    if (hasAdminParam) {
        localStorage.setItem('admin', 'true');
    }

    if (hasAdminStorage || hasAdminParam) {
        enableAdminEditMode();
    }
}

// Last debatter når siden er klar
document.addEventListener('DOMContentLoaded', () => {
    loadTopDebates();
    checkAdminMode();
});
