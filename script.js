// Eksempeldata - artikler hardkodet for testing
const articles = [
    {
        id: 1,
        title: "Vi trenger mer fornybar energi nå",
        source: "VG",
        author: "Kari Nordmann",
        date: "2025-10-14",
        excerpt: "Klimakrisen krever handling. Vi må investere massivt i solenergi og vindkraft hvis vi skal nå klimamålene våre innen 2030.",
        url: "#"
    },
    {
        id: 2,
        title: "Skoledebatten: Mer praktisk læring",
        source: "Aftenposten",
        author: "Ole Hansen",
        date: "2025-10-13",
        excerpt: "Norske elever trenger mindre teori og mer praktisk læring. Vi må reformere skolesystemet for å forberede elevene på fremtidens arbeidsmarked.",
        url: "#"
    },
    {
        id: 3,
        title: "Helsevesenet under press",
        source: "NRK",
        author: "Inger Johansen",
        date: "2025-10-12",
        excerpt: "Lange ventetider og slitne ansatte. Vi må øke bevilgningene til helsevesenet betydelig for å opprettholde kvaliteten på tjenestene.",
        url: "#"
    },
    {
        id: 4,
        title: "Elbilsatsingen må fortsette",
        source: "Dagbladet",
        author: "Per Andersen",
        date: "2025-10-11",
        excerpt: "Til tross for kritikken har elbilsatsingen vært en suksess. Vi må fortsette å subsidiere grønn transport for å redusere utslippene.",
        url: "#"
    },
    {
        id: 5,
        title: "Boligmarkedet er ute av kontroll",
        source: "VG",
        author: "Anne Berg",
        date: "2025-10-10",
        excerpt: "Unge førstegangskjøpere prises ut av markedet. Staten må gripe inn med strengere regulering av boligpriser.",
        url: "#"
    },
    {
        id: 6,
        title: "Digitalisering av offentlig sektor",
        source: "Aftenposten",
        author: "Erik Lund",
        date: "2025-10-09",
        excerpt: "Norge henger etter på digitalisering sammenlignet med våre naboland. Vi trenger en nasjonal digitaliseringsstrategi.",
        url: "#"
    },
    {
        id: 7,
        title: "Fremtidens arbeidsliv",
        source: "NRK",
        author: "Maria Olsen",
        date: "2025-10-08",
        excerpt: "Kunstig intelligens og automatisering vil endre arbeidsmarkedet dramatisk. Vi må begynne å omstille oss nå.",
        url: "#"
    },
    {
        id: 8,
        title: "Rovdyrdebatten fortsetter",
        source: "Dagbladet",
        author: "Lars Bakken",
        date: "2025-10-07",
        excerpt: "Sameksistens mellom rovdyr og husdyr er mulig, men krever kompromisser fra begge sider i debatten.",
        url: "#"
    }
];

// Funksjon for å lage HTML for en artikkel
function createArticleHTML(article) {
    const sourceClass = `source-${article.source.toLowerCase()}`;

    return `
        <div class="article-card" data-source="${article.source}">
            <span class="source-badge ${sourceClass}">${article.source}</span>
            <div class="article-date">${formatDate(article.date)}</div>
            <h3 class="article-title">${article.title}</h3>
            <div class="article-author">Av ${article.author}</div>
            <p class="article-excerpt">${article.excerpt}</p>
            <a href="${article.url}" class="read-more" target="_blank">Les mer →</a>
        </div>
    `;
}

// Funksjon for å formatere dato til norsk format
function formatDate(dateString) {
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    const date = new Date(dateString);
    return date.toLocaleDateString('nb-NO', options);
}

// Funksjon for å vise artikler
function displayArticles(articlesToShow) {
    const timeline = document.getElementById('timeline');
    timeline.innerHTML = articlesToShow.map(article => createArticleHTML(article)).join('');
}

// Funksjon for å filtrere artikler
function filterArticles(source) {
    const articleCards = document.querySelectorAll('.article-card');

    articleCards.forEach(card => {
        if (source === 'alle' || card.dataset.source === source) {
            card.classList.remove('hidden');
        } else {
            card.classList.add('hidden');
        }
    });
}

// Event listeners for filter-knapper
document.addEventListener('DOMContentLoaded', function() {
    // Vis alle artikler når siden lastes
    displayArticles(articles);

    // Legg til event listeners på filter-knapper
    const filterButtons = document.querySelectorAll('.filter-btn');

    filterButtons.forEach(button => {
        button.addEventListener('click', function() {
            // Fjern 'active' klasse fra alle knapper
            filterButtons.forEach(btn => btn.classList.remove('active'));

            // Legg til 'active' klasse på klikket knapp
            this.classList.add('active');

            // Filtrer artikler
            const source = this.dataset.source;
            filterArticles(source);
        });
    });
});
