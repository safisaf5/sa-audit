// Injecté dans la page active. Relève des faits, sans juger : les règles sont dans core/rules.js.
(async () => {
  const T = globalThis.SA_TEXT;
  const { clean, words } = T;
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const abs = u => { try { return new URL(u, document.baseURI).href; } catch { return ''; } };
  const meta = n => clean((document.querySelector(`meta[name="${n}" i]`) || document.querySelector(`meta[property="${n}" i]`))?.content);
  const attempt = (fn, dflt) => { try { return fn(); } catch (e) { return dflt; } };
  const seen = el => el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: false }) : el.offsetParent !== null;
  const els = {}; // éléments à montrer sur la page, relus par overlay.js
  globalThis.__saEls = els;
  const mark = (kind, el) => { (els[kind] ||= []).push(el); return els[kind].length - 1; };
  const VH = innerHeight, VW = innerWidth;
  const top = el => { const r = el.getBoundingClientRect(); return { top: r.top + scrollY, w: Math.round(r.width), h: Math.round(r.height) }; };

  // ---- Texte ----
  const blocks = T.blocks(document.body, true);
  const main = T.mainBlocks(blocks);
  const langAttr = clean(document.documentElement.lang);
  const mainText = main.map(b => b.text).join('\n');

  // ---- Titres ----
  const headings = $$('h1,h2,h3,h4,h5,h6').map(h => {
    const text = T.blocks(h, true).map(b => b.text).join(' ') || clean(h.getAttribute('aria-label')) || clean($$('img[alt]', h).map(i => i.alt).join(' '));
    return { level: +h.tagName[1], text: text.slice(0, 200), visible: seen(h), ref: mark('headings', h) };
  });

  // ---- Images ----
  const images = $$('img').slice(0, 400).map(img => {
    const p = top(img), hasAlt = img.hasAttribute('alt');
    const link = img.closest('a[href],button');
    const named = link && (clean(link.textContent) || link.getAttribute('aria-label') || link.title);
    const hidden = !!img.closest('[aria-hidden="true"]') || /^(presentation|none)$/.test(img.getAttribute('role') || '');
    const alt = hasAlt ? clean(img.getAttribute('alt')) : null;
    const pixel = img.naturalWidth > 0 && img.naturalWidth <= 2;
    const o = { src: (img.currentSrc || img.src || '').slice(0, 1000), alt, hidden, pixel, nw: img.naturalWidth, nh: img.naturalHeight, dw: p.w, dh: p.h, lazy: img.loading === 'lazy', prio: img.getAttribute('fetchpriority') === 'high', dims: (img.hasAttribute('width') && img.hasAttribute('height')) || /aspect-ratio/.test(img.getAttribute('style') || '') || getComputedStyle(img).aspectRatio.includes('/'), first: p.top < VH && p.w > 0 && p.h > 0 && seen(img), broken: img.complete && !img.naturalWidth && !!img.getAttribute('src') && !/^data:|\.svg/i.test(img.src), inLink: !!link && !named };
    o.noAlt = !hidden && !pixel && !hasAlt && !img.getAttribute('aria-label') && p.w !== 1;
    if (!hasAlt && hidden) o.noAlt = false;
    o.emptyInLink = o.inLink && hasAlt && !alt && !hidden;
    o.ref = o.noAlt ? mark('alt', img) : null;
    if (o.broken) mark('broken', img);
    return o;
  });

  // ---- Liens ----
  const nameOf = el => clean(el.getAttribute('aria-label')) || clean((el.getAttribute('aria-labelledby') || '').split(/\s+/).map(i => i && document.getElementById(i)?.textContent).filter(Boolean).join(' ')) || clean(el.innerText || el.textContent) || clean($$('img[alt],svg[aria-label]', el).map(i => i.getAttribute('alt') || i.getAttribute('aria-label')).join(' ')) || clean($$('svg title', el).map(t => t.textContent).join(' ')) || clean(el.title);
  const region = el => {
    if (el.closest('nav,[role="navigation"]')) return 'nav';
    if (el.closest('footer,[role="contentinfo"]') && !el.closest('article')) return 'footer';
    if (el.closest('header,[role="banner"]') && !el.closest('main,article')) return 'header';
    return 'main';
  };
  const siteHost = location.hostname.replace(/^www\./, '');
  const rawLinks = $$('a[href]');
  const links = [];
  let placeholders = 0, crawlable = 0;
  rawLinks.forEach(a => {
    const attr = a.getAttribute('href') || '';
    if (/^\s*javascript:/i.test(attr) || attr.trim() === '#' || attr === '') { placeholders++; mark('placeholder', a); return; }
    const url = abs(attr);
    if (!/^https?:/.test(url)) return;
    crawlable++;
    if (links.length >= 1200) return;
    const h = attempt(() => new URL(url).hostname.replace(/^www\./, ''), '');
    const rel = (a.rel || '').toLowerCase();
    const name = nameOf(a);
    const o = { url, text: name.slice(0, 140), internal: h === siteHost, region: region(a), nofollow: /nofollow/.test(rel), sponsored: /sponsored/.test(rel), ugc: /ugc/.test(rel), blank: a.target === '_blank', anchor: url.split('#')[0] === location.href.split('#')[0] && url.includes('#') };
    if (!name && seen(a) && !a.closest('[aria-hidden="true"]')) { o.noName = true; mark('noname', a); }
    if (!o.internal) mark('external', a);
    if (o.nofollow) mark('nofollow', a);
    links.push(o);
  });
  const clickSpans = $$('[onclick]:not(a):not(button):not(input)').filter(e => /location|href/.test(e.getAttribute('onclick'))).length;

  // ---- Données structurées ----
  const jsonld = $$('script[type="application/ld+json" i]').slice(0, 40).map(s => {
    try { return { data: JSON.parse(s.textContent.trim().replace(/^<!--|-->$/g, '')) }; } catch (e) { return { error: e.message.slice(0, 140) }; }
  });
  const micro = [...new Set($$('[itemtype]').map(e => (e.getAttribute('itemtype') || '').split('/').pop()).filter(Boolean))].slice(0, 20);

  // ---- Dates ----
  const ld = JSON.stringify(jsonld);
  const pick = re => (ld.match(re) || [])[1] || '';
  const timeEls = $$('time[datetime]').map(t => t.getAttribute('datetime')).filter(d => !isNaN(Date.parse(d)));
  const dateText = attempt(() => (mainText.match(/(?:mis(?:e)? à jour|modifié|publié|updated|published|aktualisiert|veröffentlicht|aggiornato|actualizado)[^\n]{0,20}?(\d{1,2}[./ ]\s?(?:\d{1,2}|[\p{L}]{3,10})\.?[./ ]\s?\d{4}|[\p{L}]{3,10} \d{1,2}, \d{4}|\d{4}-\d{2}-\d{2})/iu) || [])[0], '');
  const dates = {
    published: pick(/"datePublished":"([^"]+)"/) || meta('article:published_time') || '',
    modified: pick(/"dateModified":"([^"]+)"/) || meta('article:modified_time') || meta('og:updated_time') || '',
    visible: clean(dateText || '') || (timeEls.length ? timeEls[0] : ''), lastModified: document.lastModified
  };

  // ---- Coordonnées, prix, réseaux ----
  const phones = [...new Set($$('a[href^="tel:"]').map(a => clean(decodeURIComponent(a.getAttribute('href').slice(4)))))].slice(0, 5);
  const emails = [...new Set($$('a[href^="mailto:"]').map(a => a.getAttribute('href').slice(7).split('?')[0]).filter(Boolean))].slice(0, 5);
  const bodyText = blocks.filter(b => b.region !== 'cookie').map(b => b.text).join('\n');
  const phoneText = (bodyText.match(/(?<!\d)(?:\+|00)[1-9]\d{0,2}[\s.\-]?(?:\(0\))?[\s.\-]?\d{2}(?:[\s.\-]?\d{2,3}){3}\b|\b0[1-9]\d[\s.]\d{3}[\s.]\d{2}[\s.]\d{2}\b/) || [])[0] || '';
  const prices = [];
  const reP = /(?:(CHF|Fr\.|EUR|€|\$|£)\s?(\d{1,3}(?:['’ ]\d{3})*(?:[.,]\d{1,2})?)|(\d{1,3}(?:['’ ]\d{3})*(?:[.,]\d{1,2})?)\s?(CHF|francs|EUR|€|\$|£))/g;
  for (const m of mainText.matchAll(reP)) { if (prices.length >= 30) break; prices.push({ amount: (m[2] || m[3]).replace(/['’ ]/g, '').replace(',', '.'), currency: { 'Fr.': 'CHF', francs: 'CHF', '€': 'EUR', $: 'USD', '£': 'GBP' }[m[1] || m[4]] || m[1] || m[4] }); }
  const NETS = { Facebook: /^(?:www\.|m\.)?facebook\.com$/, Instagram: /^(?:www\.)?instagram\.com$/, LinkedIn: /(?:^|\.)linkedin\.com$/, YouTube: /^(?:www\.)?youtube\.com$/, TikTok: /^(?:www\.)?tiktok\.com$/, X: /^(?:www\.)?(?:x|twitter)\.com$/, Pinterest: /(?:^|\.)pinterest\.\w+$/, GitHub: /^github\.com$/, Threads: /^(?:www\.)?threads\.(?:net|com)$/, Bluesky: /^bsky\.app$/, WhatsApp: /^(?:wa\.me|api\.whatsapp\.com)$/, 'Google Maps': /^(?:maps\.app\.goo\.gl|maps\.google\.\w+|g\.page)$/, TripAdvisor: /tripadvisor\.\w+$/ };
  const social = {};
  links.filter(l => !l.internal).forEach(l => attempt(() => { const u = new URL(l.url); if (/\/(?:share|sharer|intent|shareArticle)/.test(u.pathname)) return; for (const [k, re] of Object.entries(NETS)) if (!social[k] && re.test(u.hostname) && u.pathname.length > 1) social[k] = l.url; }));

  // ---- Ce qu'une IA peut reprendre : faits, définitions, comparaisons, étapes ----
  const sentences = main.filter(b => words(b.text).length >= 6).flatMap(b => b.text.split(/(?<=[.!?…])\s+/));
  const isNumber = s => /\d/.test(s) && /(?:\d[\d'’ .,]*\s?(?:%|‰|km|m²|m2|kg|g|cm|mm|ans?|jours?|heures?|min(?:utes?)?|mois|semaines?|personnes?|clients?|CHF|€|EUR|\$|£|millions?|milliards?|years?|days?|hours?|people|users|Jahre|Tage|Stunden)\b|\b(?:19|20)\d{2}\b|[$€£]\s?\d)/i.test(s);
  const evidence = {
    figures: sentences.filter(isNumber).map(s => s.slice(0, 180)),
    definitions: sentences.filter(s => /^[\p{Lu}«"“][^,.;:]{1,60}\s(?:est|sont|désigne|consiste|signifie|is|are|means|refers to|ist|sind|bezeichnet|è|sono|es|son)\s(?:un|une|le|la|les|des|l[’']|a|an|the|ein|eine|der|die|das|il|lo|una|el)\b/iu.test(s) && words(s).length >= 7).map(s => s.slice(0, 180)),
    tables: $$('table').filter(t => t.rows?.length > 1 && t.querySelector('th')).length,
    lists: $$('ul,ol').filter(l => l.children.length >= 3 && region(l) === 'main').length,
    steps: $$('ol').filter(l => l.children.length >= 3 && region(l) === 'main').length,
    questions: headings.filter(h => /\?\s*$/.test(h.text)).map(h => h.text).concat($$('summary,dt').map(e => clean(e.textContent)).filter(t => /\?\s*$/.test(t))).slice(0, 30),
    quotes: $$('blockquote').length
  };
  // Première réponse : le premier vrai paragraphe après le H1
  const h1i = main.findIndex(b => b.tag === 'H1');
  const intro = main.slice(Math.max(0, h1i)).find(b => /^(P|DIV|SECTION|BODY|MAIN)$/.test(b.tag) && words(b.text).length >= 12)?.text || '';

  // ---- Accessibilité et mobile ----
  const ctx = attempt(() => { const c = document.createElement('canvas'); c.width = c.height = 1; return c.getContext('2d', { willReadFrequently: true }); }, null);
  const cache = new Map();
  const rgba = c => {
    if (cache.has(c)) return cache.get(c);
    let v; const m = c.match(/^rgba?\((\d+(?:\.\d+)?), (\d+(?:\.\d+)?), (\d+(?:\.\d+)?)(?:, ([\d.]+))?\)$/);
    if (m) v = [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]];
    else if (ctx) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; v = [d[0], d[1], d[2], d[3] / 255]; } else v = [0, 0, 0, 1];
    cache.set(c, v); return v;
  };
  const over = (a, b) => { const k = a[3]; return [0, 1, 2].map(i => a[i] * k + b[i] * (1 - k)).concat(1); };
  const lum = c => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const background = el => { // null si une image, un dégradé ou un calque rend le fond inconnu
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== 'none' || s.mixBlendMode !== 'normal' || parseFloat(s.opacity) < 1) return null;
      const c = rgba(s.backgroundColor);
      if (c[3] > 0) { layers.push(c); if (c[3] === 1) return layers.reverse().reduce((b, l) => over(l, b), [255, 255, 255, 1]); }
      if (/^(absolute|fixed)$/.test(s.position) && !layers.length) return null;
    }
    return layers.reverse().reduce((b, l) => over(l, b), [255, 255, 255, 1]);
  };
  const contrast = { tested: 0, unknown: 0, fails: [] };
  const hex = c => '#' + c.slice(0, 3).map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
  const styleSeen = new Set();
  for (const el of $$('p,h1,h2,h3,h4,h5,h6,a,li,span,button,label,td,th,dt,dd,small,strong,figcaption,summary')) {
    if (contrast.tested >= 400) break;
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim().length > 1);
    if (!own || !seen(el) || el.closest('[disabled],[aria-disabled="true"],[aria-hidden="true"]')) continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const s = getComputedStyle(el), bg = background(el);
    if (!bg || s.webkitTextFillColor !== s.color || (s.webkitBackgroundClip || '').includes('text')) { contrast.unknown++; continue; }
    const fg = over(rgba(s.color), bg), a = lum(fg), b = lum(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const px = parseFloat(s.fontSize), large = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700), need = large ? 3 : 4.5;
    contrast.tested++;
    if (ratio < 1.12 && words(el.textContent).length >= 6) { contrast.invisible = (contrast.invisible || 0) + 1; mark('invisible', el); }
    if (ratio < need - 0.005) {
      mark('contrast', el);
      const key = hex(fg) + hex(bg) + need;
      const known = contrast.fails.find(f => f.key === key);
      if (known) known.count++; else contrast.fails.push({ key, text: clean(el.textContent).slice(0, 60), ratio: +ratio.toFixed(2), need, fg: hex(fg), bg: hex(bg), px: Math.round(px), count: 1 });
    }
  }
  contrast.count = contrast.fails.reduce((a, f) => a + f.count, 0);
  contrast.fails.sort((a, b) => b.count - a.count); contrast.fails.length = Math.min(contrast.fails.length, 25);
  const fields = $$('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]),select,textarea').filter(seen);
  const unlabeled = fields.filter(f => !(f.labels?.length && clean(f.labels[0].textContent)) && !f.getAttribute('aria-label') && !f.getAttribute('aria-labelledby') && !f.title);
  unlabeled.forEach(f => mark('labels', f));
  const nameless = $$('button,[role="button"]').filter(b => seen(b) && !nameOf(b) && !b.value); nameless.forEach(b => mark('buttons', b));
  const targets = $$('a[href],button,input:not([type=hidden]),select,[role="button"]').filter(seen);
  const small = targets.filter(e => { const r = e.getBoundingClientRect(); if (!r.width || (r.width >= 24 && r.height >= 24) || r.width <= 1) return false; if (e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.closest('p,li,td,dd')) return false; return true; });
  small.forEach(e => mark('targets', e));
  const vp = meta('viewport');
  const a11y = { contrast, fields: fields.length, unlabeled: unlabeled.length, nameless: nameless.length, small: small.length, targets: targets.length, main: !!document.querySelector('main,[role="main"]'), zoomBlocked: /user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*1(?:\.0*)?(?:\D|$)/i.test(vp), overflow: document.documentElement.scrollWidth > VW + 4, iframesNoTitle: $$('iframe').filter(f => seen(f) && !f.title && f.getBoundingClientRect().width > 10).length };

  // Champs sur la personne : l'attribut autocomplete permet le remplissage automatique (WCAG 1.3.5)
  const PERSON = /(?:^|[^a-z])(?:e-?mail|courriel|phone|t[ée]l(?:[ée]phone)?|first-?_?name|last-?_?name|pr[ée]nom|address|adresse|postal|zip|npa)(?:$|[^a-z])/i;
  const noAuto = fields.filter(f => f.tagName === 'INPUT' && /^(?:text|email|tel|)$/.test(f.getAttribute('type') || '') && !f.autocomplete && (/^(?:email|tel)$/.test(f.type) || PERSON.test(`${f.name} ${f.id}`)) && !f.closest('[role=search]'));
  noAuto.forEach(f => mark('autofill', f));
  const FOCUS = 'a[href],button:not([disabled]),input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]';
  const ghost = [...new Set($$('[aria-hidden="true"]').flatMap(z => [...(z.matches(FOCUS) ? [z] : []), ...$$(FOCUS, z)]))].filter(e => seen(e) && e.tabIndex >= 0 && !e.closest('[inert]'));
  ghost.forEach(e => mark('ghost', e));
  const frames = $$('iframe').filter(f => seen(f) && !f.title && !f.getAttribute('aria-label') && f.getBoundingClientRect().width > 10 && !f.closest('[aria-hidden="true"]'));
  frames.forEach(f => mark('frames', f));
  // Zones cliquables qui ne sont ni un lien ni un bouton : un clavier, un lecteur d'écran ou un agent les ignore
  const REAL = 'a,button,input,select,textarea,label,summary,option,video,audio,iframe,[role],[tabindex],[contenteditable]';
  const fake = $$('div,span,li,img,svg,td').slice(0, 6000).filter(e => {
    if (getComputedStyle(e).cursor !== 'pointer' || e.closest(REAL.replace('[role]', '[role="button"],[role="link"],[role="tab"],[role="option"],[role="menuitem"]')) || e.querySelector(REAL)) return false;
    if (e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer') return false;
    const r = e.getBoundingClientRect(); return r.width >= 8 && r.height >= 8 && seen(e);
  });
  fake.forEach(e => mark('fake', e));
  // Fenêtre qui recouvre la page : quinze points de l'écran, combien tombent sur un même calque fixe ?
  const layers = new Map(), heart = document.querySelector('main,[role="main"],h1');
  for (const x of [0.2, 0.5, 0.8]) for (const y of [0.15, 0.32, 0.5, 0.68, 0.85]) {
    for (let e = document.elementFromPoint(VW * x, VH * y); e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      if (e.tagName !== 'DIALOG' && getComputedStyle(e).position !== 'fixed') continue;
      if (!(heart && e.contains(heart))) layers.set(e, (layers.get(e) || 0) + 1);
      break;
    }
  }
  const [layer, hits] = [...layers].sort((a, b) => b[1] - a[1])[0] || [null, 0];
  const layerText = layer ? (layer.innerText || '').slice(0, 600) : '';
  const veil = hits >= 8 ? { share: Math.round(hits / 15 * 100), cookie: /cookie|consent|cmp|didomi|onetrust|axeptio|usercentrics|gdpr|rgpd/i.test(`${layer.id} ${layer.className} ${layerText}`), age: /\b(?:16|18|21)\s?(?:ans|years|jahre)\b/i.test(layerText) } : null;
  if (veil) mark('veil', layer);
  const vids = $$('video').filter(seen);
  const byline = !!document.querySelector('[rel~="author"],[itemprop="author"],[class*="byline" i],[class*="author" i],[class*="auteur" i],[data-testid*="author" i]') || /(?:^|\s)(?:[Pp]ar|[Bb]y|[Vv]on|[Dd]i|[Pp]or|[Tt]exte)\s*:?\s+\p{Lu}[\p{L}'’-]+\s+\p{Lu}/u.test(mainText.slice(0, 1800));
  const bgImages = $$('main *,article *,section,section *').slice(0, 4000).filter(e => {
    const s = getComputedStyle(e).backgroundImage; if (!s.includes('url(') || /url\(["']?data:|\.svg/.test(s) || e.getAttribute('aria-label')) return false;
    const r = e.getBoundingClientRect(); return r.width > 300 && r.height > 180 && seen(e);
  }).length;
  const web = {
    icons: $$('link[rel~="icon" i],link[rel="apple-touch-icon" i],link[rel="apple-touch-icon-precomposed" i]').map(l => ({ url: abs(l.getAttribute('href') || '').slice(0, 300), type: l.type || '', sizes: l.getAttribute('sizes') || '' })).filter(i => i.url),
    noAuto: noAuto.length, ghost: ghost.length, frames: frames.length, tabindex: $$('[tabindex]').filter(e => e.tabIndex > 0 && seen(e)).length, fake: fake.length, veil, byline, bgImages,
    noCaptions: vids.filter(v => !v.muted && !v.querySelector('track[kind="captions"],track[kind="subtitles"],track:not([kind])')).length,
    moving: vids.filter(v => v.autoplay && !v.controls && (v.duration > 5 || v.loop)).length,
    tools: $$('form[toolname][tooldescription]').map(f => f.getAttribute('toolname')).slice(0, 10),
    privacy: rawLinks.some(a => /confidentialit|protection des donn|données personnelles|privacy|datenschutz|privacidad|riservatezza/i.test(`${a.textContent} ${a.getAttribute('href')}`)),
    hashRoute: /^#!?\//.test(location.hash),
    big: performance.getEntriesByType('resource').filter(r => /^(?:script|link|css)$/.test(r.initiatorType) && r.decodedBodySize > 2097152).map(r => ({ url: r.name.slice(0, 300), size: r.decodedBodySize })).slice(0, 5)
  };

  // ---- Vitesse mesurée dans cet onglet ----
  const observe = type => new Promise(res => { const out = []; try { const o = new PerformanceObserver(l => out.push(...l.getEntries())); o.observe({ type, buffered: true }); setTimeout(() => { o.disconnect(); res(out); }, 120); } catch { res(out); } });
  const [lcpE, clsE] = await Promise.all([observe('largest-contentful-paint'), observe('layout-shift')]);
  const nav = performance.getEntriesByType('navigation')[0];
  const lcpLast = lcpE[lcpE.length - 1];
  const describe = el => !el ? '' : `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
  if (lcpLast?.element) mark('lcp', lcpLast.element);
  const kinds = { script: 0, css: 0, img: 0, font: 0, media: 0, autre: 0 }, third = {};
  let bytes = 0, hiddenSize = 0, reqs = 0;
  performance.getEntriesByType('resource').forEach(r => {
    reqs++;
    const size = r.encodedBodySize || r.transferSize || 0; if (!size) hiddenSize++;
    bytes += size;
    const u = attempt(() => new URL(r.name), null); if (!u) return;
    const p = u.pathname.toLowerCase();
    const k = /\.(?:woff2?|ttf|otf)$/.test(p) ? 'font' : /\.(?:png|jpe?g|webp|avif|gif|svg|ico)$/.test(p) || r.initiatorType === 'img' ? 'img' : /\.css$/.test(p) ? 'css' : r.initiatorType === 'script' || /\.m?js$/.test(p) ? 'script' : /\.(?:mp4|webm|mp3|m3u8)$/.test(p) ? 'media' : 'autre';
    kinds[k] += size;
    if (u.hostname && !u.hostname.replace(/^www\./, '').endsWith(siteHost)) { const t = third[u.hostname] ||= { host: u.hostname, reqs: 0, bytes: 0 }; t.reqs++; t.bytes += size; }
  });
  let depth = 0; (function d(e, n) { if (n > depth) depth = n; if (n < 80) for (const c of e.children) d(c, n + 1); })(document.documentElement, 1);
  const perf = {
    ttfb: nav ? Math.round(nav.responseStart - nav.startTime) : null, fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0) || null,
    lcp: lcpLast ? Math.round(lcpLast.startTime) : null, lcpEl: describe(lcpLast?.element), lcpUrl: lcpLast?.url || '', lcpLazy: !!(lcpLast?.element?.loading === 'lazy'),
    cls: +clsE.filter(e => !e.hadRecentInput).reduce((a, e) => a + e.value, 0).toFixed(3), load: nav?.loadEventEnd ? Math.round(nav.loadEventEnd) : null, protocol: nav?.nextHopProtocol || '', html: nav?.decodedBodySize || 0, status: nav?.responseStatus || null,
    reqs, bytes, hiddenSize, kinds, third: Object.values(third).sort((a, b) => b.bytes - a.bytes || b.reqs - a.reqs).slice(0, 25), nodes: document.getElementsByTagName('*').length, depth,
    blocking: $$('head script[src]:not([async]):not([defer]):not([type="module"])').length
  };

  // ---- Technologies : signatures écrites pour SA Audit ----
  const srcs = $$('script[src],link[href],img[src]').map(e => e.src || e.href || '').join('\n');
  const gen = meta('generator');
  const q = s => !!document.querySelector(s);
  const TECH = [
    ['WordPress', 'CMS', /\/wp-(?:content|includes)\//.test(srcs) || /wordpress/i.test(gen)], ['WooCommerce', 'Boutique', /\/plugins\/woocommerce\//.test(srcs) || q('body.woocommerce')], ['Elementor', 'Constructeur', /\/plugins\/elementor/.test(srcs) || q('.elementor')], ['Divi', 'Constructeur', /\/themes\/Divi/i.test(srcs)], ['Yoast SEO', 'SEO', q('script.yoast-schema-graph')], ['Rank Math', 'SEO', q('script.rank-math-schema,script.rank-math-schema-pro')], ['WPML', 'Langues', /sitepress-multilingual/.test(srcs)],
    ['Shopify', 'Boutique', /cdn\.shopify\.com/.test(srcs)], ['PrestaShop', 'Boutique', /prestashop/i.test(gen) || q('body#index #_desktop_logo')], ['Magento', 'Boutique', /\/static\/version\d+\/frontend\//.test(srcs)], ['Wix', 'CMS', /static\.(?:wixstatic|parastorage)\.com/.test(srcs) || /wix/i.test(gen)], ['Squarespace', 'CMS', /squarespace(?:-cdn)?\.com/.test(srcs) || /squarespace/i.test(gen)], ['Webflow', 'CMS', q('html[data-wf-site]')], ['Framer', 'CMS', /framerusercontent\.com/.test(srcs)], ['Drupal', 'CMS', /drupal/i.test(gen) || /\/sites\/default\/files\//.test(srcs)], ['Joomla', 'CMS', /joomla/i.test(gen)], ['TYPO3', 'CMS', /typo3/i.test(gen) || /\/typo3(?:conf|temp)\//.test(srcs)], ['Ghost', 'CMS', /^ghost/i.test(gen)], ['Jimdo', 'CMS', /jimdo/i.test(srcs + gen)], ['HubSpot', 'Marketing', /\.hs-(?:scripts|analytics|banner)\.|hsforms/.test(srcs)], ['Lovable', 'Création par IA', /lovable|gptengineer/i.test(srcs + gen) || /lovable/i.test(meta('author'))],
    ['Next.js', 'Framework', /\/_next\/static\//.test(srcs) || q('#__NEXT_DATA__')], ['Nuxt', 'Framework', /\/_nuxt\//.test(srcs) || q('#__nuxt')], ['Astro', 'Framework', q('astro-island') || /^astro/i.test(gen) || /\/_astro\//.test(srcs)], ['Gatsby', 'Framework', q('#___gatsby')], ['Angular', 'Framework', q('[ng-version]')], ['SvelteKit', 'Framework', q('[data-sveltekit-preload-data]') || /\/_app\/immutable\//.test(srcs)], ['Vite', 'Outil', /\/assets\/index-[\w-]{8}\.js/.test(srcs)], ['Laravel Livewire', 'Framework', q('[wire\\:id]')], ['Vue', 'Framework', $$('body *').slice(0, 400).some(e => e.getAttributeNames().some(n => n.startsWith('data-v-')))], ['Tailwind CSS', 'Style', $$('[class*="md:"],[class*="lg:"]').length > 5], ['Bootstrap', 'Style', /bootstrap(?:\.bundle)?(?:\.min)?\.(?:css|js)/.test(srcs)], ['jQuery', 'Bibliothèque', /jquery(?:[-.]\d[\d.]*)?(?:\.slim)?(?:\.min)?\.js/.test(srcs)],
    ['Google Tag Manager', 'Mesure', /googletagmanager\.com\/gtm/.test(srcs)], ['Google Analytics', 'Mesure', /googletagmanager\.com\/gtag|google-analytics\.com/.test(srcs)], ['Matomo', 'Mesure', /matomo|piwik/.test(srcs)], ['Plausible', 'Mesure', /plausible\.io/.test(srcs)], ['Hotjar', 'Mesure', /hotjar\.com/.test(srcs)], ['Microsoft Clarity', 'Mesure', /clarity\.ms/.test(srcs)], ['Pixel Meta', 'Publicité', /connect\.facebook\.net/.test(srcs)], ['Google Ads', 'Publicité', /googleadservices|doubleclick/.test(srcs)],
    ['reCAPTCHA', 'Sécurité', /recaptcha/.test(srcs)], ['Cloudflare Turnstile', 'Sécurité', /challenges\.cloudflare\.com/.test(srcs)], ['Stripe', 'Paiement', /js\.stripe\.com/.test(srcs)], ['Google Fonts', 'Polices', /fonts\.(?:googleapis|gstatic)\.com/.test(srcs)], ['Adobe Fonts', 'Polices', /use\.typekit\.net/.test(srcs)], ['Google Maps', 'Carte', /maps\.google(?:apis)?\.com/.test(srcs) || q('iframe[src*="google.com/maps"]')], ['Cookiebot', 'Consentement', /cookiebot\.com/.test(srcs)], ['OneTrust', 'Consentement', /onetrust|cookielaw/.test(srcs)], ['Axeptio', 'Consentement', /axept\.io/.test(srcs)]
  ].filter(t => t[2]).map(([name, cat]) => ({ name, cat }));

  // ---- Style : polices et couleurs ----
  const fonts = {}, colors = {};
  $$('h1,h2,h3,p,a,li,button,span').filter(seen).slice(0, 300).forEach(e => { const s = getComputedStyle(e); const f = s.fontFamily.split(',')[0].replace(/["']/g, '').trim(); fonts[f] = (fonts[f] || 0) + 1; [s.color, s.backgroundColor].forEach(c => { const v = rgba(c); if (v[3] > 0.5) { const h = hex(v); colors[h] = (colors[h] || 0) + 1; } }); });
  const rank = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));

  // ---- Conversion ----
  const forms = $$('form').filter(seen).map(f => ({ fields: $$('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=checkbox]):not([type=radio]),select,textarea', f).filter(seen).length, search: !!f.querySelector('input[type=search],[role=search]') || f.getAttribute('role') === 'search' || /search|recherche|suche/i.test(f.action + f.className) }));
  const ACTION = /réserv|command|achet|panier|contact|appel|devis|inscri|essai|essayer|commenc|télécharg|rendez-vous|abonn|rejoin|découvr|demand|book|order|buy|cart|call|quote|sign up|start|try|download|subscribe|get |shop|bestell|kauf|kontakt|termin|anfrag|prenot|acquist|contatt|reserv|compr/i;
  const actions = $$('a[href],button,[role="button"],input[type=submit]').filter(e => { if (!seen(e)) return false; const n = nameOf(e) || e.value || ''; if (!n || n.length > 50 || e.closest('[class*="cookie" i],[class*="consent" i],[id*="cookie" i],[id*="consent" i]')) return false; const s = getComputedStyle(e), full = rgba(s.backgroundColor)[3] > 0.5 && e.getBoundingClientRect().height >= 32 && n.length > 4 && !e.hasAttribute('aria-expanded'); return ACTION.test(n) ? e.tagName !== 'A' || full || parseFloat(s.borderTopWidth) > 0 || /^tel:/.test(e.getAttribute('href') || '') : full; }).map(e => ({ text: (nameOf(e) || e.value).slice(0, 50), first: top(e).top < VH }));

  const canon = $$('link[rel~="canonical" i]').map(l => ({ raw: l.getAttribute('href') || '', url: abs(l.getAttribute('href') || ''), head: !!l.closest('head') }));
  const ogOf = p => meta('og:' + p);
  const videos = $$('video,iframe[src*="youtube"],iframe[src*="youtu.be"],iframe[src*="vimeo"],lite-youtube').map(v => ({ src: v.src || v.querySelector('source')?.src || '', kind: v.tagName.toLowerCase(), auto: !!v.autoplay && !!v.muted }));
  const bodyClass = document.body.className;
  const ldTypes = [...ld.matchAll(/"@type":"?\[?"?([A-Za-z]+)/g)].map(m => m[1]);
  let type = 'page';
  if (location.pathname === '/' || /^\/(?:[a-z]{2}(?:-[a-z]{2})?)\/?$/i.test(location.pathname) || /\bhome\b/.test(bodyClass)) type = 'accueil';
  else if (ldTypes.some(t => /^(?:Product|ProductGroup)$/.test(t)) && q('[name="add"],[class*="add-to-cart" i],[class*="addtocart" i],button[class*="cart" i],form[action*="cart"]') || ogOf('type') === 'product') type = 'produit';
  else if (ldTypes.some(t => /Article|BlogPosting/.test(t)) || ogOf('type') === 'article') type = 'article';

  return {
    challenge: /challenges\.cloudflare\.com|\/cdn-cgi\/challenge-platform|captcha-delivery\.com/.test(srcs) && words(mainText).length < 120 && document.querySelectorAll('a[href]').length < 6,
    v: 3, at: Date.now(),
    meta: {
      url: location.href, origin: location.origin, host: location.host, https: location.protocol === 'https:', title: clean(document.title), titles: $$('head title').length, description: meta('description'), descriptions: $$('meta[name="description" i]').length, robots: meta('robots'), googlebot: meta('googlebot'), author: meta('author'), generator: gen, keywords: meta('keywords'), lang: langAttr, charset: document.characterSet, viewport: vp, theme: meta('theme-color'),
      canonical: canon[0]?.url || '', canonicals: canon, icon: abs(document.querySelector('link[rel~="icon" i]')?.getAttribute('href') || '') || '', manifest: q('link[rel="manifest"]'), rss: q('link[type="application/rss+xml"],link[type="application/atom+xml"]'), refresh: document.querySelector('meta[http-equiv="refresh" i]')?.content || '',
      og: { title: ogOf('title'), description: ogOf('description'), image: ogOf('image') && abs(ogOf('image')), url: ogOf('url'), type: ogOf('type'), site_name: ogOf('site_name'), locale: ogOf('locale'), width: +ogOf('image:width') || 0, height: +ogOf('image:height') || 0 },
      twitter: { card: meta('twitter:card'), title: meta('twitter:title'), image: meta('twitter:image') },
      hreflang: $$('link[rel="alternate"][hreflang]').map(l => ({ lang: l.getAttribute('hreflang'), url: abs(l.getAttribute('href') || '') })).slice(0, 200), nosnippet: $$('[data-nosnippet]').length
    },
    type, blocks: blocks.slice(0, 3000).map(b => ({ ...b, text: b.text.slice(0, 1500) })), words: words(mainText).length, allWords: words(bodyText).length, intro: intro.slice(0, 500), headings, images, imageCount: document.images.length,
    links, linkCount: crawlable, placeholders, clickSpans, jsonld, micro, dates, contact: { phones, emails, phoneText, address: q('address,[itemprop="address"]') || /"streetAddress"/.test(ld) }, prices, social, evidence, a11y, web, perf, tech: TECH, fonts: rank(fonts, 8), colors: rank(colors, 12), forms, actions, videos,
    mixed: location.protocol === 'https:' ? $$('img[src^="http:"],script[src^="http:"],iframe[src^="http:"],link[rel="stylesheet"][href^="http:"],video[src^="http:"],source[src^="http:"]').map(e => e.src || e.href).slice(0, 20) : [],
    iframes: $$('iframe').length, noscript: $$('noscript').length, counts: Object.fromEntries(Object.entries(els).map(([k, v]) => [k, v.length]))
  };
})();
