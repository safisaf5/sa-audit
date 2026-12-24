// node --test tests/*.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import '../src/page/text.js';
import { parseRobots, isAllowed, trainingPreference } from '../src/core/robots.js';
import { auditSchema, buildSchema, expired, TEMPLATES } from '../src/core/schema.js';
import { CHECKED_ON, MANUAL } from '../src/core/criteria.js';
import { evaluate, parseDirectives, scoreOf, SOURCES } from '../src/core/rules.js';
import { siteIssues, inSitemap, parsePsi } from '../src/core/net.js';
import { csv, markdown, reportCsv, fileName } from '../src/core/export.js';
const T = globalThis.SA_TEXT;
const page = (over = {}) => ({ v: 3, at: Date.parse('2026-12-23'), type: 'page', words: 400, allWords: 500, intro: 'Un atelier de réparation de vélos à Carouge.', blocks: [], headings: [{ level: 1, text: 'Réparation de vélos', ref: 0 }, { level: 2, text: 'Prix', ref: 1 }, { level: 2, text: 'Délais', ref: 2 }], images: [], imageCount: 0, links: Array.from({ length: 5 }, (_, i) => ({ url: `https://a.ch/${i}`, text: 'Page ' + i, internal: true, region: 'main' })), linkCount: 5, placeholders: 0, clickSpans: 0, jsonld: [], micro: [], dates: { published: '', modified: '', visible: '' }, contact: { phones: [], emails: [], phoneText: '' }, prices: [], social: {}, evidence: { figures: [], definitions: [], tables: 0, lists: 0, steps: 0, questions: [], quotes: 0 }, a11y: { contrast: { tested: 10, count: 0, fails: [], unknown: 0 }, fields: 0, unlabeled: 0, nameless: 0, small: 0, targets: 5, main: true, zoomBlocked: false, overflow: false }, perf: { nodes: 300, blocking: 0 }, tech: [], forms: [], actions: [], videos: [], mixed: [], ...over, meta: { url: 'https://a.ch/velo', origin: 'https://a.ch', host: 'a.ch', https: true, title: 'Réparation de vélos à Carouge, devis en 24 h', titles: 1, description: 'Atelier de réparation de vélos à Carouge. Révision dès 90 CHF, devis en 24 heures, vélo de prêt gratuit.', descriptions: 1, robots: '', googlebot: '', author: '', lang: 'fr', viewport: 'width=device-width', canonical: 'https://a.ch/velo', canonicals: [{ raw: '/velo', url: 'https://a.ch/velo' }], hreflang: [], refresh: '', og: { title: 'a', description: 'b', image: 'c' }, twitter: {}, icon: '', ...over.meta } });
const get = (r, id) => r.checks.find(c => c.id === id);

test('robots.txt : la règle la plus longue gagne, Allow à égalité', () => {
  const r = parseRobots('User-agent: *\nDisallow: /prive\nAllow: /prive/ok\nDisallow: /*.pdf$\n\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\nSitemap: https://a.ch/s.xml');
  assert.equal(isAllowed(r, 'Googlebot', 'https://a.ch/prive/x').allowed, false);
  assert.equal(isAllowed(r, 'Googlebot', 'https://a.ch/prive/ok').allowed, true);
  assert.equal(isAllowed(r, 'Googlebot', 'https://a.ch/a.pdf').allowed, false);
  assert.equal(isAllowed(r, 'Googlebot', 'https://a.ch/a.pdf?x=1').allowed, true);
  assert.equal(isAllowed(r, 'GPTBot', 'https://a.ch/').allowed, false);
  assert.equal(isAllowed(r, 'ClaudeBot', 'https://a.ch/').rule.line, 8);
  assert.equal(isAllowed(r, 'Claude-SearchBot', 'https://a.ch/').allowed, true);
  assert.deepEqual(r.sitemaps, ['https://a.ch/s.xml']);
});
test('robots.txt : Disallow vide autorise tout', () => assert.equal(isAllowed(parseRobots('User-agent: *\nDisallow:'), 'Bingbot', 'https://a.ch/x').allowed, true));
test('directives robots', () => { const d = parseDirectives('max-snippet:20, noarchive', 'none'); assert.equal(d.noindex, true); assert.equal(d.maxSnippet, '20'); assert.equal(parseDirectives('noimageindex').noindex, false); });
test('une bonne page a une bonne note, une page bloquée plafonne à 20', () => {
  const good = evaluate(page(), { robots: { ...parseRobots(''), status: 200 }, http: { status: 200, headers: {}, finalUrl: 'https://a.ch/velo' } });
  assert.ok(good.seo > 85, 'note ' + good.seo);
  const bad = evaluate(page({ meta: { robots: 'noindex' } }), { robots: { ...parseRobots(''), status: 200 } });
  assert.equal(get(bad, 'noindex').status, 'fail'); assert.ok(bad.seo <= 20 && bad.ia <= 20);
  assert.equal(evaluate(page(), { http: { status: 200, headers: { 'x-robots-tag': 'noindex' }, finalUrl: 'https://a.ch/velo' } }).seo <= 20, true);
});
test('FAQ et HowTo ne sont jamais conseillés, et leur retrait est signalé', () => {
  const r = evaluate(page({ jsonld: [{ data: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [] } }] }));
  assert.equal(get(r, 'ld-retired').status, 'info');
  assert.ok(!r.checks.some(c => /FAQPage|HowTo|SearchAction/.test(c.fix || '')));
});
test('robots IA : la recherche compte, l’entraînement non', () => {
  const run = t => evaluate(page(), { robots: { ...parseRobots(t), status: 200 } });
  assert.equal(get(run('User-agent: GPTBot\nDisallow: /'), 'ai-bots').status, 'ok');
  assert.equal(run('User-agent: GPTBot\nDisallow: /').ia, run('').ia);
  assert.equal(get(run('User-agent: PerplexityBot\nDisallow: /'), 'ai-bots').status, 'warn');
});
test('rendu JavaScript', () => { const f = s => get(evaluate(page(), { raw: { share: s, missing: ['x'], canonical: '' } }), 'ai-html').status; assert.deepEqual([f(1), f(0.7), f(0.1)], ['ok', 'warn', 'fail']); });
test('images décoratives non comptées', () => { const img = { src: 'https://a.ch/a.webp', dims: true, dw: 100, nw: 100 }; assert.equal(get(evaluate(page({ imageCount: 1, images: [{ ...img, alt: '', noAlt: false }] })), 'alt').status, 'ok'); assert.equal(get(evaluate(page({ imageCount: 1, images: [{ ...img, alt: null, noAlt: true }] })), 'alt').status, 'fail'); });
test('requête visée', () => { assert.equal(get(evaluate(page(), { query: 'réparation vélo Carouge' }), 'query').status, 'ok'); assert.equal(get(evaluate(page(), { query: 'location trottinette Nyon' }), 'query').status, 'fail'); });
test('hreflang', () => { const h = l => get(evaluate(page({ meta: { hreflang: l } })), 'hreflang').status; assert.equal(h([{ lang: 'fr-CH', url: 'https://a.ch/velo' }, { lang: 'de', url: 'https://a.ch/de' }]), 'ok'); assert.equal(h([{ lang: 'en-UK', url: 'https://a.ch/velo' }]), 'fail'); assert.equal(h([{ lang: 'de', url: 'https://a.ch/de' }]), 'fail'); });
test('téléphone non cliquable', () => assert.match(get(evaluate(page({ contact: { phones: [], emails: [], phoneText: '+41 (0)22 123 45 67' } })), 'tel').code, /tel:\+41221234567"/));
test('données structurées : manques, @graph et références', () => {
  const a = auditSchema([{ data: { '@context': 'https://schema.org', '@graph': [{ '@type': 'ProfilePage', mainEntity: { '@id': '#moi' } }, { '@type': 'Person', '@id': '#moi', name: 'Ada' }] } }]);
  assert.equal(a.errors.length, 0); assert.deepEqual(a.items[0].missing, []);
  const b = auditSchema([{ data: { '@context': 'https://schema.org', '@type': 'Restaurant', name: 'Chez Ada' } }, { error: 'Unexpected token' }]);
  assert.deepEqual(b.items[0].missing, ['address']); assert.equal(b.errors.length, 1);
});
test('le générateur produit un balisage complet pour chaque type', () => { const d = page({ meta: { og: { title: '', description: '', image: 'https://a.ch/i.jpg', site_name: 'Vélos Ada' } } }); for (const t of Object.keys(TEMPLATES)) { const a = auditSchema([{ data: buildSchema(t, d) }]); assert.deepEqual(a.items[0].missing, [], t); assert.equal(a.errors.length, 0); } });
test('lisibilité : formule française, menus ignorés', () => {
  const p = { tag: 'P', region: 'main', text: 'Nous réparons votre vélo en deux jours. Vous recevez le prix avant le début du travail. Un vélo de prêt vous attend à l’atelier.' };
  const r = T.readability([...Array(5).fill(p), { tag: 'NAV', region: 'nav', text: 'Accueil' }], 'fr-CH');
  assert.ok(r.ok && r.score > 55 && r.sentences === 15, JSON.stringify(r)); assert.match(r.method, /Kandel/);
});
test('expressions fréquentes sans mots vides', () => { const t = T.terms([{ text: 'La réparation de vélo à Genève. La réparation de vélo à Carouge.' }]); assert.equal(t.three[0].term, 'réparation de vélo'); assert.ok(!t.one.some(x => ['de', 'la'].includes(x.term))); });
test('CSV : séparateur, guillemets et formules neutralisées', () => { assert.equal(csv([['a;b', 'dit "oui"', '=1+1', -3]]), '\uFEFF"a;b";"dit ""oui""";\'=1+1;-3'); });
test('exports', () => { const d = page(), r = evaluate(d); assert.ok(markdown(d, r).includes('SEO : ')); assert.ok(reportCsv(d, r).split('\r\n').length === r.checks.length + 1); assert.equal(fileName(d, 'pdf'), 'sa-audit-a.ch-velo-2026-12-23.pdf'); });
test('audit de site', () => {
  const p = (u, o) => ({ url: 'https://a.ch' + u, status: 200, html: true, title: 'Titre ' + u, description: 'Description ' + u, h1: 'x', canonical: '', words: 200, noAlt: 0, images: 0, hash: 'contenu' + u, inbound: 1, depth: 1, ...o });
  const ids = siteIssues([p('/', {}), p('/a', { title: 'Même titre' }), p('/b', { title: 'Même titre' }), p('/c', { status: 404, html: false, from: 'https://a.ch/' }), p('/d', { noindex: true }), p('/e', { words: 3 })], { urls: [{ loc: 'https://a.ch/d' }], total: 1 }).map(i => i.id);
  for (const k of ['title2', 'err', 'noindex', 'map-no', 'js', 'map-miss']) assert.ok(ids.includes(k), k);
});
test('sitemap : barre finale et www ignorés', () => assert.equal(inSitemap({ found: true, urls: [{ loc: 'https://www.a.ch/velo/' }] }, 'https://a.ch/velo'), true));
test('PageSpeed : données réelles et repli sur le site', () => { const lh = { lighthouseVersion: '13', categories: { performance: { score: 0.9 } }, audits: { 'render-blocking-insight': { id: 'render-blocking-insight', score: 0, title: 'Blocage', description: 'x [y](https://z)', metricSavings: { LCP: 700 }, details: { items: [{ url: 'https://a.ch/a.css' }] } } } }; const r = parsePsi({ lighthouseResult: lh, originLoadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2100 }, CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 5 } } } }); assert.equal(r.score, 90); assert.equal(r.field.cls, 0.05); assert.equal(r.field.origin, true); assert.equal(r.tips[0].text, 'x y'); });
test('Googlebot : HTML limité à 2 Mo', () => { const f = html => get(evaluate(page({ perf: { ...page().perf, html } })), 'html-size')?.status; assert.deepEqual([f(50000), f(1.5e6), f(3e6)], [undefined, 'warn', 'fail']); });
test('consignes robots : date passée et mots abandonnés', () => {
  const r = evaluate(page({ meta: { robots: 'noarchive, unavailable_after: 2020-09-21' } }));
  assert.equal(get(r, 'until').status, 'fail'); assert.ok(r.seo <= 20); assert.match(get(r, 'meta-old').title, /noarchive/);
  assert.equal(get(evaluate(page({ meta: { robots: 'unavailable_after: 2030-01-01' } })), 'until'), undefined);
});
test('refus d’entraînement partagé : « * » ne compte pas', () => {
  const f = t => trainingPreference(parseRobots(t), 'https://a.ch/x');
  assert.equal(f('User-agent: *\nDisallow: /').shared, null); assert.equal(f('User-agent: __usage_ai-training\nDisallow: /').shared, 'non'); assert.equal(f('User-agent: __usage_ai-training\nAllow: /').shared, 'oui');
  assert.equal(f('User-agent: *\nContent-Signal: search=yes, ai-train=no\nAllow: /').signal, 'non'); assert.equal(f('User-agent: *\nContent-Usage: train-ai=n').signal, 'non'); assert.equal(f('Content-Signal: ai-train=yes').signal, 'oui');
  const r = t => evaluate(page(), { robots: { ...parseRobots(t), status: 200 } });
  assert.equal(get(r('User-agent: __usage_ai-training\nDisallow: /'), 'ai-pref').status, 'info'); assert.equal(r('User-agent: __usage_ai-training\nDisallow: /').ia, r('').ia);
});
test('page d’accueil : nom du site et favicon', () => {
  const f = (icons, data) => evaluate(page({ type: 'accueil', web: { icons }, jsonld: data ? [{ data }] : [] }));
  const site = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Vélos Ada', url: 'https://a.ch/' };
  assert.equal(get(f([{ url: 'https://a.ch/f.svg', type: 'image/svg+xml' }]), 'favicon').status, 'warn');
  assert.equal(get(f([{ url: 'https://a.ch/f.svg', type: '' }, { url: 'https://a.ch/f.png', type: '' }]), 'favicon').status, 'ok');
  assert.equal(get(f([]), 'favicon').status, 'warn'); assert.equal(get(f([], site), 'site-name').status, 'ok'); assert.equal(get(f([]), 'site-name').status, 'warn');
  assert.equal(get(f([], { '@context': 'https://schema.org', '@type': 'WebSite', url: 'https://a.ch/' }), 'ld-missing'), undefined);
});
test('article : signature et image pour Discover', () => {
  const f = (web, meta = {}, x = {}) => evaluate(page({ type: 'article', web, meta }), x);
  assert.equal(get(f({ byline: true }), 'byline').status, 'ok'); assert.equal(get(f({}), 'byline').status, 'warn');
  assert.equal(get(f({}, { robots: 'max-image-preview:large' }, { ogSize: { w: 1200, h: 675 } }), 'discover').status, 'ok');
  assert.equal(get(f({}, { robots: 'max-image-preview:large' }, { ogSize: { w: 600, h: 400 } }), 'discover').status, 'warn');
});
test('fenêtre qui recouvre la page : le bandeau de cookies fait exception', () => { const f = veil => get(evaluate(page({ web: { veil } })), 'veil')?.status; assert.deepEqual([f({ share: 80 }), f({ share: 80, cookie: true }), f(null)], ['warn', undefined, undefined]); });
test('balisage périmé, avis sur soi-même, cartes de révision', () => {
  const a = d => auditSchema([{ data: { '@context': 'https://schema.org', ...d } }]).items, now = Date.parse('2026-12-23');
  assert.equal(expired(a({ '@type': 'JobPosting', validThrough: '2026-01-01' }), now).length, 1); assert.equal(expired(a({ '@type': 'Event', name: 'Fête', startDate: '2027-01-01' }), now).length, 0);
  assert.equal(expired(a({ '@type': 'Product', offers: { price: 1, priceValidUntil: '2025-12-31' } }), now).length, 1);
  assert.equal(get(evaluate(page({ jsonld: [{ data: { '@context': 'https://schema.org', '@type': 'Restaurant', name: 'x', address: 'y', aggregateRating: { ratingValue: 5, ratingCount: 3 } } }] })), 'ld-self').status, 'info');
  assert.ok(a({ '@type': 'Quiz' })[0].retired); assert.equal(a({ '@type': 'Quiz', hasPart: { eduQuestionType: 'Flashcard' } })[0].retired, null);
});
test('sources : adresses https et date de relecture valide', () => { for (const [l, u] of [...Object.values(SOURCES), ...MANUAL.map(m => [m[3], m[2]])]) assert.ok(l && /^https:\/\//.test(u), l); assert.ok(!isNaN(Date.parse(CHECKED_ON))); });
test('aucun tiret long ni emoji dans les textes affichés', async () => { const fs = await import('node:fs'); const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]); for (const f of walk(decodeURIComponent(new URL('../src', import.meta.url).pathname))) { const s = fs.readFileSync(f, 'utf8').replace(/\\u\w{4}/g, ''); assert.ok(!/\u2014|\p{Extended_Pictographic}/u.test(s.replace(/[↔©®™]/g, '')), f); } });
void scoreOf;
