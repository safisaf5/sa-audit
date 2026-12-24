// Les règles de l'audit. Fonction pure : relevés en entrée, constats en sortie.
// Chaque constat donne le fait mesuré, la raison, le correctif et sa source.
import { isAllowed, trainingPreference, AI_BOTS } from './robots.js';
import { auditSchema, expired, findProp, propName } from './schema.js';

const G = 'https://developers.google.com/search/docs/';
const W = 'https://www.w3.org/WAI/WCAG22/Understanding/';
const S = {
  title: ['Google, liens de titre', G + 'appearance/title-link'], snippet: ['Google, extraits', G + 'appearance/snippet'],
  canonical: ['Google, URL canoniques', G + 'crawling-indexing/consolidate-duplicate-urls'], noindex: ['Google, noindex', G + 'crawling-indexing/block-indexing'],
  robotsTxt: ['Google, robots.txt', G + 'crawling-indexing/robots/intro'], robotsMeta: ['Google, balises robots', G + 'crawling-indexing/robots-meta-tag'],
  sitemap: ['Google, sitemaps', G + 'crawling-indexing/sitemaps/overview'], hreflang: ['Google, versions linguistiques', G + 'specialty/international/localized-versions'],
  links: ['Google, liens explorables', G + 'crawling-indexing/links-crawlable'], images: ['Google, images', G + 'appearance/google-images'],
  start: ['Google, guide SEO', G + 'fundamentals/seo-starter-guide'], ai: ['Google, guide IA', G + 'fundamentals/ai-optimization-guide'],
  schema: ['Google, données structurées', G + 'appearance/structured-data/search-gallery'], js: ['Google, JavaScript et SEO', G + 'crawling-indexing/javascript/javascript-seo-basics'],
  dates: ['Google, dates de publication', G + 'appearance/publication-dates'], errors: ['Google, codes HTTP', 'https://developers.google.com/crawling/docs/troubleshooting/http-status-codes'],
  crawlerJs: ['Vercel et MERJ, robots IA', 'https://vercel.com/blog/the-rise-of-the-ai-crawler'], cited: ['Étude « What Gets Cited », 2026', 'https://arxiv.org/abs/2605.25517'], absorb: ['Étude sur 21 143 citations, 2026', 'https://arxiv.org/abs/2604.25707'],
  openai: ['OpenAI, robots', 'https://developers.openai.com/api/docs/bots'], og: ['Protocole Open Graph', 'https://ogp.me/'],
  contrast: ['WCAG 2.2, contraste', W + 'contrast-minimum.html'], target: ['WCAG 2.2, taille des cibles', W + 'target-size-minimum.html'], name: ['WCAG 2.2, nom et rôle', W + 'name-role-value.html'], nontext: ['WCAG 2.2, contenu non textuel', W + 'non-text-content.html'], resize: ['WCAG 2.2, agrandissement', W + 'resize-text.html'],
  lcp: ['web.dev, LCP', 'https://web.dev/articles/optimize-lcp'], cls: ['web.dev, CLS', 'https://web.dev/articles/optimize-cls'], dom: ['Chrome, taille du DOM', 'https://developer.chrome.com/docs/performance/insights/dom-size'],
  googlebot: ['Google, limites de Googlebot', G + 'crawling-indexing/googlebot'], url: ['Google, structure des adresses', G + 'crawling-indexing/url-structure'], favicon: ['Google, favicon', G + 'appearance/favicon-in-search'], siteName: ['Google, nom du site', G + 'appearance/site-names'],
  helpful: ['Google, contenu utile et fiable', G + 'fundamentals/creating-helpful-content'], discover: ['Google Discover', G + 'appearance/google-discover'], veil: ['Google, fenêtres intrusives', G + 'appearance/avoid-intrusive-interstitials'], breadcrumb: ['Google, fil d’Ariane', G + 'appearance/structured-data/breadcrumb'], reviews: ['Google, avis', G + 'appearance/structured-data/review-snippet'],
  spam: ['Google, règles antispam', G + 'essentials/spam-policies'], control: ['Google, contrôle de l’usage par l’IA', G + 'fundamentals/gen-ai-controls'], training: ['Google, refus d’entraînement partagé', 'https://developers.google.com/search/blog/2026/10/ai-training-control'],
  agents: ['web.dev, sites lisibles par les agents', 'https://web.dev/articles/ai-agent-site-ux'], webmcp: ['Chrome, WebMCP', 'https://developer.chrome.com/docs/ai/webmcp'], ttfb: ['web.dev, réponse du serveur', 'https://web.dev/articles/ttfb'], latency: ['Chrome, latence du document', 'https://developer.chrome.com/docs/performance/insights/document-latency'],
  captions: ['WCAG 2.2, sous-titres', W + 'captions-prerecorded.html'], pause: ['WCAG 2.2, pause et arrêt', W + 'pause-stop-hide.html'], purpose: ['WCAG 2.2, finalité des champs', W + 'identify-input-purpose.html'], order: ['WCAG 2.2, parcours au clavier', W + 'focus-order.html'],
  csp: ['MDN, Content-Security-Policy', 'https://developer.mozilla.org/docs/Web/HTTP/Guides/CSP'], lpd: ['PFPDT, devoir d’informer', 'https://www.edoeb.admin.ch/fr/devoir-dinformer'],
  hsts: ['MDN, HSTS', 'https://developer.mozilla.org/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security'], mixed: ['MDN, contenu mixte', 'https://developer.mozilla.org/docs/Web/Security/Defenses/Mixed_content'], xcto: ['MDN, X-Content-Type-Options', 'https://developer.mozilla.org/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options']
};
export const SOURCES = S;
export const AREAS = { indexation: 'Indexation', contenu: 'Contenu', liens: 'Liens', images: 'Images', donnees: 'Données structurées', partage: 'Partage', ia: 'Visibilité dans les IA', mobile: 'Mobile et accessibilité', vitesse: 'Vitesse', securite: 'Sécurité', conversion: 'Conversion' };

const n = (x, one, many) => `${x.toLocaleString('fr-CH')} ${x > 1 ? many || one + 's' : one}`;
const cut = (s, l = 90) => s.length > l ? s.slice(0, l - 1).trimEnd() + '…' : s;
const norm = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const samePage = (a, b) => { try { const f = u => { const x = new URL(u); x.hash = ''; return x.href.replace(/\/$/, ''); }; return f(a) === f(b); } catch { return false; } };
const VAGUE = /^(?:ici|cliquez ici|cliquer ici|en savoir plus|lire la suite|lire plus|plus|voir plus|voir|suite|lien|découvrir|click here|here|read more|learn more|more|link|this|mehr|weiterlesen|mehr erfahren|hier|leggi tutto|scopri di più|leer más|ver más)\s*[.…>→»]*$/i;

export function parseDirectives(...values) {
  const s = values.filter(Boolean).join(',').toLowerCase();
  const num = k => { const m = s.match(new RegExp(k + '\\s*:\\s*(-?\\w+)')); return m ? m[1] : null; };
  return { noindex: /\bnoindex\b|\bnone\b/.test(s), nofollow: /\bnofollow\b|\bnone\b/.test(s), nosnippet: /\bnosnippet\b/.test(s), maxSnippet: num('max-snippet'), maxImage: num('max-image-preview'), until: (s.match(/unavailable_after\s*:\s*([^,]+)/) || [])[1]?.trim() || null, dead: ['noarchive', 'nocache', 'nositelinkssearchbox'].filter(k => new RegExp('\\b' + k + '\\b').test(s)), raw: s };
}

export function evaluate(d, x = {}) {
  const out = [];
  const add = (id, area, w, status, title, more = {}) => out.push({ id, area, seo: w.seo || 0, ia: w.ia || 0, status, title, ...more, src: more.src ? { label: S[more.src][0], url: S[more.src][1] } : null });
  const m = d.meta, http = x.http || null, raw = x.raw || null, robots = x.robots || null, sitemap = x.sitemap || null;
  const headers = http?.headers || {};
  const dir = parseDirectives(m.robots, m.googlebot, headers['x-robots-tag']);
  const schema = auditSchema(d.jsonld), w = d.web || {};
  const measure = x.measure || (s => s.length * 9.6);

  // ===== Indexation =====
  if (http?.status) {
    const s = http.status;
    if (s >= 200 && s < 300) add('status', 'indexation', { seo: 8, ia: 6 }, 'ok', `La page répond avec le code ${s}`);
    else if ([401, 403, 429, 503].includes(s) && d.perf.status !== s) add('status', 'indexation', {}, 'info', `Un pare-feu ou une connexion a refusé la relecture (code ${s})`, { why: 'La page s’ouvre pour vous, mais pas pour une visite sans cookies. Les robots connus passent souvent grâce à leur adresse IP. Vérifiez dans Search Console, avec l’inspection d’URL.', src: 'errors' });
    else add('status', 'indexation', { seo: 8, ia: 6 }, s >= 400 ? 'fail' : 'warn', `Un visiteur non connecté reçoit le code ${s}`, { why: s === 401 || s === 403 ? 'Le serveur refuse la visite sans session. Un moteur reçoit la même réponse, sauf autorisation spéciale.' : 'Google retire de son index les pages qui répondent par une erreur.', fix: 'Vérifiez que la page est publique et répond avec le code 200.', src: 'errors', block: s >= 400 });
    if (http.redirected && !samePage(http.finalUrl, m.url)) add('redirect', 'indexation', {}, 'info', 'Sans session, l’adresse redirige ailleurs', { detail: http.finalUrl });
  }
  if (dir.noindex) add('noindex', 'indexation', { seo: 14, ia: 8 }, 'fail', 'La page demande à ne pas être indexée', { detail: headers['x-robots-tag'] && /noindex|none/i.test(headers['x-robots-tag']) ? `En-tête X-Robots-Tag : ${headers['x-robots-tag']}` : `Balise robots : ${m.robots || m.googlebot}`, why: 'Avec noindex, Google ne l’affiche ni dans ses résultats ni dans ses réponses IA.', fix: 'Si la page doit être trouvée, retirez « noindex » de la balise ou de l’en-tête.', src: 'noindex', block: true });
  else add('noindex', 'indexation', { seo: 14, ia: 8 }, 'ok', 'Rien n’interdit l’indexation');
  if (robots) {
    const g = isAllowed(robots, 'Googlebot', m.url);
    if (!g.allowed) add('robots-google', 'indexation', { seo: 12, ia: 6 }, 'fail', 'robots.txt bloque Googlebot sur cette page', { detail: `Ligne ${g.rule.line} : Disallow: ${g.rule.path}`, why: 'Google ne peut pas lire la page. Il peut au mieux afficher son adresse, sans description.', fix: `Retirez ou resserrez la règle de la ligne ${g.rule.line}.`, src: 'robotsTxt', block: true });
    else add('robots-google', 'indexation', { seo: 12, ia: 6 }, 'ok', 'robots.txt laisse passer Googlebot');
    if (robots.isHtml) add('robots-html', 'indexation', {}, 'warn', 'L’adresse /robots.txt renvoie une page web', { why: 'Le serveur répond avec du HTML au lieu du fichier texte. Les robots n’y trouvent aucune consigne valable.', fix: 'Créez un vrai fichier robots.txt à la racine.', code: `User-agent: *\nAllow: /\n\nSitemap: ${m.origin}/sitemap.xml`, src: 'robotsTxt' });
    else if (robots.status === 404) add('robots-absent', 'indexation', {}, 'info', 'Pas de fichier robots.txt', { why: 'Ce n’est pas une erreur : sans fichier, tout est autorisé. Il sert surtout à indiquer le sitemap.' });
    else if (robots.status >= 500) add('robots-5xx', 'indexation', { seo: 8 }, 'fail', `robots.txt répond avec l’erreur ${robots.status}`, { why: 'Google suspend l’exploration du site quand robots.txt renvoie une erreur serveur.', fix: 'Rétablissez le fichier, ou renvoyez un code 404 s’il n’existe pas.', src: 'robotsTxt' });
  }
  const canon = m.canonicals.filter(c => c.raw);
  if (canon.length > 1 && new Set(canon.map(c => c.url)).size > 1) add('canonical', 'indexation', { seo: 6 }, 'fail', `${canon.length} balises canonical se contredisent`, { detail: canon.map(c => c.url).join('\n'), why: 'Google risque de toutes les ignorer.', fix: 'Gardez une seule balise canonical, dans le <head>.', src: 'canonical' });
  else if (!canon.length) add('canonical', 'indexation', { seo: 4 }, 'warn', 'Pas de balise canonical', { why: 'Elle évite que les variantes d’adresse (paramètres, majuscules, barre finale) soient traitées comme des pages différentes.', fix: 'Ajoutez dans le <head> :', code: `<link rel="canonical" href="${m.url.split(/[?#]/)[0]}">`, src: 'canonical' });
  else if (!samePage(canon[0].url, m.url)) {
    const strip = u => u.split(/[?#]/)[0];
    const variant = samePage(strip(canon[0].url), strip(m.url));
    add('canonical', 'indexation', { seo: 6 }, variant ? 'ok' : 'warn', variant ? 'La canonical pointe vers l’adresse sans paramètres' : 'La canonical désigne une autre page', { detail: canon[0].url, ...(variant ? {} : { why: 'Vous demandez à Google d’indexer cette autre adresse à la place de celle-ci.', fix: 'C’est voulu pour un doublon. Sinon, faites pointer la canonical vers la page elle-même.', src: 'canonical' }) });
  } else add('canonical', 'indexation', { seo: 6 }, 'ok', 'La canonical pointe vers la page');
  if (raw?.canonical !== undefined && canon[0] && raw.canonical && !samePage(raw.canonical, canon[0].url)) add('canonical-js', 'indexation', { seo: 3 }, 'warn', 'JavaScript change la canonical', { detail: `HTML d’origine : ${raw.canonical}\nAprès JavaScript : ${canon[0].url}`, why: 'Google lit les deux versions et peut retenir la mauvaise.', fix: 'Écrivez la bonne canonical dès le HTML envoyé par le serveur.', src: 'js' });
  if (sitemap) {
    if (sitemap.found) add('sitemap', 'indexation', { seo: 3 }, sitemap.contains === false && !dir.noindex && d.type !== 'page' ? 'warn' : 'ok', sitemap.contains === false ? 'Le sitemap ne liste pas cette page' : `Sitemap trouvé, ${n(sitemap.total, 'adresse')}`, sitemap.contains === false ? { detail: sitemap.url, why: 'Google peut trouver la page par les liens, mais plus lentement.', fix: 'Ajoutez cette adresse au sitemap, si elle doit être indexée.', src: 'sitemap' } : { detail: sitemap.url });
    else add('sitemap', 'indexation', { seo: 3 }, 'warn', 'Aucun sitemap trouvé', { why: 'Il aide Google à découvrir les pages d’un site récent, grand ou peu lié.', fix: 'Publiez un sitemap XML et indiquez-le dans robots.txt.', code: `Sitemap: ${m.origin}/sitemap.xml`, src: 'sitemap' });
  }
  if (m.refresh && /url=/i.test(m.refresh)) add('refresh', 'indexation', { seo: 3 }, 'warn', 'La page redirige par meta refresh', { detail: m.refresh, why: 'Une redirection côté serveur est plus rapide et mieux comprise.', fix: 'Remplacez-la par une redirection 301.', src: 'start' });
  if (m.hreflang.length) {
    const bad = m.hreflang.filter(h => !/^(?:x-default|[a-z]{2,3}(?:-[A-Za-z]{4})?(?:-(?:[A-Za-z]{2}|\d{3}))?)$/.test(h.lang) || /-(?:uk|en|eu)$/i.test(h.lang));
    const self = m.hreflang.some(h => samePage(h.url, m.url) || samePage(h.url, m.canonical));
    const dup = m.hreflang.filter((h, i) => m.hreflang.findIndex(o => o.lang.toLowerCase() === h.lang.toLowerCase()) !== i);
    const issues = [bad.length && `code non reconnu : ${bad.map(h => h.lang).join(', ')}`, !self && 'la page ne se cite pas elle-même', dup.length && `langue déclarée deux fois : ${[...new Set(dup.map(h => h.lang))].join(', ')}`].filter(Boolean);
    if (issues.length) add('hreflang', 'indexation', { seo: 5 }, 'fail', 'Les balises hreflang contiennent des erreurs', { detail: issues.join('\n'), why: 'Google ignore les annonces de langue incomplètes et peut montrer la mauvaise version.', fix: 'Chaque version doit lister toutes les autres et elle-même, avec des codes comme fr-CH ou de.', src: 'hreflang' });
    else add('hreflang', 'indexation', { seo: 5 }, 'ok', `${n(m.hreflang.length, 'version linguistique', 'versions linguistiques')} déclarées correctement`);
    if (!m.hreflang.some(h => h.lang === 'x-default')) add('xdefault', 'indexation', {}, 'info', 'Pas de version x-default', { why: 'Facultatif. Elle indique quelle page montrer aux langues non prévues.', src: 'hreflang' });
  }

  const until = dir.until ? Date.parse(dir.until) : NaN;
  if (until < d.at) add('until', 'indexation', { seo: 14, ia: 8 }, 'fail', 'La page a demandé à disparaître de Google', { detail: `unavailable_after : ${dir.until}`, why: 'La date est passée : Google ne montre plus la page.', fix: 'Retirez cette consigne ou repoussez la date.', src: 'robotsMeta', block: true });
  if (dir.dead.length) add('meta-old', 'indexation', {}, 'info', `Consigne ignorée par Google : ${dir.dead.join(', ')}`, { why: 'Google a cessé de les utiliser. Vous pouvez les retirer.', src: 'robotsMeta' });
  const htmlSize = d.perf.html || raw?.size || 0, mb = b => (b / 1048576).toFixed(1).replace('.', ',') + ' Mo';
  if (htmlSize > 2097152) add('html-size', 'indexation', { seo: 8, ia: 5 }, 'fail', `Page trop lourde pour Googlebot : ${mb(htmlSize)} de HTML`, { why: 'Googlebot lit les 2 premiers Mo, sans compression. La suite n’est pas indexée.', fix: 'Sortez du HTML les données, images et styles intégrés.', src: 'googlebot' });
  else if (htmlSize > 1048576) add('html-size', 'indexation', { seo: 2 }, 'warn', `HTML lourd : ${mb(htmlSize)}`, { why: 'Googlebot s’arrête à 2 Mo, sans compression.', fix: 'Allégez les données et styles intégrés à la page.', src: 'googlebot' });
  if (w.big?.length) add('file-size', 'indexation', { seo: 3 }, 'warn', `${n(w.big.length, 'fichier')} au-delà de 2 Mo`, { detail: w.big.map(b => `${mb(b.size)} : ${b.url.split('?')[0]}`).join('\n'), why: 'Googlebot coupe chaque script et chaque feuille de style à 2 Mo. Un script coupé ne s’exécute pas.', fix: 'Découpez ce fichier.', src: 'googlebot' });
  if (w.hashRoute) add('hash', 'indexation', { seo: 6 }, 'fail', 'L’adresse de la page est écrite après un #', { detail: m.url, why: 'Google ne tient pas compte de ce qui suit le # : toutes vos pages n’en font qu’une.', fix: 'Passez à de vraies adresses, avec l’API History.', src: 'url' });
  const at = new URL(m.url), params = [...at.searchParams.keys()].filter(k => !/^(?:utm_|gclid|fbclid|msclkid)/.test(k)).length;
  const urlNotes = [/_/.test(at.pathname) && 'mots séparés par _ au lieu de -', params > 3 && `${params} paramètres`, /[?&;](?:sid|sessionid|phpsessid|jsessionid)=/i.test(m.url) && 'identifiant de session'].filter(Boolean);
  if (urlNotes.length) add('url', 'indexation', {}, 'info', `Adresse perfectible : ${urlNotes.join(', ')}`, { why: 'Google conseille des tirets entre les mots et le moins de paramètres possible.', fix: 'Appliquez-le aux nouvelles pages. Changer une adresse déjà bien classée demande une redirection et comporte un risque.', src: 'url' });

  // ===== Contenu =====
  if (!m.title) add('title', 'contenu', { seo: 10, ia: 4 }, 'fail', 'La page n’a pas de titre', { why: 'C’est la ligne cliquable dans Google.', fix: 'Ajoutez une balise <title> qui dit ce que la page propose, et pour qui.', src: 'title' });
  else {
    const px = Math.round(measure(m.title));
    if (/^(?:home|accueil|untitled|sans titre|document|index|page|vite app|react app|new page|startseite)$/i.test(m.title.trim())) add('title', 'contenu', { seo: 10, ia: 4 }, 'fail', `Le titre « ${m.title} » ne dit rien`, { why: 'Google demande un titre descriptif et propre à chaque page.', fix: 'Décrivez l’activité et le lieu, par exemple « Réparation de vélos à Carouge, devis en 24 h ».', src: 'title' });
    else if (px > 600) add('title', 'contenu', { seo: 10, ia: 4 }, 'warn', 'Le titre sera coupé dans Google', { detail: `${m.title.length} caractères, environ ${px} pixels sur 600`, why: 'Google n’impose pas de limite, mais il coupe l’affichage selon la largeur de l’écran.', fix: 'Placez les mots importants au début, ou raccourcissez.', src: 'title' });
    else if (m.title.length < 15) add('title', 'contenu', { seo: 10, ia: 4 }, 'warn', 'Le titre est très court', { detail: `« ${m.title} », ${m.title.length} caractères`, why: 'Il laisse de la place pour préciser l’offre ou le lieu.', fix: 'Ajoutez ce que la page apporte de plus précis.', src: 'title' });
    else add('title', 'contenu', { seo: 10, ia: 4 }, 'ok', `Titre clair, ${m.title.length} caractères`);
    if (m.titles > 1) add('titles', 'contenu', { seo: 2 }, 'warn', `${m.titles} balises <title> dans la page`, { fix: 'Gardez-en une seule.', src: 'title' });
  }
  if (!m.description) add('description', 'contenu', { seo: 5 }, 'warn', 'Pas de description', { why: 'Google compose alors l’extrait lui-même, à partir du texte de la page.', fix: 'Écrivez deux phrases concrètes : l’offre, le lieu, ce qui vous distingue.', code: '<meta name="description" content="…">', src: 'snippet' });
  else if (m.description.length < 70) add('description', 'contenu', { seo: 5 }, 'warn', 'La description est courte', { detail: `${m.description.length} caractères`, why: 'Il reste de la place pour donner envie de cliquer.', fix: 'Ajoutez un prix, un délai ou un lieu.', src: 'snippet' });
  else add('description', 'contenu', { seo: 5 }, 'ok', `Description présente, ${m.description.length} caractères`, m.description.length > 170 ? { detail: 'Google en affichera environ 155. Le début compte le plus.' } : {});
  if (m.descriptions > 1) add('descriptions', 'contenu', { seo: 2 }, 'warn', `${m.descriptions} descriptions dans la page`, { fix: 'Gardez-en une seule.', src: 'snippet' });
  const h1 = d.headings.filter(h => h.level === 1 && h.text);
  if (!h1.length) add('h1', 'contenu', { seo: 7, ia: 4 }, 'fail', 'Pas de titre principal (H1)', { why: 'Il confirme le sujet de la page aux lecteurs, aux moteurs et aux lecteurs d’écran.', fix: 'Passez le titre visible de la page en <h1>.', src: 'title' });
  else add('h1', 'contenu', { seo: 7, ia: 4 }, 'ok', h1.length > 1 ? `${h1.length} titres H1` : `H1 : « ${cut(h1[0].text, 70)} »`, h1.length > 1 ? { detail: 'Google accepte plusieurs H1. Vérifiez seulement que le principal se distingue à l’œil.', show: 'headings' } : {});
  const empty = d.headings.filter(h => !h.text).length;
  if (empty) add('h-empty', 'contenu', { seo: 1 }, 'warn', `${n(empty, 'titre')} sans texte`, { why: 'Un lecteur d’écran annonce un titre vide.', fix: 'Supprimez ces balises ou remplissez-les.', show: 'headings', src: 'name' });
  const skips = d.headings.filter((h, i) => i && h.level - d.headings[i - 1].level > 1);
  if (skips.length) add('h-order', 'contenu', {}, 'info', `${n(skips.length, 'saut')} de niveau dans les titres`, { detail: skips.slice(0, 4).map(h => `H${h.level} ${cut(h.text, 60)}`).join('\n'), why: 'Sans effet sur le classement d’après Google. Un plan régulier aide quand même les lecteurs d’écran.', src: 'start', show: 'headings' });
  if (d.words >= 350 && d.headings.filter(h => h.level > 1 && h.text).length < 2) add('sections', 'contenu', { seo: 3, ia: 3 }, 'warn', 'Long texte sans intertitres', { detail: n(d.words, 'mot'), why: 'Des sections titrées aident à parcourir la page et à retrouver un passage précis.', fix: 'Ajoutez un intertitre par idée, formulé comme la question du lecteur.', src: 'ai' });
  else if (d.words >= 350) add('sections', 'contenu', { seo: 3, ia: 3 }, 'ok', 'Texte découpé en sections');
  if (d.words < 80) add('thin', 'contenu', { seo: 5, ia: 5 }, 'warn', `Très peu de texte : ${n(d.words, 'mot')}`, { why: 'Google n’exige aucun nombre de mots. Ici, il reste peu de matière pour comprendre l’offre ou la citer.', fix: 'Répondez aux questions que vos clients posent vraiment : prix, délais, lieu, déroulement.', src: 'start' });
  else add('thin', 'contenu', { seo: 5, ia: 5 }, 'ok', `${n(d.words, 'mot')} dans le contenu principal`);
  if (!m.lang) add('lang', 'contenu', { seo: 3 }, 'warn', 'La langue de la page n’est pas déclarée', { why: 'Les lecteurs d’écran et les traducteurs s’appuient dessus.', fix: 'Ajoutez l’attribut à la balise html.', code: `<html lang="${x.detected || 'fr'}">`, src: 'name' });
  else if (x.detected && x.detected !== m.lang.slice(0, 2).toLowerCase()) add('lang', 'contenu', { seo: 3 }, 'warn', `Langue déclarée « ${m.lang} », texte détecté en « ${x.detected} »`, { why: 'Le navigateur propose alors de mauvaises traductions, et la voix de synthèse lit avec le mauvais accent.', fix: 'Corrigez l’attribut lang.', code: `<html lang="${x.detected}">` });
  else add('lang', 'contenu', { seo: 3 }, 'ok', `Langue déclarée : ${m.lang}`);
  if (x.readability?.ok && x.readability.score < 30) add('read', 'contenu', {}, 'info', `Texte exigeant : ${x.readability.score} sur 100`, { detail: `${x.readability.perSentence} mots par phrase en moyenne`, why: 'Indicatif : Google n’utilise pas de score de lisibilité.', fix: 'Coupez les phrases les plus longues, listées dans l’onglet Contenu.' });
  if (x.query) {
    const q = norm(x.query), toks = q.split(/[^\p{L}\p{N}]+/u).filter(t => t.length > 2);
    const cover = s => { const t = norm(s); return toks.length ? toks.filter(k => t.includes(k.replace(/s$/, ''))).length / toks.length : t.includes(q) ? 1 : 0; };
    const places = [['title', 'le titre', m.title], ['h1', 'le H1', h1.map(h => h.text).join(' ')], ['intro', 'le premier paragraphe', d.intro], ['description', 'la description', m.description], ['url', 'l’adresse', decodeURIComponent(new URL(m.url).pathname).replace(/[-_/]/g, ' ')]];
    const got = places.map(p => ({ id: p[0], label: p[1], cover: cover(p[2]) }));
    const missing = got.filter(p => p.cover < 0.6 && ['title', 'h1', 'intro'].includes(p.id));
    out.query = got;
    add('query', 'contenu', { seo: 7, ia: 5 }, missing.length === 0 ? 'ok' : missing.length > 1 ? 'fail' : 'warn', missing.length ? `« ${x.query} » manque dans ${missing.map(p => p.label).join(' et ')}` : `« ${x.query} » est bien traité en haut de page`, missing.length ? { why: 'La pertinence pour la question posée est le premier facteur de citation mesuré par les études récentes.', fix: 'Reprenez les mots de la requête, naturellement, dans ces emplacements.', src: 'cited' } : {});
  }

  if (w.veil && !w.veil.cookie && !w.veil.age) add('veil', 'contenu', { seo: 4 }, 'warn', 'Une fenêtre recouvre la page', { detail: `Environ ${w.veil.share} % de l’écran au moment de l’analyse`, why: 'Google demande de ne pas masquer le contenu à l’arrivée. Une fenêtre exigée par la loi fait exception.', fix: 'Remplacez-la par un bandeau, ou affichez-la après une action du visiteur.', show: 'veil', src: 'veil' });
  if (d.a11y.contrast.invisible) add('invisible', 'contenu', { seo: 3 }, 'warn', `${n(d.a11y.contrast.invisible, 'texte')} de la couleur du fond`, { why: 'Un texte invisible peut passer pour du texte caché, contraire aux règles antispam de Google. Il s’agit parfois d’une animation pas encore jouée.', fix: 'Regardez chaque passage et rendez-le lisible, ou supprimez-le.', show: 'invisible', src: 'spam' });
  if (d.type === 'article') {
    const signed = w.byline || m.author || findProp(schema.items, 'author');
    add('byline', 'contenu', { seo: 3, ia: 3 }, w.byline ? 'ok' : 'warn', w.byline ? 'L’article est signé' : signed ? 'L’auteur est dans le code, pas sur la page' : 'L’article n’est pas signé', w.byline ? {} : { why: 'Google demande si le lecteur voit qui a écrit, et s’il peut en savoir plus sur cette personne.', fix: 'Affichez le nom sous le titre, avec un lien vers une page de présentation.', src: 'helpful' });
  }

  // ===== Images =====
  if (d.imageCount) {
    const no = d.images.filter(i => i.noAlt).length;
    if (no) add('alt', 'images', { seo: 5, ia: 2 }, no / d.images.length > 0.3 ? 'fail' : 'warn', `${n(no, 'image')} sans attribut alt`, { detail: 'Les images décoratives (alt="") ne sont pas comptées.', why: 'Google Images et les lecteurs d’écran s’appuient sur ce texte.', fix: 'Décrivez ce que montre l’image en quelques mots. Mettez alt="" si elle est décorative.', show: 'alt', src: 'images' });
    else add('alt', 'images', { seo: 5, ia: 2 }, 'ok', 'Toutes les images ont un attribut alt');
    const broken = d.images.filter(i => i.broken).length;
    if (broken) add('img-broken', 'images', { seo: 4 }, 'fail', `${n(broken, 'image')} ne s’${broken > 1 ? 'affichent' : 'affiche'} pas`, { detail: d.images.filter(i => i.broken).slice(0, 4).map(i => i.src).join('\n'), fix: 'Corrigez l’adresse du fichier ou retirez l’image.', show: 'broken', src: 'images' });
    const heavy = d.images.filter(i => i.dw > 40 && i.nw > i.dw * 2.5 && i.nw > 800);
    if (heavy.length) add('img-size', 'images', { seo: 2 }, 'warn', `${n(heavy.length, 'image')} bien plus ${heavy.length > 1 ? 'grandes' : 'grande'} que l’affichage`, { detail: heavy.slice(0, 4).map(i => `${i.nw} px affichés en ${i.dw} px : ${i.src.split('/').pop().split('?')[0]}`).join('\n'), why: 'Le visiteur télécharge des pixels qu’il ne voit pas.', fix: 'Servez une taille adaptée avec srcset et sizes.', src: 'lcp' });
    const old = d.images.filter(i => /\.(?:jpe?g|png)(?:$|\?)/i.test(i.src) && i.nw > 300).length;
    if (old > 2) add('img-format', 'images', {}, 'info', `${n(old, 'image')} en JPEG ou PNG`, { why: 'WebP et AVIF donnent la même qualité avec moins de poids.', src: 'images' });
    const nodim = d.images.filter(i => !i.dims && i.dw > 40 && i.first).length;
    if (nodim) add('img-dims', 'images', { seo: 1 }, 'warn', `${n(nodim, 'image')} en haut de page sans dimensions`, { why: 'La page bouge quand elles arrivent.', fix: 'Ajoutez width et height à la balise img.', src: 'cls' });
  }

  if (w.bgImages) add('img-bg', 'images', {}, 'info', `${n(w.bgImages, 'grande image')} en arrière-plan CSS`.replace('grande images', 'grandes images'), { why: 'Google n’indexe pas les images placées en CSS.', fix: 'Si l’image montre votre travail ou un produit, utilisez une balise img avec un texte alt.', src: 'images' });
  if (d.type === 'article') {
    const wide = x.ogSize?.w || m.og.width, big = dir.maxImage === 'large';
    if (!big || (wide && wide < 1200)) add('discover', 'images', { seo: 1 }, 'warn', 'Image trop limitée pour Google Discover', { detail: [!big && 'max-image-preview:large absent', wide && wide < 1200 && `image de partage large de ${wide} px, il en faut 1200`].filter(Boolean).join('\n'), why: 'Discover montre de grandes images si la page l’autorise.', fix: 'Autorisez les grands aperçus, avec une image de 1200 px au format 16:9.', code: big ? undefined : '<meta name="robots" content="max-image-preview:large">', src: 'discover' });
    else add('discover', 'images', { seo: 1 }, 'ok', 'Grands aperçus d’image autorisés');
  }

  // ===== Liens =====
  const internal = d.links.filter(l => l.internal && !l.anchor), body = internal.filter(l => l.region === 'main');
  if (internal.length < 3) add('internal', 'liens', { seo: 4 }, 'warn', `${n(internal.length, 'lien interne', 'liens internes')} seulement`, { why: 'Google découvre et comprend les pages grâce aux liens entre elles.', fix: 'Reliez cette page aux pages proches par le sujet.', src: 'links' });
  else add('internal', 'liens', { seo: 4 }, 'ok', `${n(internal.length, 'lien interne', 'liens internes')}, dont ${body.length} dans le contenu`);
  const noName = d.links.filter(l => l.noName).length;
  if (noName) add('link-name', 'liens', { seo: 3 }, 'warn', `${n(noName, 'lien')} sans texte`, { why: 'Ni Google ni un lecteur d’écran ne savent où ils mènent. Ce sont souvent des icônes.', fix: 'Ajoutez un aria-label au lien, ou un alt à l’image qu’il contient.', show: 'noname', src: 'links' });
  const vague = d.links.filter(l => VAGUE.test(l.text));
  if (vague.length > 1) add('link-vague', 'liens', { seo: 2 }, 'warn', `${n(vague.length, 'lien')} au texte vague`, { detail: [...new Set(vague.map(l => `« ${l.text} »`))].slice(0, 5).join(', '), why: 'Le texte du lien décrit la page visée.', fix: 'Remplacez « En savoir plus » par le sujet de la page.', src: 'links' });
  if (d.placeholders > 1 || d.clickSpans) add('link-crawl', 'liens', { seo: 2 }, 'warn', `${n(d.placeholders + d.clickSpans, 'lien')} que Google ne peut pas suivre`, { why: 'Google suit les balises <a> avec une vraie adresse dans href. Un « # » ou du JavaScript ne suffit pas.', fix: 'Mettez l’adresse dans href, ou utilisez un <button> si ce n’est pas un lien.', show: 'placeholder', src: 'links' });
  if (x.linkCheck?.done) {
    const dead = x.linkCheck.results.filter(r => r.state === 'dead');
    if (dead.length) add('dead', 'liens', { seo: 6 }, 'fail', `${n(dead.length, 'lien cassé', 'liens cassés')}`, { detail: dead.slice(0, 6).map(r => `${r.status || 'injoignable'} : ${r.url}`).join('\n'), why: 'Le visiteur tombe sur une erreur.', fix: 'Corrigez l’adresse ou retirez le lien.', src: 'links' });
    else add('dead', 'liens', { seo: 6 }, 'ok', `Aucun lien cassé sur ${x.linkCheck.results.length} testés`);
  }

  // ===== Données structurées =====
  if (schema.errors.length) add('ld-error', 'donnees', { seo: 6, ia: 4 }, 'fail', `${n(schema.errors.length, 'erreur')} dans le JSON-LD`, { detail: schema.errors.map(e => `Bloc ${e.block} : ${e.message}`).join('\n'), why: 'Un bloc mal écrit est ignoré en entier.', fix: 'Corrigez la syntaxe, puis contrôlez avec le test de Google.', src: 'schema' });
  const broken = schema.items.filter(i => i.missing.length && i.kind !== 'WebSite'); // le nom du site a son propre contrôle, sur la page d'accueil
  if (broken.length) add('ld-missing', 'donnees', { seo: 5, ia: 2 }, 'warn', 'Des propriétés obligatoires manquent', { detail: broken.slice(0, 5).map(i => `${i.label} : ${i.missing.map(propName).join(', ')}`).join('\n'), why: 'Sans elles, Google n’affiche pas le résultat enrichi.', fix: 'Complétez les propriétés listées.', src: 'schema' });
  if (!d.jsonld.length && !d.micro.length) add('ld', 'donnees', { seo: 5, ia: 5 }, 'warn', 'Aucune donnée structurée', { why: 'Google s’en sert pour les résultats enrichis. Ce n’est pas une condition pour apparaître dans ses réponses IA.', fix: 'Commencez par LocalBusiness pour un commerce, ou ProfilePage pour une personne. Le générateur est dans l’onglet Outils.', src: 'schema' });
  else if (!schema.errors.length) add('ld', 'donnees', { seo: 5, ia: 5 }, 'ok', `Données structurées : ${(schema.types.length ? schema.types : d.micro).slice(0, 5).join(', ')}`);
  const retired = schema.items.filter(i => i.retired);
  if (retired.length) add('ld-retired', 'donnees', {}, 'info', `Balisage sans effet visible : ${[...new Set(retired.flatMap(i => i.types))].join(', ')}`, { detail: [...new Set(retired.map(i => `${i.types.join(', ')} : ${i.retired}`))].join('\n'), why: 'Il ne nuit pas. D’autres moteurs peuvent encore le lire.', src: 'schema' });

  const old = expired(schema.items, d.at);
  if (old.length) add('ld-expired', 'donnees', { seo: 3 }, 'warn', 'Le balisage contient des dates dépassées', { detail: old.slice(0, 5).join('\n'), why: 'Google retire les offres d’emploi, prix et événements périmés de ses résultats enrichis.', fix: 'Mettez la date à jour ou retirez le balisage.', src: 'schema' });
  if (schema.items.some(i => ['LocalBusiness', 'Organization'].includes(i.kind) && (i.data.aggregateRating || i.data.review))) add('ld-self', 'donnees', {}, 'info', 'Avis sur votre propre entreprise dans le balisage', { why: 'Google n’affiche pas d’étoiles pour les avis qu’une entreprise publie sur elle-même, même repris de Google ou Facebook.', fix: 'Gardez les avis sur la page si vous voulez. N’en attendez pas d’étoiles.', src: 'reviews' });
  if (d.type === 'accueil') {
    const ws = schema.items.find(i => i.kind === 'WebSite');
    if (ws && !ws.missing.length) add('site-name', 'donnees', { seo: 2 }, 'ok', `Nom du site déclaré : ${cut(String(ws.data.name), 50)}`);
    else add('site-name', 'donnees', { seo: 2 }, 'warn', 'Le nom du site n’est pas déclaré', { why: 'Google l’affiche au-dessus de chaque résultat. Le balisage WebSite est le signal qu’il regarde en premier.', fix: 'Ajoutez sur la page d’accueil :', code: `<script type="application/ld+json">\n${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: m.og.site_name || m.host.replace(/^www\./, ''), url: m.origin + '/' }, null, 2)}\n</script>`, src: 'siteName' });
    const icons = w.icons || [], usable = icons.filter(i => !/\.(?:svg|webp|avif)(?:$|\?)|^data:image\/svg/i.test(i.url) && !/svg|webp|avif/i.test(i.type));
    if (!icons.length) add('favicon', 'donnees', { seo: 1 }, 'warn', 'Pas de favicon déclarée', { why: 'Google montre cette icône à côté de votre nom dans les résultats.', fix: 'Ajoutez dans le <head> une image carrée de plus de 48 px :', code: '<link rel="icon" href="/favicon.png" sizes="96x96">', src: 'favicon' });
    else if (!usable.length) add('favicon', 'donnees', { seo: 1 }, 'warn', 'Favicon dans un format que Google ne lit pas', { detail: icons.slice(0, 3).map(i => i.url.slice(0, 120)).join('\n'), why: 'Google accepte BMP, GIF, ICO, PNG, JPEG, PPM et TIFF. Le SVG n’en fait pas partie.', fix: 'Gardez le SVG et ajoutez une version PNG carrée :', code: '<link rel="icon" href="/favicon.png" sizes="96x96">', src: 'favicon' });
    else add('favicon', 'donnees', { seo: 1 }, 'ok', 'Favicon lisible par Google');
  } else if (at.pathname.split('/').filter(Boolean).length > 1 && !schema.types.includes('BreadcrumbList') && !d.micro.includes('BreadcrumbList')) add('crumbs', 'donnees', {}, 'info', 'Pas de fil d’Ariane balisé', { why: 'Google peut l’afficher à la place de l’adresse. Le générateur en prépare un.', src: 'breadcrumb' });

  // ===== Partage =====
  const og = m.og, noOg = [!og.title && 'og:title', !og.description && 'og:description', !og.image && 'og:image'].filter(Boolean);
  if (noOg.length) add('og', 'partage', { seo: 3 }, 'warn', `Aperçu de partage incomplet : ${noOg.join(', ')}`, { why: 'WhatsApp, LinkedIn et Facebook affichent ce titre et cette image quand quelqu’un envoie le lien.', fix: 'Ajoutez dans le <head> :', code: [!og.title && `<meta property="og:title" content="${m.title.replace(/"/g, '&quot;')}">`, !og.description && `<meta property="og:description" content="${(m.description || '…').replace(/"/g, '&quot;')}">`, !og.image && '<meta property="og:image" content="https://… (1200 × 630)">'].filter(Boolean).join('\n'), src: 'og' });
  else add('og', 'partage', { seo: 3 }, 'ok', 'Aperçu de partage complet');
  if (raw && !raw.failed && og.image && !raw.og) add('og-js', 'partage', { seo: 1 }, 'warn', 'L’aperçu de partage dépend de JavaScript', { why: 'Les messageries lisent le HTML d’origine, où ces balises manquent.', fix: 'Écrivez les balises og: côté serveur.', src: 'og' });

  // ===== Visibilité dans les IA =====
  if (robots) {
    const st = AI_BOTS.map(b => ({ ...b, ...isAllowed(robots, b.id, m.url) }));
    out.bots = st;
    const off = st.filter(b => b.role !== 'train' && !b.allowed), key = off.filter(b => /OAI|ChatGPT|Claude|Perplexity|Googlebot|Bingbot/.test(b.id));
    if (key.length) add('ai-bots', 'ia', { ia: 14 }, key.length > 2 ? 'fail' : 'warn', `${n(key.length, 'robot')} de recherche IA ${key.length > 1 ? 'bloqués' : 'bloqué'}`, { detail: key.map(b => `${b.id} (${b.by}), ligne ${b.rule.line}`).join('\n'), why: 'Ces robots alimentent les réponses avec lien vers votre site. Ils sont distincts des robots d’entraînement.', fix: 'Autorisez-les dans robots.txt :', code: key.map(b => `User-agent: ${b.id}\nAllow: /`).join('\n\n'), src: 'openai' });
    else add('ai-bots', 'ia', { ia: 14 }, 'ok', 'Les robots de recherche des IA peuvent lire la page');
    const tr = st.filter(b => b.role === 'train' && !b.allowed);
    const pref = trainingPreference(robots, m.url);
    out.training = pref;
    if (pref.shared === 'non' || pref.signal === 'non') add('ai-pref', 'ia', {}, 'info', 'Refus d’entraînement déclaré pour toutes les IA', { detail: [pref.shared === 'non' && 'Groupe __usage_ai-training dans robots.txt', pref.signal === 'non' && `Signal : ${robots.signals.join(' ; ')}`].filter(Boolean).join('\n'), why: 'Anthropic dit lire ce signal depuis le 30 octobre 2026. Google prévoit de le suivre en 2027. Votre présence dans la recherche n’est pas touchée.', src: 'training' });
    else if (tr.length > 1 && !pref.shared) add('ai-pref', 'ia', {}, 'info', 'Une seule règle peut remplacer votre liste de robots', { why: 'Vous refusez l’entraînement robot par robot. Un signal commun existe depuis octobre 2026 : Anthropic le lit, Google prévoit de le suivre en 2027. Gardez vos règles actuelles en attendant.', code: 'User-agent: __usage_ai-training\nDisallow: /', src: 'training' });
    if (tr.length || (pref.shared !== 'non' && pref.signal !== 'non')) add('ai-train', 'ia', {}, 'info', tr.length ? `Entraînement refusé à ${tr.map(b => b.id).join(', ')}` : 'Les robots d’entraînement sont autorisés', { why: 'C’est votre choix. Refuser l’entraînement ne vous retire pas des résultats de recherche des IA.', src: 'openai' });
  }
  if (raw && !raw.failed) {
    const p = raw.share;
    const base = { why: 'D’après les mesures de Vercel et MERJ, les robots d’OpenAI, d’Anthropic et de Perplexity n’exécutent pas JavaScript. Google, lui, le fait.', src: 'crawlerJs' };
    if (p < 0.5) add('ai-html', 'ia', { ia: 20, seo: 5 }, 'fail', `Les robots IA ne voient que ${Math.round(p * 100)} % du texte`, { ...base, detail: raw.missing.slice(0, 4).map(t => `Absent du HTML : « ${cut(t, 80)} »`).join('\n'), fix: 'Activez le rendu côté serveur ou la génération statique pour cette page.' });
    else if (p < 0.9) add('ai-html', 'ia', { ia: 20, seo: 5 }, 'warn', `${Math.round((1 - p) * 100)} % du texte n’existe qu’après JavaScript`, { ...base, detail: raw.missing.slice(0, 4).map(t => `Absent du HTML : « ${cut(t, 80)} »`).join('\n'), fix: 'Placez au moins l’essentiel (offre, prix, coordonnées) dans le HTML d’origine.' });
    else add('ai-html', 'ia', { ia: 20, seo: 5 }, 'ok', 'Le texte est présent dans le HTML d’origine', { detail: `${Math.round(p * 100)} % lisible sans JavaScript` });
  } else if (raw?.failed) add('ai-html', 'ia', {}, 'info', 'HTML d’origine non vérifié', { detail: raw.failed });
  if (dir.nosnippet || dir.maxSnippet === '0') add('snippet', 'ia', { ia: 12, seo: 3 }, 'fail', 'La page interdit les extraits', { detail: dir.raw, why: 'Google n’utilise dans ses réponses IA que les pages autorisées à montrer un extrait.', fix: 'Retirez nosnippet, ou max-snippet:0.', src: 'ai' });
  else if (dir.maxSnippet && +dir.maxSnippet > 0 && +dir.maxSnippet < 100) add('snippet', 'ia', { ia: 12 }, 'warn', `Extraits limités à ${dir.maxSnippet} caractères`, { fix: 'Mettez max-snippet:-1 pour lever la limite.', src: 'robotsMeta' });
  else add('snippet', 'ia', { ia: 12 }, 'ok', 'Les extraits sont autorisés');
  const date = d.dates.modified || d.dates.published, age = date && !isNaN(Date.parse(date)) ? Math.round((d.at - Date.parse(date)) / 864e5) : null;
  if (age === null && d.type === 'accueil' && !d.dates.visible) add('date', 'ia', {}, 'info', 'Aucune date sur la page d’accueil', { why: 'Sans gravité ici. La date compte surtout sur les articles, les prix et les horaires.' });
  else if (age === null) add('date', 'ia', { ia: 7 }, d.type === 'article' ? 'fail' : d.dates.visible ? 'ok' : 'warn', d.dates.visible && d.type !== 'article' ? `Date visible : ${cut(d.dates.visible, 40)}` : 'Aucune date dans le code de la page', d.dates.visible && d.type !== 'article' ? {} : { why: 'À contenu égal, un horodatage récent augmente les chances d’être cité en premier.', fix: 'Affichez la date de mise à jour et ajoutez dateModified au balisage. Changez-la seulement quand le contenu change.', src: 'cited' });
  else if (age > 540 && d.type !== 'accueil') add('date', 'ia', { ia: 7 }, 'warn', `Dernière mise à jour il y a ${Math.round(age / 30)} mois`, { why: 'À contenu égal, un horodatage récent augmente les chances d’être cité en premier.', fix: 'Relisez la page, corrigez ce qui a changé, puis actualisez la date.', src: 'cited' });
  else add('date', 'ia', { ia: 7 }, 'ok', age <= 1 ? 'Page mise à jour aujourd’hui ou hier' : `Page datée d’il y a ${age < 60 ? n(age, 'jour') : Math.round(age / 30) + ' mois'}`);
  const who = schema.items.filter(i => ['Organization', 'LocalBusiness'].includes(i.kind) || i.types.some(t => /Person|ProfilePage/.test(t)));
  const same = JSON.stringify(d.jsonld).includes('"sameAs"');
  if (!who.length && !findProp(schema.items, 'author') && !findProp(schema.items, 'publisher')) add('entity', 'ia', { ia: 8, seo: 2 }, m.author ? 'warn' : 'fail', 'Le balisage ne dit pas qui parle', { why: 'Un nom, une adresse et des profils officiels évitent les confusions entre homonymes.', fix: 'Ajoutez une entité Organization, LocalBusiness ou Person avec sameAs.', src: 'schema' });
  else if (!same) add('entity', 'ia', { ia: 8, seo: 2 }, 'warn', 'L’auteur ou l’entreprise n’est relié à aucun profil', { why: 'sameAs relie la page à LinkedIn, Google Maps ou au registre du commerce.', fix: 'Ajoutez sameAs avec les adresses de vos profils.', code: `"sameAs": ${JSON.stringify(Object.values(d.social).slice(0, 4).length ? Object.values(d.social).slice(0, 4) : ['https://www.linkedin.com/company/…'], null, 2)}`, src: 'schema' });
  else add('entity', 'ia', { ia: 8, seo: 2 }, 'ok', 'L’identité est déclarée et reliée à des profils');
  const ev = d.evidence, facts = [ev.figures.length >= 3 && 'chiffres', ev.definitions.length >= 1 && 'définitions', ev.tables >= 1 && 'tableaux', ev.steps >= 1 && 'étapes', d.prices.length >= 1 && 'prix', ev.questions.length >= 2 && 'questions-réponses'].filter(Boolean);
  if (d.words >= 80) {
    if (facts.length >= 3) add('facts', 'ia', { ia: 12 }, 'ok', `Contenu facile à reprendre : ${facts.join(', ')}`);
    else add('facts', 'ia', { ia: 12 }, facts.length ? 'warn' : 'fail', facts.length ? `Peu d’éléments à citer : ${facts.join(', ')}` : 'Aucun fait précis à citer', { why: 'Les pages les plus reprises contiennent des définitions, des chiffres, des comparaisons ou des étapes.', fix: 'Ajoutez ce que vous seul pouvez donner : vos prix, vos délais, vos mesures, une comparaison.', src: 'absorb' });
    const commerce = d.type === 'produit' || schema.items.some(i => ['Product', 'LocalBusiness', 'Event', 'VacationRental'].includes(i.kind)) || /(?:^|[^\p{L}])(?:tarifs?|prix|boutique|restaurant|hôtel|réparations?|devis|pricing|prices?|preise?)(?:$|[^\p{L}])/iu.test(m.title + ' ' + m.description);
    if (commerce) add('price', 'ia', { ia: 5 }, d.prices.length ? 'ok' : 'warn', d.prices.length ? 'Des prix sont écrits dans la page' : 'Aucun prix écrit dans la page', d.prices.length ? {} : { why: 'Un prix explicite augmente de façon régulière les chances d’être cité en premier.', fix: 'Donnez un prix, une fourchette ou un exemple chiffré.', src: 'cited' });
  }
  if (x.llms !== undefined) add('llms', 'ia', {}, 'info', x.llms ? 'Un fichier llms.txt existe' : 'Pas de fichier llms.txt', { why: 'Google indique ne pas s’en servir. Aucun point n’est donné ni retiré.', src: 'ai' });

  add('ai-google', 'ia', {}, 'info', 'Réponses IA de Google : un réglage à vérifier dans Search Console', { why: 'Depuis 2026, un site peut être exclu d’AI Overviews et d’AI Mode par un réglage de Search Console. Aucun outil extérieur ne peut le lire.', fix: 'Search Console, Paramètres : vérifiez que le site est inclus.', src: 'control' });
  if (w.fake > 2) add('agent-click', 'ia', { ia: 3, seo: 1 }, 'warn', `${n(w.fake, 'zone')} cliquable${w.fake > 1 ? 's' : ''} sans lien ni bouton`, { why: 'Un agent IA, un clavier ou un lecteur d’écran ne les reconnaît pas comme des actions.', fix: 'Utilisez <a> ou <button>. À défaut, ajoutez role="button" et tabindex="0".', show: 'fake', src: 'agents' });
  add('webmcp', 'ia', {}, 'info', w.tools?.length ? `${n(w.tools.length, 'formulaire')} ouvert${w.tools.length > 1 ? 's' : ''} aux agents (WebMCP)` : 'Aucun formulaire décrit pour les agents (WebMCP)', { ...(w.tools?.length ? { detail: w.tools.join(', ') } : {}), why: 'WebMCP est un projet de norme, encore en essai dans Chrome. Aucun point n’est donné ni retiré. Seuls les formulaires annotés en HTML sont visibles ici.', src: 'webmcp' });

  // ===== Mobile et accessibilité =====
  const a = d.a11y;
  if (!m.viewport) add('viewport', 'mobile', { seo: 7 }, 'fail', 'La page n’est pas réglée pour le mobile', { why: 'Sans balise viewport, un téléphone affiche la version ordinateur en réduit.', fix: 'Ajoutez dans le <head> :', code: '<meta name="viewport" content="width=device-width, initial-scale=1">', src: 'start' });
  else add('viewport', 'mobile', { seo: 7 }, 'ok', 'Affichage mobile déclaré');
  if (a.overflow) add('overflow', 'mobile', { seo: 2 }, 'warn', 'La page déborde en largeur', { why: 'Le visiteur doit faire défiler de côté.', fix: 'Cherchez l’élément plus large que l’écran. Testez à 360 pixels.', src: 'resize' });
  if (a.zoomBlocked) add('zoom', 'mobile', { seo: 1 }, 'warn', 'Le zoom est bloqué', { why: 'Une personne malvoyante ne peut pas agrandir le texte.', fix: 'Retirez user-scalable=no et maximum-scale=1.', src: 'resize' });
  if (a.contrast.tested) {
    const f = a.contrast.count, rate = f / a.contrast.tested;
    if (f) add('contrast', 'mobile', { seo: 2 }, rate > 0.15 ? 'fail' : 'warn', `${n(f, 'texte')} peu ${f > 1 ? 'lisibles' : 'lisible'} : contraste trop faible`, { detail: a.contrast.fails.slice(0, 4).map(c => `« ${cut(c.text, 40)} » : ${String(c.ratio).replace('.', ',')} au lieu de ${String(c.need).replace('.', ',')}`).join('\n'), why: 'Difficile à lire au soleil ou avec une vue moyenne.', fix: 'Foncez ou éclaircissez la couleur du texte.', show: 'contrast', src: 'contrast' });
    else add('contrast', 'mobile', { seo: 2 }, 'ok', `Contraste suffisant sur ${a.contrast.tested} textes testés`);
  }
  if (a.unlabeled) add('labels', 'mobile', { seo: 1 }, 'warn', `${n(a.unlabeled, 'champ')} de formulaire sans étiquette`, { why: 'Un lecteur d’écran ne dit pas quoi écrire. Le placeholder ne suffit pas.', fix: 'Associez un <label> à chaque champ.', show: 'labels', src: 'name' });
  if (a.nameless) add('btn-name', 'mobile', { seo: 1 }, 'warn', `${n(a.nameless, 'bouton')} sans nom`, { why: 'Un lecteur d’écran annonce seulement « bouton ».', fix: 'Ajoutez un aria-label.', show: 'buttons', src: 'name' });
  if (a.small > 3) add('targets', 'mobile', { seo: 1 }, 'warn', `${n(a.small, 'zone')} à toucher de moins de 24 pixels`, { why: 'Difficile à viser avec le pouce.', fix: 'Agrandissez la zone avec du padding.', show: 'targets', src: 'target' });
  if (w.frames) add('frames', 'mobile', { seo: 1 }, 'warn', `${n(w.frames, 'cadre')} sans titre`, { why: 'Un lecteur d’écran annonce une carte ou une vidéo sans dire ce que c’est.', fix: 'Ajoutez title="Plan d’accès" ou l’équivalent à la balise iframe.', show: 'frames', src: 'name' });
  if (w.ghost) add('ghost', 'mobile', { seo: 1 }, 'warn', `${n(w.ghost, 'élément')} actif${w.ghost > 1 ? 's' : ''} mais masqué${w.ghost > 1 ? 's' : ''} aux lecteurs d’écran`, { why: 'Le clavier s’arrête dessus, et le lecteur d’écran reste muet.', fix: 'Retirez aria-hidden, ou ajoutez l’attribut inert à la zone.', show: 'ghost', src: 'name' });
  if (w.tabindex) add('tabindex', 'mobile', {}, 'warn', `${n(w.tabindex, 'élément')} avec un tabindex positif`, { why: 'L’ordre de passage au clavier ne suit plus celui de la page.', fix: 'Remplacez par tabindex="0" et réglez l’ordre dans le HTML.', src: 'order' });
  if (w.noAuto) add('autofill', 'mobile', {}, 'warn', `${n(w.noAuto, 'champ')} sans remplissage automatique`, { why: 'Le navigateur ne sait pas proposer l’e-mail, le nom ou le téléphone déjà connus.', fix: 'Ajoutez autocomplete="email", "tel", "name" ou "postal-code".', show: 'autofill', src: 'purpose' });
  if (w.noCaptions) add('captions', 'mobile', {}, 'info', `${n(w.noCaptions, 'vidéo')} sans piste de sous-titres`, { why: 'Obligatoire au niveau A des WCAG si la vidéo contient de la parole. Des sous-titres incrustés dans l’image conviennent aussi.', src: 'captions' });
  if (w.moving) add('moving', 'mobile', {}, 'warn', `${n(w.moving, 'vidéo')} en lecture automatique sans bouton pause`, { why: 'Au-delà de cinq secondes, le visiteur doit pouvoir arrêter le mouvement.', fix: 'Ajoutez un bouton pause.', src: 'pause' });
  if (!a.main) add('main', 'mobile', { seo: 1, ia: 2 }, 'warn', 'Pas de balise <main>', { why: 'Elle sépare le contenu du menu et du pied de page, pour les lecteurs d’écran comme pour les outils qui extraient le texte.', fix: 'Entourez le contenu principal de <main>.', src: 'name' });

  // ===== Vitesse =====
  const field = x.psi?.mobile?.field, lab = x.psi?.mobile;
  if (field?.lcp) {
    const lims = { lcp: [2500, 4000, 'Affichage du contenu (LCP)', v => (v / 1000).toFixed(1).replace('.', ',') + ' s'], inp: [200, 500, 'Réactivité (INP)', v => v + ' ms'], cls: [0.1, 0.25, 'Stabilité (CLS)', v => String(v).replace('.', ',')] };
    for (const [k, [good, poor, name, f]] of Object.entries(lims)) { const v = field[k]; if (v == null) continue; add('cwv-' + k, 'vitesse', { seo: 3 }, v <= good ? 'ok' : v <= poor ? 'warn' : 'fail', `${name} : ${f(v)} chez vos visiteurs`, v <= good ? {} : { detail: `Objectif : ${f(good)} ou moins`, why: 'Mesuré sur de vrais utilisateurs de Chrome mobile, sur 28 jours.', fix: 'Voyez les pistes dans l’onglet Vitesse.', src: k === 'cls' ? 'cls' : 'lcp' }); }
  } else if (lab?.score != null) add('psi', 'vitesse', { seo: 5 }, lab.score >= 90 ? 'ok' : lab.score >= 50 ? 'warn' : 'fail', `Performance mobile : ${lab.score} sur 100`, lab.score >= 90 ? {} : { why: 'Test en laboratoire : le site a trop peu de visites pour des mesures réelles.', fix: 'Voyez les pistes dans l’onglet Vitesse.', src: 'lcp' });
  if (d.perf.ttfb > 1800) add('ttfb', 'vitesse', { seo: 2 }, 'warn', `Le serveur met ${(d.perf.ttfb / 1000).toFixed(1).replace('.', ',')} s à répondre`, { detail: 'Mesure de cette visite. Objectif : 0,8 s ou moins', why: 'Rien ne s’affiche avant cette réponse.', fix: 'Activez un cache, un CDN ou un hébergement plus proche.', src: 'ttfb' });
  if (http?.ok && !headers['content-encoding'] && http.text?.length > 50000) add('compress', 'vitesse', { seo: 1 }, 'warn', 'Le HTML n’est pas compressé', { why: 'La compression divise souvent le poids du texte par quatre ou plus.', fix: 'Activez Brotli ou gzip sur le serveur.', src: 'latency' });
  if (d.perf.protocol === 'http/1.1' && d.perf.reqs > 20) add('http1', 'vitesse', {}, 'info', 'Le serveur parle encore HTTP/1.1', { why: 'HTTP/2 et HTTP/3 chargent plusieurs fichiers en même temps sur une seule connexion.', fix: 'La plupart des hébergeurs l’activent d’un réglage.' });
  if (d.perf.lcpLazy) add('lcp-lazy', 'vitesse', { seo: 3 }, 'warn', 'L’image principale est chargée en différé', { detail: d.perf.lcpEl, why: 'loading="lazy" retarde l’élément le plus visible de la page.', fix: 'Retirez loading="lazy" et ajoutez fetchpriority="high" à cette image.', show: 'lcp', src: 'lcp' });
  if (d.perf.blocking > 3) add('blocking', 'vitesse', { seo: 1 }, 'warn', `${d.perf.blocking} scripts bloquent l’affichage`, { why: 'Le navigateur les télécharge avant de dessiner la page.', fix: 'Ajoutez defer ou async quand c’est possible.', src: 'lcp' });
  if (d.perf.nodes > 1500) add('dom', 'vitesse', {}, 'info', `${n(d.perf.nodes, 'élément')} dans la page`, { why: 'Au-delà de 1 500, un téléphone modeste peut peiner à chaque interaction.', src: 'dom' });

  // ===== Sécurité =====
  if (!m.https) add('https', 'securite', { seo: 6 }, 'fail', 'La page n’est pas en HTTPS', { why: 'Chrome affiche « Non sécurisé ».', fix: 'Installez un certificat (gratuit chez la plupart des hébergeurs) et redirigez http vers https.', src: 'mixed' });
  else add('https', 'securite', { seo: 6 }, 'ok', 'Connexion chiffrée (HTTPS)');
  if (d.mixed.length) add('mixed', 'securite', { seo: 3 }, 'fail', `${n(d.mixed.length, 'fichier')} en http sur une page sécurisée`, { detail: d.mixed.slice(0, 5).join('\n'), why: 'Le navigateur bloque ou signale ces fichiers.', fix: 'Passez ces adresses en https.', src: 'mixed' });
  if (http?.status && Object.keys(headers).length) {
    if (!headers['content-security-policy']) add('csp', 'securite', {}, 'info', 'Pas de politique de sécurité du contenu (CSP)', { why: 'Elle limite les dégâts si un script étranger se glisse dans la page. Sans effet sur le classement.', fix: 'Commencez avec Content-Security-Policy-Report-Only pour ne rien casser.', src: 'csp' });
    if (m.https && !headers['strict-transport-security']) add('hsts', 'securite', {}, 'info', 'En-tête HSTS absent', { why: 'Il force HTTPS dès la deuxième visite. Sans effet sur le classement.', code: 'Strict-Transport-Security: max-age=31536000', src: 'hsts' });
    if (!headers['x-content-type-options']) add('xcto', 'securite', {}, 'info', 'En-tête X-Content-Type-Options absent', { why: 'Il empêche le navigateur de deviner le type d’un fichier.', code: 'X-Content-Type-Options: nosniff', src: 'xcto' });
  }

  // ===== Conversion : seulement ce qui se constate =====
  const collects = d.forms.some(f => !f.search && f.fields) || d.tech.some(t => ['Mesure', 'Publicité'].includes(t.cat));
  if (collects && !w.privacy && d.web) add('privacy', 'conversion', {}, 'warn', 'Aucun lien vers une politique de confidentialité', { why: 'La page collecte des données, par un formulaire ou un outil de mesure. En Suisse, la LPD demande d’informer les personnes.', fix: 'Ajoutez un lien « Protection des données » en pied de page.', src: 'lpd' });
  if (d.contact.phoneText && !d.contact.phones.length) add('tel', 'conversion', {}, 'warn', 'Le numéro de téléphone n’est pas cliquable', { detail: d.contact.phoneText, why: 'Sur mobile, un appui doit lancer l’appel.', fix: 'Entourez le numéro d’un lien tel:.', code: `<a href="tel:${d.contact.phoneText.replace(/\(0\)/, '').replace(/[^\d+]/g, '')}">${d.contact.phoneText}</a>` });
  if (['accueil', 'produit'].includes(d.type)) {
    const f = d.actions.filter(z => z.first);
    if (!f.length) add('cta', 'conversion', {}, 'warn', 'Aucun bouton d’action sur le premier écran', { why: 'Le visiteur doit chercher comment réserver, acheter ou vous joindre.', fix: 'Placez l’action principale en haut, avec un verbe précis.' });
    else add('cta', 'conversion', {}, 'ok', `Action visible d’emblée : « ${f[0].text} »`);
    if (d.type === 'accueil' && !d.contact.phones.length && !d.contact.emails.length && !d.contact.phoneText && !d.links.some(l => /contact|kontakt|contatt/i.test(l.url + l.text))) add('contact', 'conversion', {}, 'warn', 'Aucun moyen de contact trouvé', { fix: 'Ajoutez un téléphone, une adresse e-mail ou un lien vers la page contact.' });
  }
  const long = d.forms.filter(f => !f.search && f.fields > 7);
  if (long.length) add('form', 'conversion', {}, 'warn', `Un formulaire demande ${Math.max(...long.map(f => f.fields))} champs`, { why: 'Chaque champ en plus est une raison d’abandonner.', fix: 'Gardez ce dont vous avez besoin pour répondre.' });

  return finish(out, schema, dir);
}

const VALUE = { ok: 1, warn: 0.4, fail: 0 };
export function scoreOf(checks, key) {
  const used = checks.filter(c => c[key] && c.status !== 'info');
  const max = used.reduce((a, c) => a + c[key], 0);
  let s = max ? Math.round(used.reduce((a, c) => a + c[key] * VALUE[c.status], 0) / max * 100) : null;
  // Une page que les moteurs ne peuvent pas lire ne peut pas avoir une bonne note
  if (s != null && checks.some(c => c.block && c.status === 'fail')) s = Math.min(s, 20);
  return s;
}
function finish(checks, schema, dir) {
  const order = { fail: 0, warn: 1, info: 2, ok: 3 };
  const list = [...checks].sort((a, b) => order[a.status] - order[b.status] || (b.seo + b.ia) - (a.seo + a.ia));
  return { checks: list, seo: scoreOf(list, 'seo'), ia: scoreOf(list, 'ia'), schema, dir, bots: checks.bots || null, training: checks.training || null, query: checks.query || null, count: s => list.filter(c => c.status === s).length };
}
