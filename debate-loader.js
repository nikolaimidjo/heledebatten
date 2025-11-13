// Global state
let currentArticles = [];
let currentSort = 'newest';
let currentFilter = 'alle';
let currentSearchTerm = '';

// Hent debatt-ID fra URL
function getDebateIdFromURL() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('id');
}

// Last debatt-data fra API
async function loadDebate() {
    const debateId = getDebateIdFromURL();

    if (!debateId) {
        document.getElementById('debate-header').innerHTML = '<h2>Ingen debatt valgt</h2><p>Vennligst gå tilbake til forsiden og velg en debatt.</p>';
        return;
    }

    try {
        const response = await fetch(`http://localhost:3000/api/debates/${debateId}`);
        const data = await response.json();

        if (data.success && data.debate) {
            displayDebateInfo(data.debate);
            currentArticles = data.debate.articles;
            const sortedArticles = sortArticles(currentArticles, currentSort);
            displayArticles(sortedArticles);
        } else {
            document.getElementById('debate-header').innerHTML = '<h2>Debatt ikke funnet</h2><p>Kunne ikke laste debatt-data.</p>';
        }
    } catch (error) {
        console.error('Feil ved lasting av debatt:', error);
        document.getElementById('debate-header').innerHTML = '<h2>Feil</h2><p>Kunne ikke koble til serveren.</p>';
    }
}

// Vis debatt-info
function displayDebateInfo(debate) {
    document.getElementById('debate-title').textContent = debate.title;
    document.getElementById('debate-description').textContent = debate.description;
    document.getElementById('debate-header').innerHTML = `
        <h2>${debate.title}</h2>
        <p>${debate.description}</p>
        <div style="margin-top: 1rem; color: #667eea; font-weight: bold;">
            ${debate.articleCount} artikler funnet
        </div>
    `;
    document.title = `${debate.title} - Norske Debatter`;
}

// Funksjon for å lage HTML for en artikkel - Product Timeline stil
function createArticleHTML(article, index) {
    const sourceClass = `source-${article.source.toLowerCase().replace(/\s+/g, '-')}`;
    const excerpt = article.excerpt || '';
    const author = article.author || article.source;

    return `
        <div class="timeline-item" data-source="${article.source}">
            <a href="${article.url}" target="_blank" class="article-card" data-source="${article.source}" data-title="${article.title.toLowerCase()}" data-excerpt="${excerpt.toLowerCase()}" data-author="${author.toLowerCase()}">
                <span class="source-badge ${sourceClass}">${article.source}</span>
                <div class="article-date">${formatDate(article.published_at || article.date)}</div>
                <h3 class="article-title">${article.title}</h3>
                <div class="article-author">Av ${author}</div>
                ${excerpt ? `<p class="article-excerpt">${excerpt}</p>` : ''}
            </a>
        </div>
    `;
}

// Funksjon for å formatere dato til norsk format med tid
function formatDate(dateString) {
    if (!dateString) return 'Ukjent dato';

    const date = new Date(dateString);

    // Format date: "14. oktober 2025"
    const dateOptions = { year: 'numeric', month: 'long', day: 'numeric' };
    const formattedDate = date.toLocaleDateString('nb-NO', dateOptions);

    // Format time: "14:30"
    const timeOptions = { hour: '2-digit', minute: '2-digit' };
    const formattedTime = date.toLocaleTimeString('nb-NO', timeOptions);

    // Combine: "14. oktober 2025 kl. 14:30"
    return `${formattedDate} kl. ${formattedTime}`;
}

// Funksjon for å sortere artikler
function sortArticles(articles, sortType) {
    const sorted = [...articles];

    if (sortType === 'newest') {
        sorted.sort((a, b) => new Date(b.published_at || b.date) - new Date(a.published_at || a.date));
    } else if (sortType === 'oldest') {
        sorted.sort((a, b) => new Date(a.published_at || a.date) - new Date(b.published_at || b.date));
    }

    return sorted;
}

// Funksjon for å vise artikler i Product Timeline-stil
function displayArticles(articles) {
    const timeline = document.getElementById('timeline');

    console.log('displayArticles called with', articles.length, 'articles');

    if (articles.length === 0) {
        timeline.innerHTML = '<p style="text-align: center; padding: 2rem; color: #999;">Ingen artikler funnet for denne debatten.</p>';
        return;
    }

    timeline.innerHTML = articles.map((article, index) => createArticleHTML(article, index)).join('');
    console.log('Articles rendered, HTML length:', timeline.innerHTML.length);
    applyFiltersAndSearch();
}

// Funksjon for å filtrere etter kilde
function filterBySource(source) {
    currentFilter = source;
    applyFiltersAndSearch();
}

// Funksjon for å søke i artikler
function searchArticles(searchTerm) {
    currentSearchTerm = searchTerm.toLowerCase();
    applyFiltersAndSearch();
}

// Funksjon for å anvende både søk og filtrering
function applyFiltersAndSearch() {
    const timelineItems = document.querySelectorAll('.timeline-item');

    timelineItems.forEach(item => {
        const card = item.querySelector('.article-card');
        const source = card.dataset.source;
        const title = card.dataset.title;
        const excerpt = card.dataset.excerpt;
        const author = card.dataset.author;

        // Sjekk kilde-filter
        const matchesSource = currentFilter === 'alle' || source === currentFilter;

        // Sjekk søkeord (søk i tittel, sammendrag og forfatter)
        const matchesSearch = currentSearchTerm === '' ||
                            title.includes(currentSearchTerm) ||
                            excerpt.includes(currentSearchTerm) ||
                            author.includes(currentSearchTerm);

        // Vis kun hvis begge kriteriene er oppfylt
        if (matchesSource && matchesSearch) {
            item.classList.remove('hidden');
        } else {
            item.classList.add('hidden');
        }
    });
}

// Initialisering
document.addEventListener('DOMContentLoaded', function() {
    // Last debatten
    loadDebate();

    // Event listeners for sorteringsknapper
    const sortButtons = document.querySelectorAll('.sort-btn');
    sortButtons.forEach(button => {
        button.addEventListener('click', function() {
            // Fjern 'active' klasse fra alle knapper
            sortButtons.forEach(btn => btn.classList.remove('active'));

            // Legg til 'active' klasse på klikket knapp
            this.classList.add('active');

            // Sorter artikler
            currentSort = this.dataset.sort;
            const sortedArticles = sortArticles(currentArticles, currentSort);
            displayArticles(sortedArticles);
        });
    });

    // Event listeners for filter-knapper
    const filterButtons = document.querySelectorAll('.filter-btn');
    filterButtons.forEach(button => {
        button.addEventListener('click', function() {
            // Fjern 'active' klasse fra alle knapper
            filterButtons.forEach(btn => btn.classList.remove('active'));

            // Legg til 'active' klasse på klikket knapp
            this.classList.add('active');

            // Filtrer artikler
            const source = this.dataset.source;
            filterBySource(source);
        });
    });

    // Event listener for søkeboks
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', function(e) {
            searchArticles(e.target.value);
        });
    }
});
