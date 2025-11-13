// Mapping av debatter til Semafor-kategorier
const DEBATE_TO_CATEGORY = {
    'statsbudsjett': 'politics',
    'klima': 'energy',
    'generasjonZ': 'culture',
    'narkotika': 'security',
    'helse': 'business',
    'arbeidsliv': 'business',
    'utdanning': 'culture',
    'innvandring': 'politics',
    'gaza': 'security'
};

// Hent og vis topp 3 debatter på forsiden
async function loadTopDebates() {
    try {
        const response = await fetch('http://localhost:3000/api/debates/top');
        const data = await response.json();

        if (data.success && data.debates.length > 0) {
            displayDebates(data.debates);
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

// Vis debattene på siden - Semafor-stil
function displayDebates(debates) {
    const loadingEl = document.querySelector('.loading');

    if (debates.length === 0) {
        showEmptyState();
        return;
    }

    // Toppdebatt (den største)
    const topDebate = debates[0];
    const topCategory = DEBATE_TO_CATEGORY[topDebate.id] || 'politics';

    const topDebateHTML = `
        <a href="debate.html?id=${topDebate.id}" class="debate-card debate-card-large ${topCategory}">
            <div class="debate-card-content">
                <div class="debate-label">TOPPSAK</div>
                <h2 class="debate-title">${topDebate.title}</h2>
                <p class="debate-description">${topDebate.description}</p>
                <div class="debate-meta">
                    <span class="article-count">${topDebate.articleCount} artikler</span>
                    <span>Les mer →</span>
                </div>
            </div>
        </a>
    `;

    // De resterende debattene i grid
    let gridHTML = '<div class="debates-grid">';

    // Vis opp til 6 totale debatter (1 stor + 5 små)
    debates.slice(1, 6).forEach(debate => {
        const category = DEBATE_TO_CATEGORY[debate.id] || 'tech';
        gridHTML += `
            <a href="debate.html?id=${debate.id}" class="debate-card ${category}">
                <div class="debate-card-content">
                    <div class="debate-label">${getCategoryLabel(category)}</div>
                    <h3 class="debate-title">${debate.title}</h3>
                    <p class="debate-description">${debate.description}</p>
                    <div class="debate-meta">
                        <span class="article-count">${debate.articleCount} artikler</span>
                        <span>Les mer →</span>
                    </div>
                </div>
            </a>
        `;
    });

    gridHTML += '</div>';

    // Erstatt loading med innhold
    if (loadingEl) {
        loadingEl.outerHTML = topDebateHTML + gridHTML;
    }
}

// Hjelp funksjon for å få kategori-label
function getCategoryLabel(category) {
    const labels = {
        'politics': 'POLITIKK',
        'tech': 'TEKNOLOGI',
        'business': 'SAMFUNN',
        'security': 'SIKKERHET',
        'energy': 'MILJØ',
        'culture': 'KULTUR'
    };
    return labels[category] || 'DEBATT';
}

// Last debatter når siden er klar
document.addEventListener('DOMContentLoaded', loadTopDebates);
