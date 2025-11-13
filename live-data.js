// Konfigurasjon
const API_URL = 'http://localhost:3000/api/articles';

// Global state
let allArticles = [];
let currentSort = 'newest';
let currentFilter = 'alle';
let currentSearchTerm = '';

// Funksjon for å hente artikler fra backend
async function fetchArticles() {
    try {
        const response = await fetch(API_URL);
        const data = await response.json();

        if (data.success) {
            allArticles = data.articles;
            console.log(`✅ Hentet ${data.count} artikler`);
            return allArticles;
        } else {
            throw new Error('Kunne ikke hente artikler');
        }
    } catch (error) {
        console.error('❌ Feil ved henting av artikler:', error);
        alert('Kunne ikke hente artikler. Sjekk at serveren kjører (npm start)');
        return [];
    }
}

// Funksjon for å lage HTML for en artikkel
function createArticleHTML(article) {
    const sourceClass = `source-${article.source.toLowerCase()}`;

    return `
        <div class="article-card" data-source="${article.source}" data-title="${article.title.toLowerCase()}" data-excerpt="${article.excerpt.toLowerCase()}" data-author="${article.author.toLowerCase()}">
            <span class="source-badge ${sourceClass}">${article.source}</span>
            <div class="article-date">${formatDate(article.date)}</div>
            <h3 class="article-title">${article.title}</h3>
            <div class="article-author">Av ${article.author}</div>
            <p class="article-excerpt">${article.excerpt}</p>
            <a href="${article.url}" class="read-more" target="_blank">Les mer →</a>
        </div>
    `;
}

// Funksjon for å formatere dato til norsk format med tid
function formatDate(dateString) {
    if (!dateString) return 'Ukjent dato';

    const date = new Date(dateString);

    // Check if date is valid
    if (isNaN(date.getTime())) {
        return 'Ugyldig dato';
    }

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
        sorted.sort((a, b) => new Date(b.date) - new Date(a.date));
    } else if (sortType === 'oldest') {
        sorted.sort((a, b) => new Date(a.date) - new Date(b.date));
    }

    return sorted;
}

// Funksjon for å vise artikler
function displayArticles(articles) {
    const timeline = document.getElementById('timeline');

    if (articles.length === 0) {
        timeline.innerHTML = '<p style="text-align: center; color: #666; padding: 2rem;">Ingen artikler funnet</p>';
        return;
    }

    timeline.innerHTML = articles.map(article => createArticleHTML(article)).join('');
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
    const articleCards = document.querySelectorAll('.article-card');
    let visibleCount = 0;

    articleCards.forEach(card => {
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
            card.classList.remove('hidden');
            visibleCount++;
        } else {
            card.classList.add('hidden');
        }
    });

    // Vis melding hvis ingen artikler matcher
    const timeline = document.getElementById('timeline');
    const noResultsMsg = document.getElementById('no-results-message');

    if (visibleCount === 0 && articleCards.length > 0) {
        if (!noResultsMsg) {
            const msg = document.createElement('p');
            msg.id = 'no-results-message';
            msg.style.cssText = 'text-align: center; color: #666; padding: 2rem;';
            msg.textContent = 'Ingen artikler matcher ditt søk';
            timeline.appendChild(msg);
        }
    } else if (noResultsMsg) {
        noResultsMsg.remove();
    }
}

// Initialisering
document.addEventListener('DOMContentLoaded', async function() {
    // Vis lasting-melding
    const timeline = document.getElementById('timeline');
    timeline.innerHTML = '<p style="text-align: center; color: #667eea; padding: 2rem;">⏳ Henter artikler...</p>';

    // Hent artikler fra backend
    const articles = await fetchArticles();

    if (articles.length === 0) {
        timeline.innerHTML = '<p style="text-align: center; color: #666; padding: 2rem;">❌ Kunne ikke hente artikler. Sjekk at serveren kjører.</p>';
        return;
    }

    // Sorter og vis artiklene
    const sortedArticles = sortArticles(articles, currentSort);
    displayArticles(sortedArticles);

    // Event listeners for sorteringsknapper
    const sortButtons = document.querySelectorAll('.sort-btn');
    sortButtons.forEach(button => {
        button.addEventListener('click', function() {
            sortButtons.forEach(btn => btn.classList.remove('active'));
            this.classList.add('active');

            currentSort = this.dataset.sort;
            const sortedArticles = sortArticles(allArticles, currentSort);
            displayArticles(sortedArticles);
        });
    });

    // Event listeners for filter-knapper
    const filterButtons = document.querySelectorAll('.filter-btn');
    filterButtons.forEach(button => {
        button.addEventListener('click', function() {
            filterButtons.forEach(btn => btn.classList.remove('active'));
            this.classList.add('active');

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

    // Oppdater automatisk hver 5. minutt
    setInterval(async () => {
        console.log('🔄 Oppdaterer artikler...');
        const newArticles = await fetchArticles();
        if (newArticles.length > 0) {
            const sortedArticles = sortArticles(newArticles, currentSort);
            displayArticles(sortedArticles);
        }
    }, 5 * 60 * 1000); // 5 minutter
});
