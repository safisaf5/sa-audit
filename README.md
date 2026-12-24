# SA Audit

Extension Chrome d'audit SEO et de visibilité dans les IA. Elle s'ouvre dans le panneau latéral, relève ce qui bloque sur la page ouverte, explique pourquoi et donne le correctif. Chaque règle cite sa source : documentation de Google, d'OpenAI, du W3C ou étude publiée.

## Installer

1. Cloner ce dépôt.
2. Ouvrir `chrome://extensions` et activer le mode développeur.
3. Cliquer sur « Charger l'extension non empaquetée » et choisir le dossier.
4. Ouvrir un site et cliquer sur l'icône SA Audit, ou `Alt+Maj+S`.

Chrome 121 ou plus récent.

## Ce qu'elle fait

| Section | Contenu |
|---|---|
| Résumé | Notes SEO et visibilité IA, points à corriger par ordre d'importance, évolution depuis le dernier audit |
| Contenu | Aperçu Google modifiable, requête visée, plan des titres, lisibilité par langue, images, test des liens cassés, aperçu de partage |
| Technique | Indexation, canonical, hreflang, données structurées, accessibilité, en-têtes de sécurité, technologies, nom de domaine |
| IA | Texte visible sans JavaScript, accès de 24 robots, refus d'entraînement partagé, actions lisibles par un agent, réponse du serveur aux robots, faits repris facilement, liens pour interroger les IA |
| Vitesse | PageSpeed mobile et ordinateur, mesures des visiteurs réels, pistes de Google, poids et services externes |
| Site | Parcours de 10 à 200 pages : erreurs, doublons, pages orphelines, écarts avec le sitemap |
| Outils | Générateur JSON-LD, plan d'action, points à vérifier soi-même, critères suivis et leurs sources, historique, réglages |

« Montrer sur la page » encadre les éléments concernés. Exports : PDF à remettre à un client, CSV, JSON et texte.

## Les critères

Relus à la source le 23 décembre 2026 : documentation de Google Search (mise à jour du 11 décembre 2026), Core Web Vitals, WCAG 2.2 AA repris par EN 301 549 v4.1.1, RFC 9309, documentation des robots d'OpenAI, Anthropic, Google, Perplexity, Mistral et Amazon.

Dans Outils, « Critères suivis » donne toutes les sources et cherche ce que Google a publié depuis cette date. Après chaque relecture, changer `CHECKED_ON` dans `src/core/criteria.js`.

Ce qu'une extension ne peut pas voir (réglage IA de Search Console, fiche Google, parcours au clavier) est listé dans « À vérifier vous-même ».

## Les notes

Chaque contrôle a un poids. Réussi, il compte entier ; à améliorer, 40 % ; à corriger, zéro. Une page que Google ne peut pas lire ne dépasse pas 20. Les notes servent à trier le travail : elles ne prédisent ni une position ni une citation.

Sans effet sur la note, car la documentation ne le justifie pas : llms.txt, WebMCP (encore à l'essai), blocage des robots d'entraînement, balisage FAQ et HowTo (retirés des résultats Google), nombre de mots, plusieurs H1.

## Données

- L'analyse se fait dans le navigateur. L'extension relit la page, robots.txt, le sitemap et llms.txt sur le site visité.
- L'adresse part chez Google seulement au clic sur « Mesurer », ou si la mesure automatique est activée.
- Le registre du domaine et les nouveautés de Google sont consultés au clic.
- L'historique et les réglages restent sur l'ordinateur.
- Le modèle local passe par Ollama, sur `localhost:11434`.

## Clé PageSpeed

Sans clé, Google limite vite les mesures. Créer une clé dans Google Cloud, la restreindre à l'API PageSpeed Insights, puis la coller dans Outils, Réglages. Autre possibilité : un fichier `config.local.json`, ignoré par git :

```json
{ "psiKey": "votre clé" }
```

## Code

```
src/page/text.js      lecture du texte, commune à la page et au HTML brut
src/page/collect.js   relevé dans la page, sans jugement
src/page/overlay.js   repères affichés sur la page
src/core/rules.js     les règles et les notes
src/core/criteria.js  date de relecture, textes suivis, points à vérifier à la main
src/core/robots.js    robots.txt (RFC 9309) et liste des robots IA
src/core/schema.js    données structurées : contrôle et générateur
src/core/net.js       HTML brut, sitemap, liens, parcours, PageSpeed, RDAP
src/core/ai.js        modèle local
src/core/export.js    CSV, texte, consignes pour une IA
src/core/pdf.js       rapport PDF
src/ui/               interface
```

Tests : `node --test tests/*.test.mjs`

## Autorisations

| Autorisation | Usage |
|---|---|
| Accès aux sites | Lire la page ouverte et la relire comme un robot |
| `scripting`, `tabs` | Analyser l'onglet actif et suivre ses changements |
| `sidePanel` | Afficher le panneau |
| `storage` | Historique et réglages |
| `declarativeNetRequestWithHostAccess` | Tester la réponse aux robots et parler à Ollama, pour les requêtes de l'extension seulement |

## Licence

Propriétaire, (c) Safwan Abdirahman, [safwan.ch](https://safwan.ch). jsPDF est sous licence MIT. La police Archivo est sous licence OFL, voir `fonts/OFL.txt`.
