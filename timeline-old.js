// Eksempelartikler for hver debatt
const debateArticles = {
    nobelprisen: [
        {
            id: 1,
            title: "Han Kangs nobelpris setter fokus på ytringsfrihet",
            source: "Aftenposten",
            author: "Maria Olsen",
            date: "2025-10-14",
            excerpt: "Sørkoreanske Han Kangs nobelpris i litteratur er et sterkt signal om viktigheten av ytringsfrihet i en tid med økende press på forfattere.",
            url: "#"
        },
        {
            id: 2,
            title: "Nobelkomiteen tar modig valg",
            source: "VG",
            author: "Lars Berg",
            date: "2025-10-13",
            excerpt: "Med årets nobelpris viser komiteen at de tør å ta kontroversielle valg. Dette er presist hva prisen trenger.",
            url: "#"
        },
        {
            id: 3,
            title: "Kritikk av årets nobelprisvinner",
            source: "Dagbladet",
            author: "Kari Nordmann",
            date: "2025-10-12",
            excerpt: "Flere kritikere mener at nobelkomiteen har bommet totalt med årets valg. Prisen burde gått til noen andre.",
            url: "#"
        },
        {
            id: 4,
            title: "Hva betyr nobelprisen egentlig i 2025?",
            source: "NRK",
            author: "Ole Hansen",
            date: "2025-10-11",
            excerpt: "I en tid med sosiale medier og internasjonale bestselgerlister - har nobelprisen fortsatt samme tyngde?",
            url: "#"
        }
    ],

    tradwives: [
        {
            id: 1,
            title: "Tradwife-trenden: Tilbake til 50-tallet?",
            source: "VG",
            author: "Ingrid Larsen",
            date: "2025-10-13",
            excerpt: "Unge norske kvinner velger å bli hjemmeværende. Er dette et farlig tilbakesteg for likestillingen?",
            url: "#"
        },
        {
            id: 2,
            title: "La kvinner velge selv",
            source: "Aftenposten",
            author: "Siri Andersen",
            date: "2025-10-11",
            excerpt: "Kritikken av tradwives viser en dobbeltmoral. Ekte likestilling handler om valgfrihet, ikke om å tvinge kvinner ut i arbeidslivet.",
            url: "#"
        },
        {
            id: 3,
            title: "Sosiale medier romantiserer gammeldags kjønnsroller",
            source: "NRK",
            author: "Thomas Berg",
            date: "2025-10-09",
            excerpt: "TikTok og Instagram bidrar til å spre et urealistisk bilde av tradwife-livsstilen som kan være skadelig for unge kvinner.",
            url: "#"
        },
        {
            id: 4,
            title: "Økonomisk avhengighet er ikke frihet",
            source: "Dagbladet",
            author: "Anne Olsen",
            date: "2025-10-07",
            excerpt: "Tradwife-bevegelsen ignorerer den økonomiske sårbarheten som følger med å være fullstendig avhengig av en partners inntekt.",
            url: "#"
        }
    ],

    ungdomsvold: [
        {
            id: 1,
            title: "Voldsbølgen blant unge: Vi må handle nå",
            source: "Aftenposten",
            author: "Per Johansen",
            date: "2025-10-14",
            excerpt: "Stadig flere tilfeller av grov vold utført av mindreårige gutter. Myndighetene må ta grep før det er for sent.",
            url: "#"
        },
        {
            id: 2,
            title: "Sosiale medier og voldelig innhold",
            source: "NRK",
            author: "Linda Hansen",
            date: "2025-10-12",
            excerpt: "Eksperter peker på sammenhengen mellom voldsforherligende innhold på nett og økningen i ungdomsvold.",
            url: "#"
        },
        {
            id: 3,
            title: "Strengere straffer er ikke løsningen",
            source: "Dagbladet",
            author: "Erik Nilsen",
            date: "2025-10-10",
            excerpt: "Forskning viser at strengere straffer ikke virker forebyggende på ungdomskriminalitet. Vi trenger tidlig innsats.",
            url: "#"
        },
        {
            id: 4,
            title: "Foreldre må ta ansvar",
            source: "VG",
            author: "Knut Berg",
            date: "2025-10-08",
            excerpt: "Når 14-åringer utfører grov vold, må vi spørre: Hvor er foreldrene? Det er på tide med strengere krav til foreldreansvar.",
            url: "#"
        }
    ],

    "helse-nord": [
        {
            id: 1,
            title: "Lønnsskandalen i Helse Nord",
            source: "VG",
            author: "Solveig Andersen",
            date: "2025-10-13",
            excerpt: "Toppledere i Helse Nord tjener millioner mens sykepleierne sliter med dårlige arbeidsforhold. Dette er uakseptabelt.",
            url: "#"
        },
        {
            id: 2,
            title: "Lederlønninger må stå i forhold til ansvar",
            source: "Aftenposten",
            author: "Bjørn Larsen",
            date: "2025-10-11",
            excerpt: "Å lede et helseforetak er en krevende jobb. Høye lønninger er nødvendig for å tiltrekke kvalifiserte ledere.",
            url: "#"
        },
        {
            id: 3,
            title: "Pengene burde gått til pasientbehandling",
            source: "Dagbladet",
            author: "Nina Olsen",
            date: "2025-10-09",
            excerpt: "Mens pasienter må vente i måneder på behandling, brukes millioner på lederlønninger. Prioriteringene er helt feil.",
            url: "#"
        },
        {
            id: 4,
            title: "Transparent lønnsrapportering er løsningen",
            source: "NRK",
            author: "Hans Berg",
            date: "2025-10-07",
            excerpt: "Offentlige helseforetak må være transparente om lønninger. Folk har rett til å vite hvordan skattepengene brukes.",
            url: "#"
        }
    ],

    gaza: [
        {
            id: 1,
            title: "Norge må ta tydeligere stilling i Gaza-konflikten",
            source: "Aftenposten",
            author: "Kristin Hansen",
            date: "2025-10-14",
            excerpt: "Som fredsnasjon har Norge et ansvar for å ta tydelig stilling mot brudd på folkeretten i Gaza.",
            url: "#"
        },
        {
            id: 2,
            title: "Norsk nøytralitet er viktig",
            source: "Dagbladet",
            author: "Arne Olsen",
            date: "2025-10-13",
            excerpt: "Norge bør opprettholde en nøytral posisjon for å kunne fortsette som en troverdig fredsmekler i konflikten.",
            url: "#"
        },
        {
            id: 3,
            title: "Sivilbefolkningen i Gaza lider",
            source: "VG",
            author: "Lisa Andersen",
            date: "2025-10-12",
            excerpt: "Mens politikere diskuterer, fortsetter lidelsene for sivilbefolkningen. Norge må øke den humanitære bistanden umiddelbart.",
            url: "#"
        },
        {
            id: 4,
            title: "Historisk kontekst kan ikke ignoreres",
            source: "NRK",
            author: "David Berg",
            date: "2025-10-10",
            excerpt: "For å forstå konflikten må vi se den i en historisk sammenheng. Enkle løsninger finnes ikke.",
            url: "#"
        },
        {
            id: 5,
            title: "Studentprotestene: Engasjement eller naivitet?",
            source: "Aftenposten",
            author: "Maja Larsen",
            date: "2025-10-08",
            excerpt: "Norske studenter demonstrerer for fred i Gaza. Men hvor mye vet de egentlig om konflikten?",
            url: "#"
        }
    ]
};

// Global state
let currentArticles = [];
let currentSort = 'newest';
let currentFilter = 'alle';
let currentSearchTerm = '';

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

// Funksjon for å formatere dato til norsk format
function formatDate(dateString) {
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    const date = new Date(dateString);
    return date.toLocaleDateString('nb-NO', options);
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
        } else {
            card.classList.add('hidden');
        }
    });
}

// Funksjon for å hente artikler fra backend API
async function fetchArticlesFromAPI() {
    try {
        const response = await fetch('http://localhost:3000/api/articles');
        const data = await response.json();

        if (data.success) {
            return data.articles;
        } else {
            console.error('Feil ved henting av artikler:', data.error);
            return [];
        }
    } catch (error) {
        console.error('Kunne ikke koble til API:', error);
        // Fall tilbake på statiske data hvis API ikke er tilgjengelig
        const scriptTag = document.querySelector('script[data-debate]');
        const debateName = scriptTag ? scriptTag.getAttribute('data-debate') : null;
        return debateArticles[debateName] || [];
    }
}

// Initialisering
document.addEventListener('DOMContentLoaded', async function() {
    // Hent artikler fra API
    currentArticles = await fetchArticlesFromAPI();

    // Sorter og vis artiklene
    const sortedArticles = sortArticles(currentArticles, currentSort);
    displayArticles(sortedArticles);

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
