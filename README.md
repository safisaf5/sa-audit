# SA Audit, audit SEO & GEO

> Extension Chrome d'audit SEO, GEO et CRO complète : Analyse on-page, optimisation pour les moteurs IA, Core Web Vitals, export PDF detaille et prompts IA.

## Fonctionnalites

### Analyse complete en un clic
- Audit SEO on-page (20+ checks avec score 0-100)
- Optimisation GEO pour les moteurs IA (ChatGPT, Claude, Perplexity, Google AI Overviews)
- Analyse CRO (Conversion Rate Optimization)
- Score de citabilite IA avec 10 signaux
- Detection E-E-A-T 4 piliers (Experience, Expertise, Authority, Trust)
- 83+ recommandations contextualisees avec priorite et impact

### 25 onglets d'analyse

| # | Onglet | Description |
|---|--------|-------------|
| 1 | **Dashboard** | Vue d'ensemble avec scores SEO + GEO + CRO, KPIs cles, structure des titres, stack technique, indicateur de sante et top recommandations |
| 2 | **Titres** | Hierarchie complete H1-H6, comptage par niveau, detection des sauts de niveau, alertes multi-H1, bouton de localisation sur la page |
| 3 | **Images** | Total, images sans alt, lazy-load above-the-fold, sur-dimensionnement, formats (WebP/AVIF), poids total, compression via Squoosh, localisation sur la page |
| 4 | **Liens** | Internes/externes/nofollow/sponsored/ugc, domaines uniques, top ancres, ancres vides, liens orphelins, tableau complet |
| 5 | **Technique** | HTTPS, canonical, viewport, hreflang, lang HTML, robots.txt, sitemap.xml, llms.txt, Core Web Vitals via Performance API, repartition du poids des ressources, CMS et librairies detectes, check-list SEO (20 points), budget de performance, infos serveur |
| 6 | **GEO** | Score sur 100 en 4 dimensions (Content Citability, E-E-A-T Signals, Multi-modal Content, Technical AI & Data), check-list GEO/AEO, permissions crawlers IA (GPTBot, ClaudeBot, PerplexityBot, Google-Extended), entites semantiques, donnees structurees, format de contenu, couverture thematique |
| 7 | **Metadata** | Apercu Google SERP, apercu Open Graph / reseaux sociaux, Twitter Cards, hreflangs, meta tags complets |
| 8 | **Lisibilite** | Flesch Reading Ease, Gunning Fog, nombre de mots/phrases, syllabes par mot, mots complexes, conseils d'amelioration |
| 9 | **Mots-cles** | Top 20 mots-cles avec densite, bigrammes recurrents, entites nommees, analyse LSI, TF-IDF, n-grams |
| 10 | **AI View** | Vue des crawlers IA : contenu extrait apres suppression du chrome (navigation, footer, scripts, pubs), ratio contenu utile, densite, entites semantiques |
| 11 | **Accessibilite** | Test de contraste WCAG AA/AAA, taux de conformite, echantillons detailles avec couleurs, tailles et ratios |
| 12 | **Rich Results** | Eligibilite aux 18 types de Rich Results Google (Article, FAQ, Product, Video, Event, etc.), checklist schema.org, eligibilite SERP detaillee avec exigences |
| 13 | **FAQ** | Score FAQ/Q&A sur 100, detection des questions et accordeons, check-list FAQ SEO avec ponderation |
| 14 | **UX** | Mobile-Friendly check, formulaires, boutons, CTAs detectes, analyse d'experience utilisateur |
| 15 | **Design** | Palette de couleurs extraite, polices detectees avec apercu, detection Google Fonts et Adobe Fonts |
| 16 | **Securite** | HTTPS, mixed content, en-tetes de securite (CSP, HSTS, X-Frame-Options, etc.), erreurs JavaScript, analyse des videos, iframes, cookies, confidentialite |
| 17 | **3rd-Party** | Domaines tiers charges avec nombre de requetes, impact sur la performance et le tracking |
| 18 | **Schema** | Validation JSON-LD complete, blocs trouves, problemes detectes, types de schemas identifies |
| 19 | **Doublons** | Detection de contenu duplique intra-page : paragraphes et titres repetes |
| 20 | **Outils** | 12 liens directs vers les outils SEO officiels (Mobile-Friendly Test, Rich Results Test, PageSpeed, Schema Validator, Wayback Machine, WHOIS, SSL Labs, BuiltWith, robots.txt, sitemap.xml, llms.txt) |
| 21 | **Comparer** | Ajout de plusieurs pages analysees et comparaison cote a cote (scores SEO/GEO, mots, images, liens, schemas) |
| 22 | **Suivi** | Ajout de mots-cles cibles et verification de leur presence/densite sur chaque page analysee, persistance via chrome.storage |
| 23 | **CRO** | Score CRO sur 100, detection des CTAs (above/below fold), signaux de confiance, elements produit, formulaires, preuve sociale, scannabilite, tarification, urgence, accessibilite CRO |
| 24 | **Social** | Profils sociaux detectes (19 plateformes), boutons de partage, checklist presence sociale, recommandations OG et Twitter Card |
| 25 | **PageSpeed** | Scores Performance mobile + desktop via API Google PageSpeed Insights, Core Web Vitals complets (LCP, INP, CLS, FCP, Speed Index, TTI, TBT), ressources bloquantes, CSS/JS inutilises, impact tiers, poids total |

### Outils interactifs
- Localisation des titres sur la page (bouton localiser)
- Localisation des images sur la page (bouton localiser)
- Compression d'images via Squoosh integre
- Badge SEO score sur l'icone de l'extension
- Detection automatique de navigation SPA (re-analyse lors des changements de page)

### 3 prompts IA specialises
- **Audit complet** : Plan d'action SEO/GEO/CRO detaille avec calendrier et impact business
- **Redaction optimisee** : Reecriture title, meta, contenu, FAQ, paragraphes snippables pour les IA
- **Code technique** : JSON-LD, meta tags, headers, corrections prets a implementer

### Bouton "Analyser avec l'IA"
- Genere un prompt expert avec toutes les donnees d'audit
- Inclut priorites, impact business estime, calendrier d'implementation
- Copie le prompt et ouvre ChatGPT automatiquement

### Export professionnel
- **PDF detaille** (20+ pages avec page de garde, synthese executive, scores, barres GEO et recommandations)
- **CSV** (toutes les metriques)
- **JSON** (donnees completes)

### Analyse technique
- PageSpeed Insights API (mobile + desktop)
- Core Web Vitals (LCP, INP, CLS, FCP, Speed Index, TTI, TBT)
- RDAP domain lookup (age domaine, registrar, CDN)
- Wappalyzer (40+ technologies detectees)
- Content freshness, resource hints, rendering type
- Budget de performance et infos serveur

### Accessibilite et Design
- Test WCAG AA/AAA (contraste texte)
- Dark mode et light mode
- Focus-visible pour navigation clavier
- Interface responsive

## Installation

1. Telechargez ou clonez ce depot
2. Ouvrez `chrome://extensions` dans Chrome
3. Activez le **Mode developpeur** (en haut a droite)
4. Cliquez **Charger l'extension non empaquetee**
5. Selectionnez le dossier de l'extension (celui qui contient `manifest.json`)
6. Naviguez sur un site et cliquez l'icone SA Audit dans la barre d'outils

## Structure du projet

```
sa-audit/
├── manifest.json                        # Manifest V3 : permissions, side panel, service worker
├── README.md                            # Documentation du projet
├── icons/
│   ├── icon16.png                       # Icone 16x16 (barre d'outils)
│   ├── icon32.png                       # Icone 32x32
│   ├── icon48.png                       # Icone 48x48 (page extensions)
│   └── icon128.png                      # Icone 128x128 (Chrome Web Store)
├── lib/
│   ├── jspdf.umd.min.js                 # jsPDF : generation d'exports PDF (MIT)
│   └── wappalyzer-fingerprints.js       # Empreintes Wappalyzer : detection des technologies
└── src/
    ├── background.js                    # Service worker : sidePanel, PageSpeed API, RDAP, relay messages
    ├── analyzer.js                      # Script injecte dans la page : analyse DOM complete (2900+ lignes)
    ├── sidepanel.html                   # Interface utilisateur : 25 onglets, structure HTML
    ├── sidepanel.css                    # Styles SA Audit : couleurs de safwan.ch (bleu nuit, bleu), Archivo, mode clair et sombre
    └── sidepanel.js                     # Controleur principal : rendu des 25 onglets, exports, prompts IA
```

## Technologies

- Chrome Extension Manifest V3
- Side Panel API
- jsPDF pour l'export PDF
- Wappalyzer pour la detection technologique
- PageSpeed Insights API (Google)
- RDAP Protocol (domain lookup)

## Permissions

| Permission | Usage |
|------------|-------|
| `activeTab` | Lire la page active uniquement quand l'utilisateur active l'extension |
| `scripting` | Injecter l'analyseur dans la page |
| `storage` | Sauvegarder mots-cles suivis, theme et cache PageSpeed |
| `sidePanel` | Ouvrir le panneau lateral |
| `tabs` | Lire l'URL/titre de l'onglet, detecter les navigations SPA |
| `<all_urls>` | Fetch robots.txt, sitemap.xml, llms.txt, PageSpeed API, RDAP |

## Version

**v2.2.0** : nouveau nom (SA Audit), monogramme SA, couleurs de safwan.ch.

**v2.1.0** : 25 onglets d'analyse, 3 prompts IA, export PDF/CSV/JSON, PageSpeed Insights, CRO, Social, Schema Validator, Rich Results, accessibilite WCAG, detection Wappalyzer, RDAP lookup.

## Licence

Proprietaire : (c) Safwan Abdirahman, [safwan.ch](https://safwan.ch)
