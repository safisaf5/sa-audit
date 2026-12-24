import { evaluate } from '../core/rules.js';
import * as net from '../core/net.js';
import * as ai from '../core/ai.js';
import { buildSchema } from '../core/schema.js';
import * as ex from '../core/export.js';
import { CHECKED_ON } from '../core/criteria.js';
import { buildPdf } from '../core/pdf.js';
import * as V from './views.js';
import * as store from './store.js';
import { textWidth, toast, copy, save, esc } from './util.js';

const T = globalThis.SA_TEXT, $ = s => document.querySelector(s);
const TABS = ['resume', 'contenu', 'technique', 'ia', 'vitesse', 'site', 'outils'];
const siteData = new Map(); // robots, sitemap et llms.txt : lus une fois par site
let st = { tab: 'resume', settings: {}, models: [], history: [] }, token = 0;

// ---------- Affichage ----------
function render() {
  const main = $('#view');
  if (st.message && !['outils'].includes(st.tab)) { main.innerHTML = `<div class="empty"><p>${esc(st.message)}</p>${st.canRetry ? '<button type="button" class="btn" data-act="run">Réessayer</button>' : ''}</div>`; return; }
  if (!st.d && st.tab !== 'outils') { main.innerHTML = '<div class="empty"><p>Lecture de la page…</p></div>'; return; }
  const open = new Map([...main.querySelectorAll('details[id]')].map(d => [d.id, d.open]));
  const f = document.activeElement, keep = f && main.contains(f) && f.id ? { id: f.id, a: f.selectionStart, b: f.selectionEnd, value: f.value } : null;
  const y = main.scrollTop;
  main.innerHTML = V[st.tab](st);
  main.dataset.tab = st.tab;
  if (st.shown === st.tab + token) { open.forEach((o, id) => { const d = document.getElementById(id); if (d) d.open = o; }); main.scrollTop = y; } else main.scrollTop = 0;
  st.shown = st.tab + token;
  if (keep) { const e = document.getElementById(keep.id); if (e) { if (e.matches('input,textarea') && e.type !== 'checkbox') e.value = keep.value; e.focus({ preventScroll: true }); try { e.setSelectionRange(keep.a, keep.b); } catch { /* champ sans sélection */ } } }
}
function select(tab, focus) {
  st.tab = tab;
  document.querySelectorAll('[role=tab]').forEach(b => { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on) { if (focus) b.focus(); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } });
  $('#view').setAttribute('aria-labelledby', 'tab-' + tab);
  render();
}
function assess() {
  const { d } = st; if (!d) return;
  st.r = evaluate(d, { http: st.http, raw: st.raw, robots: st.robots, sitemap: st.sitemap && { ...st.sitemap, contains: net.inSitemap(st.sitemap, d.meta.url, d.meta.canonical) }, llms: st.llms, psi: st.psi, linkCheck: st.linkCheck, query: st.query, detected: st.detected, readability: st.readability, measure: textWidth });
  $('#exports').hidden = false;
}

// ---------- Analyse ----------
const run = (() => { let timer; return (delay = 0) => { clearTimeout(timer); timer = setTimeout(() => analyse().catch(e => { st.message = 'L’analyse a échoué : ' + e.message; st.canRetry = true; render(); }), delay); }; })();
async function analyse() {
  const me = ++token;
  st.crawlStop?.abort(); st.aiStop?.abort(); st.linkStop?.abort();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const base = () => ({ tab: st.tab, settings: st.settings, models: st.models, history: st.history });
  const fail = (message, canRetry = false) => { if (me !== token) return; st = { ...base(), message, canRetry }; $('#exports').hidden = true; render(); };
  if (!tab?.url || !/^https?:/.test(tab.url)) return fail('Ouvrez un site web pour lancer l’audit. Les pages internes de Chrome ne peuvent pas être lues.');
  let d;
  try {
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, files: ['src/page/text.js'] });
    d = (await chrome.scripting.executeScript({ target, files: ['src/page/collect.js'] }))[0]?.result;
  } catch (e) { return fail(/cannot be scripted|gallery|Cannot access/i.test(e.message) ? 'Chrome interdit aux extensions de lire cette page.' : 'La page n’a pas pu être lue : ' + e.message, true); }
  if (me !== token) return;
  if (!d) return fail('La page n’a rien renvoyé. Attendez qu’elle soit chargée.', true);
  if (d.challenge) return fail('Le site vérifie que vous êtes humain. Passez ce contrôle, l’audit se lancera ensuite.', true);
  const same = st.d && store.pageKey(st.d.meta.url) === store.pageKey(d.meta.url);
  st = { ...base(), d, tabId: tab.id, loading: true, psi: same ? st.psi : null, crawl: st.d?.meta.origin === d.meta.origin ? st.crawl : null, genType: st.genType };
  const main = T.mainBlocks(d.blocks), sample = main.map(b => b.text).join(' ').slice(0, 4000);
  try { const l = await chrome.i18n.detectLanguage(sample); if (l.isReliable && T.words(sample).length > 40) st.detected = l.languages[0]?.language.slice(0, 2); } catch { /* indisponible */ }
  st.readability = T.readability(main, st.detected || d.meta.lang); st.terms = T.terms(main);
  st.query = await store.query(d.meta.url);
  if (me !== token) return;
  generate(); assess(); render();

  const cached = siteData.get(d.meta.origin);
  const step = async (p, put) => { const v = await p; if (me === token) { put(v); assess(); render(); } return v; };
  const robotsP = cached ? Promise.resolve(cached.robots) : net.loadRobots(d.meta.origin);
  await Promise.all([
    step(net.get(d.meta.url), v => { st.http = v; st.raw = net.compareRaw(d, v); }),
    step(robotsP, v => { st.robots = v; }),
    step(imageSize(d.meta.og.image), v => { st.ogSize = v; }),
    step(robotsP.then(rb => cached ? cached.sitemap : net.loadSitemap(d.meta.origin, rb)), v => { st.sitemap = v; }),
    step(cached ? Promise.resolve(cached.llms) : net.get(d.meta.origin + '/llms.txt', { timeout: 6000 }).then(r => r.ok && !/^\s*</.test(r.text) && r.text.trim().length > 10), v => { st.llms = v; })
  ]);
  if (me !== token) return;
  siteData.set(d.meta.origin, { robots: st.robots, sitemap: st.sitemap, llms: st.llms });
  st.loading = false; assess();
  await note(); badge(); render();
  if (st.settings.psiAuto && !st.psi && !/^(?:localhost|127\.|10\.|192\.168\.|\[)|\.(?:local|test)$/.test(d.meta.host)) speed();
}
// Taille réelle de l'image de partage. Rien n'est envoyé ailleurs que sur le site qui l'héberge.
const imageSize = url => !url ? Promise.resolve(null) : new Promise(done => { const i = new Image(), end = v => { clearTimeout(t); done(v); }, t = setTimeout(() => end(null), 8000); i.referrerPolicy = 'no-referrer'; i.onload = () => end({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => end(null); i.src = url; });
async function note() {
  const { d, r } = st, me = token;
  const prev = await store.remember({ url: d.meta.url, title: d.meta.title, at: d.at, seo: r.seo, ia: r.ia, perf: st.psi?.mobile?.score, bad: r.checks.filter(c => ['fail', 'warn'].includes(c.status)).map(c => c.id) });
  const h = await store.history(); if (me !== token) return;
  st.prev = prev; st.history = h;
}
function badge() {
  const s = st.r.seo; chrome.action.setBadgeText({ tabId: st.tabId, text: String(s) }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId: st.tabId, color: s >= 80 ? '#17803d' : s >= 50 ? '#2f6bff' : '#c62828' }).catch(() => {});
  chrome.action.setBadgeTextColor?.({ tabId: st.tabId, color: '#ffffff' }).catch(() => {});
}
function generate() {
  const known = st.r?.schema.items || [];
  st.genType ||= st.d.type === 'article' ? 'Article' : st.d.type === 'produit' ? 'Product' : st.d.contact.phoneText || st.d.contact.phones.length ? 'LocalBusiness' : 'Organization';
  void known; st.genCode = JSON.stringify(buildSchema(st.genType, st.d), null, 2);
}

// ---------- Actions longues ----------
async function speed() {
  if (st.psiBusy || !st.d) return; const me = token, s = st; s.psiBusy = true; render();
  const psi = await net.pagespeed(s.d.meta.url, s.settings.psiKey);
  s.psiBusy = false; if (me !== token) return;
  s.psi = psi; assess(); await note(); render();
  if (psi.mobile.error) toast('PageSpeed : ' + psi.mobile.error);
}
async function testLinks() {
  const me = token, s = st, stop = s.linkStop = new AbortController();
  const urls = [...new Set(s.d.links.map(l => l.url.split('#')[0]))].slice(0, 200);
  s.linkBusy = `0 sur ${urls.length}`; render(); let last = 0;
  const res = await net.checkLinks(urls, (i, n) => { s.linkBusy = `${i} sur ${n}`; if (me === token && performance.now() - last > 500) { last = performance.now(); const b = $('[data-act="links"]'); if (b) b.textContent = 'Test en cours : ' + s.linkBusy; } }, stop.signal);
  s.linkBusy = null; if (me !== token) return; s.linkCheck = res; assess(); render();
}
async function crawl() {
  const s = st, me = token, stop = s.crawlStop = new AbortController(), max = +$('#crawl-max').value;
  st.settings.crawlMax = max; store.setSettings(st.settings);
  if (!s.robots || !s.sitemap) return toast('Un instant, lecture de robots.txt et du sitemap');
  s.crawl = { busy: true, pages: [], known: 1 }; render(); let last = 0;
  const res = await net.crawl({ start: s.d.meta.url, max, robots: s.robots, sitemap: s.sitemap, signal: stop.signal, onPage: (p, n, known) => { s.crawl.pages.push(p); s.crawl.known = known; if (me === token && st.tab === 'site' && performance.now() - last > 700) { last = performance.now(); render(); } } });
  s.crawl = { ...res, busy: false }; if (me === token) { assess(); render(); }
}
async function testUa() {
  const s = st, me = token; s.uaBusy = true; render();
  const UA = [['Chrome', navigator.userAgent], ['OAI-SearchBot', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot)'], ['Claude-SearchBot', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +https://www.anthropic.com)'], ['PerplexityBot', 'Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)']];
  const out = [];
  try { for (const [id, ua] of UA) { const r = await ai.fetchAs(s.d.meta.url, ua, net.get); out.push({ id, status: r.status, ok: r.ok, words: r.ok ? net.readHtml(r.text, r.finalUrl).words : 0 }); } } catch (e) { toast('Test impossible : ' + e.message); }
  s.uaBusy = false; s.uaTest = out; if (me === token) render();
}
const pickModel = () => st.settings.model || [...st.models].filter(m => !/med|translate|code|nlp|vision/i.test(m.name) && m.gb > 1.5).sort((a, b) => a.gb - b.gb)[0]?.name || st.models[0]?.name;
async function write(kind) {
  const s = st, me = token, stop = s.aiStop = new AbortController(); s.aiBusy = kind; s.ai = { ...s.ai, [kind]: 'Chargement du modèle ' + pickModel() + '…' }; render();
  const p = kind === 'meta' ? ex.metaPrompt(s.d, s.query) : ex.prompt(s.d, s.r, s).slice(0, 14000); let last = 0;
  try { s.ai[kind] = await ai.ask(pickModel(), p, t => { s.ai[kind] = t || 'Réflexion en cours…'; if (me === token && performance.now() - last > 250) { last = performance.now(); const e = $('.answer'); if (e) e.textContent = s.ai[kind]; } }, stop.signal); } catch (e) { s.ai[kind] = e.name === 'AbortError' ? s.ai[kind] : 'Le modèle local n’a pas répondu : ' + e.message; }
  s.aiBusy = null; if (me === token) render();
}
async function show(kind, label, index) {
  const target = { tabId: st.tabId };
  try {
    await chrome.scripting.executeScript({ target, files: ['src/page/overlay.js'] });
    const [{ result }] = await chrome.scripting.executeScript({ target, func: (k, l, i) => globalThis.SA_SHOW(k, l, i), args: [kind || null, label || '', index || 0] });
    if (kind) { $('#clear').hidden = !result; if (!result) toast('Ces éléments ne sont plus dans la page. Relancez l’analyse.'); }
  } catch { toast('La page a changé. Relancez l’analyse.'); }
}

// ---------- Événements ----------
const ACT = {
  run: () => { siteData.clear(); run(); }, psi: speed, links: testLinks, ua: testUa,
  'crawl-stop': () => st.crawlStop?.abort(), 'crawl-csv': () => save(ex.fileName(st.d, 'csv').replace('sa-audit', 'sa-audit-site'), ex.crawlCsv(st.crawl.pages), 'text/csv'),
  goto: b => { const e = document.getElementById('c-' + b.dataset.id); if (!e) return; const g = e.closest('.group'); if (g) g.open = true; if (e.tagName === 'DETAILS') e.open = true; e.scrollIntoView({ block: 'center' }); e.querySelector('summary')?.focus({ preventScroll: true }); },
  show: b => show(b.dataset.kind, b.dataset.label, +b.dataset.index || 0),
  clear: () => { show(null); $('#clear').hidden = true; },
  'copy-code': b => copy(b.previousElementSibling.textContent), copy: b => copy(b.dataset.text, b.dataset.text + ' copié'),
  'copy-meta': () => copy(`<title>${esc(st.draft.title)}</title>\n<meta name="description" content="${esc(st.draft.description)}">`, 'Balises copiées'),
  news: async () => { const s = st; s.news = { busy: true }; render(); s.news = await net.updates(Date.parse(CHECKED_ON)); if (s === st) render(); },
  rdap: async () => { const s = st; s.rdap = { error: 'Consultation en cours…' }; render(); s.rdap = await net.rdap(new URL(s.d.meta.url).hostname); render(); },
  'gen-copy': () => { const v = $('#gen-code').value; copy(`<script type="application/ld+json">\n${v}\n</script>`, /À COMPLÉTER/.test(v) ? 'Copié. Il reste des champs à compléter.' : 'Balisage copié'); },
  prompt: () => copy(ex.prompt(st.d, st.r, st), 'Constat copié'), 'ai-plan': () => write('plan'), 'ai-meta': () => write('meta'), 'ai-stop': () => st.aiStop?.abort(),
  'hist-csv': () => save('sa-audit-historique.csv', ex.historyCsv(st.history), 'text/csv'),
  'hist-clear': async b => { if (b.dataset.sure) { await store.clearHistory(); st.history = []; st.prev = null; render(); toast('Historique vidé'); } else { b.dataset.sure = 1; b.textContent = 'Confirmer la suppression'; } },
  pdf: () => { const { jsPDF } = window.jspdf; buildPdf(jsPDF, st.d, st.r, st).save(ex.fileName(st.d, 'pdf')); toast('Rapport PDF enregistré'); },
  csv: () => save(ex.fileName(st.d, 'csv'), ex.reportCsv(st.d, st.r), 'text/csv'),
  json: () => save(ex.fileName(st.d, 'json'), JSON.stringify({ page: { ...st.d, blocks: undefined }, notes: { seo: st.r.seo, ia: st.r.ia }, constats: st.r.checks, robots: st.r.bots, vitesse: st.psi, site: st.crawl }, null, 2), 'application/json'),
  md: () => save(ex.fileName(st.d, 'md'), ex.markdown(st.d, st.r, st), 'text/markdown')
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { e.preventDefault(); ACT[b.dataset.act]?.(b); } const t = e.target.closest('[role=tab]'); if (t) select(t.dataset.tab); });
$('[role=tablist]').addEventListener('keydown', e => { const i = TABS.indexOf(st.tab), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key]; if (k === undefined) return; e.preventDefault(); select(TABS[(k + TABS.length) % TABS.length], true); });
document.addEventListener('submit', async e => { e.preventDefault(); const f = e.target.dataset.form; if (f === 'query') { st.query = $('#query').value.trim(); await store.query(st.d.meta.url, st.query); assess(); render(); } if (f === 'crawl' && !st.crawl?.busy) crawl(); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.draft) { st.draft[t.dataset.draft] = t.value; $('#serp').innerHTML = V.serp(st.draft, st.d.meta); $('#t-len').textContent = V.len(st.draft.title, 600); $('#d-len').textContent = `${st.draft.description.length} caractères, environ 155 affichés`; }
  if ('ask' in t.dataset) { st.askQ = t.value; $('#ask-links').innerHTML = V.askLinks(t.value); }
  if (t.id === 'gen-code') { st.genCode = t.value; try { JSON.parse(t.value); $('#gen-note').textContent = /À COMPLÉTER/.test(t.value) ? 'Remplacez les champs « À COMPLÉTER ».' : 'JSON valide.'; } catch (x) { $('#gen-note').textContent = 'JSON à corriger : ' + x.message; } }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'gen-type') { st.genType = t.value; generate(); render(); }
  if (t.dataset.set) { st.settings[t.dataset.set] = t.type === 'checkbox' ? t.checked : t.value.trim(); await store.setSettings(st.settings); theme(); }
});
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
function theme() { const t = st.settings.theme; if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; }

// Suit l'onglet actif, y compris dans les applications monopage
let lastUrl = '';
const follow = (tab, delay) => { if (!tab?.active) return; lastUrl = tab.url; run(delay); };
chrome.tabs.onUpdated.addListener((id, info, tab) => { if (!tab.active) return; if (info.status === 'complete' || (info.url && info.url.split('#')[0] !== lastUrl.split('#')[0])) follow(tab, info.status === 'complete' ? 500 : 1500); });
chrome.tabs.onActivated.addListener(async ({ tabId, windowId }) => { try { const w = await chrome.windows.getCurrent(); if (w.id === windowId) follow(await chrome.tabs.get(tabId), 250); } catch { /* onglet fermé */ } });

st.settings = await store.settings(); theme();
st.history = await store.history();
select('resume'); run();
ai.models().then(m => { st.models = m; if (m.length && ['outils', 'contenu'].includes(st.tab)) render(); });
globalThis.SA_STATE = () => st;
