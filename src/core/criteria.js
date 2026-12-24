// Date de la dernière relecture des critères à la source. À changer seulement après une vraie relecture.
export const CHECKED_ON = '2026-12-23';

// Les textes sur lesquels s'appuient les règles
export const BASIS = [
  ['Google Search', 'documentation à jour au 11 décembre 2026'],
  ['Données structurées', 'galerie Google d’octobre 2026'],
  ['Core Web Vitals', 'LCP 2,5 s, INP 200 ms, CLS 0,1'],
  ['Accessibilité', 'WCAG 2.2 niveau AA, repris par EN 301 549 v4.1.1 (septembre 2026)'],
  ['robots.txt', 'RFC 9309'],
  ['Robots IA', 'documentation d’OpenAI, Anthropic, Google, Perplexity, Mistral, Amazon'],
  ['Citation par les IA', 'deux études publiées en 2026']
];

// Ce qu'une extension ne peut pas constater : titre, raison, adresse, libellé du lien
export const MANUAL = [
  ['Réponses IA de Google', 'Search Console peut exclure le site d’AI Overviews et d’AI Mode. Vérifiez qu’il est inclus, puis suivez le rapport sur l’IA générative.', 'https://developers.google.com/search/docs/fundamentals/gen-ai-controls', 'Google, contrôle de l’usage par l’IA'],
  ['Contenu propre à vous', 'Google demande un point de vue ou une expérience qu’on ne trouve pas ailleurs. Relisez la page : un concurrent pourrait-il la signer ?', 'https://developers.google.com/search/docs/fundamentals/ai-optimization-guide', 'Google, guide IA'],
  ['Fiche Google', 'Horaires, adresse, photos et avis de la fiche d’établissement alimentent la recherche locale et les réponses IA.', 'https://business.google.com/', 'Google Business Profile'],
  ['Bing et Copilot', 'Inscrivez le site dans Bing Webmaster Tools et envoyez-y le sitemap.', 'https://www.bing.com/webmasters', 'Bing Webmaster Tools'],
  ['Bouton retour', 'Revenez en arrière depuis la page. Si un script vous retient ou vous montre une publicité, Google le traite comme du spam depuis 2026.', 'https://developers.google.com/search/docs/essentials/spam-policies', 'Google, règles antispam'],
  ['Clavier', 'Parcourez la page avec la touche Tab. L’élément actif doit rester visible et ne pas passer sous un menu fixe.', 'https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html', 'WCAG 2.2, focus non masqué'],
  ['Glisser-déposer', 'Chaque action par glissement doit aussi marcher avec un simple clic.', 'https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html', 'WCAG 2.2, mouvements de glissement'],
  ['Connexion et formulaires', 'Autorisez le collage du mot de passe et ne redemandez pas une information déjà donnée.', 'https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html', 'WCAG 2.2, authentification accessible']
];
