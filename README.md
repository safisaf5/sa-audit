# Busytello SEO & GEO Audit — Extension Chrome

Extension Chrome (Manifest V3) qui audite n'importe quelle page web en un clic.
Analyse SEO classique + GEO (optimisation pour moteurs IA : ChatGPT, Claude, Perplexity, Google AI Overviews).

Aux couleurs et à l'identité **Busytello** (busytello.com) — noir profond `#13100A`, jaune ambre `#FFB830`, police Poppins.

## Installation (mode développeur)

1. Ouvrir Chrome → `chrome://extensions/`
2. Activer le **Mode développeur** (en haut à droite)
3. Cliquer sur **Charger l'extension non empaquetée**
4. Sélectionner le dossier `busytello-seo-extension`
5. L'icône Busytello apparaît dans la barre d'outils

## Utilisation

- Cliquer sur l'icône Busytello dans la barre Chrome
- Le panneau latéral s'ouvre et lance automatiquement l'analyse de la page courante
- Naviguer entre les 11 onglets pour explorer les résultats
- Exporter le rapport en **PDF**, **CSV** ou **JSON** via les boutons du pied de page

## Fonctionnalités

### 1. Dashboard
Vue d'ensemble avec scores SEO + GEO, KPIs clés, structure des titres, stack technique, top recommandations.

### 2. Titres (H1–H6)
Hiérarchie complète, comptage par niveau, détection des sauts de niveau, alertes multi-H1.

### 3. Images
Total, images sans alt, lazy-load above-the-fold, sur-dimensionnement, formats (WebP/AVIF), poids total.

### 4. Liens
Internes/externes/nofollow/sponsored/ugc, domaines uniques, top ancres, ancres vides, tableau complet.

### 5. Technique
- HTTPS, canonical, viewport, hreflang, lang HTML
- robots.txt, sitemap.xml, **llms.txt** (IA)
- **Core Web Vitals** (LCP, FCP, TTFB, DOM Ready) via Performance API
- Répartition du poids des ressources (JS, CSS, images, fonts)
- CMS détecté + librairies (React, jQuery, GTM, etc.)
- Check-list SEO automatisée (20 points)

### 6. GEO (Generative Engine Optimization)
Score sur 100 réparti en 4 dimensions :
- **Content Citability** — citabilité par les IA
- **E-E-A-T Signals** — autorité, expertise, fiabilité
- **Multi-modal Content** — images, vidéos, médias
- **Technical AI & Data** — crawlabilité IA

Plus : check-list GEO/AEO, permissions des crawlers IA (GPTBot, ClaudeBot, PerplexityBot, Google-Extended…), entités sémantiques, données structurées détectées.

### 7. Metadata
Aperçu Google, aperçu Open Graph / réseaux sociaux, Twitter Cards, hreflangs, meta tags.

### 8. Lisibilité
Flesch Reading Ease, Gunning Fog, mots/phrases, syllabes/mot, mots complexes, conseils.

### 9. Mots-clés
Top 20 mots-clés avec densité, bigrammes récurrents, nuage de mots, entités nommées.

### 10. Comparer
Ajouter plusieurs pages analysées et les comparer côte à côte (scores SEO/GEO, mots, images, liens, schémas).

### 11. Suivi
Ajouter des mots-clés cibles et vérifier leur présence/densité sur chaque page analysée. Persistance via `chrome.storage`.

### Bonus
- **Thème sombre / clair** togglable
- Export **PDF** (jsPDF) avec page de garde Busytello, scores, barres GEO et recommandations
- Export **CSV** et **JSON**
- 100 % local — aucune clé API requise

## Architecture

```
busytello-seo-extension/
├── manifest.json              # MV3
├── icons/                     # PNG 16/32/48/128 (hexagone Busytello)
├── lib/
│   └── jspdf.umd.min.js       # jsPDF (MIT)
└── src/
    ├── background.js          # service worker (sidePanel + fetch relay)
    ├── analyzer.js            # injecté dans la page (analyse DOM complète)
    ├── sidepanel.html         # UI
    ├── sidepanel.css          # styles Busytello (Poppins, palette noire/ambre)
    └── sidepanel.js           # controller + rendus + exports
```

## Permissions demandées

- `activeTab` — lire la page active uniquement quand l'utilisateur active l'extension
- `scripting` — injecter l'analyseur dans la page
- `storage` — sauvegarder mots-clés suivis et thème
- `sidePanel` — ouvrir le panneau latéral
- `tabs` — lire l'URL/titre de l'onglet
- `<all_urls>` — fetch robots.txt / sitemap.xml / llms.txt depuis l'origine

## Licence

Code original. jsPDF est sous licence MIT.
