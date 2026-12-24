// Tout ce qui passe par le réseau. Rien n'est envoyé à un service tiers sans clic.
import { parseRobots, isAllowed } from './robots.js';
import { auditSchema } from './schema.js';
import { parseDirectives } from './rules.js';
const T = globalThis.SA_TEXT;

export async function get(url, { timeout = 12000, limit = 6e6, ...opt } = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), timeout);
  try {
    const r = await fetch(url, { credentials: 'omit', cache: 'no-store', redirect: 'follow', ...opt, signal: c.signal });
    const headers = Object.fromEntries(r.headers.entries());
    const type = headers['content-type'] || '';
    let text = '';
    if (opt.method !== 'HEAD') {
      const buf = await r.arrayBuffer();
      const charset = (type.match(/charset=["']?([\w-]+)/i) || [])[1] || (new TextDecoder('latin1').decode(buf.slice(0, 2048)).match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
      let dec; try { dec = new TextDecoder(charset); } catch { dec = new TextDecoder(); }
      text = dec.decode(buf.slice(0, limit));
    }
    return { ok: r.ok, status: r.status, headers, text, type, finalUrl: r.url, redirected: r.redirected };
  } catch (e) { return { ok: false, status: 0, headers: {}, text: '', type: '', finalUrl: url, error: e.name === 'AbortError' ? 'délai dépassé' : 'injoignable' }; }
  finally { clearTimeout(t); }
}

// Lit un document HTML brut, comme un robot sans JavaScript
export function readHtml(html, url) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const base = doc.querySelector('base[href]')?.getAttribute('href');
  const root = base ? new URL(base, url).href : url;
  const abs = u => { try { return new URL(u, root).href; } catch { return ''; } };
  const meta = k => T.clean((doc.querySelector(`meta[name="${k}" i]`) || doc.querySelector(`meta[property="${k}" i]`))?.getAttribute('content'));
  const jsonld = [...doc.querySelectorAll('script[type="application/ld+json" i]')].map(s => { try { return { data: JSON.parse(s.textContent) }; } catch (e) { return { error: e.message }; } });
  const links = [...doc.querySelectorAll('a[href]')].map(a => abs(a.getAttribute('href'))).filter(u => /^https?:/.test(u));
  const imgs = [...doc.querySelectorAll('img')];
  const canonical = doc.querySelector('link[rel~="canonical" i]')?.getAttribute('href');
  const h1 = T.clean(doc.querySelector('h1')?.textContent), title = T.clean(doc.querySelector('head title, title')?.textContent), lang = doc.documentElement.lang || '';
  const robots = meta('robots') || meta('googlebot');
  const blocks = doc.body ? T.blocks(doc.body) : [];
  return { title, description: meta('description'), h1, h1Count: doc.querySelectorAll('h1').length, canonical: canonical ? abs(canonical) : '', robots, lang, og: meta('og:image'), links, images: imgs.length, noAlt: imgs.filter(i => !i.hasAttribute('alt')).length, jsonld, blocks, words: T.mainBlocks(blocks).reduce((a, b) => a + T.words(b.text).length, 0) };
}

// Part du texte affiché déjà présente dans le HTML envoyé par le serveur
export function compareRaw(page, res) {
  if (!res.status) return { failed: `La page n’a pas pu être relue (${res.error})` };
  if (res.status >= 400) return { failed: `Le serveur répond ${res.status} sans session`, status: res.status };
  if (res.type && !/html/i.test(res.type)) return { failed: `Ce n’est pas une page HTML (${res.type})` };
  const raw = readHtml(res.text, res.finalUrl);
  const hay = T.compact(raw.blocks.map(b => b.text).join(' '));
  let seen = 0, total = 0; const missing = [];
  for (const b of T.mainBlocks(page.blocks)) {
    // Comparaison par tranches de six mots : un petit ajout de script ne fait pas perdre tout le paragraphe
    const w = T.words(b.text); if (w.length < 3) continue;
    total += w.length;
    let hit = 0;
    if (hay.includes(T.compact(b.text))) hit = w.length;
    else for (let i = 0; i < w.length; i += 6) { const part = w.slice(i, i + 6); if (T.compact(part.join('')).length > 5 && hay.includes(T.compact(part.join('')))) hit += part.length; }
    seen += hit;
    if (hit < w.length / 2) missing.push(b.text);
  }
  missing.sort((a, b) => b.length - a.length);
  return { share: total ? seen / total : 1, missing: missing.slice(0, 40), words: raw.words, title: raw.title, h1: raw.h1, canonical: raw.canonical, og: raw.og, robots: raw.robots, types: auditSchema(raw.jsonld).types, links: raw.links.length, text: raw.blocks.map(b => b.text).join('\n').slice(0, 20000), size: res.text.length };
}

export async function loadRobots(origin) {
  const r = await get(origin + '/robots.txt', { timeout: 8000, limit: 5e5 });
  const isHtml = r.ok && /^\s*<(?:!doctype|html)/i.test(r.text);
  const parsed = parseRobots(r.ok && !isHtml ? r.text : '');
  return { ...parsed, status: r.status, isHtml, text: r.ok && !isHtml ? r.text.slice(0, 40000) : '' };
}

async function readXml(url) {
  const r = await get(url, { timeout: 12000, limit: 5e7 });
  if (!r.ok) return null;
  let text = r.text;
  if (/\.gz(?:$|\?)/.test(url) && !text.trimStart().startsWith('<')) {
    try { const b = await (await fetch(url, { credentials: 'omit' })).blob(); text = await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).text(); } catch { return null; }
  }
  if (!/<(?:\w+:)?(?:urlset|sitemapindex)/i.test(text)) return null;
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const locs = tag => [...doc.getElementsByTagName('*')].filter(e => e.localName === tag).map(e => { const kid = n => [...e.children].find(c => c.localName === n)?.textContent.trim(); return { loc: kid('loc'), lastmod: kid('lastmod') || '' }; }).filter(e => e.loc);
  return { urls: locs('url'), maps: locs('sitemap').map(s => s.loc) };
}
export async function loadSitemap(origin, robots, { maxMaps = 8 } = {}) {
  const tries = robots.sitemaps.length ? robots.sitemaps : ['/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml', '/sitemap-index.xml'].map(p => origin + p);
  const urls = new Map(); let source = null, maps = 0, partial = false;
  const queue = [...tries], done = new Set();
  while (queue.length) {
    const u = queue.shift(); if (done.has(u)) continue; done.add(u);
    if (maps >= maxMaps) { partial = true; break; }
    let x = null; try { x = await readXml(new URL(u, origin).href); } catch { /* plan suivant */ }
    if (!x) continue;
    source ||= u; maps++;
    x.urls.forEach(e => urls.set(e.loc, e.lastmod));
    queue.unshift(...x.maps);
    if (!robots.sitemaps.length) for (let i = queue.length - 1; i >= 0; i--) if (tries.includes(queue[i])) queue.splice(i, 1);
  }
  return { found: !!source, url: source, total: urls.size, partial, urls: [...urls].map(([loc, lastmod]) => ({ loc, lastmod })) };
}
const key = u => { try { const x = new URL(u); return x.host.replace(/^www\./, '') + x.pathname.replace(/\/$/, '') + x.search; } catch { return u; } };
export const inSitemap = (map, ...urls) => !map.found || (map.partial && !map.urls.some(e => urls.some(u => u && key(u) === key(e.loc)))) ? null : map.urls.some(e => urls.some(u => u && key(u) === key(e.loc)));

// File d'attente : quelques requêtes à la fois, arrêt possible
export async function pool(items, size, fn, signal) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length && !signal?.aborted) { const k = i++; await fn(items[k], k); } }));
}
export async function checkLinks(urls, onStep, signal) {
  const results = [];
  await pool(urls, 6, async url => {
    let r = await get(url, { method: 'HEAD', timeout: 9000 });
    if (!r.ok) r = await get(url, { timeout: 12000, limit: 1 });
    // 401, 403, 429 et 999 : le site refuse les robots, le lien marche sans doute pour un visiteur
    const state = r.ok ? (r.redirected && key(r.finalUrl) !== key(url) ? 'moved' : 'ok') : [0, 401, 403, 405, 406, 429, 451, 503, 999].includes(r.status) ? 'unsure' : 'dead';
    results.push({ url, status: r.status, state, to: r.redirected ? r.finalUrl : '' });
    onStep?.(results.length, urls.length);
  }, signal);
  return { done: true, results };
}

// ---- Audit du site ----
export async function crawl({ start, max, robots, sitemap, onPage, signal }) {
  const host = new URL(start).host.replace(/^www\./, '');
  const SKIP = /\.(?:pdf|jpe?g|png|webp|avif|gif|svg|ico|zip|mp4|mp3|css|js|xml|json|woff2?|docx?|xlsx?)(?:$|\?)/i;
  const good = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.host.replace(/^www\./, '') === host && !SKIP.test(x.pathname) && !/\/(?:wp-admin|wp-login|logout|deconnexion|cart|panier|checkout)(?:\/|\.|$)|[?&](?:add-to-cart|replytocom)=/i.test(x.pathname + x.search); } catch { return false; } };
  const canon = u => { const x = new URL(u); x.hash = ''; return x.href; };
  const queue = [], known = new Map(), pages = [], inbound = new Map();
  const push = (u, from, depth) => { if (!good(u)) return; const c = canon(u), k = key(c); if (from) inbound.set(k, (inbound.get(k) || new Set()).add(from)); if (known.has(k)) return; known.set(k, c); queue.push({ url: c, depth, from }); };
  push(start, null, 0);
  const fromMap = (sitemap?.urls || []).map(e => e.loc).filter(good);
  let active = 0, taken = 0;
  await new Promise(resolve => {
    const next = () => {
      if (signal?.aborted || (taken >= max || !queue.length) && !active) {
        if (!signal?.aborted && taken < max && fromMap.length) { while (fromMap.length && queue.length < 20) push(fromMap.shift(), null, null); if (queue.length) return next(); }
        return resolve();
      }
      while (active < 4 && queue.length && taken < max) {
        const job = queue.shift();
        const rule = isAllowed(robots, 'Googlebot', job.url);
        taken++; active++;
        (async () => {
          if (!rule.allowed) { const p = { url: job.url, depth: job.depth, from: job.from, status: null, error: 'bloquée par robots.txt', to: '', blocked: true, html: false }; pages.push(p); onPage?.(p, pages.length, known.size); return; }
          const r = await get(job.url, { timeout: 15000 });
          const page = { url: job.url, depth: job.depth, from: job.from, status: r.status, error: r.error || '', to: r.redirected && key(r.finalUrl) !== key(job.url) ? r.finalUrl : '', blocked: false };
          if (r.ok && /html/i.test(r.type)) {
            const h = readHtml(r.text, r.finalUrl), dir = parseDirectives(h.robots, r.headers['x-robots-tag']);
            Object.assign(page, { html: true, title: h.title, description: h.description, h1: h.h1, h1Count: h.h1Count, canonical: h.canonical, noindex: dir.noindex, words: h.words, images: h.images, noAlt: h.noAlt, lang: h.lang, types: auditSchema(h.jsonld).types, size: r.text.length, hash: T.compact(T.mainBlocks(h.blocks).map(b => b.text).join(' ')).slice(0, 4000) });
            if (!dir.nofollow) new Set(h.links).forEach(l => push(l, r.finalUrl, (job.depth ?? 0) + 1));
          } else page.html = false;
          pages.push(page); onPage?.(page, pages.length, known.size);
        })().finally(() => { active--; next(); });
      }
    };
    signal?.addEventListener('abort', () => resolve(), { once: true });
    next();
  });
  pages.forEach(p => { p.inbound = inbound.get(key(p.url))?.size || 0; });
  return { pages, known: known.size, inMap: sitemap?.total || 0 };
}
export function siteIssues(pages, sitemap) {
  const ok = pages.filter(p => p.html && !p.to), idx = ok.filter(p => !p.noindex && !p.blocked && (!p.canonical || key(p.canonical) === key(p.url)));
  const same = f => { const m = new Map(); idx.forEach(p => { const k = p[f]; if (k && k.length > 5) m.set(k, [...(m.get(k) || []), p]); }); return [...m].filter(([, v]) => v.length > 1); };
  const res = [];
  const add = (id, status, title, list, fix) => { if (list.length) res.push({ id, status, title, fix, urls: list.map(p => typeof p === 'string' ? { url: p } : { url: p.url, note: p.note || '' }) }); };
  add('err', 'fail', 'Pages en erreur', pages.filter(p => !p.blocked && (!p.status || p.status >= 400)).map(p => ({ url: p.url, note: `${p.status || p.error}${p.from ? ', liée depuis ' + new URL(p.from).pathname : ''}` })), 'Corrigez les liens qui mènent à ces adresses, ou redirigez-les.');
  add('title0', 'fail', 'Pages sans titre', idx.filter(p => !p.title), 'Écrivez un titre propre à chaque page.');
  add('title2', 'warn', 'Titres identiques', same('title').flatMap(([t, v]) => v.map(p => ({ url: p.url, note: t }))), 'Donnez à chaque page un titre qui la distingue.');
  add('desc0', 'warn', 'Pages sans description', idx.filter(p => !p.description), 'Écrivez une description pour les pages qui comptent.');
  add('desc2', 'warn', 'Descriptions identiques', same('description').flatMap(([t, v]) => v.map(p => ({ url: p.url, note: t.slice(0, 90) }))), 'Adaptez la description à chaque page.');
  add('h1', 'warn', 'Pages sans H1 dans le HTML', idx.filter(p => !p.h1), 'Ajoutez un H1, présent sans JavaScript.');
  add('dup', 'warn', 'Contenus identiques', same('hash').flatMap(([, v]) => v), 'Fusionnez ces pages ou désignez l’originale avec une canonical.');
  add('js', 'warn', 'Presque pas de texte sans JavaScript', idx.filter(p => p.words < 40).map(p => ({ url: p.url, note: `${p.words} mots` })), 'Activez le rendu côté serveur : la plupart des robots IA n’exécutent pas JavaScript.');
  add('alt', 'warn', 'Images sans attribut alt', idx.filter(p => p.noAlt).map(p => ({ url: p.url, note: `${p.noAlt} sur ${p.images}` })), 'Décrivez les images utiles, mettez alt="" aux autres.');
  add('noindex', 'info', 'Pages en noindex', ok.filter(p => p.noindex), 'Vérifiez que c’est voulu.');
  add('blocked', 'info', 'Bloquées par robots.txt, non lues', pages.filter(p => p.blocked), 'Vérifiez que c’est voulu.');
  const map = new Set((sitemap?.urls || []).map(e => key(e.loc)));
  if (map.size) {
    add('map-no', 'warn', 'Dans le sitemap, mais pas indexables', pages.filter(p => map.has(key(p.url)) && (p.noindex || p.to || p.status >= 400 || p.blocked)).map(p => ({ url: p.url, note: p.noindex ? 'noindex' : p.to ? 'redirigée' : p.blocked ? 'bloquée par robots.txt' : String(p.status) })), 'Retirez du sitemap les pages qui ne doivent pas être indexées.');
    if (!sitemap.partial) add('map-miss', 'info', 'Indexables, mais absentes du sitemap', idx.filter(p => !map.has(key(p.url))), 'Ajoutez-les au sitemap.');
  }
  add('orphan', 'warn', 'Pages sans lien vers elles', idx.filter(p => p.depth == null && !p.inbound), 'Reliez-les depuis le menu ou une page proche. Seules les pages parcourues comptent.');
  add('redir', 'info', 'Liens internes redirigés', pages.filter(p => p.to).map(p => ({ url: p.url, note: 'vers ' + p.to })), 'Pointez directement vers l’adresse finale.');
  return res;
}

// ---- PageSpeed (API Google, sur demande) ----
export async function pagespeed(url, apiKey) {
  const run = async strategy => {
    const q = new URLSearchParams({ url, strategy, locale: 'fr' }); ['performance', 'accessibility', 'best-practices', 'seo'].forEach(c => q.append('category', c)); if (apiKey) q.set('key', apiKey);
    const r = await get('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?' + q, { timeout: 100000, limit: 3e7 });
    let j; try { j = JSON.parse(r.text); } catch { return { error: r.error || 'réponse illisible' }; }
    if (j.error) return { error: j.error.code === 429 ? 'Quota Google atteint. Ajoutez votre clé dans les réglages.' : j.error.message };
    return parsePsi(j);
  };
  const [mobile, desktop] = await Promise.all([run('mobile'), run('desktop')]);
  return { mobile, desktop, at: Date.now() };
}
export function parsePsi(j) {
  const l = j.lighthouseResult, a = l.audits;
  const fieldOf = e => { const m = e?.metrics; if (!m) return null; const p = k => m[k]?.percentile ?? null; const cls = p('CUMULATIVE_LAYOUT_SHIFT_SCORE'); return { lcp: p('LARGEST_CONTENTFUL_PAINT_MS'), inp: p('INTERACTION_TO_NEXT_PAINT'), cls: cls == null ? null : cls / 100, fcp: p('FIRST_CONTENTFUL_PAINT_MS'), ttfb: p('EXPERIMENTAL_TIME_TO_FIRST_BYTE'), origin: !!e.origin_fallback }; };
  let field = fieldOf(j.loadingExperience);
  if (!field?.lcp) { const o = fieldOf(j.originLoadingExperience); if (o?.lcp) field = { ...o, origin: true }; }
  const num = k => a[k]?.numericValue ?? null;
  const items = Object.values(a).filter(x => x.score != null && x.score < 0.9 && !/^(?:first-contentful-paint|largest-contentful-paint|total-blocking-time|cumulative-layout-shift|speed-index|interactive|max-potential-fid)$/.test(x.id) && (/insight$/.test(x.id) || x.metricSavings || x.details?.overallSavingsMs || x.details?.overallSavingsBytes));
  const gain = x => Math.max(0, ...Object.values(x.metricSavings || {}).filter(v => v > 1)) + (x.details?.overallSavingsMs || 0);
  const strip = s => String(s || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/`/g, '');
  const mark = k => l.categories[k]?.score == null ? null : Math.round(l.categories[k].score * 100);
  return { cats: { accessibility: mark('accessibility'), practices: mark('best-practices'), seo: mark('seo') }, version: l.lighthouseVersion, score: l.categories.performance.score == null ? null : Math.round(l.categories.performance.score * 100), lab: { fcp: num('first-contentful-paint'), lcp: num('largest-contentful-paint'), tbt: num('total-blocking-time'), cls: num('cumulative-layout-shift'), si: num('speed-index') }, weight: num('total-byte-weight'), field: field?.lcp || field?.cls != null ? field : null, tips: items.sort((x, y) => gain(y) - gain(x)).slice(0, 10).map(x => ({ id: x.id, title: strip(x.title), value: strip(x.displayValue), text: strip(x.description), items: (x.details?.items || []).flatMap(i => i.items || [i]).map(i => i.url || i.entity || i.node?.nodeLabel || '').filter(v => typeof v === 'string' && v).slice(0, 4) })) };
}

// ---- Nouveautés de Google Search depuis la dernière relecture des critères (sur demande) ----
export function parseUpdates(xml, since) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml'), text = (e, k) => e.getElementsByTagName(k)[0]?.textContent.trim() || '';
  return [...doc.getElementsByTagName('item')].map(e => ({ title: text(e, 'title').replace(/\s+/g, ' '), url: text(e, 'link'), at: Date.parse(text(e, 'pubDate')) })).filter(e => e.title && e.at > since && /^https:\/\/developers\.google\.com\//.test(e.url));
}
export async function updates(since) {
  const r = await get('https://developers.google.com/search/updates/search_docs_updates.rss', { timeout: 12000 });
  return r.ok ? { items: parseUpdates(r.text, since) } : { error: `Google ne répond pas (${r.status || r.error}).` };
}

// ---- Nom de domaine (RDAP, sur demande) ----
export async function rdap(host) {
  const parts = host.split('.');
  const two = /^(?:co|com|org|net|gov|ac|edu)\.[a-z]{2}$/.test(parts.slice(-2).join('.')) ? 3 : 2;
  const domain = parts.slice(-two).join('.');
  const direct = { ch: 'https://rdap.nic.ch/domain/', li: 'https://rdap.nic.li/domain/' }[parts.at(-1)];
  const r = await get((direct || 'https://rdap.org/domain/') + domain, { timeout: 12000, headers: { Accept: 'application/rdap+json' } });
  if (!r.ok) return { domain, error: r.status === 404 ? 'Aucune fiche publique pour ce domaine.' : `Le registre ne répond pas (${r.status || r.error}).` };
  let j; try { j = JSON.parse(r.text); } catch { return { domain, error: 'Réponse illisible.' }; }
  const ev = k => j.events?.find(e => e.eventAction === k)?.eventDate || '';
  const reg = j.entities?.find(e => e.roles?.includes('registrar'));
  return { domain, created: ev('registration'), expires: ev('expiration'), changed: ev('last changed'), registrar: reg?.vcardArray?.[1]?.find(v => v[0] === 'fn')?.[3] || reg?.handle || '', ns: (j.nameservers || []).map(x => x.ldhName).filter(Boolean).slice(0, 6), dnssec: j.secureDNS?.delegationSigned ?? null };
}
