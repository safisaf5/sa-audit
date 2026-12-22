// Lecture du texte d'une page, partagée entre la page ouverte et le HTML brut.
// Chargé comme script classique (page et panneau) ou importé par les tests.
globalThis.SA_TEXT = (() => {
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME', 'CANVAS', 'VIDEO', 'AUDIO', 'OBJECT', 'SELECT', 'MATH', 'HEAD']);
  const BLOCK = new Set(['ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'BODY', 'BR', 'DD', 'DETAILS', 'DIV', 'DL', 'DT', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'SUMMARY', 'TABLE', 'TBODY', 'TD', 'TFOOT', 'TH', 'THEAD', 'TR', 'UL']);
  const COOKIE = /cookie|consent|onetrust|didomi|axeptio|usercentrics|gdpr|rgpd/i;
  const clean = s => String(s || '').replace(/[\s\u00a0\u200b]+/g, ' ').trim();
  const words = s => (clean(s).match(/[\p{L}\p{N}]+(?:['’\-.][\p{L}\p{N}]+)*/gu) || []);
  // Forme compacte : insensible aux espaces, à la ponctuation et à la casse
  const compact = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

  function regionOf(el, current) {
    const role = el.getAttribute('role') || '';
    const tag = el.tagName;
    if (current === 'cookie') return current;
    const ident = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''}`;
    if (tag !== 'BODY' && tag !== 'HTML' && tag !== 'MAIN' && tag !== 'ARTICLE' && ident.length < 300 && COOKIE.test(ident)) return 'cookie';
    if (tag === 'MAIN' || tag === 'ARTICLE' || role === 'main') return 'main';
    if (tag === 'NAV' || role === 'navigation') return 'nav';
    if (tag === 'FOOTER' || role === 'contentinfo') return current === 'main' && !el.closest('body > footer') && el.closest('article, main') ? 'main' : 'footer';
    if (tag === 'HEADER' || role === 'banner') return el.closest('article, main, section, [role="main"]') ? current : 'header';
    if (tag === 'ASIDE' || role === 'complementary') return 'aside';
    return current;
  }

  // Découpe le document en blocs de texte { tag, text, region }
  function blocks(root, live = false) {
    const out = [];
    let buf = '', bufTag = 'DIV', bufRegion = 'body';
    const flush = () => { const t = clean(buf); if (t) out.push({ tag: bufTag, text: t, region: bufRegion }); buf = ''; };
    const inlineBreaks = el => {
      if (!live) return false;
      const d = getComputedStyle(el).display;
      return d !== 'inline' && d !== 'contents' && d !== 'inline-block' && d !== 'none' && d !== 'inline-flex';
    };
    (function walk(node, tag, region) {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          if (!buf.trim()) { bufTag = tag; bufRegion = region; }
          buf += child.nodeValue;
        } else if (child.nodeType === 1) {
          const name = child.tagName.toUpperCase();
          // Un robot sans JavaScript lit le contenu de <noscript>
          const skip = SKIP.has(name) && (live || name !== 'NOSCRIPT');
          if (skip || child.getAttribute('aria-hidden') === 'true') { if (skip) buf += ' '; continue; }
          const isBlock = BLOCK.has(name) || inlineBreaks(child);
          if (isBlock) flush();
          const reg = regionOf(child, region);
          const nextTag = BLOCK.has(name) && name !== 'BR' ? (name === 'DIV' || name === 'SECTION') && /^(LI|TD|TH|DD|DT|BLOCKQUOTE|H\d)$/.test(tag) ? tag : name : tag;
          if (live && child.shadowRoot) walk(child.shadowRoot, nextTag, reg);
          walk(child, nextTag, reg);
          if (isBlock) flush();
        }
      }
    })(root, 'BODY', 'body');
    flush();
    return out;
  }
  const isMain = b => b.region === 'main' || b.region === 'body';
  // S'il existe un <main> ou <article>, lui seul compte comme contenu principal
  function mainBlocks(list) {
    const inMain = list.filter(b => b.region === 'main');
    const n = inMain.reduce((a, b) => a + words(b.text).length, 0);
    const all = list.filter(isMain);
    const total = all.reduce((a, b) => a + words(b.text).length, 0);
    return n > total * 0.5 ? inMain : all;
  }

  function syllables(w, lang) {
    const s = w.toLowerCase().normalize('NFC');
    let n = (s.match(/[aeiouyàâäáãéèêëïîíìôöóòõùûüúÿæœ]+/g) || []).length;
    if (n > 1 && lang === 'fr' && /(?:e|es|ent)$/.test(s) && !/[éèê]/.test(s.slice(-2))) n--;
    if (n > 1 && lang === 'en' && /[^aeiouyl]e$/.test(s)) n--;
    return Math.max(1, n);
  }
  // Formule de Flesch adaptée à chaque langue
  const FLESCH = {
    fr: { name: 'Flesch adapté au français (Kandel-Moles)', f: (p, s) => 207 - 1.015 * p - 73.6 * s },
    en: { name: 'Flesch Reading Ease', f: (p, s) => 206.835 - 1.015 * p - 84.6 * s },
    de: { name: 'Flesch adapté à l’allemand (Amstad)', f: (p, s) => 180 - p - 58.5 * s },
    es: { name: 'Fernández-Huerta', f: (p, s) => 206.84 - 1.02 * p - 60 * s },
    it: { name: 'Flesch-Vacca', f: (p, s) => 217 - 1.3 * p - 60 * s }
  };
  function readability(list, lang) {
    const key = (lang || '').slice(0, 2).toLowerCase();
    const formula = FLESCH[key];
    // Seules les vraies phrases comptent : ni menus, ni titres, ni libellés
    const prose = list.filter(b => /^(P|LI|DD|BLOCKQUOTE|TD|DIV|BODY|ARTICLE|SECTION|MAIN)$/.test(b.tag) && words(b.text).length >= 8 && /[.!?…:]/.test(b.text));
    const sentences = prose.flatMap(b => b.text.split(/(?<=[.!?…])\s+(?=[\p{Lu}\p{N}«"“])/u)).filter(s => words(s).length >= 3);
    const all = sentences.flatMap(words);
    if (all.length < 60 || sentences.length < 4 || !formula) return { ok: false, lang: key, sentences: sentences.length };
    const perSentence = all.length / sentences.length;
    const perWord = all.reduce((a, w) => a + syllables(w, key), 0) / all.length;
    const score = Math.max(0, Math.min(100, Math.round(formula.f(perSentence, perWord))));
    const long = sentences.filter(s => words(s).length > 30).sort((a, b) => words(b).length - words(a).length);
    return { ok: true, lang: key, method: formula.name, score, sentences: sentences.length, perSentence: +perSentence.toFixed(1), longCount: long.length, longest: long.slice(0, 5).map(s => s.slice(0, 260)) };
  }

  const STOP = new Set((
    'the a an and or but in on at to for of with by from is are was were be been being have has had do does did will would could should may might must can this that these those it its as if then than so such no not only same into also very just about after again all any because before between both each few get he her here him his how me more most my new now off once one our out over she some still too up us use we what when where which while who why you your i they them their there ' +
    'le la les un une des de du et en est que qui dans pour sur avec ce cette ces son sa ses leur leurs nous vous ils elles par plus pas au aux ou où mais donc car ne se si tout tous toute toutes bien fait votre vos notre nos mon ma mes ton ta tes il elle on je tu te lui eux ai as ont sont suis sommes êtes avons avez être avoir faire peut même aussi très peu trop ici dont sans sous entre vers chez après avant depuis pendant contre selon lors autre autres cet celui celle ceux comment quand quoi quel quelle non oui ni soit alors encore déjà toujours chaque plusieurs comme afin ainsi y à l d c j n s t m qu jusqu lorsqu puis était été sera cela ça vos fois ' +
    'der die das ein eine einen einer eines und ist von den dem mit auf für nicht sich als auch nach wie bei noch nur aus über hat sind wird oder aber wenn dass kann mehr sehr alle haben ihr ihre ihren wir sie ich uns hier zum zur vor bis durch im am an es werden unser unsere ' +
    'del los las una con por para como más pero sus sin sobre este esta esto todo todos cada puede desde hasta también ya el ella lo su al es son ' +
    'il lo gli i un uno di da in che per non sono come anche più della dello degli delle alla alle nel nella sul tra si è e o').split(' '));
  function terms(list, max = 12) {
    const res = { 1: new Map(), 2: new Map(), 3: new Map() };
    let total = 0;
    for (const b of list) {
      const w = (b.text.toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) || []);
      total += w.length;
      for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= w.length; i++) {
        const g = w.slice(i, i + n);
        if (STOP.has(g[0]) || STOP.has(g[n - 1]) || g[0].length < 2 || g[n - 1].length < 2) continue;
        if (g.every(x => /^\d+$/.test(x)) || (n === 1 && g[0].length < 3)) continue;
        const k = g.join(' ');
        res[n].set(k, (res[n].get(k) || 0) + 1);
      }
    }
    const top = n => [...res[n]].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, max).map(([term, count]) => ({ term, count }));
    return { total, one: top(1), two: top(2), three: top(3) };
  }
  return { clean, words, compact, blocks, mainBlocks, readability, terms, syllables };
})();
