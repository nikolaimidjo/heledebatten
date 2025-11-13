# Norske Debatter - Tidslinje

En nettside som samler debattartikler fra norske medier og organiserer dem i tidslinjer.

## Funksjoner

- 📰 Henter artikler fra VG, Aftenposten, NRK, Dagbladet
- 🔍 Søk i artikler
- 🎯 Filtrer etter kilde
- 📅 Sorter etter dato (nyeste/eldste)
- 📱 Responsivt design

## Installasjon

### Trinn 1: Installer Node.js

1. Last ned Node.js fra https://nodejs.org/
2. Installer den nyeste LTS-versjonen
3. Sjekk at det er installert ved å kjøre i terminalen:
   ```bash
   node --version
   npm --version
   ```

### Trinn 2: Installer avhengigheter

Åpne terminal, naviger til prosjektmappen og kjør:

```bash
cd /Users/nikolai/debatt-tidslinje
npm install
```

Dette installerer alle nødvendige pakker.

## Kjøre prosjektet

### Med backend (ekte artikler fra RSS feeds):

1. Start serveren:
   ```bash
   npm start
   ```

2. Åpne nettleseren og gå til:
   ```
   http://localhost:3000
   ```

### Uten backend (kun eksempeldata):

Bare dobbelklikk på `index.html` i Finder.

## Filstruktur

```
debatt-tidslinje/
├── index.html          # Forside med debatt-oversikt
├── nobelprisen.html    # Tidslinje for nobelprisen
├── tradwives.html      # Tidslinje for tradwives
├── ungdomsvold.html    # Tidslinje for ungdomsvold
├── helse-nord.html     # Tidslinje for helse nord
├── gaza.html           # Tidslinje for gaza
├── style.css           # Styling
├── timeline.js         # Frontend JavaScript
├── server.js           # Backend server
├── package.json        # Node.js konfigurasjon
└── README.md          # Denne filen
```

## API Endpoints

Når serveren kjører, kan du hente artikler via:

- `GET /api/articles` - Hent alle artikler fra alle kilder
- `GET /api/articles/vg` - Hent kun VG-artikler
- `GET /api/articles/nrk` - Hent kun NRK-artikler
- `GET /api/articles/aftenposten` - Hent kun Aftenposten-artikler
- `GET /api/articles/dagbladet` - Hent kun Dagbladet-artikler

## Neste steg

- [ ] Koble frontend til backend API
- [ ] Automatisk kategorisering av artikler til debatter
- [ ] Lagre artikler i database
- [ ] Legge til bilder på forsiden
- [ ] Implementere caching for bedre ytelse
