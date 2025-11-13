# Design Versjoner

## Hvordan bytte mellom design-versjoner

Dette prosjektet har to design-versjoner:

### **Versjon 1 (Original)**
- Enkel tidslinje med lilla/blå gradientfarger
- Klassisk debatt-kort layout
- Filer: `style.css`, `timeline.js`, `index.html`, `debate.html`

### **Versjon 2 (Semafor + Product Timeline)** ⭐ AKTIV
- Semafor-inspirert forside med pastell fargepalett
- Product Timeline-inspirert tidslinje med alternerende layout
- Filer: `style-v2.css` + oppdaterte HTML/JS filer

## Bytte til Versjon 1 (Original)

Kjør disse kommandoene i terminalen:

```bash
cd /Users/nikolai/debatt-tidslinje

# Bytt tilbake CSS
cp style-old.css style.css

# Bytt tilbake HTML-filer
cp index-old.html index.html
cp debate-old.html debate.html

# Last siden på nytt i nettleseren
```

## Bytte til Versjon 2 (Semafor + Product Timeline)

```bash
cd /Users/nikolai/debatt-tidslinje

# Oppdater CSS-referanse i HTML-filene
# index.html og debate.html bruker allerede style-v2.css

# Last siden på nytt i nettleseren
```

## Designelementer i Versjon 2

### Fargepalett (Semafor-inspirert)
- **Bakgrunn:** `#f8f5d7` (varm krem)
- **Kort-bakgrunn:** `#fcfae4` (lys krem)
- **Tekst:** `#1f1d1a` (nær-svart)

### Kategorifarger
- 🏛️ **Politikk:** `#ffe1be` (fersken)
- 💻 **Teknologi:** `#d8eee2` (mint grønn)
- 💼 **Samfunn:** `#e4e2d6` (lys beige)
- 🛡️ **Sikkerhet:** `#ffd4d4` (lys rosa)
- ⚡ **Miljø:** `#fff9db` (lys gul)
- 🎭 **Kultur:** `#e8d4ff` (lys lilla)

### Tidslinje-farger
- **Hoved:** `#ff8c42` (varm oransje)
- **Aksent:** `#4a90e2` (blå)
- **Suksess:** `#6ac071` (grønn)

### Kilde-spesifikk styling (Timeline events)
Timeline-kort har nå kilde-basert styling:
- **4px venstre border** i kildenes merkefarge
- **Hover-effekt** med lett fargetone (3% opacity)
- Kildefarger brukt:
  - VG: `#ff0000` (rød)
  - NRK: `#0063b0` (blå)
  - Aftenposten: `#1a1a1a` (svart)
  - Dagbladet: `#d41b1b` (mørk rød)
  - Klassekampen: `#c41e3a` (crimson)

### Typografi
- **Font:** System font stack (San Francisco / Segoe UI)
- **Letter spacing:** 0.02em for bedre lesbarhet
- **Line height:** 1.6 for brødtekst

### Layout-prinsipper
- **Modulært kort-system** med 3-kolonne grid
- **Featured card** tar full bredde
- **Sticky header** med dark mode
- **Alternerende tidslinje** (zigzag-mønster)
- **60% innhold, 20% whitespace, 20% kontroller**

## Forskjeller mellom versjonene

| Feature | Versjon 1 | Versjon 2 |
|---------|-----------|-----------|
| Farger | Lilla/blå gradient | Semafor pastellers |
| Forside layout | Vertikal liste | Modular grid |
| Tidslinje | Lineær venstreside | Alternerende zigzag |
| Typography | Standard | Optimalisert letter-spacing |
| Header | Statisk | Sticky dark |
| Kategorier | Ingen | Farge-kodet |
| Real estate | Jevn | Strategisk fordelt |
| Timeline events | Kildefarger (kun dot) | Kildefarger (border + hover) |

**Begge versjoner** har nå kilde-spesifikk styling på timeline events med 4px venstre border og hover-effekt.

## Fremtidige forbedringer

Ting å vurdere for Versjon 3:
- [ ] Dark mode toggle
- [ ] Animasjoner ved scroll
- [ ] Lazy loading av bilder
- [ ] Infinite scroll på tidslinje
- [ ] Filtering med animasjoner
- [ ] Mobile-first improvements
- [ ] Accessibility (ARIA labels)
- [ ] Print-stylesheet
