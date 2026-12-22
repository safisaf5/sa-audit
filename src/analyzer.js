// SA Audit, analyse SEO & GEO de la page
// This script is INJECTED into the active page via chrome.scripting.executeScript
// It returns a structured analysis object.
// Enhanced with advanced SEO/GEO/CRO analysis.

(function saAuditAnalyze() {
  // ---------- SAFE EXECUTION HELPER ----------
  function safe(fn) {
    try { return fn(); } catch (e) { console.warn('SA Audit, erreur d\'analyse :', e.message); return null; }
  }

  const url = location.href;
  const origin = location.origin;
  const host = location.host;
  const protocol = location.protocol;
  const pathname = location.pathname.toLowerCase();

  // ---------- CACHED HELPERS (avoid repeated DOM traversals) ----------
  let _cachedBodyText = null;
  function getBodyText() {
    if (_cachedBodyText === null) {
      _cachedBodyText = document.body ? (document.body.innerText || '') : '';
    }
    return _cachedBodyText;
  }

  let _cachedOuterHTML = null;
  function getOuterHTML() {
    if (_cachedOuterHTML === null) {
      _cachedOuterHTML = document.documentElement.outerHTML;
    }
    return _cachedOuterHTML;
  }

  function extractMainContentText() {
    if (!document.body) return '';
    const bodyClone = document.body.cloneNode(true);
    const excludeSelectors = [
      'header', 'footer', 'nav', 'aside',
      '[role="banner"]', '[role="navigation"]', '[role="complementary"]', '[role="contentinfo"]',
      '.header', '.footer', '.nav', '.navigation', '.sidebar', '.menu',
      '.breadcrumb', '.breadcrumbs', '.cookie-banner', '.cookie-notice',
      '.advertisement', '.ads', '.social-share', '.social-links', '.social-icons',
      '.comments', '.widget', '.widgets', '.sitemap', '.footer-links',
      '.footer-menu', '.footer-nav', '.mega-menu', '.dropdown-menu',
      '#header', '#footer', '#sidebar', '#nav', '#menu',
      'script', 'style', 'noscript', 'svg', 'iframe'
    ];
    excludeSelectors.forEach(sel => {
      try { bodyClone.querySelectorAll(sel).forEach(el => el.remove()); } catch(e) {}
    });
    // Try to find main content container
    let mainEl = bodyClone.querySelector('main, article, [role="main"], [class*="content"], [id*="content"]');
    if (!mainEl) mainEl = bodyClone;
    return (mainEl.innerText || mainEl.textContent || '').replace(/\s+/g, ' ').trim();
  }

  // ---------- META & TITLE ----------
  const title = document.title || '';
  const metaTag = (name) => document.querySelector(`meta[name="${name}"]`)?.content || '';
  const propTag = (prop) => document.querySelector(`meta[property="${prop}"]`)?.content || '';
  const linkTag = (rel) => document.querySelector(`link[rel="${rel}"]`)?.href || '';

  const description = metaTag('description');
  const metaKeywords = metaTag('keywords');
  const robots = metaTag('robots');
  const viewport = metaTag('viewport');
  const author = metaTag('author');
  const canonical = linkTag('canonical');
  const language = document.documentElement.lang || '';

  const og = {
    title: propTag('og:title'),
    description: propTag('og:description'),
    image: propTag('og:image'),
    url: propTag('og:url'),
    type: propTag('og:type'),
    site_name: propTag('og:site_name')
  };
  const twitter = {
    card: metaTag('twitter:card'),
    title: metaTag('twitter:title'),
    description: metaTag('twitter:description'),
    image: metaTag('twitter:image'),
    site: metaTag('twitter:site')
  };

  // hreflang
  const hreflangs = Array.from(document.querySelectorAll('link[rel="alternate"][hreflang]'))
    .map(l => ({ lang: l.getAttribute('hreflang'), href: l.href }));

  // ---------- HEADINGS ----------
  const headings = { h1: [], h2: [], h3: [], h4: [], h5: [], h6: [] };
  for (let i = 1; i <= 6; i++) {
    document.querySelectorAll('h' + i).forEach(h => {
      const txt = (h.textContent || '').trim().replace(/\s+/g, ' ');
      if (txt) headings['h' + i].push(txt);
    });
  }
  const headingTotal = Object.values(headings).reduce((a, b) => a + b.length, 0);

  // Heading order check
  const headingOrder = [];
  document.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(h => {
    headingOrder.push({ level: parseInt(h.tagName.substring(1)), text: (h.textContent || '').trim().slice(0, 120) });
  });
  let headingSkips = 0;
  for (let i = 1; i < headingOrder.length; i++) {
    if (headingOrder[i].level - headingOrder[i - 1].level > 1) headingSkips++;
  }

  // ---------- IMAGES ----------
  const imgs = Array.from(document.querySelectorAll('img'));
  const imageData = imgs.slice(0, 50).map(img => {
    const rect = img.getBoundingClientRect();
    return {
      src: img.currentSrc || img.src || '',
      alt: img.alt || '',
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      displayedWidth: Math.round(rect.width),
      displayedHeight: Math.round(rect.height),
      loading: img.getAttribute('loading') || '',
      aboveFold: rect.top < window.innerHeight && rect.top > -rect.height,
      format: (img.currentSrc || img.src || '').split('.').pop().split('?')[0].toLowerCase()
    };
  });
  const imagesStats = {
    total: imgs.length,
    missingAlt: imgs.filter(i => !i.alt).length,
    withAlt: imgs.filter(i => i.alt).length,
    lazyAboveFold: imageData.filter(i => i.loading === 'lazy' && i.aboveFold).length,
    oversized: imageData.filter(i => i.width > 0 && i.displayedWidth > 0 && i.width > i.displayedWidth * 2).length,
    formats: imageData.reduce((acc, i) => { acc[i.format || 'unknown'] = (acc[i.format || 'unknown'] || 0) + 1; return acc; }, {}),
    modernFormats: imageData.filter(i => ['webp', 'avif'].includes(i.format)).length
  };

  // ---------- LINKS ----------
  const links = Array.from(document.querySelectorAll('a[href]'));
  const linkData = links.slice(0, 200).map(a => {
    const href = a.href;
    let isInternal = false;
    try { isInternal = new URL(href).host === host; } catch (e) {}
    const rel = (a.rel || '').toLowerCase();
    return {
      href,
      text: (a.textContent || '').trim().slice(0, 100),
      internal: isInternal,
      external: !isInternal,
      nofollow: rel.includes('nofollow'),
      sponsored: rel.includes('sponsored'),
      ugc: rel.includes('ugc'),
      target: a.target || '',
      hasText: !!(a.textContent || '').trim()
    };
  }).filter(l => l.href && !l.href.startsWith('javascript:') && !l.href.startsWith('mailto:') && !l.href.startsWith('tel:'));

  const linksStats = {
    total: linkData.length,
    internal: linkData.filter(l => l.internal).length,
    external: linkData.filter(l => l.external).length,
    nofollow: linkData.filter(l => l.nofollow).length,
    sponsored: linkData.filter(l => l.sponsored).length,
    ugc: linkData.filter(l => l.ugc).length,
    emptyAnchors: linkData.filter(l => !l.hasText).length,
    uniqueDomains: new Set(linkData.filter(l => l.external).map(l => { try { return new URL(l.href).host; } catch { return ''; } })).size
  };

  // Anchor diversity (top 10 anchors)
  const anchorMap = {};
  linkData.forEach(l => { if (l.text) anchorMap[l.text] = (anchorMap[l.text] || 0) + 1; });
  const topAnchors = Object.entries(anchorMap).sort((a, b) => b[1] - a[1]).slice(0, 10);

  // ---------- SCHEMA / STRUCTURED DATA ----------
  const ldJsonNodes = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
  const schemas = [];
  ldJsonNodes.forEach(s => {
    try {
      const data = JSON.parse(s.textContent);
      const arr = Array.isArray(data) ? data : [data];
      arr.forEach(item => {
        const type = item['@type'] || (item['@graph'] && 'graph');
        if (type) schemas.push({ type: Array.isArray(type) ? type.join(', ') : type, hasContext: !!item['@context'] });
        if (item['@graph']) {
          item['@graph'].forEach(g => { if (g['@type']) schemas.push({ type: g['@type'], hasContext: true, nested: true }); });
        }
      });
    } catch (e) { /* invalid JSON-LD */ }
  });

  const microdata = document.querySelectorAll('[itemscope]').length;
  const rdfa = document.querySelectorAll('[typeof], [property]').length;

  // ---------- TEXT CONTENT & READABILITY ----------
  const bodyClone = document.body.cloneNode(true);
  bodyClone.querySelectorAll('script, style, noscript, svg, nav, footer, header, aside').forEach(el => el.remove());
  const fullText = (bodyClone.innerText || bodyClone.textContent || '').replace(/\s+/g, ' ').trim();

  const words = fullText.split(/\s+/).filter(w => w.length > 0);
  const wordCount = words.length;
  const sentences = fullText.split(/[.!?]+(?=\s|$)/).filter(s => s.trim().length > 5);
  const sentenceCount = sentences.length;
  const avgSentenceLength = sentenceCount > 0 ? wordCount / sentenceCount : 0;

  // Syllable count approximation
  function countSyllables(word) {
    word = word.toLowerCase().replace(/[^a-zàâäéèêëïîôöùûüÿç]/g, '');
    if (!word) return 0;
    const m = word.match(/[aeiouyàâäéèêëïîôöùûüÿ]+/g);
    return m ? m.length : 1;
  }
  const totalSyllables = words.reduce((acc, w) => acc + countSyllables(w), 0);
  const avgSyllablesPerWord = wordCount > 0 ? totalSyllables / wordCount : 0;

  // Flesch reading ease
  const flesch = wordCount > 0 && sentenceCount > 0
    ? 206.835 - 1.015 * avgSentenceLength - 84.6 * avgSyllablesPerWord
    : 0;

  // Gunning Fog (approx)
  const complexWords = words.filter(w => countSyllables(w) >= 3).length;
  const complexRatio = wordCount > 0 ? complexWords / wordCount : 0;
  const gunningFog = 0.4 * (avgSentenceLength + 100 * complexRatio);

  // Readability score (0-100)
  const readabilityScore = Math.max(0, Math.min(100, Math.round(flesch)));

  // ================================================================
  // ADVANCED KEYWORDS ANALYSIS 
  // ================================================================
  const advancedKeywords = safe(function analyzeAdvancedKeywords() {
    const kwTitle = title.toLowerCase();
    const kwMetaDesc = description.toLowerCase();
    const kwUrl = (location.pathname + location.search).toLowerCase();
    const h1Texts = headings.h1.map(h => h.toLowerCase());
    const h2Texts = headings.h2.map(h => h.toLowerCase());
    const h3Texts = headings.h3.map(h => h.toLowerCase());
    const h4Texts = headings.h4.map(h => h.toLowerCase());
    const h5Texts = headings.h5.map(h => h.toLowerCase());
    const h6Texts = headings.h6.map(h => h.toLowerCase());
    const allSubHeadings = [...h2Texts, ...h3Texts, ...h4Texts, ...h5Texts, ...h6Texts];
    const allHeadings = [...h1Texts, ...allSubHeadings];
    const altTexts = imageData.map(img => (img.alt || '').toLowerCase()).filter(Boolean);

    // Extended stopwords (EN, FR, DE, ES, IT)
    const stopwords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
      'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
      'could', 'should', 'may', 'might', 'must', 'shall', 'can', 'this',
      'that', 'these', 'those', 'it', 'its', 'as', 'if', 'then', 'than',
      'so', 'such', 'no', 'not', 'only', 'own', 'same', 'into', 'also',
      'very', 'just', 'about', 'above', 'after', 'again', 'all', 'am',
      'any', 'because', 'before', 'below', 'between', 'both', 'each',
      'few', 'get', 'got', 'he', 'her', 'here', 'him', 'his', 'how',
      'me', 'more', 'most', 'my', 'new', 'now', 'off', 'old', 'once',
      'one', 'our', 'out', 'over', 'she', 'some', 'still', 'too', 'up',
      'us', 'use', 'way', 'we', 'what', 'when', 'where', 'which', 'while',
      'who', 'whom', 'why', 'you', 'your',
      // French
      'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'et', 'en', 'est',
      'que', 'qui', 'dans', 'pour', 'sur', 'avec', 'ce', 'cette', 'ces',
      'son', 'sa', 'ses', 'leur', 'leurs', 'nous', 'vous', 'ils', 'elles',
      'par', 'plus', 'pas', 'au', 'aux', 'ou', 'mais', 'donc', 'car',
      'ne', 'se', 'si', 'tout', 'tous', 'toute', 'toutes', 'bien', 'fait',
      'votre', 'vos', 'notre', 'nos', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes',
      'il', 'elle', 'on', 'je', 'tu', 'me', 'te', 'lui', 'eux',
      'ai', 'as', 'ont', 'sont', 'suis', 'sommes', 'etes', 'avons', 'avez',
      'etre', 'avoir', 'faire', 'dit', 'va', 'vont', 'peut', 'doit',
      'meme', 'aussi', 'tres', 'peu', 'trop', 'assez', 'ici',
      'dont', 'sans', 'sous', 'entre', 'vers', 'chez', 'apres', 'avant',
      'depuis', 'pendant', 'contre', 'selon', 'lors', 'jusque',
      'autre', 'autres', 'cet', 'celui', 'celle', 'ceux', 'celles',
      'quoi', 'quel', 'quelle', 'quels', 'quelles', 'comment', 'quand',
      'non', 'oui', 'ni', 'soit', 'alors', 'encore', 'deja', 'toujours',
      'jamais', 'rien', 'chaque', 'quelque', 'plusieurs', 'certains',
      // German
      'der', 'die', 'das', 'ein', 'eine', 'und', 'ist', 'von', 'den',
      'dem', 'mit', 'auf', 'fur', 'für', 'nicht', 'sich', 'als', 'auch',
      'nach', 'wie', 'bei', 'noch', 'nur', 'aus', 'uber', 'über', 'hat', 'sind',
      'wird', 'oder', 'aber', 'wenn', 'dass', 'kann', 'mehr', 'sehr',
      'schon', 'immer', 'alle', 'dieser', 'jeder', 'wurde', 'haben',
      'mein', 'dein', 'sein', 'ihr', 'kein', 'wir', 'sie', 'ich',
      'mir', 'uns', 'hier', 'dort', 'zum', 'zur', 'vor', 'bis',
      'unter', 'zwischen', 'gegen', 'ohne', 'durch', 'warum', 'weil',
      'doch', 'dann', 'wann', 'gar', 'ganz', 'da', 'nun',
      // Spanish
      'del', 'los', 'las', 'una', 'con', 'por', 'para', 'como', 'mas', 'más',
      'pero', 'sus', 'sin', 'sobre', 'este', 'cuando', 'muy',
      'ser', 'hay', 'fue', 'tiene', 'esta', 'está', 'esto',
      'todo', 'todos', 'toda', 'todas', 'otro', 'otra', 'otros', 'otras',
      'cual', 'donde', 'quien', 'cada', 'puede', 'desde', 'hasta',
      'tambien', 'también', 'ya', 'antes', 'despues', 'después',
      'mismo', 'misma', 'nuestro', 'nuestra', 'vuestro', 'vuestra',
      'el', 'ella', 'ellos', 'ellas', 'nos', 'les', 'lo',
      'mi', 'tu', 'su', 'te',
      'algo', 'nada', 'mucho', 'poco', 'tan', 'eso', 'esa',
      // Italian
      'che', 'per', 'sono', 'come', 'anche', 'piu', 'più', 'sua', 'suo',
      'dal', 'nel', 'della', 'dello', 'degli', 'delle', 'alla', 'alle',
      'uno', 'tra', 'era', 'hanno', 'loro', 'stato', 'essere', 'fatto',
      'questo', 'questa', 'questi', 'queste', 'quello', 'quella',
      'cosa', 'dove', 'perche', 'perché', 'dopo', 'prima',
      'ancora', 'senza', 'solo', 'molto', 'altri', 'ogni', 'sempre',
      'mai', 'tutto', 'tutti', 'tutta', 'tutte', 'nostro', 'nostra',
      'quale', 'chi', 'cui', 'cioe', 'cioè', 'sia', 'poi', 'gia', 'già',
      'io', 'noi', 'voi', 'ci', 'vi'
    ]);

    const mainText = extractMainContentText();
    const bodyText = getBodyText();
    const kwWords = bodyText.split(/\s+/).filter(w => w.length > 0);
    const totalWordCount = kwWords.length;

    // Get first 100 words for first-paragraph analysis
    const firstParagraphWords = mainText.split(/\s+/).slice(0, 100).join(' ').toLowerCase();

    // ---- Bold & Italic text extraction ----
    function getTextFromElements(selectors) {
      const texts = [];
      try {
        document.querySelectorAll(selectors).forEach(el => {
          const t = (el.textContent || '').trim();
          if (t.length > 0) texts.push(t.toLowerCase());
        });
      } catch(e) {}
      return texts;
    }

    const boldTexts = getTextFromElements('strong, b');
    const italicTexts = getTextFromElements('em, i');

    // Also detect CSS bold/italic
    try {
      const contentElements = document.querySelectorAll('p, li, td, th, span, div, blockquote');
      contentElements.forEach(el => {
        if (el.children.length > 3) return;
        const style = window.getComputedStyle(el);
        const text = (el.textContent || '').trim().toLowerCase();
        if (!text || text.length > 200) return;
        if ((parseInt(style.fontWeight) >= 700 || style.fontWeight === 'bold') && !el.matches('strong, b, h1, h2, h3, h4, h5, h6')) {
          boldTexts.push(text);
        }
        if (style.fontStyle === 'italic' && !el.matches('em, i')) {
          italicTexts.push(text);
        }
      });
    } catch(e) {}

    const allBoldText = boldTexts.join(' ');
    const allItalicText = italicTexts.join(' ');

    // ---- N-gram extraction ----
    function extractNgrams(text, n) {
      const cleanWords = text.toLowerCase()
        .replace(/[^a-zàâäéèêëïîôùûüçñßöü0-9\s'-]/gi, ' ')
        .split(/\s+/)
        .filter(w => w.length > 1);
      const ngrams = {};
      for (let i = 0; i <= cleanWords.length - n; i++) {
        const gram = cleanWords.slice(i, i + n);
        if (n > 1 && (stopwords.has(gram[0]) || stopwords.has(gram[gram.length - 1]))) continue;
        if (gram.every(w => stopwords.has(w) || w.length <= 2)) continue;
        const key = gram.join(' ');
        ngrams[key] = (ngrams[key] || 0) + 1;
      }
      return ngrams;
    }

    // Extract 1-gram through 4-gram
    const unigrams = {};
    kwWords.forEach(word => {
      const w = word.toLowerCase().replace(/[^a-zàâäéèêëïîôùûüçñßöü0-9'-]/gi, '');
      if (w.length > 2 && !stopwords.has(w)) {
        unigrams[w] = (unigrams[w] || 0) + 1;
      }
    });

    const bigrams = extractNgrams(mainText, 2);
    const trigrams = extractNgrams(mainText, 3);
    const quadgrams = extractNgrams(mainText, 4);

    // Helper: check if a word/phrase appears in text (Unicode-aware)
    function containsWord(text, word) {
      if (!text || !word) return false;
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp('(?<![a-zA-Zàâäéèêëïîôùûüçñßöüáíóúãõ])' + escaped + '(?![a-zA-Zàâäéèêëïîôùûüçñßöüáíóúãõ])', 'i');
      return regex.test(text);
    }

    function countInTexts(texts, word) {
      return texts.filter(t => containsWord(t, word)).length;
    }

    // ---- Build unified keyword list ----
    function buildKeywordEntries(ngramMap, ngramSize) {
      return Object.entries(ngramMap)
        .filter(([, count]) => count >= 2)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 50)
        .map(([word, count]) => {
          const density = totalWordCount > 0 ? parseFloat(((count / totalWordCount) * 100).toFixed(2)) : 0;
          const inBold = boldTexts.filter(t => containsWord(t, word)).length;
          const inItalic = italicTexts.filter(t => containsWord(t, word)).length;
          const inTitle = containsWord(kwTitle, word);
          const inMetaDesc = containsWord(kwMetaDesc, word);
          const inUrl = containsWord(kwUrl, word);
          const inFirstParagraph = containsWord(firstParagraphWords, word);
          const inH1 = countInTexts(h1Texts, word);
          const inH2H6 = countInTexts(allSubHeadings, word);
          const inAlt = countInTexts(altTexts, word);

          // Prominence score (0-100)
          let prominence = 0;
          if (inTitle) prominence += 25;
          if (inH1 > 0) prominence += 20;
          if (inUrl) prominence += 15;
          if (inMetaDesc) prominence += 10;
          if (inFirstParagraph) prominence += 10;
          if (inH2H6 > 0) prominence += 8;
          if (inAlt > 0) prominence += 5;
          if (inBold > 0) prominence += 4;
          if (inItalic > 0) prominence += 3;

          return {
            word, count, density, ngramSize,
            inBold, inItalic, inTitle, inMetaDesc, inUrl, inFirstParagraph,
            inH1, inH2H6, inAlt,
            prominence: Math.min(100, prominence)
          };
        });
    }

    const kw1 = buildKeywordEntries(unigrams, 1);
    const kw2 = buildKeywordEntries(bigrams, 2);
    const kw3 = buildKeywordEntries(trigrams, 3);
    const kw4 = buildKeywordEntries(quadgrams, 4);

    // ---- Keyword Stuffing Detection ----
    const stuffingAlerts = [];
    kw1.forEach(kw => {
      if (kw.density > 4) {
        stuffingAlerts.push({ word: kw.word, density: kw.density, severity: 'error', type: 'high_density', message: `« ${kw.word} » revient trop souvent : densité de ${kw.density} %` });
      } else if (kw.density > 2.5) {
        stuffingAlerts.push({ word: kw.word, density: kw.density, severity: 'warning', type: 'elevated_density', message: `« ${kw.word} » a une densité élevée : ${kw.density} %` });
      }
    });

    // Check heading repetition
    if (allHeadings.length > 2) {
      const headingWordFreq = {};
      allHeadings.forEach(h => {
        const hw = h.split(/\s+/).filter(w => w.length > 2 && !stopwords.has(w));
        hw.forEach(w => { headingWordFreq[w] = (headingWordFreq[w] || 0) + 1; });
      });
      Object.entries(headingWordFreq).forEach(([word, count]) => {
        if (count > allHeadings.length * 0.5 && count >= 3) {
          stuffingAlerts.push({ word, count, severity: 'warning', type: 'heading_repetition', message: `« ${word} » est répété dans ${count} titres` });
        }
      });
    }

    // ---- Consistency Checks ----
    const consistencyIssues = [];

    const titleWords = kwTitle.split(/\s+/)
      .map(w => w.replace(/[^a-zàâäéèêëïîôùûüçñßöü0-9]/gi, ''))
      .filter(w => w.length > 3 && !stopwords.has(w));

    const h1Words = h1Texts.join(' ').split(/\s+/)
      .map(w => w.replace(/[^a-zàâäéèêëïîôùûüçñßöü0-9]/gi, ''))
      .filter(w => w.length > 3 && !stopwords.has(w));

    const bodyLower = mainText.toLowerCase();
    titleWords.forEach(w => {
      if (!containsWord(bodyLower, w)) {
        consistencyIssues.push({ type: 'title_not_in_body', word: w, severity: 'warning', message: `« ${w} » est dans la balise title mais pas dans le texte` });
      }
    });

    h1Words.forEach(w => {
      if (!allSubHeadings.some(h => containsWord(h, w))) {
        consistencyIssues.push({ type: 'h1_not_in_subheadings', word: w, severity: 'info', message: `« ${w} » est dans le H1 mais dans aucun sous-titre` });
      }
    });

    const importantKw = [...new Set([...titleWords, ...h1Words])];
    const hasAnyBold = boldTexts.length > 0;
    if (hasAnyBold) {
      importantKw.forEach(w => {
        if (!containsWord(allBoldText, w)) {
          consistencyIssues.push({ type: 'important_not_bold', word: w, severity: 'info', message: `« ${w} » est un mot-clé important jamais mis en gras` });
        }
      });
    }

    titleWords.forEach(w => {
      if (!containsWord(firstParagraphWords, w)) {
        consistencyIssues.push({ type: 'title_not_in_first_para', word: w, severity: 'info', message: `« ${w} » est dans la balise title mais pas dans le premier paragraphe` });
      }
    });

    // ---- Bold & Italic emphasis summary ----
    const boldWords = [];
    boldTexts.forEach(text => {
      const bw = text.split(/\s+/).filter(w => w.length > 2 && !stopwords.has(w.toLowerCase()));
      bw.forEach(w => {
        const existing = boldWords.find(e => e.word === w.toLowerCase());
        if (existing) existing.count++;
        else boldWords.push({ word: w.toLowerCase(), count: 1, context: text.substring(0, 80) });
      });
    });
    boldWords.sort((a, b) => b.count - a.count);

    const italicWords = [];
    italicTexts.forEach(text => {
      const iw = text.split(/\s+/).filter(w => w.length > 2 && !stopwords.has(w.toLowerCase()));
      iw.forEach(w => {
        const existing = italicWords.find(e => e.word === w.toLowerCase());
        if (existing) existing.count++;
        else italicWords.push({ word: w.toLowerCase(), count: 1, context: text.substring(0, 80) });
      });
    });
    italicWords.sort((a, b) => b.count - a.count);

    // ---- Keyword Placement Matrix ----
    const targetKeywords = [...new Set([...titleWords.slice(0, 5), ...h1Words.slice(0, 5)])].slice(0, 10);
    const placementMatrix = targetKeywords.map(word => ({
      word,
      inTitle: containsWord(kwTitle, word),
      inH1: h1Texts.some(h => containsWord(h, word)),
      inH2H6: allSubHeadings.some(h => containsWord(h, word)),
      inMetaDesc: containsWord(kwMetaDesc, word),
      inUrl: containsWord(kwUrl, word),
      inFirstParagraph: containsWord(firstParagraphWords, word),
      inAlt: altTexts.some(a => containsWord(a, word)),
      inBold: containsWord(allBoldText, word),
      inItalic: containsWord(allItalicText, word)
    }));

    // ---- Keyword Score (0-100) ----
    let keywordScore = 50;
    if (kw1.length > 0 && kw1[0].prominence >= 50) keywordScore += 10;
    if (placementMatrix.length > 0) {
      const avgPlacement = placementMatrix.reduce((sum, p) => {
        let pts = 0;
        if (p.inTitle) pts++;
        if (p.inH1) pts++;
        if (p.inH2H6) pts++;
        if (p.inMetaDesc) pts++;
        if (p.inFirstParagraph) pts++;
        return sum + pts;
      }, 0) / placementMatrix.length;
      keywordScore += Math.round(avgPlacement * 6);
    }
    if (boldWords.length > 0) keywordScore += 5;
    if (stuffingAlerts.length === 0) keywordScore += 5;
    stuffingAlerts.forEach(a => {
      if (a.severity === 'error') keywordScore -= 10;
      else keywordScore -= 5;
    });
    consistencyIssues.filter(i => i.severity === 'warning').forEach(() => { keywordScore -= 3; });
    keywordScore = Math.max(0, Math.min(100, keywordScore));

    // ---- Question Keywords Detection ----
    const questionPatterns = /\b(who|what|where|when|why|how|which|can|should|is|are|do|does|will|qu'est|pourquoi|comment|quand|quel|quelle|combien|est-ce)\b[^.!?]{5,120}\?/gi;
    const questionMatches = mainText.match(questionPatterns) || [];
    const seenQuestions = new Set();
    const questionKeywords = [];
    for (const raw of questionMatches) {
      const q = raw.trim();
      const normalized = q.toLowerCase().replace(/\s+/g, ' ');
      if (seenQuestions.has(normalized)) continue;
      seenQuestions.add(normalized);
      questionKeywords.push(q);
      if (questionKeywords.length >= 20) break;
    }

    // ---- Distribution Heatmap (3 tiers) ----
    const contentWords = mainText.toLowerCase().split(/\s+/).filter(w => w.length > 0);
    const totalContentWords = contentWords.length;
    const thirdSize = Math.ceil(totalContentWords / 3);
    const tier1 = contentWords.slice(0, thirdSize).join(' ');
    const tier2 = contentWords.slice(thirdSize, thirdSize * 2).join(' ');
    const tier3 = contentWords.slice(thirdSize * 2).join(' ');

    const distributionData = (kw1.slice(0, 5)).map(kw => {
      const w = kw.word;
      const countInTier = (text, word) => {
        const regex = new RegExp('\\b' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi');
        return (text.match(regex) || []).length;
      };
      return {
        word: w,
        tiers: [countInTier(tier1, w), countInTier(tier2, w), countInTier(tier3, w)]
      };
    });

    // ---- Position Tracking ----
    const positionTracking = kw1.slice(0, 15).map(kw => {
      const w = kw.word.toLowerCase();
      let firstPos = -1, lastPos = -1;
      for (let i = 0; i < contentWords.length; i++) {
        const cw = contentWords[i].replace(/[^a-zàâäéèêëïîôùûüçñßöü0-9]/gi, '');
        if (cw === w) {
          if (firstPos === -1) firstPos = i;
          lastPos = i;
        }
      }
      return { word: w, firstPosition: firstPos, lastPosition: lastPos, totalWords: totalContentWords };
    });

    return {
      score: keywordScore,
      top: kw1.slice(0, 20).map(kw => ({ word: kw.word, count: kw.count, density: kw.density.toFixed(2) })),
      bigrams: kw2.slice(0, 10).map(kw => ({ phrase: kw.word, count: kw.count })),
      trigrams: kw3.slice(0, 10).map(kw => ({ phrase: kw.word, count: kw.count })),
      quadgrams: kw4.slice(0, 10).map(kw => ({ phrase: kw.word, count: kw.count })),
      placementMatrix,
      stuffingAlerts,
      consistencyIssues,
      boldWords: boldWords.slice(0, 30),
      italicWords: italicWords.slice(0, 30),
      questionKeywords,
      distributionData,
      positionTracking,
      totalWordCount,
      uniqueKeywords: Object.keys(unigrams).length,
      totalBoldKeywords: boldTexts.length,
      totalItalicKeywords: italicTexts.length
    };
  });

  // Fallback basic keywords for the return object
  const basicStopwords = new Set([
    'le','la','les','un','une','des','de','du','et','ou','à','au','aux','en','dans','pour','par','sur','avec','sans','sous','que','qui','quoi','dont','où','ce','cet','cette','ces','mon','ma','mes','ton','ta','tes','son','sa','ses','notre','votre','leur','leurs','est','sont','être','avoir','fait','faire','plus','moins','très','si','ne','pas','ni','aussi','donc','car','mais','also','the','a','an','and','or','of','to','in','on','for','by','at','with','from','as','is','are','was','were','be','been','being','it','its','this','that','these','those','i','you','he','she','we','they','them','their','our','your','my','his','her','can','could','should','would','have','has','had','do','does','did','will','shall','may','might','must','about','than','then','so','no','not','if','but'
  ]);
  const basicWordFreq = {};
  words.forEach(raw => {
    const w = raw.toLowerCase().replace(/[^a-zàâäéèêëïîôöùûüÿç0-9-]/g, '');
    if (w.length < 3 || basicStopwords.has(w) || /^\d+$/.test(w)) return;
    basicWordFreq[w] = (basicWordFreq[w] || 0) + 1;
  });
  const topKeywords = Object.entries(basicWordFreq).sort((a, b) => b[1] - a[1]).slice(0, 20)
    .map(([word, count]) => ({ word, count, density: ((count / wordCount) * 100).toFixed(2) }));

  // Bigrams (basic fallback)
  const bigramFreq = {};
  const cleanWords = words.map(w => w.toLowerCase().replace(/[^a-zàâäéèêëïîôöùûüÿç0-9-]/g, '')).filter(w => w && !basicStopwords.has(w));
  for (let i = 0; i < cleanWords.length - 1; i++) {
    if (cleanWords[i].length < 3 || cleanWords[i + 1].length < 3) continue;
    const bg = cleanWords[i] + ' ' + cleanWords[i + 1];
    bigramFreq[bg] = (bigramFreq[bg] || 0) + 1;
  }
  const topBigrams = Object.entries(bigramFreq).sort((a, b) => b[1] - a[1]).slice(0, 10)
    .filter(([_, c]) => c >= 2).map(([phrase, count]) => ({ phrase, count }));

  // ---------- ENTITIES (basic NER fallback) ----------
  const entityMatches = fullText.match(/\b([A-ZÉÈÊÀÂÔÛÎ][a-zàâäéèêëïîôöùûüÿç]{2,}(?:\s+[A-ZÉÈÊÀÂÔÛÎ][a-zàâäéèêëïîôöùûüÿç]+){0,3})\b/g) || [];
  const entityFreq = {};
  entityMatches.forEach(e => { entityFreq[e] = (entityFreq[e] || 0) + 1; });
  const topEntities = Object.entries(entityFreq).sort((a, b) => b[1] - a[1]).slice(0, 15)
    .filter(([_, c]) => c >= 2).map(([name, count]) => ({ name, count }));

  // ---------- TECHNICAL / PERFORMANCE ----------
  const html = document.documentElement.outerHTML;
  const htmlSize = new Blob([html]).size;
  const textRatio = wordCount > 0 && htmlSize > 0 ? ((fullText.length / htmlSize) * 100).toFixed(1) : 0;

  const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).length;
  const inlineStyles = Array.from(document.querySelectorAll('style')).length;
  const scripts = Array.from(document.querySelectorAll('script[src]')).length;
  const inlineScripts = Array.from(document.querySelectorAll('script:not([src])')).length;

  // Core Web Vitals
  let cwv = { LCP: null, FCP: null, CLS: null, TTFB: null, domContentLoaded: null, load: null };
  try {
    const nav = performance.getEntriesByType('navigation')[0];
    if (nav) {
      cwv.TTFB = Math.round(nav.responseStart);
      cwv.domContentLoaded = Math.round(nav.domContentLoadedEventEnd);
      cwv.load = Math.round(nav.loadEventEnd);
    }
    const paint = performance.getEntriesByType('paint');
    paint.forEach(p => { if (p.name === 'first-contentful-paint') cwv.FCP = Math.round(p.startTime); });
    const lcpEntries = performance.getEntriesByType('largest-contentful-paint');
    if (lcpEntries.length) cwv.LCP = Math.round(lcpEntries[lcpEntries.length - 1].startTime);
  } catch (e) {}

  // Resources
  let resourceSize = 0, resourceCount = 0, imageBytes = 0, jsBytes = 0, cssBytes = 0, fontBytes = 0;
  try {
    const res = performance.getEntriesByType('resource');
    resourceCount = res.length;
    res.forEach(r => {
      const size = r.transferSize || r.encodedBodySize || 0;
      resourceSize += size;
      if (r.initiatorType === 'img') imageBytes += size;
      else if (r.initiatorType === 'script') jsBytes += size;
      else if (r.initiatorType === 'css' || r.initiatorType === 'link') cssBytes += size;
      else if (/font/.test(r.name)) fontBytes += size;
    });
  } catch (e) {}

  // CMS detection
  const generator = metaTag('generator');
  let cms = 'Unknown';
  const allHtml = html.toLowerCase();
  if (/wp-content|wordpress/.test(allHtml)) cms = 'WordPress';
  else if (/cdn\.shopify|shopify\./.test(allHtml)) cms = 'Shopify';
  else if (/wix\.com|_wix/.test(allHtml)) cms = 'Wix';
  else if (/webflow/.test(allHtml)) cms = 'Webflow';
  else if (/squarespace/.test(allHtml)) cms = 'Squarespace';
  else if (/drupal/.test(allHtml)) cms = 'Drupal';
  else if (/joomla/.test(allHtml)) cms = 'Joomla';
  else if (/_next|next\.js/.test(allHtml)) cms = 'Next.js';
  else if (/__nuxt/.test(allHtml)) cms = 'Nuxt.js';
  else if (/data-reactroot|react/.test(allHtml)) cms = 'React app';
  else if (generator) cms = generator;

  // Detected libraries
  const libs = [];
  if (window.jQuery) libs.push('jQuery');
  if (window.React || /react/i.test(allHtml)) libs.push('React');
  if (window.Vue) libs.push('Vue');
  if (window.angular) libs.push('Angular');
  if (window.gtag || /googletagmanager/i.test(allHtml)) libs.push('Google Tag Manager');
  if (/google-analytics|ga\.js/i.test(allHtml)) libs.push('Google Analytics');
  if (/cloudflare/i.test(allHtml)) libs.push('Cloudflare');

  // ================================================================
  // EEAT 4-PILLAR DETECTION 
  // ================================================================
  const eeatDetailed = safe(function analyzeEEATDetailed() {
    const signals = {
      experience: { score: 0, signals: [] },
      expertise: { score: 0, signals: [] },
      authority: { score: 0, signals: [] },
      trust: { score: 0, signals: [] },
      totalScore: 0
    };

    const bodyText = getBodyText().toLowerCase();

    // === EXPERIENCE ===
    const experiencePatterns = [
      /\b(i tested|i tried|i used|in my experience|from my experience|hands-on|first-hand|we tested|we tried|our experience|i've been using|we've been using)\b/gi,
      /\b(j'ai testé|j'ai essayé|mon expérience|notre expérience|nous avons testé)\b/gi
    ];
    experiencePatterns.forEach(pattern => {
      const matches = bodyText.match(pattern);
      if (matches && matches.length > 0) {
        signals.experience.score += Math.min(matches.length * 5, 15);
        signals.experience.signals.push('First-person experience language (' + matches.length + ' instances)');
      }
    });

    const datePatterns = document.querySelectorAll('time[datetime], [itemprop="datePublished"], [itemprop="dateModified"], meta[property="article:published_time"], meta[property="article:modified_time"]');
    if (datePatterns.length > 0) {
      signals.experience.score += 10;
      signals.experience.signals.push('Publication/modification date found');
    }

    const domainImages = Array.from(document.querySelectorAll('img[src]')).filter(img => {
      try { return new URL(img.src).hostname === location.hostname; } catch(e) { return false; }
    });
    if (domainImages.length >= 3) {
      signals.experience.score += 10;
      signals.experience.signals.push(domainImages.length + ' images from same domain (likely original)');
    }

    // === EXPERTISE ===
    const authorSchema = document.querySelector('[itemprop="author"], [rel="author"], .author, .byline, .post-author, .entry-author');
    if (authorSchema) {
      signals.expertise.score += 15;
      signals.expertise.signals.push('Author information present');
    }

    const authorLinks = document.querySelectorAll('a[href*="/author"], a[href*="/about"], a[rel="author"]');
    if (authorLinks.length > 0) {
      signals.expertise.score += 10;
      signals.expertise.signals.push('Link to author page found');
    }

    const credentialPatterns = /\b(ph\.?d|m\.?d|certified|expert|specialist|professor|doctor|engineer|cpa|cfa|mba|founder|ceo|cto|director|consultant|researcher|analyst)\b/gi;
    const credMatches = bodyText.match(credentialPatterns);
    if (credMatches && credMatches.length > 0) {
      signals.expertise.score += Math.min(credMatches.length * 5, 15);
      signals.expertise.signals.push('Professional credentials mentioned (' + [...new Set(credMatches.map(m => m.toLowerCase()))].join(', ') + ')');
    }

    let hasPersonSchema = false;
    let hasOrgSchema = false;
    ldJsonNodes.forEach(s => {
      try {
        const data = JSON.parse(s.textContent);
        const types = JSON.stringify(data);
        if (types.includes('"Person"')) hasPersonSchema = true;
        if (types.includes('"Organization"')) hasOrgSchema = true;
      } catch(e) {}
    });
    if (hasPersonSchema) {
      signals.expertise.score += 10;
      signals.expertise.signals.push('Schema.org Person markup found');
    }
    if (hasOrgSchema) {
      signals.expertise.score += 5;
      signals.expertise.signals.push('Schema.org Organization markup found');
    }

    // === AUTHORITY ===
    const authoritativeLinks = Array.from(document.querySelectorAll('a[href]')).filter(a => {
      const href = (a.href || '').toLowerCase();
      return href.match(/\.(gov|edu|org|who\.int|nature\.com|pubmed|scholar\.google|ieee|acm\.org|nytimes|bbc|reuters)/);
    });
    if (authoritativeLinks.length > 0) {
      signals.authority.score += Math.min(authoritativeLinks.length * 5, 20);
      signals.authority.signals.push(authoritativeLinks.length + ' links to authoritative sources (.gov, .edu, etc.)');
    }

    const hasReferences = bodyText.match(/\b(references|sources|bibliography|citations|works cited|références|sources)\b/i);
    if (hasReferences) {
      signals.authority.score += 10;
      signals.authority.signals.push('References/Sources section detected');
    }

    if (canonical) {
      signals.authority.score += 5;
      signals.authority.signals.push('Canonical URL set');
    }

    // === TRUST ===
    if (protocol === 'https:') {
      signals.trust.score += 10;
      signals.trust.signals.push('HTTPS enabled');
    }

    const legalLinks = Array.from(document.querySelectorAll('a[href]')).filter(a => {
      const href = (a.href || '').toLowerCase();
      return href.match(/(privacy|legal|terms|conditions|mentions-legales|datenschutz|impressum|cookie|gdpr|rgpd)/);
    });
    if (legalLinks.length > 0) {
      signals.trust.score += 10;
      signals.trust.signals.push('Legal/Privacy pages linked (' + legalLinks.length + ')');
    }

    const contactEl = document.querySelector('a[href^="mailto:"], a[href^="tel:"], [itemtype*="ContactPoint"], .contact, #contact');
    if (contactEl) {
      signals.trust.score += 10;
      signals.trust.signals.push('Contact information found');
    }

    const addressEl = document.querySelector('[itemprop="address"], address, [itemtype*="PostalAddress"]');
    if (addressEl) {
      signals.trust.score += 10;
      signals.trust.signals.push('Physical address found');
    }

    // Cap each category at 25
    const maxPerCategory = 25;
    signals.experience.score = Math.min(signals.experience.score, maxPerCategory);
    signals.expertise.score = Math.min(signals.expertise.score, maxPerCategory);
    signals.authority.score = Math.min(signals.authority.score, maxPerCategory);
    signals.trust.score = Math.min(signals.trust.score, maxPerCategory);
    signals.totalScore = signals.experience.score + signals.expertise.score + signals.authority.score + signals.trust.score;

    return signals;
  });

  // ================================================================
  // AI CITABILITY SCORE 
  // ================================================================
  const citabilityDetailed = safe(function analyzeCitabilityDetailed() {
    const body = document.body;
    const text = body ? body.innerText || '' : '';
    const citWords = text.split(/\s+/).filter(w => w.length > 0);
    const citWordCount = citWords.length;

    if (citWordCount < 50) {
      return { available: false, score: 0, signals: [], signalCount: 0 };
    }

    let score = 0;
    const signals = [];

    // 1. Explicit definitions
    const explicitDefPatterns = text.match(/\b[A-Z][a-zA-ZÀ-ÿ\s]{2,40}\b(?:is defined as|is a|is an|is the|are the|refers to|means|describes|represents|can be defined as|est défini comme|est un|est une|désigne|bedeutet|es|significa)\b[^.]{10,150}\./gi) || [];
    const definitionsCount = Math.min(explicitDefPatterns.length, 10);
    score += definitionsCount * 3;
    if (definitionsCount > 0) signals.push({ label: 'Explicit definitions', count: definitionsCount, points: definitionsCount * 3 });

    // 2. Statistics with numbers
    const statsPatterns = text.match(/\b\d[\d,.]*\s?(%|percent|million|billion|milliard|thousand|trillion|x|fois|mal|veces|volte)\b/gi) || [];
    const yearPatterns = text.match(/\b(?:in|since|by|from|as of|en|seit|desde)\s+(?:20[0-2]\d|19\d\d)\b/gi) || [];
    const currencyPatterns = text.match(/[$€£¥₹]\s?\d[\d,.]*\s?(?:million|billion|trillion|thousand|k|m|b)?/gi) || [];
    const allStatsCount = Math.min(statsPatterns.length + yearPatterns.length + currencyPatterns.length, 20);
    const statsScore = Math.min(15, allStatsCount);
    score += statsScore;
    if (allStatsCount > 0) signals.push({ label: 'Statistics & numbers', count: allStatsCount, points: statsScore });

    // 3. Structured lists (3+ items)
    const lists = document.querySelectorAll('ul, ol');
    let substantialLists = 0;
    lists.forEach(list => {
      const items = list.querySelectorAll(':scope > li');
      if (items.length >= 3) substantialLists++;
    });
    const listsScore = Math.min(10, substantialLists * 3);
    score += listsScore;
    if (substantialLists > 0) signals.push({ label: 'Structured lists (3+ items)', count: substantialLists, points: listsScore });

    // 4. Comparison tables
    const tables = document.querySelectorAll('table');
    let comparisonTables = 0;
    tables.forEach(table => {
      const hasHeader = table.querySelector('th, thead');
      const rows = table.querySelectorAll('tr');
      if (hasHeader && rows.length >= 2) comparisonTables++;
    });
    const tablesScore = Math.min(8, comparisonTables * 4);
    score += tablesScore;
    if (comparisonTables > 0) signals.push({ label: 'Comparison tables', count: comparisonTables, points: tablesScore });
    const basicTables = tables.length - comparisonTables;
    if (basicTables > 0) {
      const basicTablesScore = Math.min(3, basicTables);
      score += basicTablesScore;
      signals.push({ label: 'Data tables (no headers)', count: basicTables, points: basicTablesScore });
    }

    // 5. Expert quotes
    const blockquotes = document.querySelectorAll('blockquote, q, cite');
    let attributedQuotes = 0;
    blockquotes.forEach(bq => {
      const bqText = (bq.textContent || '').trim();
      if (bq.querySelector('cite, footer') || bqText.match(/[-–—]\s*[A-Z][a-zA-Z]/)) {
        attributedQuotes++;
      }
    });
    const inlineQuoteMatches = text.match(/[""][^""]{20,200}[""][\s,]*(?:-|–|—|said|according to|says|wrote|stated|explains|notes)\s*[A-Z]/g) || [];
    const totalQuotes = blockquotes.length + inlineQuoteMatches.length;
    const quoteScore = Math.min(8, totalQuotes * 2 + attributedQuotes * 2);
    score += quoteScore;
    if (totalQuotes > 0) signals.push({ label: 'Expert quotes', count: totalQuotes, attributed: attributedQuotes, points: quoteScore });

    // 6. Step-by-step instructions
    const orderedLists = document.querySelectorAll('ol');
    let instructionalOLs = 0;
    orderedLists.forEach(ol => {
      const items = ol.querySelectorAll(':scope > li');
      if (items.length >= 3) instructionalOLs++;
    });
    const stepPatterns = text.match(/\b(step\s*[1-9]|first[,:]|second[,:]|third[,:]|fourth[,:]|finally[,:]|étape\s*[1-9]|schritt\s*[1-9]|paso\s*[1-9])\b/gi) || [];
    const stepsCount = instructionalOLs + Math.min(stepPatterns.length, 10);
    const stepsScore = Math.min(8, stepsCount * 2);
    score += stepsScore;
    if (stepsCount > 0) signals.push({ label: 'Step-by-step instructions', count: stepsCount, points: stepsScore });

    // 7. FAQ content
    const questionsInHeadings = document.querySelectorAll('h2, h3, h4');
    let questionHeadingCount = 0;
    questionsInHeadings.forEach(h => {
      if (/\?$/.test(h.textContent.trim())) questionHeadingCount++;
    });
    let hasFAQSchema = false;
    ldJsonNodes.forEach(s => {
      try { if (s.textContent.includes('FAQPage')) hasFAQSchema = true; } catch(e) {}
    });
    const dlElements = document.querySelectorAll('dl');
    let faqDLCount = 0;
    dlElements.forEach(dl => {
      const dts = dl.querySelectorAll('dt');
      const dds = dl.querySelectorAll('dd');
      if (dts.length >= 2 && dds.length >= 2) faqDLCount++;
    });
    const faqTotalCount = questionHeadingCount + faqDLCount + (hasFAQSchema ? 3 : 0);
    const faqScore = Math.min(10, faqTotalCount * 2);
    score += faqScore;
    if (faqTotalCount > 0) signals.push({ label: 'FAQ content', count: questionHeadingCount, hasFAQSchema, points: faqScore });

    // 8. Snippable paragraphs (20-80 words)
    const paragraphs = document.querySelectorAll('p');
    let snippableParagraphs = 0;
    paragraphs.forEach(p => {
      const pText = (p.textContent || '').trim();
      const pWords = pText.split(/\s+/).filter(w => w.length > 0).length;
      if (pWords >= 20 && pWords <= 80) snippableParagraphs++;
    });
    const snippableScore = Math.min(10, Math.floor(snippableParagraphs / 2));
    score += snippableScore;
    if (snippableParagraphs > 0) signals.push({ label: 'Snippable paragraphs', count: snippableParagraphs, points: snippableScore });

    // 9. Bold key points
    const boldCount = document.querySelectorAll('strong, b').length;
    const boldScore = Math.min(4, Math.floor(boldCount / 2));
    score += boldScore;
    if (boldCount > 0) signals.push({ label: 'Bold key points', count: boldCount, points: boldScore });

    // 10. Section headings
    const h2Count = document.querySelectorAll('h2').length;
    const h3Count = document.querySelectorAll('h3').length;
    const headingScore = Math.min(8, h2Count * 2 + h3Count);
    score += headingScore;
    if (h2Count + h3Count > 0) signals.push({ label: 'Content sections', count: h2Count + h3Count, points: headingScore });

    // Normalize to 0-100
    const maxPossible = 94;
    const normalizedScore = Math.min(100, Math.round((score / maxPossible) * 100));

    return {
      available: true,
      score: normalizedScore,
      rawScore: score,
      maxPossible,
      signals,
      signalCount: signals.length
    };
  });

  // ================================================================
  // CRO ANALYSIS 
  // ================================================================
  const cro = safe(function analyzeCRO() {
    const bodyText = getBodyText().toLowerCase();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    function isAboveFold(el) {
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      return rect.top < viewportHeight && rect.bottom > 0 && rect.width > 0 && rect.height > 0;
    }

    // === CTA ANALYSIS ===
    const ctaTextPatterns = /^(buy now|add to cart|shop now|get started|sign up|subscribe|download|try free|start trial|order now|book now|reserve|enroll|join now|claim|request|contact us|learn more|see plans|acheter|ajouter au panier|commander|s'inscrire|essai gratuit|comprar|añadir al carrito)/i;
    const genericTextPatterns = /^(submit|click here|go|send|ok|continue|envoyer|enviar)$/i;

    const allButtons = document.querySelectorAll('button, a[role="button"], input[type="submit"], .btn, .button, [class*="cta"], [class*="add-to-cart"], [class*="buy-now"]');
    const ctas = [];
    allButtons.forEach(btn => {
      const text = (btn.textContent || btn.value || '').trim();
      if (!text || text.length > 60) return;
      const isCTA = ctaTextPatterns.test(text) || btn.classList.toString().match(/cta|add.?to.?cart|buy.?now|checkout/i);
      if (isCTA) {
        const style = window.getComputedStyle(btn);
        ctas.push({
          text: text.substring(0, 40),
          isAboveFold: isAboveFold(btn),
          isGenericText: genericTextPatterns.test(text),
          isVisible: style.display !== 'none' && style.visibility !== 'hidden',
          isSticky: style.position === 'fixed' || style.position === 'sticky'
        });
      }
    });

    // === TRUST SIGNALS ===
    const paymentPatterns = /visa|mastercard|amex|american.?express|paypal|stripe|apple.?pay|google.?pay|shop.?pay|klarna|afterpay/i;
    const securityPatterns = /norton|mcafee|comodo|ssl|secure|trust|verified/i;
    let paymentBadges = 0;
    let securityBadges = 0;
    document.querySelectorAll('img').forEach(img => {
      const combined = (img.alt || '') + ' ' + (img.src || '');
      if (paymentPatterns.test(combined)) paymentBadges++;
      if (securityPatterns.test(combined)) securityBadges++;
    });

    const hasReviews = !!document.querySelector('[itemprop="aggregateRating"], [itemprop="review"], [class*="review"], [class*="rating"], [class*="testimonial"], .trustpilot-widget, .yotpo, .stamped-badge, .judge-me');
    const hasGuarantee = /money.?back|satisfaction.?guarantee|100%.?guarantee|risk.?free|garantie/i.test(bodyText);
    const hasReturnPolicy = /return policy|returns|refund|exchange|30.?day|politique de retour|remboursement/i.test(bodyText);
    const hasShippingInfo = /free shipping|shipping policy|delivery|livraison gratuite|envío gratis/i.test(bodyText);
    const hasPhone = /(\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}/.test(getBodyText());
    const hasEmail = /[\w.-]+@[\w.-]+\.\w{2,}/.test(getBodyText());
    const hasContactPage = !!document.querySelector('a[href*="contact"], a[href*="support"]');
    const hasSocialLinks = [...document.querySelectorAll('a[href]')].filter(a => /facebook\.com|twitter\.com|x\.com|instagram\.com|linkedin\.com|youtube\.com|tiktok\.com/i.test(a.href)).length;

    // === PRODUCT PAGE ELEMENTS ===
    const hasPrice = !!document.querySelector('[itemprop="price"], [class*="price"]:not([class*="priceless"]), [data-price], meta[property="product:price:amount"]');
    const hasProductImages = document.querySelectorAll('[itemprop="image"], .product-image img, .product-gallery img, .product__image').length;
    const hasVariantSelector = !!document.querySelector('select[name*="size"], select[name*="variant"], [class*="swatch"], [class*="variant-selector"]');
    const hasAvailability = !!document.querySelector('[itemprop="availability"], [class*="stock"], [class*="availability"]') || /in stock|out of stock|disponible|en stock/i.test(bodyText);

    // === FORM ANALYSIS ===
    const forms = document.querySelectorAll('form');
    const formAnalysis = [];
    forms.forEach(form => {
      const fields = form.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea');
      if (fields.length === 0) return;
      let fieldsWithoutLabels = 0;
      let missingInputTypes = 0;
      fields.forEach(field => {
        const hasLabel = (field.labels?.length > 0) || field.getAttribute('aria-label') || field.getAttribute('aria-labelledby');
        if (!hasLabel) fieldsWithoutLabels++;
        if (field.type === 'text') {
          const name = (field.name || field.placeholder || '').toLowerCase();
          if (/email/.test(name) || /phone|tel/.test(name) || /zip|postal/.test(name)) missingInputTypes++;
        }
      });
      const submitBtn = form.querySelector('button[type="submit"], input[type="submit"], button:not([type])');
      const submitText = (submitBtn?.textContent || submitBtn?.value || '').trim();
      formAnalysis.push({
        fieldCount: fields.length,
        fieldsWithoutLabels,
        missingInputTypes,
        submitText: submitText.substring(0, 30),
        isGenericSubmit: /^(submit|send|go|envoyer|enviar)$/i.test(submitText),
        hasAutocomplete: !!form.querySelector('[autocomplete]')
      });
    });

    // === ABOVE THE FOLD ===
    const h1El = document.querySelector('h1');
    const h1AboveFold = isAboveFold(h1El);
    const ctaAboveFold = ctas.some(c => c.isAboveFold);
    const hasHero = isAboveFold(document.querySelector('[class*="hero"], [class*="banner"], .jumbotron, header img, header video'));

    // === NAVIGATION ===
    const hasSearch = !!document.querySelector('input[type="search"], [role="search"], form[action*="search"], [class*="search-input"], input[name="q"], input[name="s"]');
    const hasBreadcrumbs = !!document.querySelector('[itemtype*="BreadcrumbList"], [class*="breadcrumb"], nav[aria-label*="breadcrumb"]');
    const hasStickyHeader = (() => {
      const header = document.querySelector('header, [role="banner"], .header');
      if (!header) return false;
      const style = window.getComputedStyle(header);
      return style.position === 'fixed' || style.position === 'sticky';
    })();

    // === INTERSTITIALS ===
    const viewportArea = viewportWidth * viewportHeight;
    let intrusivePopups = 0;
    document.querySelectorAll('[class*="modal"], [class*="popup"], [class*="overlay"], [role="dialog"], [class*="lightbox"]').forEach(el => {
      const style = window.getComputedStyle(el);
      if (style.display !== 'none' && style.visibility !== 'hidden' && parseFloat(style.opacity) > 0) {
        const rect = el.getBoundingClientRect();
        if ((rect.width * rect.height) / viewportArea > 0.15) intrusivePopups++;
      }
    });
    const hasChatWidget = !!document.querySelector('[class*="chat-widget"], [class*="livechat"], [class*="intercom"], #drift-widget, .crisp-client, [class*="zendesk"], [class*="tawk"]');

    // === SOCIAL PROOF ===
    const testimonialCount = document.querySelectorAll('[class*="testimonial"], [class*="customer-story"], blockquote[class*="quote"]').length;
    const hasClientLogos = !!document.querySelector('[class*="client-logo"], [class*="partner-logo"], [class*="trusted-by"], [class*="as-seen"], [class*="logo-bar"]');
    const hasShareButtons = !!document.querySelector('[class*="share"], a[href*="facebook.com/sharer"], a[href*="twitter.com/intent"], [class*="addthis"], [class*="sharethis"]');

    // === CONTENT SCANNABILITY ===
    const bulletPoints = document.querySelectorAll('ul li, ol li').length;
    const croTables = document.querySelectorAll('table').length;
    const hasFAQ = !!document.querySelector('[itemtype*="FAQPage"], [class*="faq"], [id*="faq"], details summary');
    const hasTOC = !!document.querySelector('[class*="table-of-contents"], [class*="toc"], [id*="toc"]');
    const croParagraphs = document.querySelectorAll('p');
    let longParagraphs = 0;
    croParagraphs.forEach(p => { if (p.textContent.trim().length > 300) longParagraphs++; });

    // === PERFORMANCE HINTS ===
    const domSize = document.getElementsByTagName('*').length;
    const allImgs = document.querySelectorAll('img');
    let lazyImages = 0;
    allImgs.forEach(img => {
      if (img.loading === 'lazy' || img.dataset.src || img.classList.contains('lazyload')) lazyImages++;
    });
    const renderBlockingScripts = document.querySelectorAll('script[src]:not([async]):not([defer]):not([type="module"])').length;

    // === CRO SCORE (0-100) ===
    let croScore = 50;
    if (ctas.length > 0) croScore += 8; else croScore -= 10;
    if (ctaAboveFold) croScore += 5;
    if (hasReviews) croScore += 6;
    if (paymentBadges > 0) croScore += 3;
    if (securityBadges > 0) croScore += 2;
    if (hasGuarantee) croScore += 3;
    if (hasContactPage || hasPhone || hasEmail) croScore += 3;
    if (h1AboveFold) croScore += 3;
    if (hasSearch) croScore += 2;
    if (hasBreadcrumbs) croScore += 2;
    if (intrusivePopups > 0) croScore -= 8;
    if (bulletPoints > 3) croScore += 2;
    if (hasFAQ) croScore += 3;
    if (longParagraphs > 5) croScore -= 3;
    if (domSize > 3000) croScore -= 5;
    if (renderBlockingScripts > 3) croScore -= 3;
    if (testimonialCount > 0) croScore += 3;
    if (hasClientLogos) croScore += 2;
    if (hasSocialLinks > 0) croScore += 2;
    croScore = Math.max(0, Math.min(100, croScore));

    return {
      score: croScore,
      cta: { count: ctas.length, items: ctas.slice(0, 10), aboveFold: ctaAboveFold },
      trust: { paymentBadges, securityBadges, hasReviews, hasGuarantee, hasReturnPolicy, hasShippingInfo, hasPhone, hasEmail, hasContactPage, socialLinks: hasSocialLinks },
      product: { hasPrice, imageCount: hasProductImages, hasVariantSelector, hasAvailability, hasReviews },
      forms: formAnalysis,
      aboveFold: { h1Visible: h1AboveFold, ctaVisible: ctaAboveFold, hasHero },
      navigation: { hasSearch, hasBreadcrumbs, hasStickyHeader },
      interstitials: { intrusivePopups, hasChatWidget },
      socialProof: { testimonialCount, hasClientLogos, hasShareButtons },
      content: { bulletPoints, tables: croTables, hasFAQ, hasTOC, longParagraphs, paragraphCount: croParagraphs.length },
      performance: { domSize, lazyImageRatio: allImgs.length > 0 ? Math.round(lazyImages / allImgs.length * 100) : 100, renderBlockingScripts }
    };
  });

  // ================================================================
  // SOCIAL PROFILES ENHANCED 
  // ================================================================
  const socialProfiles = safe(function analyzeSocialProfiles() {
    const platforms = [
      { name: 'Facebook',  icon: 'facebook',  patterns: [/facebook\.com\/(?!sharer|share|dialog|login|help)/i] },
      { name: 'X (Twitter)', icon: 'x',       patterns: [/(?:twitter|x)\.com\/(?!intent|share|login)/i] },
      { name: 'Instagram', icon: 'instagram',  patterns: [/instagram\.com\//i] },
      { name: 'LinkedIn',  icon: 'linkedin',   patterns: [/linkedin\.com\//i] },
      { name: 'YouTube',   icon: 'youtube',    patterns: [/youtube\.com\//i, /youtu\.be\//i] },
      { name: 'TikTok',    icon: 'tiktok',     patterns: [/tiktok\.com\//i] },
      { name: 'Pinterest', icon: 'pinterest',  patterns: [/pinterest\.[a-z.]+\//i] },
      { name: 'Snapchat',  icon: 'snapchat',   patterns: [/snapchat\.com\/add\//i] },
      { name: 'Reddit',    icon: 'reddit',     patterns: [/reddit\.com\/(?:r\/|u\/|user\/)/i] },
      { name: 'Discord',   icon: 'discord',    patterns: [/discord\.(?:gg|com\/invite)\//i] },
      { name: 'Telegram',  icon: 'telegram',   patterns: [/t\.me\//i] },
      { name: 'WhatsApp',  icon: 'whatsapp',   patterns: [/wa\.me\//i, /whatsapp\.com/i] },
      { name: 'GitHub',    icon: 'github',     patterns: [/github\.com\/(?!features|pricing|about)/i] },
      { name: 'Medium',    icon: 'medium',     patterns: [/medium\.com\/@/i] },
      { name: 'Twitch',    icon: 'twitch',     patterns: [/twitch\.tv\//i] },
      { name: 'Spotify',   icon: 'spotify',    patterns: [/open\.spotify\.com\//i] },
      { name: 'Apple Podcasts', icon: 'apple', patterns: [/podcasts\.apple\.com\//i] },
      { name: 'Threads',   icon: 'threads',    patterns: [/threads\.net\/@/i] },
      { name: 'Mastodon',  icon: 'mastodon',   patterns: [/mastodon\.[a-z]+\//i, /mstdn\.[a-z]+\//i] },
      { name: 'Bluesky',   icon: 'bluesky',    patterns: [/bsky\.app\/profile\//i] },
      { name: 'Vimeo',     icon: 'vimeo',      patterns: [/vimeo\.com\/(?!api)/i] },
      { name: 'Dribbble',  icon: 'dribbble',   patterns: [/dribbble\.com\//i] },
      { name: 'Behance',   icon: 'behance',    patterns: [/behance\.net\//i] },
      { name: 'Flickr',    icon: 'flickr',     patterns: [/flickr\.com\//i] },
      { name: 'Tumblr',    icon: 'tumblr',     patterns: [/tumblr\.com/i] },
    ];

    function classifyUrl(platform, urlStr) {
      const path = urlStr.replace(/^https?:\/\/[^/]+/, '').toLowerCase();
      switch (platform) {
        case 'Instagram':
          if (/\/reel\//.test(path)) return 'Reel';
          if (/\/p\//.test(path)) return 'Post';
          if (/\/stories\//.test(path)) return 'Story';
          return 'Profile';
        case 'YouTube':
          if (/\/watch/.test(path) || /youtu\.be\//.test(urlStr)) return 'Video';
          if (/\/shorts\//.test(path)) return 'Short';
          if (/\/playlist/.test(path)) return 'Playlist';
          return 'Channel';
        case 'TikTok':
          if (/\/video\//.test(path)) return 'Video';
          return 'Profile';
        case 'Facebook':
          if (/\/posts\//.test(path)) return 'Post';
          if (/\/photos\//.test(path) || /\/photo/.test(path)) return 'Photo';
          if (/\/videos\//.test(path)) return 'Video';
          if (/\/events\//.test(path)) return 'Event';
          if (/\/groups\//.test(path)) return 'Group';
          return 'Page';
        case 'X (Twitter)':
          if (/\/status\//.test(path)) return 'Tweet';
          return 'Profile';
        case 'LinkedIn':
          if (/\/posts\//.test(path) || /\/pulse\//.test(path)) return 'Post';
          if (/\/company\//.test(path)) return 'Company';
          if (/\/in\//.test(path)) return 'Profile';
          if (/\/school\//.test(path)) return 'School';
          return 'Profile';
        case 'Pinterest':
          if (/\/pin\//.test(path)) return 'Pin';
          return 'Profile';
        default:
          return 'Profile';
      }
    }

    const found = [];
    const seen = new Set();
    const allLinks = document.querySelectorAll('a[href]');

    allLinks.forEach(a => {
      const href = (a.getAttribute('href') || '').trim();
      if (!href || href.startsWith('#') || href.startsWith('javascript')) return;

      let fullUrl;
      try { fullUrl = new URL(href, location.href).href; } catch { return; }

      for (const platform of platforms) {
        if (platform.patterns.some(p => p.test(fullUrl))) {
          const cleanUrl = fullUrl.split('?')[0].replace(/\/+$/, '');
          const key = platform.name + '|' + cleanUrl.toLowerCase();
          if (seen.has(key)) return;
          seen.add(key);

          found.push({
            platform: platform.name,
            icon: platform.icon,
            url: cleanUrl,
            type: classifyUrl(platform.name, cleanUrl),
            text: (a.textContent || '').trim().substring(0, 100),
          });
          return;
        }
      }
    });

    // Also check structured data for sameAs social links
    try {
      ldJsonNodes.forEach(script => {
        const data = JSON.parse(script.textContent);
        const items = Array.isArray(data) ? data : [data];
        items.forEach(item => {
          const sameAs = item.sameAs || item['@graph']?.find(g => g.sameAs)?.sameAs;
          if (Array.isArray(sameAs)) {
            sameAs.forEach(sUrl => {
              for (const platform of platforms) {
                if (platform.patterns.some(p => p.test(sUrl))) {
                  const cleanUrl = sUrl.split('?')[0].replace(/\/+$/, '');
                  const key = platform.name + '|' + cleanUrl.toLowerCase();
                  if (seen.has(key)) return;
                  seen.add(key);
                  found.push({ platform: platform.name, icon: platform.icon, url: cleanUrl, type: classifyUrl(platform.name, cleanUrl), text: '', source: 'schema' });
                  return;
                }
              }
            });
          }
        });
      });
    } catch (e) {}

    return { profiles: found, count: found.length };
  });

  // ================================================================
  // PAGE TYPE DETECTION 
  // ================================================================
  const pageType = safe(function detectPageType() {
    const ptPathname = location.pathname.toLowerCase();
    const ptHostname = location.hostname.toLowerCase();
    const searchParams = location.search.toLowerCase();

    // Collect JSON-LD types
    const jsonLdTypes = [];
    ldJsonNodes.forEach(script => {
      try {
        const data = JSON.parse(script.textContent);
        const items = data['@graph'] ? data['@graph'] : (Array.isArray(data) ? data : [data]);
        items.forEach(item => {
          if (item['@type']) {
            const types = Array.isArray(item['@type']) ? item['@type'] : [item['@type']];
            jsonLdTypes.push(...types);
          }
        });
      } catch (e) {}
    });

    const ogType = (propTag('og:type') || '').toLowerCase();
    const h1Text = (document.querySelector('h1')?.textContent || '').toLowerCase();
    const ptTitle = title.toLowerCase();
    const pathSegments = ptPathname.split('/').filter(s => s.length > 0);

    function isProduct() {
      if (jsonLdTypes.some(t => /^Product$|^IndividualProduct$|^ProductModel$/i.test(t))) return { match: true, confidence: 'high' };
      if (ogType === 'product' || ogType === 'product.item') return { match: true, confidence: 'high' };
      if (document.querySelector('meta[property="product:price:amount"]')) return { match: true, confidence: 'high' };
      if (/\/products?\/[^\/]+/.test(ptPathname) && pathSegments.length >= 2) return { match: true, confidence: 'high' };
      if (document.querySelector('[data-product-id], [data-variant-id], .product-form, form[action*="cart"]')) return { match: true, confidence: 'high' };
      if (document.querySelector('.shopify-section[id*="product"], .product-single, .product__info, .product-detail, .product__title')) return { match: true, confidence: 'medium' };
      if (document.querySelector('.single-product, .woocommerce-product-gallery')) return { match: true, confidence: 'high' };
      return { match: false };
    }

    function isCollection() {
      if (/\/products?\/[^\/]+/.test(ptPathname)) return { match: false };
      if (jsonLdTypes.some(t => /^CollectionPage$|^ItemList$|^OfferCatalog$|^SearchResultsPage$/i.test(t))) return { match: true, confidence: 'high' };
      if (/\/(collections?|categories?|category|shop|catalog|boutique|tienda|negozio)(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (/\/(collections?|categories?|category|shop|catalog)\/.+/.test(ptPathname) && pathSegments.length <= 3) {
        const productCards = document.querySelectorAll('.product-card, .collection-product, [data-product-card], .product-item, .product-grid-item');
        if (productCards.length > 2) return { match: true, confidence: 'high' };
        return { match: true, confidence: 'medium' };
      }
      const productCards = document.querySelectorAll('.product-card, .collection-product, [data-product-card], .product-item, .product-grid-item, .woocommerce ul.products li.product');
      if (productCards.length >= 4) return { match: true, confidence: 'medium' };
      return { match: false };
    }

    function isBlogArticle() {
      if (jsonLdTypes.some(t => /^(Article|BlogPosting|NewsArticle|TechArticle|ScholarlyArticle|Report)$/i.test(t))) return { match: true, confidence: 'high' };
      if (ogType === 'article') return { match: true, confidence: 'high' };
      if (document.querySelector('meta[property="article:published_time"]')) return { match: true, confidence: 'high' };
      if (document.querySelector('[itemtype*="schema.org/Article"], [itemtype*="schema.org/BlogPosting"], [itemtype*="schema.org/NewsArticle"]')) return { match: true, confidence: 'high' };
      if (/\/(blogs?|articles?|posts?|news|journal|magazine|actualites?|noticias?|notizie|nachrichten)\/[^\/]+\/[^\/]+/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (/\/(blog|article|post|news|journal|magazine|actualite|noticia|notizia|nachricht)(s)?\/([^\/]+)\/?$/.test(ptPathname)) {
        const slug = ptPathname.match(/\/(blog|article|post|news|journal|magazine|actualite|noticia|notizia|nachricht)(s)?\/([^\/]+)\/?$/)?.[3] || '';
        if (/^(page|tag|category|categorie|autor|author|archive)$/i.test(slug) || /^page\/\d+$/.test(slug) || /^\d+$/.test(slug)) return { match: false };
        return { match: true, confidence: 'medium' };
      }
      if (/\/\d{4}\/\d{2}\/[^\/]+/.test(ptPathname)) return { match: true, confidence: 'medium' };
      const article = document.querySelector('article');
      if (article && document.querySelector('time[datetime], .post-date, .entry-date, .published, .article-date')) return { match: true, confidence: 'medium' };
      return { match: false };
    }

    function isBlogIndex() {
      if (jsonLdTypes.some(t => /^Blog$/i.test(t))) return { match: true, confidence: 'high' };
      if (/\/(blogs?|articles?|posts?|news|journal|actualites?|noticias?|nachrichten)(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (/\/blog[-][a-z0-9-]+(\/)?(\?.*)?$/.test(ptPathname) && pathSegments.length <= 2) return { match: true, confidence: 'medium' };
      if (/\/(blogs?|articles?|posts?|news|journal)\/(page|pagina|seite)\/\d+/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (/\/(blogs?|articles?|posts?|news|journal)\/(category|tag|categorie|etiquette|autor|author)\/.+/.test(ptPathname)) return { match: true, confidence: 'medium' };
      return { match: false };
    }

    function isFAQ() {
      if (ptPathname === '/' || ptPathname === '' || ptPathname === '/index.html' || ptPathname === '/index.php') return { match: false };
      if (jsonLdTypes.some(t => /^FAQPage$/i.test(t))) return { match: true, confidence: 'high' };
      if (/\/(faq|frequently-asked|questions|aide|hilfe|preguntas-frecuentes|domande-frequenti|haeufige-fragen|foire-aux-questions)([-a-z0-9]*)?(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (document.querySelectorAll('[itemtype*="Question"]').length >= 3) return { match: true, confidence: 'high' };
      const hasFaqH1 = /faq|frequently asked|questions|foire aux questions|preguntas frecuentes/i.test(h1Text);
      const qElements = document.querySelectorAll('.faq-item, .faq-question, [data-faq], .qa-item');
      if (hasFaqH1 && qElements.length >= 2) return { match: true, confidence: 'medium' };
      if (hasFaqH1) {
        const detailsCount = document.querySelectorAll('details, .accordion-item').length;
        if (detailsCount >= 3) return { match: true, confidence: 'medium' };
      }
      return { match: false };
    }

    function isHomepage() {
      if (ptPathname === '/' || ptPathname === '' || ptPathname === '/index.html' || ptPathname === '/index.php' || ptPathname === '/home' || ptPathname === '/home/') return { match: true, confidence: 'high' };
      if (/^\/[a-z]{2}(\/)?$/.test(ptPathname)) return { match: true, confidence: 'medium' };
      if (/^\/[a-z]{2}-[a-z]{2}(\/)?$/.test(ptPathname)) return { match: true, confidence: 'medium' };
      return { match: false };
    }

    function isContact() {
      if (/\/(contact|kontakt|contacto|contatto|contatti|nous-contacter|contactez-nous|kontaktiere-uns)(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (document.querySelector('form') && /contact|kontakt|contacto|contatto|nous.contacter|contactez/i.test(h1Text)) return { match: true, confidence: 'medium' };
      return { match: false };
    }

    function isAbout() {
      if (/\/(about|about-us|a-propos|qui-sommes-nous|uber-uns|ueber-uns|chi-siamo|quienes-somos|sobre-nosotros)([-a-z0-9]*)?(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (/\/(notre-histoire|our-story|our-team|equipe|team|nuestra-historia|unsere-geschichte|la-nostra-storia)([-a-z0-9]*)?(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      return { match: false };
    }

    function isLegal() {
      const lastSegment = pathSegments[pathSegments.length - 1] || '';
      if (/^(privacy|privacy-policy|politique[-]?(de[-])?confidentialite|datenschutz|datenschutzrichtlinie|privacidad|politica[-]?privacidad|informativa[-]?privacy|politica[-]?privacidade)([-a-z0-9]*)?$/.test(lastSegment)) return { match: true, confidence: 'high', subType: 'privacy' };
      if (/^(terms|terms[-]of[-](service|use)|terms[-]and[-]conditions([-]of[-]sale)?|conditions[-]generales([-]vente)?|conditions[-](utilisation|uso)|cgv|cgu|agb|termini|condiciones|condizioni|nutzungsbedingungen|allgemeine[-]geschaeftsbedingungen)([-a-z0-9]*)?$/.test(lastSegment)) return { match: true, confidence: 'high', subType: 'terms' };
      if (/^(legal|legal[-]notice|mentions[-]legales|impressum|aviso[-]legal|note[-]legali)([-a-z0-9]*)?$/.test(lastSegment)) return { match: true, confidence: 'high', subType: 'legal' };
      if (/^(cookie|cookies|cookie[-]policy|politique[-]cookies)([-a-z0-9]*)?$/.test(lastSegment)) return { match: true, confidence: 'high', subType: 'cookies' };
      if (/^(refund|return|politique[-]?(de[-])?(remboursement|retour)|rueckerstattung|reembolso|rimborso)([-a-z0-9]*)?$/.test(lastSegment)) return { match: true, confidence: 'high', subType: 'legal' };
      if (/^(gdpr|rgpd|dsgvo)([-a-z0-9]*)?$/.test(lastSegment)) return { match: true, confidence: 'high', subType: 'legal' };
      if (/mentions[-]?legales|conditions[-]?generales|confidentialite|datenschutz|impressum/.test(lastSegment) && lastSegment.length > 20) return { match: true, confidence: 'medium', subType: 'legal' };
      return { match: false };
    }

    function isPricing() {
      if (/\/(pricing|plans|tarifs|preise|precios|prezzi|prices)(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (jsonLdTypes.some(t => /^PriceSpecification$/i.test(t))) return { match: true, confidence: 'medium' };
      if (/pricing|tarif|preise|planes|prezzi/i.test(h1Text) && document.querySelectorAll('[class*="pricing"], [class*="plan"], [class*="price-card"]').length >= 2) return { match: true, confidence: 'medium' };
      return { match: false };
    }

    function isService() {
      if (/\/(services?|prestations?|dienstleistungen?|servicios?|servizi)(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (jsonLdTypes.some(t => /^Service$/i.test(t))) return { match: true, confidence: 'high' };
      if (/\/(services?|prestations?|dienstleistungen?|servicios?|servizi)\/[^\/]+/.test(ptPathname)) return { match: true, confidence: 'medium' };
      return { match: false };
    }

    function isEvent() {
      if (jsonLdTypes.some(t => /^Event$|^BusinessEvent$|^SocialEvent$/i.test(t))) return { match: true, confidence: 'high' };
      if (/\/(events?|evenements?|veranstaltungen?|eventos?|eventi)(\/[^\/]+)?\/?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      return { match: false };
    }

    function isRecipe() {
      if (jsonLdTypes.some(t => /^Recipe$/i.test(t))) return { match: true, confidence: 'high' };
      if (/\/(recipes?|recettes?|rezepte?|recetas?|ricette?)(\/[^\/]+)?\/?$/.test(ptPathname)) return { match: true, confidence: 'medium' };
      return { match: false };
    }

    function isPortfolio() {
      if (/\/(portfolio|projects?|work|works|realisations?|projets?|projekte?|trabajos?|progetti|lavori)(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (/\/(portfolio|projects?|work|realisations?|projets?)\/[^\/]+/.test(ptPathname)) return { match: true, confidence: 'medium' };
      return { match: false };
    }

    function isLogin() {
      if (/\/(login|signin|sign-in|connexion|anmelden|iniciar-sesion|accedi|register|signup|sign-up|inscription|registrieren|registro|registrazione|account)(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      return { match: false };
    }

    function isSearchPage() {
      if (/\/(search|recherche|suche|buscar|cerca)(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      if (ptPathname.includes('/search') && searchParams.includes('q=')) return { match: true, confidence: 'high' };
      if (jsonLdTypes.some(t => /^SearchResultsPage$/i.test(t))) return { match: true, confidence: 'high' };
      return { match: false };
    }

    function isCheckout() {
      if (/\/(checkout|cart|panier|warenkorb|carrito|carrello|basket)(\/)?(\?.*)?$/.test(ptPathname)) return { match: true, confidence: 'high' };
      return { match: false };
    }

    function isLanding() {
      const nav = document.querySelector('nav, [role="navigation"]');
      const ctaEls = document.querySelectorAll('a.btn, a.button, button.cta, .hero-cta, a[class*="cta"], .hero a[href], .hero button');
      const pageLinks = document.querySelectorAll('a[href]');
      if (!nav && ctaEls.length >= 1 && pageLinks.length < 20) return { match: true, confidence: 'medium' };
      if (/\/(lp|landing|promo|offer|campaign)\//.test(ptPathname)) return { match: true, confidence: 'medium' };
      return { match: false };
    }

    // Priority-ordered detection
    let type = 'page';
    let confidence = 'low';

    const checks = [
      { fn: isHomepage, type: 'homepage' },
      { fn: isCheckout, type: 'checkout' },
      { fn: isLogin, type: 'login' },
      { fn: isSearchPage, type: 'search' },
      { fn: isProduct, type: 'product' },
      { fn: isRecipe, type: 'recipe' },
      { fn: isEvent, type: 'event' },
      { fn: isFAQ, type: 'faq' },
      { fn: isBlogArticle, type: 'article' },
      { fn: isBlogIndex, type: 'blog_index' },
      { fn: isCollection, type: 'collection' },
      { fn: isPricing, type: 'pricing' },
      { fn: isService, type: 'service' },
      { fn: isPortfolio, type: 'portfolio' },
      { fn: isContact, type: 'contact' },
      { fn: isAbout, type: 'about' },
      { fn: isLegal, type: 'legal' },
      { fn: isLanding, type: 'landing' },
    ];

    for (const check of checks) {
      const result = check.fn();
      if (result.match) {
        type = result.subType || check.type;
        confidence = result.confidence;
        break;
      }
    }

    return { type, confidence, jsonLdTypes, ogType };
  });

  // ================================================================
  // SEARCH INTENT DETECTION 
  // ================================================================
  const searchIntent = safe(function detectSearchIntent() {
    const siTitle = title.toLowerCase();
    const siH1 = (document.querySelector('h1')?.textContent || '').toLowerCase();
    const siMetaDesc = description.toLowerCase();
    const siBodyText = getBodyText().substring(0, 5000).toLowerCase();
    const combined = `${siTitle} ${siH1} ${siMetaDesc}`;

    let transactional = 0;
    let commercial = 0;
    let informational = 0;
    let navigational = 0;

    // Transactional signals
    const transactionalWords = /\b(buy|purchase|order|add to cart|checkout|shop|price|deal|discount|coupon|sale|subscribe|sign up|register|download|get started|free trial|pricing|acheter|commander|panier|prix|promo|solde|kaufen|bestellen|comprar|acquista)\b/gi;
    const transMatches = (combined.match(transactionalWords) || []).length;
    transactional += transMatches * 3;
    if (document.querySelector('form[action*="cart"], [data-action="add-to-cart"], .add-to-cart, button[name="add"], .shopify-payment-button')) transactional += 5;
    if (document.querySelector('meta[property="product:price:amount"], [itemprop="price"]')) transactional += 4;
    if (/\/cart|\/checkout|\/order|\/panier/.test(pathname)) transactional += 5;

    // Commercial signals
    const commercialWords = /\b(best|top|review|comparison|vs|versus|alternative|compare|rated|ranking|recommend|pros and cons|meilleur|comparatif|avis|classement|test|mejor|bewertung|migliore|confronto)\b/gi;
    const commMatches = (combined.match(commercialWords) || []).length;
    commercial += commMatches * 3;
    if (document.querySelectorAll('.product-card, .product-grid, [data-product-card]').length > 2) commercial += 3;
    if (/\/(compare|vs|review|best|top-|meilleur|comparatif|avis)/.test(pathname)) commercial += 4;

    // Informational signals
    const infoWords = /\b(how to|what is|guide|tutorial|learn|tips|steps|example|definition|explain|understand|meaning|comment|pourquoi|qu'est-ce|guide|tutoriel|apprendre|wie|was ist|anleitung|come|cosa|guida|cómo|qué es)\b/gi;
    const infoMatches = (combined.match(infoWords) || []).length;
    informational += infoMatches * 3;
    if (document.querySelector('article, [itemtype*="Article"], [itemtype*="BlogPosting"]')) informational += 3;
    if (document.querySelectorAll('h2').length >= 3) informational += 2;
    if (getBodyText().split(/\s+/).length > 800) informational += 3;
    if (/\/(blog|article|guide|how-to|tutorial|wiki|learn|faq)/.test(pathname)) informational += 4;

    // Navigational signals
    if (pathname === '/' || pathname === '') navigational += 5;
    if (/\/(about|contact|login|signup|account|profile|privacy|terms|legal)/.test(pathname)) navigational += 4;
    if (pathname === '/' || pathname === '/index.html') navigational += 3;

    const scores = { transactional, commercial, informational, navigational };
    const maxScore = Math.max(...Object.values(scores));
    let primary = 'informational';
    if (maxScore > 0) {
      primary = Object.keys(scores).find(k => scores[k] === maxScore) || 'informational';
    }

    const totalScore = transactional + commercial + informational + navigational;
    const ratio = totalScore > 0 ? maxScore / totalScore : 0;
    let siConfidence = 'low';
    if (ratio >= 0.6) siConfidence = 'high';
    else if (ratio >= 0.4) siConfidence = 'medium';

    return { primary, confidence: siConfidence, scores };
  });

  // ================================================================
  // SERP FEATURE ELIGIBILITY 
  // ================================================================
  const serpEligibility = safe(function analyzeSERPEligibility() {
    const results = [];

    const jsonLdTypes = [];
    const jsonLdData = [];
    ldJsonNodes.forEach(script => {
      try {
        const data = JSON.parse(script.textContent);
        const items = data['@graph'] ? data['@graph'] : (Array.isArray(data) ? data : [data]);
        items.forEach(item => {
          const types = Array.isArray(item['@type']) ? item['@type'] : [item['@type'] || ''];
          jsonLdTypes.push(...types);
          jsonLdData.push(item);
        });
      } catch (e) {}
    });

    // 1. FAQ Rich Result
    const hasFAQSchema = jsonLdTypes.some(t => /FAQPage/i.test(t));
    const hasFAQContent = document.querySelectorAll('details, [itemtype*="Question"], .faq-item').length >= 2;
    results.push({
      feature: 'FAQ', eligible: hasFAQSchema, partial: !hasFAQSchema && hasFAQContent,
      requirements: [{ label: 'FAQPage schema', met: hasFAQSchema }, { label: 'Question/Answer pairs', met: hasFAQContent || hasFAQSchema }],
      fix: hasFAQSchema ? null : 'Add FAQPage JSON-LD with mainEntity containing Question/acceptedAnswer pairs'
    });

    // 2. Product Rich Result
    const hasProductSchema = jsonLdTypes.some(t => /Product/i.test(t));
    const productData = jsonLdData.find(d => /Product/i.test(d['@type']));
    const hasPrice = productData?.offers?.price || productData?.offers?.[0]?.price || document.querySelector('[itemprop="price"], meta[property="product:price:amount"]');
    const hasProductReviews = productData?.aggregateRating || productData?.review || document.querySelector('[itemprop="aggregateRating"]');
    results.push({
      feature: 'Product', eligible: hasProductSchema && !!hasPrice, partial: hasProductSchema && !hasPrice,
      requirements: [{ label: 'Product schema', met: hasProductSchema }, { label: 'Price/Offers', met: !!hasPrice }, { label: 'Reviews/Rating', met: !!hasProductReviews }],
      fix: !hasProductSchema ? 'Add Product JSON-LD with name, image, and offers (price, availability)' : (!hasPrice ? 'Add offers.price to Product schema' : null)
    });

    // 3. Article Rich Result
    const hasArticleSchema = jsonLdTypes.some(t => /Article|BlogPosting|NewsArticle/i.test(t));
    const articleData = jsonLdData.find(d => /Article|BlogPosting|NewsArticle/i.test(d['@type']));
    const hasAuthor = articleData?.author || document.querySelector('[itemprop="author"], meta[name="author"]');
    const hasDatePub = articleData?.datePublished || document.querySelector('meta[property="article:published_time"]');
    results.push({
      feature: 'Article', eligible: hasArticleSchema && !!hasAuthor && !!hasDatePub, partial: hasArticleSchema && (!hasAuthor || !hasDatePub),
      requirements: [{ label: 'Article/BlogPosting schema', met: hasArticleSchema }, { label: 'Author', met: !!hasAuthor }, { label: 'datePublished', met: !!hasDatePub }],
      fix: !hasArticleSchema ? 'Add Article JSON-LD with headline, author, datePublished, image' : null
    });

    // 4. Breadcrumbs
    const hasBreadcrumb = jsonLdTypes.some(t => /BreadcrumbList/i.test(t));
    const hasBreadcrumbHTML = !!document.querySelector('[itemtype*="BreadcrumbList"], nav[aria-label*="breadcrumb"], .breadcrumb, .breadcrumbs');
    results.push({
      feature: 'Breadcrumbs', eligible: hasBreadcrumb, partial: !hasBreadcrumb && hasBreadcrumbHTML,
      requirements: [{ label: 'BreadcrumbList schema', met: hasBreadcrumb }, { label: 'Breadcrumb navigation', met: hasBreadcrumbHTML || hasBreadcrumb }],
      fix: hasBreadcrumb ? null : 'Add BreadcrumbList JSON-LD with itemListElement'
    });

    // 5. Sitelinks Search Box
    const hasSearchAction = jsonLdData.some(d => JSON.stringify(d).includes('SearchAction'));
    const hasWebSite = jsonLdTypes.some(t => /WebSite/i.test(t));
    const hasSearchForm = !!document.querySelector('form[role="search"], input[type="search"], form[action*="search"]');
    results.push({
      feature: 'Sitelinks Search', eligible: hasSearchAction && hasWebSite, partial: hasSearchForm && !hasSearchAction,
      requirements: [{ label: 'WebSite schema', met: hasWebSite }, { label: 'SearchAction', met: hasSearchAction }, { label: 'Search functionality', met: hasSearchForm || hasSearchAction }],
      fix: !hasSearchAction ? 'Add WebSite JSON-LD with potentialAction SearchAction' : null
    });

    // 6. HowTo
    const hasHowTo = jsonLdTypes.some(t => /HowTo/i.test(t));
    const hasSteps = document.querySelectorAll('ol li, .step, [itemtype*="HowToStep"]').length >= 3;
    results.push({
      feature: 'How-To', eligible: hasHowTo, partial: !hasHowTo && hasSteps,
      requirements: [{ label: 'HowTo schema', met: hasHowTo }, { label: 'Ordered steps', met: hasSteps || hasHowTo }],
      fix: hasHowTo ? null : 'Add HowTo JSON-LD with name and step array'
    });

    // 7. Video
    const hasVideoSchema = jsonLdTypes.some(t => /VideoObject/i.test(t));
    const hasVideo = document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"]').length > 0;
    results.push({
      feature: 'Video', eligible: hasVideoSchema, partial: hasVideo && !hasVideoSchema,
      requirements: [{ label: 'VideoObject schema', met: hasVideoSchema }, { label: 'Video on page', met: hasVideo || hasVideoSchema }],
      fix: hasVideo && !hasVideoSchema ? 'Add VideoObject JSON-LD with name, description, thumbnailUrl, uploadDate' : null
    });

    // 8. Recipe
    const hasRecipe = jsonLdTypes.some(t => /Recipe/i.test(t));
    results.push({
      feature: 'Recipe', eligible: hasRecipe, partial: false,
      requirements: [{ label: 'Recipe schema', met: hasRecipe }], fix: null
    });

    // 9. Event
    const hasEvent = jsonLdTypes.some(t => /Event/i.test(t));
    results.push({
      feature: 'Event', eligible: hasEvent, partial: false,
      requirements: [{ label: 'Event schema', met: hasEvent }], fix: null
    });

    // 10. Organization Knowledge Panel
    const hasOrg = jsonLdTypes.some(t => /Organization|LocalBusiness/i.test(t));
    const orgData = jsonLdData.find(d => /Organization|LocalBusiness/i.test(d['@type']));
    const hasLogo = orgData?.logo || document.querySelector('link[rel="icon"], link[rel="apple-touch-icon"]');
    const hasSameAs = orgData?.sameAs && orgData.sameAs.length > 0;
    results.push({
      feature: 'Knowledge Panel', eligible: hasOrg && !!hasLogo && !!hasSameAs, partial: hasOrg && (!hasLogo || !hasSameAs),
      requirements: [{ label: 'Organization schema', met: hasOrg }, { label: 'Logo', met: !!hasLogo }, { label: 'sameAs (social links)', met: !!hasSameAs }],
      fix: !hasOrg ? 'Add Organization JSON-LD with name, url, logo, sameAs' : null
    });

    const eligible = results.filter(r => r.eligible).length;
    const partial = results.filter(r => r.partial).length;

    return { features: results, eligibleCount: eligible, partialCount: partial, totalChecked: results.length };
  });

  // ================================================================
  // CONTENT GAPS 
  // ================================================================
  const contentGaps = safe(function analyzeContentGaps() {
    const cgH2s = Array.from(document.querySelectorAll('h2')).map(el => el.textContent.trim().toLowerCase());
    const cgH3s = Array.from(document.querySelectorAll('h3')).map(el => el.textContent.trim().toLowerCase());
    const allCgHeadings = [...cgH2s, ...cgH3s];
    const cgBodyText = getBodyText().toLowerCase();
    const cgWordCount = cgBodyText.split(/\s+/).filter(w => w.length > 0).length;

    const gaps = [];

    const topicPatterns = [
      { keywords: ['price', 'cost', 'pricing', 'prix', 'coût', 'preis', 'precio', 'prezzo'], section: 'Pricing / Cost', relevant: /buy|shop|product|service|offer|price|plan/i },
      { keywords: ['faq', 'question', 'asked', 'foire aux questions'], section: 'FAQ Section', relevant: /guide|how|product|service/i },
      { keywords: ['review', 'testimonial', 'avis', 'témoignage', 'bewertung', 'recensione'], section: 'Reviews / Testimonials', relevant: /product|service|buy|shop/i },
      { keywords: ['compare', 'comparison', 'vs', 'alternative', 'comparatif'], section: 'Comparison / Alternatives', relevant: /product|service|tool|software|best/i },
      { keywords: ['how to', 'step', 'guide', 'tutorial', 'comment', 'anleitung', 'guida'], section: 'How-To / Steps', relevant: /learn|guide|tutorial|how|use/i },
      { keywords: ['benefit', 'advantage', 'why', 'avantage', 'pourquoi', 'vorteil'], section: 'Benefits / Why', relevant: /product|service|feature|offer/i },
      { keywords: ['conclusion', 'summary', 'takeaway', 'résumé'], section: 'Conclusion / Summary', relevant: /article|blog|guide|review/i },
      { keywords: ['example', 'case study', 'use case', 'exemple', 'beispiel'], section: 'Examples / Case Studies', relevant: /guide|how|product|service|feature/i }
    ];

    topicPatterns.forEach(pattern => {
      const hasSection = allCgHeadings.some(h => pattern.keywords.some(kw => h.includes(kw)));
      const isRelevant = pattern.relevant.test(cgBodyText.substring(0, 2000));
      if (!hasSection && isRelevant) {
        gaps.push({ section: pattern.section, type: 'missing_section' });
      }
    });

    if (cgWordCount > 500 && cgH2s.length < 3) {
      gaps.push({ section: 'More H2 sub-sections needed', type: 'structure', detail: `${cgH2s.length} H2s for ${cgWordCount} words` });
    }
    if (cgWordCount > 1000 && cgH3s.length < 2) {
      gaps.push({ section: 'Add H3 sub-headings', type: 'structure', detail: 'Long content benefits from H3 subsections' });
    }

    const cgImages = document.querySelectorAll('img').length;
    const cgTables = document.querySelectorAll('table').length;
    const cgLists = document.querySelectorAll('ul, ol').length;

    if (cgWordCount > 500 && cgImages === 0) {
      gaps.push({ section: 'Add visual content (images)', type: 'media' });
    }
    if (cgWordCount > 800 && cgTables === 0 && cgLists < 2) {
      gaps.push({ section: 'Add structured elements (tables or lists)', type: 'media' });
    }

    return { gaps, gapCount: gaps.length, headingCount: allCgHeadings.length, wordCount: cgWordCount };
  });

  // ================================================================
  // ENHANCED ENTITY EXTRACTION 
  // ================================================================
  const entitiesDetailed = safe(function extractEntities() {
    const body = document.body;
    if (!body) return { available: false, entities: [], totalCount: 0, linkedCount: 0, coverageScore: 0 };

    const text = body.innerText || '';
    const entities = [];
    const seen = new Set();

    // 1. From JSON-LD
    ldJsonNodes.forEach(script => {
      try {
        const data = JSON.parse(script.textContent);
        const items = data['@graph'] ? data['@graph'] : (Array.isArray(data) ? data : [data]);
        items.forEach(item => {
          if (item.name && !seen.has(item.name.toLowerCase())) {
            seen.add(item.name.toLowerCase());
            entities.push({ name: item.name, type: item['@type'] || 'Thing', source: 'schema', linked: true });
          }
          if (item.author) {
            const authorName = typeof item.author === 'string' ? item.author : item.author.name;
            if (authorName && !seen.has(authorName.toLowerCase())) {
              seen.add(authorName.toLowerCase());
              entities.push({ name: authorName, type: 'Person', source: 'schema', linked: true });
            }
          }
          if (item.publisher?.name && !seen.has(item.publisher.name.toLowerCase())) {
            seen.add(item.publisher.name.toLowerCase());
            entities.push({ name: item.publisher.name, type: 'Organization', source: 'schema', linked: true });
          }
          if (item.brand?.name && !seen.has(item.brand.name.toLowerCase())) {
            seen.add(item.brand.name.toLowerCase());
            entities.push({ name: item.brand.name, type: 'Brand', source: 'schema', linked: true });
          }
        });
      } catch (e) {}
    });

    // 2. Meta author
    const metaAuthor = document.querySelector('meta[name="author"]')?.getAttribute('content');
    if (metaAuthor && !seen.has(metaAuthor.toLowerCase())) {
      seen.add(metaAuthor.toLowerCase());
      entities.push({ name: metaAuthor, type: 'Person', source: 'meta', linked: false });
    }

    // 3. Heuristic NER from content
    const capPattern = /\b([A-ZÀ-Ö][a-zà-ö]+(?:\s+(?:of|the|and|de|del|di|von|van|et|und|y)\s+)?[A-ZÀ-Ö][a-zà-ö]+(?:\s+[A-ZÀ-Ö][a-zà-ö]+)?)\b/g;
    const contentSample = text.substring(0, 10000);
    let match;
    const candidateCounts = {};
    while ((match = capPattern.exec(contentSample)) !== null) {
      const name = match[1].trim();
      if (name.length >= 4 && name.length <= 60) {
        const key = name.toLowerCase();
        candidateCounts[key] = (candidateCounts[key] || { name, count: 0 });
        candidateCounts[key].count++;
      }
    }

    Object.values(candidateCounts).forEach(({ name, count }) => {
      if (count >= 2 && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        entities.push({ name, type: 'Entity', source: 'content', linked: false, mentions: count });
      }
    });

    const linkedCount = entities.filter(e => e.linked).length;
    const totalCount = entities.length;
    const coverageScore = totalCount > 0 ? Math.round((linkedCount / totalCount) * 100) : 0;

    return {
      available: true,
      entities: entities.slice(0, 30),
      totalCount,
      linkedCount,
      unlinkedCount: totalCount - linkedCount,
      coverageScore
    };
  });

  // ================================================================
  // INDEXATION HINTS 
  // ================================================================
  const indexationHints = safe(function analyzeIndexationHints() {
    const issues = [];

    // 1. Canonical checks
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    const canonicalHref = canonicalEl?.getAttribute('href') || '';
    const currentUrl = location.href;

    if (canonicalEl) {
      try {
        const canonicalUrl = new URL(canonicalHref, origin).href;
        const normalizedCurrent = new URL(currentUrl).href;
        if (canonicalUrl !== normalizedCurrent) {
          issues.push({ type: 'canonical_mismatch', severity: 'warning', message: 'Canonical points to different URL', detail: canonicalHref });
        }
      } catch (e) {
        issues.push({ type: 'canonical_invalid', severity: 'error', message: 'Invalid canonical URL', detail: canonicalHref });
      }
    } else {
      issues.push({ type: 'canonical_missing', severity: 'info', message: 'No canonical URL set - search engines will choose one' });
    }

    // 2. Meta robots conflicts
    const robotsMeta = document.querySelector('meta[name="robots"]');
    const robotsContent = robotsMeta?.getAttribute('content')?.toLowerCase() || '';
    const isNoindex = robotsContent.includes('noindex');
    const isNofollow = robotsContent.includes('nofollow');
    const isNosnippet = robotsContent.includes('nosnippet');
    const maxSnippet = robotsContent.match(/max-snippet:(-?\d+)/);

    if (isNoindex && canonicalEl) {
      issues.push({ type: 'noindex_canonical', severity: 'error', message: 'Conflicting signals: page has both noindex AND canonical' });
    }
    if (isNoindex && isNofollow) {
      issues.push({ type: 'noindex_nofollow', severity: 'warning', message: 'Both noindex and nofollow - links on this page won\'t pass value' });
    }
    if (isNosnippet) {
      issues.push({ type: 'nosnippet', severity: 'warning', message: 'nosnippet prevents AI from showing your content in snippets' });
    }
    if (maxSnippet && parseInt(maxSnippet[1]) >= 0 && parseInt(maxSnippet[1]) < 50) {
      issues.push({ type: 'max_snippet_low', severity: 'info', message: `max-snippet:${maxSnippet[1]} limits snippet length` });
    }

    // 3. X-Robots-Tag
    const httpEquivRobots = document.querySelector('meta[http-equiv="X-Robots-Tag"]');
    if (httpEquivRobots) {
      issues.push({ type: 'x_robots_meta', severity: 'info', message: `X-Robots-Tag via meta: ${httpEquivRobots.getAttribute('content')}` });
    }

    // 4. Meta refresh redirect
    const metaRefresh = document.querySelector('meta[http-equiv="refresh"]');
    if (metaRefresh) {
      issues.push({ type: 'meta_refresh', severity: 'warning', message: 'Meta refresh detected - use 301 redirect instead', detail: metaRefresh.getAttribute('content') });
    }

    // 5. JavaScript redirects
    const inlineScriptEls = document.querySelectorAll('script:not([src])');
    let jsRedirect = false;
    inlineScriptEls.forEach(s => {
      if (/window\.location\s*[=.]|location\.href\s*=|location\.replace/i.test(s.textContent?.substring(0, 500) || '')) {
        jsRedirect = true;
      }
    });
    if (jsRedirect) {
      issues.push({ type: 'js_redirect', severity: 'warning', message: 'JavaScript redirect detected - may not be followed by all crawlers' });
    }

    // 6. Pagination
    const prevLink = document.querySelector('link[rel="prev"]');
    const nextLink = document.querySelector('link[rel="next"]');
    const hasPagination = !!(prevLink || nextLink);

    const errorCount = issues.filter(i => i.severity === 'error').length;
    const warningCount = issues.filter(i => i.severity === 'warning').length;

    return {
      issues,
      issueCount: issues.length,
      errorCount,
      warningCount,
      isIndexable: !isNoindex,
      hasCanonical: !!canonicalEl,
      hasPagination,
      robotsDirective: robotsContent || 'none'
    };
  });

  // ================================================================
  // MULTI-LANG SEO 
  // ================================================================
  const multiLangSeo = safe(function analyzeMultiLangSeo() {
    const hreflangTags = document.querySelectorAll('link[rel="alternate"][hreflang]');
    if (hreflangTags.length === 0) {
      return { available: false, count: 0, entries: [], issues: [] };
    }

    const entries = [];
    const mlIssues = [];
    const seenLangs = new Set();

    hreflangTags.forEach(tag => {
      const lang = (tag.getAttribute('hreflang') || '').toLowerCase();
      const href = tag.getAttribute('href') || '';
      entries.push({ lang, href });
      seenLangs.add(lang);
    });

    const hasXDefault = seenLangs.has('x-default');
    if (!hasXDefault) {
      mlIssues.push({ type: 'no_x_default', severity: 'warning', message: 'Missing x-default hreflang - add a default fallback URL' });
    }

    const currentUrl = location.href;
    const currentLang = document.documentElement.getAttribute('lang')?.toLowerCase() || '';
    const hasSelfRef = entries.some(e => {
      try { return new URL(e.href, origin).href === new URL(currentUrl).href; } catch { return false; }
    });
    if (!hasSelfRef) {
      mlIssues.push({ type: 'no_self_ref', severity: 'error', message: 'Current page not self-referenced in hreflang tags' });
    }

    const validLangPattern = /^[a-z]{2}(-[a-z]{2})?$|^x-default$/;
    entries.forEach(e => {
      if (!validLangPattern.test(e.lang)) {
        mlIssues.push({ type: 'invalid_lang', severity: 'error', message: `Invalid hreflang code: "${e.lang}"` });
      }
    });

    const langCounts = {};
    entries.forEach(e => { langCounts[e.lang] = (langCounts[e.lang] || 0) + 1; });
    Object.entries(langCounts).forEach(([lang, count]) => {
      if (count > 1) {
        mlIssues.push({ type: 'duplicate_lang', severity: 'warning', message: `Duplicate hreflang for "${lang}" (${count} times)` });
      }
    });

    if (currentLang && !seenLangs.has(currentLang) && !seenLangs.has(currentLang.split('-')[0])) {
      mlIssues.push({ type: 'lang_mismatch', severity: 'warning', message: `Page lang="${currentLang}" not found in hreflang tags` });
    }

    entries.forEach(e => {
      if (!e.href) {
        mlIssues.push({ type: 'empty_href', severity: 'error', message: `Empty href for hreflang="${e.lang}"` });
      }
    });

    return {
      available: true,
      count: entries.length,
      entries,
      languages: [...seenLangs],
      hasXDefault,
      hasSelfRef,
      issues: mlIssues,
      issueCount: mlIssues.length,
      pageLang: currentLang
    };
  });

  // ================================================================
  // SECURITY SEO 
  // ================================================================
  const securitySeo = safe(function analyzeSecuritySeo() {
    const checks = [];

    const isHttps = protocol === 'https:';
    checks.push({ id: 'https', label: 'HTTPS', passed: isHttps, detail: isHttps ? 'Secure connection' : 'Not using HTTPS - critical for SEO & trust' });

    let mixedCount = 0;
    if (isHttps) {
      document.querySelectorAll('img[src^="http:"], script[src^="http:"], link[href^="http:"], iframe[src^="http:"]').forEach(() => mixedCount++);
    }
    checks.push({ id: 'mixed', label: 'Mixed Content', passed: mixedCount === 0, detail: mixedCount > 0 ? `${mixedCount} insecure resource(s) loaded over HTTP` : 'No mixed content' });

    const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    checks.push({ id: 'csp', label: 'CSP', passed: !!csp, detail: csp ? 'Content Security Policy set' : 'No CSP meta tag (may be set via HTTP header)', severity: 'info' });

    const referrer = document.querySelector('meta[name="referrer"]');
    checks.push({ id: 'referrer', label: 'Referrer Policy', passed: !!referrer, detail: referrer ? `Policy: ${referrer.getAttribute('content')}` : 'No referrer policy meta tag', severity: 'info' });

    let insecureScripts = 0;
    if (isHttps) {
      document.querySelectorAll('script[src^="http://"]').forEach(() => insecureScripts++);
    }
    if (insecureScripts > 0) {
      checks.push({ id: 'insecure_scripts', label: 'Insecure Scripts', passed: false, detail: `${insecureScripts} script(s) loaded over HTTP` });
    }

    const passed = checks.filter(c => c.passed).length;
    return { checks, passed, total: checks.length };
  });

  // ================================================================
  // JS ERRORS 
  // ================================================================
  const jsErrors = safe(function analyzeJsErrors() {
    const issues = [];

    // Broken images
    const allImgs = document.querySelectorAll('img');
    let brokenImages = 0;
    allImgs.forEach(img => {
      if (img.naturalWidth === 0 && img.naturalHeight === 0 && img.src && !img.src.startsWith('data:') && img.complete) {
        brokenImages++;
      }
    });
    if (brokenImages > 0) {
      issues.push({ type: 'broken_images', severity: 'warning', message: `${brokenImages} broken image(s) detected`, count: brokenImages });
    }

    // Empty links
    const emptyLinks = document.querySelectorAll('a[href=""], a[href="#"], a[href="javascript:void(0)"]').length;
    if (emptyLinks > 0) {
      issues.push({ type: 'empty_links', severity: 'info', message: `${emptyLinks} empty/placeholder link(s)`, count: emptyLinks });
    }

    // Inline event handlers
    const inlineHandlers = document.querySelectorAll('[onclick], [onmouseover], [onload], [onerror]').length;
    if (inlineHandlers > 3) {
      issues.push({ type: 'inline_handlers', severity: 'info', message: `${inlineHandlers} inline event handler(s) - consider external JS`, count: inlineHandlers });
    }

    // Deprecated HTML elements
    const deprecatedAPIs = document.querySelectorAll('applet, blink, marquee, frame, frameset').length;
    if (deprecatedAPIs > 0) {
      issues.push({ type: 'deprecated', severity: 'warning', message: `${deprecatedAPIs} deprecated HTML element(s)`, count: deprecatedAPIs });
    }

    return { issues, issueCount: issues.length };
  });

  // ================================================================
  // VIDEO ANALYSIS 
  // ================================================================
  const videoAnalysis = safe(function analyzeVideos() {
    const videos = [];

    // HTML5 video
    document.querySelectorAll('video').forEach(vid => {
      videos.push({
        type: 'html5',
        src: vid.src || vid.querySelector('source')?.src || '',
        hasLazy: vid.getAttribute('loading') === 'lazy' || vid.hasAttribute('data-src'),
        width: vid.width || vid.getAttribute('width') || '',
        height: vid.height || vid.getAttribute('height') || ''
      });
    });

    // YouTube
    document.querySelectorAll('iframe[src*="youtube.com"], iframe[src*="youtu.be"], iframe[data-src*="youtube"]').forEach(iframe => {
      const src = iframe.src || iframe.dataset.src || '';
      videos.push({
        type: 'youtube',
        src,
        hasLazy: iframe.getAttribute('loading') === 'lazy' || iframe.hasAttribute('data-src'),
        width: iframe.width || iframe.getAttribute('width') || '',
        height: iframe.height || iframe.getAttribute('height') || ''
      });
    });

    // Vimeo
    document.querySelectorAll('iframe[src*="vimeo.com"], iframe[data-src*="vimeo"]').forEach(iframe => {
      const src = iframe.src || iframe.dataset.src || '';
      videos.push({
        type: 'vimeo',
        src,
        hasLazy: iframe.getAttribute('loading') === 'lazy' || iframe.hasAttribute('data-src'),
        width: iframe.width || iframe.getAttribute('width') || '',
        height: iframe.height || iframe.getAttribute('height') || ''
      });
    });

    // VideoObject schema check
    let hasVideoSchema = false;
    ldJsonNodes.forEach(script => {
      try { if (/VideoObject/i.test(script.textContent)) hasVideoSchema = true; } catch (e) {}
    });

    const notLazy = videos.filter(v => !v.hasLazy).length;
    const vidIssues = [];
    if (videos.length > 0 && !hasVideoSchema) {
      vidIssues.push({ message: 'Video found but no VideoObject schema - add JSON-LD for video rich results' });
    }
    if (notLazy > 0) {
      vidIssues.push({ message: `${notLazy} video(s) without lazy loading` });
    }

    return {
      count: videos.length,
      videos: videos.slice(0, 10),
      hasVideoSchema,
      notLazy,
      issues: vidIssues,
      types: {
        html5: videos.filter(v => v.type === 'html5').length,
        youtube: videos.filter(v => v.type === 'youtube').length,
        vimeo: videos.filter(v => v.type === 'vimeo').length
      }
    };
  });

  // ================================================================
  // ADVANCED TECHNICAL 
  // ================================================================
  const advancedTechnical = safe(function analyzeAdvancedTechnical() {
    const results = {
      resourceHints: { preconnect: [], prefetch: [], preload: [], dnsPrefetch: [] },
      rendering: { type: 'unknown', jsFramework: null, hydrationDetected: false },
      performance: { domElements: 0, domDepth: 0, criticalRequestChains: 0 },
      serverHints: { http2: null, serverTiming: false },
      contentFreshness: { publishDate: null, modifiedDate: null, ageInDays: null, staleContentWarnings: [] }
    };

    // === RESOURCE HINTS ===
    document.querySelectorAll('link[rel="preconnect"]').forEach(el => {
      results.resourceHints.preconnect.push(el.href);
    });
    document.querySelectorAll('link[rel="prefetch"]').forEach(el => {
      results.resourceHints.prefetch.push(el.href);
    });
    document.querySelectorAll('link[rel="preload"]').forEach(el => {
      results.resourceHints.preload.push({
        href: el.href,
        as: el.getAttribute('as') || 'unknown',
        type: el.getAttribute('type') || ''
      });
    });
    document.querySelectorAll('link[rel="dns-prefetch"]').forEach(el => {
      results.resourceHints.dnsPrefetch.push(el.href);
    });

    // === RENDERING TYPE ===
    const rootEl = document.querySelector('#root, #app, #__next, #__nuxt, #svelte, [data-reactroot]');
    if (rootEl) {
      if (document.querySelector('[data-reactroot], [data-react-helmet]')) {
        results.rendering.jsFramework = 'React';
      } else if (document.querySelector('#__next, [data-nextjs-page]')) {
        results.rendering.jsFramework = 'Next.js';
      } else if (document.querySelector('#__nuxt, [data-server-rendered]')) {
        results.rendering.jsFramework = 'Nuxt';
      } else if (document.querySelector('[data-v-]') || document.querySelector('[data-vue-]')) {
        results.rendering.jsFramework = 'Vue';
      } else if (document.querySelector('ng-version, [ng-version], [_ngcontent]')) {
        results.rendering.jsFramework = 'Angular';
      }

      if (rootEl && rootEl.children.length > 2) {
        results.rendering.type = 'ssr';
        results.rendering.hydrationDetected = !!document.querySelector('[data-reactroot], [data-server-rendered], [data-nextjs-page]');
      } else {
        results.rendering.type = 'csr';
      }
    } else {
      results.rendering.type = 'static';
    }

    // === DOM COMPLEXITY ===
    results.performance.domElements = document.querySelectorAll('*').length;

    let maxDepth = 0;
    function measureDepth(el, depth) {
      if (depth > maxDepth) maxDepth = depth;
      if (depth > 50) return;
      for (const child of el.children) {
        measureDepth(child, depth + 1);
      }
    }
    measureDepth(document.documentElement, 0);
    results.performance.domDepth = maxDepth;

    // === CONTENT FRESHNESS ===
    const pubMeta = document.querySelector('meta[property="article:published_time"]');
    if (pubMeta) {
      results.contentFreshness.publishDate = pubMeta.getAttribute('content');
    } else {
      const timeEl = document.querySelector('time[datetime]') || document.querySelector('[itemprop="datePublished"]');
      if (timeEl) {
        results.contentFreshness.publishDate = timeEl.getAttribute('datetime') || timeEl.textContent.trim();
      }
    }

    const modMeta = document.querySelector('meta[property="article:modified_time"]');
    if (modMeta) {
      results.contentFreshness.modifiedDate = modMeta.getAttribute('content');
    } else {
      const modEl = document.querySelector('[itemprop="dateModified"]');
      if (modEl) {
        results.contentFreshness.modifiedDate = modEl.getAttribute('datetime') || modEl.textContent.trim();
      }
    }

    const dateStr = results.contentFreshness.modifiedDate || results.contentFreshness.publishDate;
    if (dateStr) {
      try {
        const date = new Date(dateStr);
        if (!isNaN(date.getTime())) {
          const ageMs = Date.now() - date.getTime();
          results.contentFreshness.ageInDays = Math.round(ageMs / (1000 * 60 * 60 * 24));
          if (results.contentFreshness.ageInDays > 365) {
            results.contentFreshness.staleContentWarnings.push('Content is over 1 year old - consider updating');
          }
          if (results.contentFreshness.ageInDays > 730) {
            results.contentFreshness.staleContentWarnings.push('Content is over 2 years old - may be considered stale');
          }
        }
      } catch(e) {}
    } else {
      results.contentFreshness.staleContentWarnings.push('No publication or modification date found');
    }

    // Check for outdated year references
    const currentYear = new Date().getFullYear();
    const bodyTextForYears = getBodyText();
    const yearPattern = /\b(20[12]\d)\b/g;
    const years = [];
    let yearMatch;
    while ((yearMatch = yearPattern.exec(bodyTextForYears)) !== null) {
      const year = parseInt(yearMatch[1]);
      if (year < currentYear - 2 && year >= 2010) {
        years.push(year);
      }
    }
    if (years.length > 3) {
      const oldestYear = Math.min(...years);
      results.contentFreshness.staleContentWarnings.push('Content references years as old as ' + oldestYear + ' - verify information is current');
    }

    return results;
  });

  // ---------- GEO / AI READINESS (keep existing + enhanced) ----------
  // Use detailed citability score if available, else basic
  const citabilityScoreValue = citabilityDetailed?.score || 0;

  // Basic citability fallback
  let basicCitabilityScore = 0;
  if (description && description.length >= 50 && description.length <= 160) basicCitabilityScore += 15;
  if (headings.h1.length === 1) basicCitabilityScore += 10;
  if (wordCount >= 300) basicCitabilityScore += 10;
  if (wordCount >= 1000) basicCitabilityScore += 10;
  const hasFAQ = schemas.some(s => /faq|question/i.test(s.type));
  if (hasFAQ) basicCitabilityScore += 15;
  if (topEntities.length >= 5) basicCitabilityScore += 10;
  const listCount = document.querySelectorAll('ul, ol').length;
  const tableCount = document.querySelectorAll('table').length;
  if (listCount >= 3) basicCitabilityScore += 10;
  if (tableCount >= 1) basicCitabilityScore += 10;
  if (sentenceCount >= 20) basicCitabilityScore += 10;
  basicCitabilityScore = Math.min(100, basicCitabilityScore);

  const citabilityScore = citabilityDetailed?.available ? citabilityDetailed.score : basicCitabilityScore;

  // Use detailed EEAT score if available, else basic
  const eeatScoreValue = eeatDetailed?.totalScore || 0;

  let basicEeatScore = 0;
  if (author || schemas.some(s => /Person|Author/i.test(s.type))) basicEeatScore += 20;
  if (schemas.some(s => /Organization/i.test(s.type))) basicEeatScore += 15;
  if (linksStats.external > 0) basicEeatScore += 10;
  const datePattern = /\b(20\d{2})\b/;
  if (datePattern.test(fullText)) basicEeatScore += 10;
  if (document.querySelector('time[datetime]') || schemas.some(s => /Article|BlogPosting/i.test(s.type))) basicEeatScore += 15;
  if (/about|qui sommes|à propos/i.test(allHtml)) basicEeatScore += 10;
  if (/contact|nous contacter/i.test(allHtml)) basicEeatScore += 10;
  if (protocol === 'https:') basicEeatScore += 10;
  basicEeatScore = Math.min(100, basicEeatScore);

  const eeatScore = eeatDetailed ? eeatDetailed.totalScore : basicEeatScore;

  // 3) Multi-modal content
  let multimodalScore = 0;
  if (imageData.length >= 3) multimodalScore += 25;
  if (imagesStats.withAlt / Math.max(1, imageData.length) >= 0.8) multimodalScore += 25;
  const videos = document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"]').length;
  if (videos >= 1) multimodalScore += 20;
  if (schemas.some(s => /VideoObject|ImageObject/i.test(s.type))) multimodalScore += 15;
  if (imagesStats.modernFormats >= 1) multimodalScore += 15;
  multimodalScore = Math.min(100, multimodalScore);

  // 4) Technical AI & Data
  let technicalAiScore = 0;
  if (schemas.length >= 1) technicalAiScore += 20;
  if (schemas.length >= 3) technicalAiScore += 10;
  if (canonical) technicalAiScore += 10;
  if (language) technicalAiScore += 10;
  if (og.title && og.description) technicalAiScore += 10;
  if (hreflangs.length > 0) technicalAiScore += 10;
  if (protocol === 'https:') technicalAiScore += 10;
  if (microdata > 0 || schemas.length >= 1) technicalAiScore += 10;
  if (description) technicalAiScore += 10;
  technicalAiScore = Math.min(100, technicalAiScore);

  const geoScore = Math.round((citabilityScore + eeatScore + multimodalScore + technicalAiScore) / 4);

  // ---------- SEO SCORE ----------
  const seoChecks = [];
  function check(name, ok, weight = 5, fix = '') {
    seoChecks.push({ name, ok, weight, fix });
  }
  check('Balise <title>', !!title && title.length > 0, 8, 'Ajoutez une balise title');
  check('Longueur du title (30-60 car.)', title.length >= 30 && title.length <= 60, 5, `Title actuel: ${title.length} caractères`);
  check('Meta description', !!description, 7, 'Ajoutez une meta description');
  check('Longueur meta description (120-160 car.)', description.length >= 120 && description.length <= 160, 4, `Description actuelle: ${description.length} caractères`);
  check('Un seul H1', headings.h1.length === 1, 8, `H1 trouvés: ${headings.h1.length}`);
  check('Hiérarchie des titres', headingSkips === 0, 4, `${headingSkips} saut(s) de niveau`);
  check('Canonical présent', !!canonical, 4, 'Ajoutez une balise canonical');
  check('Open Graph (og:title)', !!og.title, 3, 'Ajoutez og:title');
  check('Open Graph (og:image)', !!og.image, 3, 'Ajoutez og:image');
  check('Twitter Card', !!twitter.card, 2, 'Ajoutez twitter:card');
  check('HTTPS', protocol === 'https:', 6, 'Activez HTTPS');
  check('Attribut lang', !!language, 3, 'Ajoutez lang sur <html>');
  check('Viewport mobile', !!viewport, 4, 'Ajoutez la balise viewport');
  check('Toutes images avec alt', imagesStats.missingAlt === 0, 5, `${imagesStats.missingAlt} image(s) sans alt`);
  check('Pas de lazy-load above the fold', imagesStats.lazyAboveFold === 0, 3, `${imagesStats.lazyAboveFold} image(s) lazy au-dessus du fold`);
  check('Schema.org / JSON-LD', schemas.length >= 1, 5, 'Ajoutez des données structurées');
  check('HTML < 2MB', htmlSize < 2 * 1024 * 1024, 2, 'HTML trop volumineux');
  check('Contenu minimum (300 mots)', wordCount >= 300, 4, `${wordCount} mots`);
  check('Liens internes présents', linksStats.internal >= 3, 3, `${linksStats.internal} liens internes`);
  check('Pas de meta robots noindex', !/noindex/i.test(robots), 6, 'Page en noindex !');

  const seoMaxScore = seoChecks.reduce((a, c) => a + c.weight, 0);
  const seoPoints = seoChecks.filter(c => c.ok).reduce((a, c) => a + c.weight, 0);
  const seoScore = Math.round((seoPoints / seoMaxScore) * 100);
  const seoIssues = seoChecks.filter(c => !c.ok).length;

  // Grade
  function grade(s) {
    if (s >= 90) return 'A';
    if (s >= 75) return 'B';
    if (s >= 60) return 'C';
    if (s >= 40) return 'D';
    return 'E';
  }

  // ---------- WCAG CONTRAST (accessibility) ----------
  function parseColor(c) {
    if (!c) return null;
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(s => parseFloat(s.trim()));
    return { r: p[0], g: p[1], b: p[2], a: p[3] != null ? p[3] : 1 };
  }
  function relLuminance(c) {
    const conv = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * conv(c.r) + 0.7152 * conv(c.g) + 0.0722 * conv(c.b);
  }
  function contrastRatio(c1, c2) {
    const l1 = relLuminance(c1), l2 = relLuminance(c2);
    const lighter = Math.max(l1, l2), darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }
  function findBgColor(el) {
    let cur = el;
    while (cur && cur !== document.documentElement) {
      const s = getComputedStyle(cur);
      const bg = parseColor(s.backgroundColor);
      if (bg && bg.a > 0 && bg.r + bg.g + bg.b > 0) return bg;
      cur = cur.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }

  const textSelectors = 'p, h1, h2, h3, h4, h5, h6, span, a, li, button, label, td, th, dt, dd, blockquote';
  const textEls = Array.from(document.querySelectorAll(textSelectors));
  const contrastTests = [];
  const seenSamples = new Set();
  for (const el of textEls) {
    if (contrastTests.length >= 60) break;
    const txt = (el.textContent || '').trim();
    if (txt.length < 3) continue;
    const sample = txt.slice(0, 30);
    if (seenSamples.has(sample)) continue;
    seenSamples.add(sample);
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || parseFloat(s.opacity) < 0.1) continue;
    const fg = parseColor(s.color);
    if (!fg) continue;
    const bg = findBgColor(el);
    const ratio = contrastRatio(fg, bg);
    const fontSize = parseFloat(s.fontSize);
    const fontWeight = parseInt(s.fontWeight) || 400;
    const isLarge = fontSize >= 18 || (fontSize >= 14 && fontWeight >= 700);
    const passAA = isLarge ? ratio >= 3 : ratio >= 4.5;
    const passAAA = isLarge ? ratio >= 4.5 : ratio >= 7;
    contrastTests.push({
      tag: el.tagName.toLowerCase(),
      text: sample,
      ratio: ratio.toFixed(2),
      isLarge, passAA, passAAA,
      fg: `rgb(${fg.r}, ${fg.g}, ${fg.b})`,
      bg: `rgb(${bg.r}, ${bg.g}, ${bg.b})`,
      fontSize
    });
  }
  const contrastStats = {
    total: contrastTests.length,
    passAA: contrastTests.filter(c => c.passAA).length,
    passAAA: contrastTests.filter(c => c.passAAA).length,
    failures: contrastTests.filter(c => !c.passAA),
    aaRate: contrastTests.length ? Math.round((contrastTests.filter(c => c.passAA).length / contrastTests.length) * 100) : 0,
    aaaRate: contrastTests.length ? Math.round((contrastTests.filter(c => c.passAAA).length / contrastTests.length) * 100) : 0
  };

  // ---------- PASSIVE VOICE DETECTION ----------
  const participleFR = /\b(?:est|sont|était|étaient|sera|seront|a été|ont été|fut|furent)\s+(?:[a-zàâäéèêëïîôöùûüÿç]+(?:é|és|ée|ées|i|is|ie|ies|u|us|ue|ues))\b/gi;
  const participleEN = /\b(?:is|are|was|were|be|been|being|am)\s+(?:[a-z]+(?:ed|en|d|t))\b/gi;
  const passiveMatchesFR = (fullText.match(participleFR) || []).length;
  const passiveMatchesEN = (fullText.match(participleEN) || []).length;
  const passiveCount = passiveMatchesFR + passiveMatchesEN;
  const passiveRate = sentenceCount > 0 ? (passiveCount / sentenceCount * 100) : 0;

  // ---------- LEXICAL DIVERSITY ----------
  const uniqueWords = new Set(words.map(w => w.toLowerCase()));
  const lexicalDiversity = wordCount > 0 ? (uniqueWords.size / wordCount * 100) : 0;
  const limitedVocab = 100 - lexicalDiversity;

  // ---------- SENTENCE LENGTH DISTRIBUTION ----------
  const lengthBuckets = { short: 0, medium: 0, long: 0, veryLong: 0 };
  sentences.forEach(s => {
    const w = s.trim().split(/\s+/).length;
    if (w <= 10) lengthBuckets.short++;
    else if (w <= 20) lengthBuckets.medium++;
    else if (w <= 30) lengthBuckets.long++;
    else lengthBuckets.veryLong++;
  });

  // ---------- LINK DENSITY & ANCHOR DIVERSITY ----------
  const totalAnchorWords = linkData.reduce((acc, l) => acc + (l.text ? l.text.split(/\s+/).length : 0), 0);
  const linkDensity = wordCount > 0 ? (totalAnchorWords / wordCount * 100) : 0;
  const uniqueAnchors = new Set(linkData.map(l => l.text.toLowerCase())).size;
  const anchorDiversity = linkData.length > 0 ? (uniqueAnchors / linkData.length * 100) : 0;

  // Most-linked internal pages
  const internalLinkTargets = {};
  linkData.filter(l => l.internal).forEach(l => {
    try {
      const pn = new URL(l.href).pathname;
      internalLinkTargets[pn] = (internalLinkTargets[pn] || 0) + 1;
    } catch (e) {}
  });
  const mostLinkedPages = Object.entries(internalLinkTargets)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([path, count]) => ({ path, count }));

  // ---------- JS / CSS COVERAGE & IMAGE POTENTIAL SAVINGS ----------
  const scriptResources = [];
  const cssResources = [];
  const imageResources = [];
  try {
    const res = performance.getEntriesByType('resource');
    res.forEach(r => {
      const entry = { name: r.name.split('/').pop().split('?')[0], full: r.name, size: r.transferSize || r.encodedBodySize || 0, duration: Math.round(r.duration) };
      if (r.initiatorType === 'script') scriptResources.push(entry);
      else if (r.initiatorType === 'css' || (r.initiatorType === 'link' && /\.css/i.test(r.name))) cssResources.push(entry);
      else if (r.initiatorType === 'img') imageResources.push(entry);
    });
  } catch (e) {}
  scriptResources.sort((a, b) => b.size - a.size);
  cssResources.sort((a, b) => b.size - a.size);
  imageResources.sort((a, b) => b.size - a.size);

  let imagePotentialSavings = 0;
  let resizedCount = 0;
  imageData.forEach(img => {
    if (img.width > 0 && img.displayedWidth > 0 && img.width > img.displayedWidth * 1.5) {
      resizedCount++;
      const res = imageResources.find(r => r.full === img.src || r.full.endsWith(img.src.split('/').pop()));
      if (res) {
        const ratioVal = (img.displayedWidth * img.displayedWidth) / (img.width * img.width);
        imagePotentialSavings += Math.max(0, res.size - res.size * ratioVal);
      } else {
        imagePotentialSavings += 50 * 1024;
      }
    }
  });

  // ---------- AI CRAWLER VIEW ----------
  const aiClone = document.body.cloneNode(true);
  aiClone.querySelectorAll('script, style, noscript, svg, iframe, video, audio, header nav, footer nav, [role="navigation"], [role="banner"], [role="contentinfo"], .ad, .ads, .advertisement, .cookie-banner, [class*="cookie"], [id*="cookie"], [class*="popup"], [aria-hidden="true"]').forEach(el => el.remove());
  let mainEl = aiClone.querySelector('main, article, [role="main"], [class*="content"], [id*="content"]');
  if (!mainEl) mainEl = aiClone;
  const aiViewText = (mainEl.innerText || mainEl.textContent || '').replace(/\s+/g, ' ').trim();
  const aiViewWordCount = aiViewText.split(/\s+/).length;
  const aiCitabilityRatio = aiViewWordCount > 0 ? Math.min(100, Math.round((aiViewWordCount / wordCount) * 100)) : 0;

  // ---------- RICH RESULTS ELIGIBILITY (basic, kept for backward compat) ----------
  const richResults = {
    article: schemas.some(s => /Article|BlogPosting|NewsArticle/i.test(s.type)),
    breadcrumb: schemas.some(s => /BreadcrumbList/i.test(s.type)),
    faq: schemas.some(s => /FAQPage/i.test(s.type)),
    howto: schemas.some(s => /HowTo/i.test(s.type)),
    product: schemas.some(s => /Product/i.test(s.type)),
    recipe: schemas.some(s => /Recipe/i.test(s.type)),
    video: schemas.some(s => /VideoObject/i.test(s.type)),
    event: schemas.some(s => /Event/i.test(s.type)),
    review: schemas.some(s => /Review|AggregateRating/i.test(s.type)),
    localBusiness: schemas.some(s => /LocalBusiness/i.test(s.type)),
    organization: schemas.some(s => /Organization/i.test(s.type)),
    person: schemas.some(s => /Person/i.test(s.type)),
    course: schemas.some(s => /Course/i.test(s.type)),
    jobPosting: schemas.some(s => /JobPosting/i.test(s.type)),
    qaPage: schemas.some(s => /QAPage/i.test(s.type)),
    softwareApp: schemas.some(s => /SoftwareApplication/i.test(s.type)),
    book: schemas.some(s => /Book/i.test(s.type)),
    movie: schemas.some(s => /Movie/i.test(s.type))
  };
  const eligibleResultsCount = Object.values(richResults).filter(Boolean).length;

  // ---------- FAQ CHECKLIST ----------
  const questionMatches = (fullText.match(/[^.!?]*\?(?:\s|$)/g) || []).length;
  const accordionEls = document.querySelectorAll('details, [class*="accordion"], [class*="faq"], [data-faq], [aria-expanded]').length;
  const faqChecklist = [
    { name: 'Schema FAQPage présent', ok: richResults.faq, weight: 10 },
    { name: 'Au moins 3 questions détectées (?)', ok: questionMatches >= 3, weight: 5 },
    { name: 'Structure accordéon/details', ok: accordionEls >= 2, weight: 5 },
    { name: 'Réponses listées (ul/ol)', ok: listCount >= 1, weight: 3 },
    { name: 'Mots interrogatifs (qui/quoi/comment)', ok: /\b(?:qui|quoi|comment|pourquoi|où|quand|quel|how|what|why|when|where|who)\b/i.test(fullText), weight: 3 },
    { name: 'Contenu suffisant (300+ mots)', ok: wordCount >= 300, weight: 3 },
    { name: 'Headings sous forme de question', ok: [...Object.values(headings).flat()].some(h => h.includes('?')), weight: 5 }
  ];
  const faqScoreMax = faqChecklist.reduce((a, c) => a + c.weight, 0);
  const faqScorePoints = faqChecklist.filter(c => c.ok).reduce((a, c) => a + c.weight, 0);
  const faqScoreVal = Math.round((faqScorePoints / faqScoreMax) * 100);

  // ---------- AI BOT PERMISSIONS ----------
  const totalAIBots = 23;

  // ---------- BROKEN LINK DETECTION ----------
  const suspiciousLinks = linkData.filter(l => {
    return l.href.includes('#') && l.href.endsWith('#') ||
           l.href === 'javascript:void(0)' ||
           l.href === location.href + '#';
  });

  // ---------- SOCIAL LINKS (basic, kept for backward compat) ----------
  const socialPatterns = {
    facebook: /facebook\.com\//i,
    twitter: /(?:twitter|x)\.com\//i,
    linkedin: /linkedin\.com\//i,
    instagram: /instagram\.com\//i,
    youtube: /youtube\.com|youtu\.be/i,
    tiktok: /tiktok\.com\//i,
    pinterest: /pinterest\.com\//i,
    github: /github\.com\//i
  };
  const socialLinks = {};
  Object.entries(socialPatterns).forEach(([k, re]) => {
    const found = linkData.find(l => re.test(l.href));
    if (found) socialLinks[k] = found.href;
  });

  // ---------- FORMS & BUTTONS ----------
  const formCount = document.querySelectorAll('form').length;
  const inputCount = document.querySelectorAll('input, textarea, select').length;
  const buttonCount = document.querySelectorAll('button, [role="button"]').length;
  const ctaButtons = Array.from(document.querySelectorAll('button, a.btn, a.button, [class*="cta"], [class*="btn-primary"]')).map(b => (b.textContent || '').trim()).filter(t => t).slice(0, 10);

  // ---------- FONTS DETECTED ----------
  const fontFamilies = {};
  const sampleEls = document.querySelectorAll('p, h1, h2, h3, h4, body, span, a, button, li');
  let fontCountNum = 0;
  sampleEls.forEach(el => {
    if (fontCountNum > 200) return;
    const ff = getComputedStyle(el).fontFamily;
    if (ff) {
      const first = ff.split(',')[0].replace(/['"]/g, '').trim();
      if (first) fontFamilies[first] = (fontFamilies[first] || 0) + 1;
      fontCountNum++;
    }
  });
  const detectedFonts = Object.entries(fontFamilies).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, count]) => ({ name, count }));

  const fontLinks = Array.from(document.querySelectorAll('link[href*="font"], link[href*="fonts.g"]')).map(l => l.href);
  const usesGoogleFonts = fontLinks.some(h => /fonts\.googleapis\.com/i.test(h));
  const usesAdobeFonts = fontLinks.some(h => /use\.typekit\.net/i.test(h));

  // ---------- COLOR PALETTE ----------
  const colorMap = {};
  const colorTargets = document.querySelectorAll('h1, h2, h3, p, a, button, [class*="btn"], header, footer, [class*="primary"], [class*="accent"]');
  let cc = 0;
  colorTargets.forEach(el => {
    if (cc > 150) return;
    const s = getComputedStyle(el);
    [s.color, s.backgroundColor, s.borderColor].forEach(c => {
      if (!c || c === 'rgba(0, 0, 0, 0)' || c === 'transparent') return;
      colorMap[c] = (colorMap[c] || 0) + 1;
    });
    cc++;
  });
  const colorPalette = Object.entries(colorMap)
    .filter(([c]) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return false;
      const p = m[1].split(',').map(s => parseFloat(s.trim()));
      return !(p[0] === p[1] && p[1] === p[2] && (p[0] === 0 || p[0] === 255));
    })
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([color, count]) => ({ color, count, hex: rgbToHex(color) }));

  function rgbToHex(rgb) {
    const m = rgb.match(/(\d+)/g);
    if (!m || m.length < 3) return rgb;
    return '#' + m.slice(0, 3).map(n => parseInt(n).toString(16).padStart(2, '0')).join('');
  }

  // ---------- MIXED CONTENT ----------
  const mixedContent = [];
  if (protocol === 'https:') {
    document.querySelectorAll('[src^="http:"], [href^="http:"]').forEach(el => {
      const src = el.src || el.href;
      if (src && src.startsWith('http://')) {
        mixedContent.push({ tag: el.tagName.toLowerCase(), url: src.slice(0, 200) });
      }
    });
  }

  // ---------- IFRAMES ----------
  const iframes = Array.from(document.querySelectorAll('iframe')).map(f => ({
    src: f.src,
    title: f.title || '',
    sandbox: f.getAttribute('sandbox') || '',
    loading: f.loading || '',
    domain: (() => { try { return new URL(f.src).host; } catch { return ''; } })()
  }));

  // ---------- THIRD-PARTY DOMAINS ----------
  const thirdPartyDomains = {};
  try {
    performance.getEntriesByType('resource').forEach(r => {
      try {
        const h = new URL(r.name).host;
        if (h && h !== host) {
          thirdPartyDomains[h] = (thirdPartyDomains[h] || 0) + 1;
        }
      } catch (e) {}
    });
  } catch (e) {}
  const topThirdParty = Object.entries(thirdPartyDomains).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([domain, count]) => ({ domain, count }));

  // ---------- SCHEMA VALIDATOR ----------
  const schemaIssues = [];
  ldJsonNodes.forEach((s, idx) => {
    try {
      const data = JSON.parse(s.textContent);
      // Un @graph porte le @context pour tous les éléments qu'il contient
      const arr = (Array.isArray(data) ? data : [data]).flatMap(item =>
        Array.isArray(item['@graph']) ? item['@graph'].map(g => ({ '@context': item['@context'], ...g })) : [item]);
      arr.forEach(item => {
        if (!item['@context']) schemaIssues.push({ id: idx, issue: '@context manquant', type: item['@type'] || 'unknown' });
        if (!item['@type']) schemaIssues.push({ id: idx, issue: '@type manquant', type: 'unknown' });
        const type = item['@type'];
        if (type === 'Article' || type === 'BlogPosting') {
          if (!item.headline) schemaIssues.push({ id: idx, issue: 'Article: headline manquant', type });
          if (!item.author) schemaIssues.push({ id: idx, issue: 'Article: author manquant', type });
          if (!item.datePublished) schemaIssues.push({ id: idx, issue: 'Article: datePublished manquant', type });
        }
        if (type === 'Product') {
          if (!item.name) schemaIssues.push({ id: idx, issue: 'Product: name manquant', type });
          if (!item.image) schemaIssues.push({ id: idx, issue: 'Product: image manquante', type });
          if (!item.offers && !item.price) schemaIssues.push({ id: idx, issue: 'Product: offers manquant', type });
        }
        if (type === 'Organization' || type === 'LocalBusiness') {
          if (!item.name) schemaIssues.push({ id: idx, issue: 'Organization: name manquant', type });
        }
        if (type === 'FAQPage') {
          if (!item.mainEntity || !Array.isArray(item.mainEntity) || item.mainEntity.length === 0) {
            schemaIssues.push({ id: idx, issue: 'FAQ: mainEntity manquant', type });
          }
        }
      });
    } catch (e) {
      schemaIssues.push({ id: idx, issue: 'JSON-LD invalide: ' + e.message.slice(0, 60), type: 'unknown' });
    }
  });

  // ---------- DUPLICATE CONTENT ----------
  const paragraphs = Array.from(document.querySelectorAll('p, li, h2, h3, h4')).map(p => (p.textContent || '').trim()).filter(t => t.length > 40);
  const paragraphMap = {};
  paragraphs.forEach(p => { paragraphMap[p] = (paragraphMap[p] || 0) + 1; });
  const duplicates = Object.entries(paragraphMap).filter(([_, c]) => c > 1).slice(0, 10).map(([text, count]) => ({ text: text.slice(0, 120), count }));

  const allHeadingTexts = [...headings.h1, ...headings.h2, ...headings.h3].map(h => h.toLowerCase().trim());
  const headingDupes = allHeadingTexts.filter((h, i) => allHeadingTexts.indexOf(h) !== i);

  // ---------- VIDEOS / MEDIA (basic, kept for backward compat) ----------
  const videoElements = Array.from(document.querySelectorAll('video')).length;
  const youtubeEmbeds = Array.from(document.querySelectorAll('iframe[src*="youtube"]')).length;
  const vimeoEmbeds = Array.from(document.querySelectorAll('iframe[src*="vimeo"]')).length;

  // ---------- PRINT / NOSCRIPT / PWA ----------
  const noscriptTags = document.querySelectorAll('noscript').length;
  const ampLink = document.querySelector('link[rel="amphtml"]')?.href || '';
  const rssFeed = document.querySelector('link[rel="alternate"][type*="rss"]')?.href || document.querySelector('link[rel="alternate"][type*="atom"]')?.href || '';
  const manifestPwa = document.querySelector('link[rel="manifest"]')?.href || '';
  const themeColor = metaTag('theme-color');

  // ---------- MOBILE-FRIENDLY ----------
  const viewportContent = viewport;
  const mobileFriendly = {
    hasViewport: !!viewportContent,
    deviceWidth: viewportContent.includes('device-width'),
    userScalable: !viewportContent.includes('user-scalable=no'),
    initialScale: viewportContent.includes('initial-scale=1'),
    touchTargetsOk: true
  };

  // ---------- RECOMMENDATIONS ----------
  const recommendations = [];

  // ===== SEO (from seoChecks) =====
  seoChecks.filter(c => !c.ok).forEach(c => {
    recommendations.push({ category: 'SEO', priority: c.weight >= 6 ? 'high' : c.weight >= 4 ? 'medium' : 'low', text: c.fix, detail: 'Vérification SEO échouée (poids ' + c.weight + '/10) : ' + c.name, tab: 'dashboard' });
  });

  // ===== GEO =====
  if (geoScore < 70) recommendations.push({ category: 'GEO', priority: 'high', text: 'Améliorez votre optimisation GEO pour les moteurs IA', detail: 'Score GEO actuel : ' + geoScore + '/100. Ciblez 70+ en ajoutant des données structurées, du contenu citable et des signaux E-E-A-T.', tab: 'geo' });
  if (geoScore < 40) recommendations.push({ category: 'GEO', priority: 'high', text: 'Score GEO critique — votre contenu est quasi invisible pour les IA génératives', detail: 'Avec un score de ' + geoScore + ', les moteurs IA (ChatGPT, Perplexity, Gemini) ignoreront probablement votre page. Priorité absolue.', tab: 'geo' });

  // ===== Citabilité IA =====
  if (citabilityScore < 50) recommendations.push({ category: 'GEO', priority: 'medium', text: 'Ajoutez des FAQ, listes et tableaux citables par les IA', detail: 'Score de citabilité : ' + citabilityScore + '/100. Les IA privilégient le contenu structuré avec des éléments facilement extractibles.', tab: 'ai-view' });
  if (citabilityDetailed && citabilityDetailed.available) {
    const citSignals = citabilityDetailed.signals || [];
    const hasList = citSignals.some(s => s && (String(s.name || s).toLowerCase().includes('list') || String(s.name || s).toLowerCase().includes('liste')));
    const hasTable = citSignals.some(s => s && (String(s.name || s).toLowerCase().includes('table')));
    const hasFAQSignal = citSignals.some(s => s && (String(s.name || s).toLowerCase().includes('faq')));
    const hasQuote = citSignals.some(s => s && (String(s.name || s).toLowerCase().includes('quote') || String(s.name || s).toLowerCase().includes('citation')));
    const hasStat = citSignals.some(s => s && (String(s.name || s).toLowerCase().includes('stat') || String(s.name || s).toLowerCase().includes('chiffre')));
    if (!hasList) recommendations.push({ category: 'GEO', priority: 'medium', text: 'Ajoutez des listes (ul/ol) pour améliorer la citabilité IA', detail: 'Les listes structurées sont parmi les éléments les plus fréquemment cités par les IA génératives.', tab: 'ai-view' });
    if (!hasTable) recommendations.push({ category: 'GEO', priority: 'low', text: 'Ajoutez des tableaux de données pour enrichir la citabilité', detail: 'Les tableaux comparatifs ou de données sont hautement citables par les moteurs IA.', tab: 'ai-view' });
    if (!hasFAQSignal) recommendations.push({ category: 'GEO', priority: 'medium', text: 'Ajoutez une section FAQ pour maximiser les chances de citation IA', detail: 'Les FAQ répondent directement aux questions posées aux IA et augmentent fortement la citabilité.', tab: 'faq' });
    if (!hasQuote) recommendations.push({ category: 'GEO', priority: 'low', text: 'Ajoutez des citations sourcées (blockquote) pour renforcer la crédibilité', detail: 'Les citations d\'experts ou de sources fiables augmentent la confiance des IA dans votre contenu.', tab: 'ai-view' });
    if (!hasStat) recommendations.push({ category: 'GEO', priority: 'low', text: 'Intégrez des statistiques et chiffres clés dans votre contenu', detail: 'Les données chiffrées sont fréquemment extraites et citées par les IA génératives.', tab: 'ai-view' });
  }

  // ===== E-E-A-T =====
  if (eeatScore < 50) recommendations.push({ category: 'GEO', priority: 'medium', text: 'Renforcez les signaux E-E-A-T (auteur, organisation, dates)', detail: 'Score E-E-A-T : ' + eeatScore + '/100. Les moteurs IA et Google valorisent l\'expertise, l\'autorité et la confiance.', tab: 'geo' });
  if (eeatDetailed) {
    if (eeatDetailed.experience && eeatDetailed.experience.score < 30) recommendations.push({ category: 'EEAT', priority: 'medium', text: 'Ajoutez des preuves d\'expérience directe (témoignages, cas pratiques, photos originales)', detail: 'Score Expérience : ' + eeatDetailed.experience.score + '/100. Google et les IA valorisent le contenu basé sur une expérience réelle.', tab: 'geo' });
    if (eeatDetailed.expertise && eeatDetailed.expertise.score < 30) recommendations.push({ category: 'EEAT', priority: 'medium', text: 'Démontrez votre expertise avec des références, certifications ou contenus approfondis', detail: 'Score Expertise : ' + eeatDetailed.expertise.score + '/100. Ajoutez des qualifications, des analyses détaillées.', tab: 'geo' });
    if (eeatDetailed.authority && eeatDetailed.authority.score < 30) recommendations.push({ category: 'EEAT', priority: 'medium', text: 'Renforcez votre autorité : mentions presse, backlinks, récompenses', detail: 'Score Autorité : ' + eeatDetailed.authority.score + '/100. L\'autorité se construit par la reconnaissance externe.', tab: 'geo' });
    if (eeatDetailed.trust && eeatDetailed.trust.score < 30) recommendations.push({ category: 'EEAT', priority: 'high', text: 'Améliorez la confiance : politique de confidentialité, mentions légales, HTTPS', detail: 'Score Confiance : ' + eeatDetailed.trust.score + '/100. La confiance est le pilier central d\'E-E-A-T.', tab: 'geo' });
  }
  if (!author) recommendations.push({ category: 'EEAT', priority: 'medium', text: 'Ajoutez un auteur identifiable (balise meta author ou byline visible)', detail: 'Aucun auteur détecté. Les IA et Google accordent plus de crédibilité aux contenus signés.', tab: 'metadata' });
  if (advancedTechnical && advancedTechnical.contentFreshness && !advancedTechnical.contentFreshness.publishDate) recommendations.push({ category: 'EEAT', priority: 'low', text: 'Ajoutez une date de publication visible et en données structurées', detail: 'Aucune date de publication détectée. Les contenus datés sont perçus comme plus fiables.', tab: 'metadata' });

  // ===== Content Gaps (dynamic) =====
  if (contentGaps && contentGaps.gaps && contentGaps.gaps.length > 0) {
    contentGaps.gaps.forEach(gap => {
      recommendations.push({ category: 'Content', priority: 'medium', text: 'Lacune de contenu : ' + (gap.section || gap.type || 'élément manquant'), detail: 'Une analyse de la page a identifié un manque : ' + (gap.section || gap.type) + '. Combler cette lacune améliore la complétude perçue par les IA.', tab: 'ai-view' });
    });
  }

  // ===== Indexation Hints (dynamic) =====
  if (indexationHints && indexationHints.issues && indexationHints.issues.length > 0) {
    indexationHints.issues.forEach(issue => {
      recommendations.push({ category: 'Technical', priority: 'high', text: 'Problème d\'indexation : ' + (issue.message || issue.type || issue), detail: typeof issue === 'string' ? issue : (issue.detail || issue.message || 'Vérifiez les directives d\'indexation de cette page.'), tab: 'technical' });
    });
  }
  if (indexationHints && !indexationHints.isIndexable) recommendations.push({ category: 'Technical', priority: 'high', text: 'Page non indexable — vérifiez les balises noindex ou le robots.txt', detail: 'Cette page est bloquée à l\'indexation. Aucun moteur de recherche ni IA ne pourra l\'afficher.', tab: 'technical' });

  // ===== SERP Eligibility (dynamic) =====
  if (serpEligibility && serpEligibility.features && serpEligibility.features.length > 0) {
    serpEligibility.features.forEach(f => {
      // Sans correctif ni début de balisage (recette, événement...), le format ne concerne pas la page
      if (!f.eligible && (f.fix || f.partial)) {
        const fix = f.fix || ('Optimisez pour le résultat enrichi : ' + f.feature);
        recommendations.push({ category: 'SEO', priority: f.partial ? 'medium' : 'low', text: fix, detail: 'Feature SERP "' + f.feature + '" : ' + (f.partial ? 'partielle' : 'non éligible') + '. Ajoutez les données structurées requises.', tab: 'rich-results' });
      }
    });
  }

  // ===== Security =====
  if (securitySeo && securitySeo.checks && securitySeo.checks.length > 0) {
    securitySeo.checks.filter(c => !c.passed && !c.ok).forEach(c => {
      recommendations.push({ category: 'Security', priority: (c.name || '').toLowerCase().includes('csp') ? 'high' : 'medium', text: c.fix || c.recommendation || ('Problème de sécurité : ' + (c.label || c.name || c.id)), detail: c.detail || ('Vérification de sécurité échouée : ' + (c.label || c.name || c.id)), tab: 'security' });
    });
  }
  if (protocol !== 'https:') recommendations.push({ category: 'Security', priority: 'high', text: 'Migrez vers HTTPS — requis pour le SEO et la confiance utilisateur', detail: 'Votre site utilise HTTP. Google pénalise les sites non-HTTPS et les navigateurs affichent des avertissements.', tab: 'security' });
  if (typeof mixedContent !== 'undefined' && mixedContent && mixedContent.length > 0) recommendations.push({ category: 'Security', priority: 'high', text: 'Corrigez le contenu mixte (HTTP sur page HTTPS) — ' + mixedContent.length + ' ressource(s)', detail: 'Des ressources HTTP sont chargées sur une page HTTPS, ce qui compromet la sécurité et peut bloquer le chargement.', tab: 'security' });

  // ===== Video =====
  if (videoAnalysis) {
    if (videoAnalysis.count > 0 && !videoAnalysis.hasVideoSchema) recommendations.push({ category: 'SEO', priority: 'medium', text: 'Ajoutez un schema VideoObject pour vos vidéos', detail: videoAnalysis.count + ' vidéo(s) détectée(s) sans balisage VideoObject. Ce schema permet l\'affichage en résultat enrichi vidéo.', tab: 'rich-results' });
    if (videoAnalysis.notLazy && videoAnalysis.notLazy > 0) recommendations.push({ category: 'Perf', priority: 'medium', text: 'Activez le lazy loading pour vos vidéos intégrées', detail: videoAnalysis.notLazy + ' vidéo(s) chargée(s) sans lazy loading. Cela ralentit le chargement initial de la page.', tab: 'technical' });
  }

  // ===== Multi-lang (dynamic) =====
  if (multiLangSeo && multiLangSeo.issues && multiLangSeo.issues.length > 0) {
    multiLangSeo.issues.forEach(issue => {
      recommendations.push({ category: 'Technical', priority: 'medium', text: typeof issue === 'string' ? issue : (issue.message || 'Problème hreflang détecté'), detail: typeof issue === 'string' ? ('Problème multi-langue : ' + issue) : (issue.detail || issue.message || 'Vérifiez la configuration hreflang.'), tab: 'metadata' });
    });
  }
  if (multiLangSeo && multiLangSeo.available && !multiLangSeo.hasXDefault) recommendations.push({ category: 'Technical', priority: 'low', text: 'Ajoutez un hreflang x-default pour indiquer la page par défaut', detail: 'Le hreflang x-default aide les moteurs à rediriger les utilisateurs dont la langue n\'est pas couverte.', tab: 'metadata' });
  if (multiLangSeo && multiLangSeo.available && !multiLangSeo.hasSelfRef) recommendations.push({ category: 'Technical', priority: 'low', text: 'Ajoutez un hreflang auto-référent pour cette page', detail: 'Chaque page avec des hreflangs doit inclure une référence vers elle-même.', tab: 'metadata' });

  // ===== Keywords (dynamic) =====
  if (advancedKeywords) {
    if (advancedKeywords.stuffingAlerts && advancedKeywords.stuffingAlerts.length > 0) {
      advancedKeywords.stuffingAlerts.forEach(alert => {
        recommendations.push({ category: 'Keywords', priority: 'high', text: typeof alert === 'string' ? alert : (alert.message || 'Sur-optimisation de mot-clé détectée'), detail: 'Le keyword stuffing est pénalisé par Google et réduit la crédibilité auprès des IA. Diversifiez votre vocabulaire.', tab: 'keywords' });
      });
    }
    if (advancedKeywords.consistencyIssues && advancedKeywords.consistencyIssues.length > 0) {
      advancedKeywords.consistencyIssues.forEach(issue => {
        recommendations.push({ category: 'Keywords', priority: 'medium', text: typeof issue === 'string' ? issue : (issue.message || 'Incohérence de mots-clés détectée'), detail: 'Assurez-vous que vos mots-clés cibles apparaissent dans le titre, la description, le H1 et le premier paragraphe.', tab: 'keywords' });
      });
    }
    if (advancedKeywords.score < 40) recommendations.push({ category: 'Keywords', priority: 'high', text: 'Score de mots-clés faible — optimisez le placement et la cohérence', detail: 'Score mots-clés : ' + advancedKeywords.score + '/100. Placez vos termes cibles dans le titre, H1, description et premier paragraphe.', tab: 'keywords' });
  }

  // ===== CRO =====
  if (cro) {
    if (cro.score < 40) recommendations.push({ category: 'CRO', priority: 'high', text: 'Score CRO critique (' + cro.score + '/100) — de nombreuses optimisations de conversion sont manquantes', detail: 'Un score CRO inférieur à 40 indique des lacunes majeures en conversion : CTAs, éléments de confiance, navigation.', tab: 'cro' });
    if (cro.cta && cro.cta.count === 0) recommendations.push({ category: 'CRO', priority: 'high', text: 'Aucun CTA détecté — ajoutez un appel à l\'action clair', detail: 'Sans call-to-action, les visiteurs n\'ont pas d\'incitation à convertir. Ajoutez un bouton visible avec un verbe d\'action.', tab: 'cro' });
    if (cro.cta && cro.cta.count > 0 && !cro.cta.aboveFold) recommendations.push({ category: 'CRO', priority: 'high', text: 'Placez au moins un CTA au-dessus de la ligne de flottaison', detail: 'Les CTAs visibles sans scroll convertissent significativement mieux. Déplacez un bouton d\'action dans la zone visible initiale.', tab: 'cro' });
    if (cro.trust) {
      if (!cro.trust.paymentBadges) recommendations.push({ category: 'CRO', priority: 'medium', text: 'Ajoutez des badges de paiement sécurisé (Visa, Mastercard, PayPal...)', detail: 'Les badges de paiement rassurent les acheteurs potentiels et réduisent l\'abandon de panier.', tab: 'cro' });
      if (!cro.trust.hasReviews) recommendations.push({ category: 'CRO', priority: 'high', text: 'Ajoutez des avis clients visibles sur la page', detail: 'Les avis sont le facteur de confiance #1 en e-commerce. 93% des consommateurs lisent les avis avant d\'acheter.', tab: 'cro' });
      if (!cro.trust.hasGuarantee) recommendations.push({ category: 'CRO', priority: 'medium', text: 'Affichez une garantie (satisfait ou remboursé, garantie X ans...)', detail: 'Les garanties réduisent le risque perçu et augmentent le taux de conversion de 10-30%.', tab: 'cro' });
      if (!cro.trust.hasReturnPolicy) recommendations.push({ category: 'CRO', priority: 'medium', text: 'Mentionnez votre politique de retour sur la page', detail: 'Une politique de retour claire réduit l\'hésitation à l\'achat.', tab: 'cro' });
      if (!cro.trust.hasPhone && !cro.trust.hasEmail && !cro.trust.hasContactPage) recommendations.push({ category: 'CRO', priority: 'medium', text: 'Ajoutez des informations de contact visibles (téléphone, email ou page contact)', detail: 'L\'absence de coordonnées réduit la confiance. Affichez au moins un moyen de contact.', tab: 'cro' });
      if (!cro.trust.securityBadges) recommendations.push({ category: 'CRO', priority: 'low', text: 'Ajoutez des badges de sécurité (SSL, Norton, McAfee...)', detail: 'Les badges de sécurité augmentent la confiance, surtout sur les pages de paiement.', tab: 'cro' });
    }
    if (cro.product) {
      if (!cro.product.hasPrice) recommendations.push({ category: 'CRO', priority: 'high', text: 'Affichez le prix de manière visible sur la page produit', detail: 'L\'absence de prix est la cause #1 de rebond sur les pages produit. Affichez le prix clairement.', tab: 'cro' });
      if (cro.product.imageCount < 2) recommendations.push({ category: 'CRO', priority: 'medium', text: 'Ajoutez plus d\'images produit (minimum 3-5 recommandé)', detail: 'Actuellement ' + (cro.product.imageCount || 0) + ' image(s). Les pages avec 5+ images convertissent 2x mieux.', tab: 'cro' });
      if (!cro.product.hasAvailability) recommendations.push({ category: 'CRO', priority: 'medium', text: 'Affichez la disponibilité du produit (en stock, rupture...)', detail: 'L\'information de disponibilité crée de l\'urgence et réduit les frustrations.', tab: 'cro' });
    }
    if (cro.forms && cro.forms.length > 0) {
      cro.forms.forEach(form => {
        if (form && form.missingLabels) recommendations.push({ category: 'CRO', priority: 'medium', text: 'Ajoutez des labels à tous les champs de formulaire', detail: 'Des champs sans label réduisent l\'accessibilité et augmentent les erreurs de saisie.', tab: 'ux' });
      });
    }
    if (cro.interstitials && cro.interstitials.intrusivePopups) recommendations.push({ category: 'CRO', priority: 'high', text: 'Supprimez ou réduisez les popups intrusifs', detail: 'Google pénalise les interstitiels intrusifs (surtout mobile). Ils augmentent aussi le taux de rebond de 20-40%.', tab: 'cro' });
    if (cro.navigation) {
      if (!cro.navigation.hasSearch) recommendations.push({ category: 'CRO', priority: 'low', text: 'Ajoutez un champ de recherche pour faciliter la navigation', detail: 'La recherche interne aide les visiteurs à trouver rapidement ce qu\'ils cherchent, réduisant les rebonds.', tab: 'cro' });
      if (!cro.navigation.hasBreadcrumbs) recommendations.push({ category: 'CRO', priority: 'low', text: 'Ajoutez un fil d\'Ariane (breadcrumbs) pour améliorer la navigation et le SEO', detail: 'Les breadcrumbs améliorent l\'UX, le maillage interne et peuvent apparaître dans les SERP.', tab: 'cro' });
      if (!cro.navigation.hasStickyHeader) recommendations.push({ category: 'CRO', priority: 'low', text: 'Envisagez un header sticky pour garder la navigation accessible', detail: 'Un header fixe améliore l\'accessibilité de la navigation sur les longues pages.', tab: 'cro' });
    }
    if (cro.aboveFold) {
      if (!cro.aboveFold.h1Visible) recommendations.push({ category: 'CRO', priority: 'medium', text: 'Le H1 n\'est pas visible au-dessus de la ligne de flottaison', detail: 'Le titre principal doit être immédiatement visible pour capter l\'attention et réduire le taux de rebond.', tab: 'cro' });
      if (!cro.aboveFold.hasHero) recommendations.push({ category: 'CRO', priority: 'low', text: 'Ajoutez une section hero avec un visuel impactant au-dessus de la ligne de flottaison', detail: 'Une section hero bien conçue augmente l\'engagement et clarifie la proposition de valeur.', tab: 'cro' });
    }
    if (cro.socialProof) {
      if (cro.socialProof.testimonialCount === 0) recommendations.push({ category: 'CRO', priority: 'medium', text: 'Ajoutez des témoignages clients pour renforcer la preuve sociale', detail: 'Les témoignages augmentent la conversion de 34% en moyenne.', tab: 'cro' });
      if (!cro.socialProof.hasShareButtons) recommendations.push({ category: 'Social', priority: 'low', text: 'Ajoutez des boutons de partage social', detail: 'Les boutons de partage facilitent la viralité et envoient des signaux sociaux positifs.', tab: 'social' });
    }
    if (cro.content) {
      if (cro.content.longParagraphs && cro.content.longParagraphs > 3) recommendations.push({ category: 'Content', priority: 'medium', text: 'Découpez les longs paragraphes (plus de 3 détectés)', detail: cro.content.longParagraphs + ' paragraphe(s) trop long(s). Les blocs de texte denses réduisent la lisibilité et le temps passé.', tab: 'readability' });
      if (!cro.content.hasTOC) recommendations.push({ category: 'Content', priority: 'low', text: 'Ajoutez une table des matières pour les contenus longs', detail: 'Une table des matières améliore la navigation, le temps passé et peut générer des sitelinks dans Google.', tab: 'readability' });
    }
  }

  // ===== Technical =====
  if (advancedTechnical) {
    if (advancedTechnical.contentFreshness && advancedTechnical.contentFreshness.ageInDays > 365) recommendations.push({ category: 'Technical', priority: 'medium', text: 'Contenu obsolète — dernière mise à jour il y a plus d\'un an (' + Math.round(advancedTechnical.contentFreshness.ageInDays / 30) + ' mois)', detail: 'Les moteurs de recherche et les IA favorisent le contenu récemment mis à jour. Rafraîchissez les données et mettez à jour la date.', tab: 'technical' });
    if (advancedTechnical.contentFreshness && advancedTechnical.contentFreshness.staleContentWarnings && advancedTechnical.contentFreshness.staleContentWarnings.length > 0) {
      advancedTechnical.contentFreshness.staleContentWarnings.forEach(w => {
        recommendations.push({ category: 'Technical', priority: 'medium', text: typeof w === 'string' ? w : (w.message || 'Contenu potentiellement obsolète détecté'), detail: 'Des indicateurs de contenu périmé ont été trouvés. Vérifiez et mettez à jour.', tab: 'technical' });
      });
    }
    if (advancedTechnical.performance && advancedTechnical.performance.domElements > 1500) recommendations.push({ category: 'Perf', priority: 'high', text: 'DOM trop volumineux : ' + advancedTechnical.performance.domElements + ' éléments (max recommandé : 1500)', detail: 'Un DOM excessif ralentit le rendu, augmente la consommation mémoire et dégrade les Core Web Vitals.', tab: 'technical' });
    if (advancedTechnical.performance && advancedTechnical.performance.domDepth > 32) recommendations.push({ category: 'Perf', priority: 'medium', text: 'Profondeur DOM excessive : ' + advancedTechnical.performance.domDepth + ' niveaux (max recommandé : 32)', detail: 'Une imbrication trop profonde ralentit le calcul de styles et le layout.', tab: 'technical' });
    if (advancedTechnical.rendering && advancedTechnical.rendering.type === 'CSR') recommendations.push({ category: 'Technical', priority: 'high', text: 'Rendu côté client (CSR) détecté — risque d\'indexation réduite', detail: 'Le framework ' + (advancedTechnical.rendering.jsFramework || 'JS') + ' utilise le rendu client. Google et les IA peuvent ne pas voir tout le contenu. Envisagez SSR/SSG.', tab: 'technical' });
    if (advancedTechnical.rendering && advancedTechnical.rendering.jsFramework && advancedTechnical.rendering.type !== 'SSR' && advancedTechnical.rendering.type !== 'SSG') recommendations.push({ category: 'Technical', priority: 'medium', text: 'Framework JS détecté (' + advancedTechnical.rendering.jsFramework + ') — vérifiez le rendu serveur', detail: 'Assurez-vous que le contenu important est rendu côté serveur pour une indexation optimale.', tab: 'technical' });
  }

  // ===== JS Errors =====
  if (jsErrors && jsErrors.issues && jsErrors.issues.length > 0) {
    jsErrors.issues.slice(0, 5).forEach(issue => {
      recommendations.push({ category: 'Technical', priority: 'medium', text: typeof issue === 'string' ? issue : (issue.message || 'Erreur JavaScript détectée'), detail: 'Les erreurs JS peuvent bloquer des fonctionnalités critiques et dégrader l\'expérience utilisateur.', tab: 'technical' });
    });
  }

  // ===== Social =====
  if (socialProfiles && socialProfiles.count === 0) recommendations.push({ category: 'Social', priority: 'low', text: 'Aucun profil social détecté — ajoutez des liens vers vos réseaux sociaux', detail: 'Les profils sociaux renforcent la crédibilité et l\'autorité de votre marque auprès des IA et des utilisateurs.', tab: 'social' });
  if (schemas && schemas.length > 0) {
    const hasSameAs = schemas.some(s => s && ((typeof s === 'string' ? s : JSON.stringify(s)).includes('sameAs')));
    if (!hasSameAs && socialProfiles && socialProfiles.count > 0) recommendations.push({ category: 'Social', priority: 'medium', text: 'Ajoutez sameAs dans votre schema Organization pour lier vos profils sociaux', detail: 'La propriété sameAs dans le schema JSON-LD aide Google à vérifier votre identité en ligne et améliore le Knowledge Panel.', tab: 'schema-val' });
  }
  if (!og || !og.title) recommendations.push({ category: 'Social', priority: 'medium', text: 'Ajoutez les balises Open Graph (og:title, og:description, og:image)', detail: 'Les balises OG contrôlent l\'aperçu de votre page sur Facebook, LinkedIn et les messageries.', tab: 'metadata' });
  if (!twitter || !twitter.card) recommendations.push({ category: 'Social', priority: 'low', text: 'Ajoutez les balises Twitter Card (twitter:card, twitter:title)', detail: 'Les Twitter Cards améliorent l\'apparence de vos partages sur X/Twitter.', tab: 'metadata' });

  // ===== Accessibility =====
  if (contrastStats && contrastStats.total > 0 && contrastStats.aaRate < 80) recommendations.push({ category: 'A11y', priority: 'high', text: 'Taux de conformité contraste WCAG AA insuffisant : ' + contrastStats.aaRate.toFixed(0) + '%', detail: 'Seulement ' + contrastStats.passAA + '/' + contrastStats.total + ' éléments testés passent le niveau AA. Un contraste insuffisant rend le contenu illisible pour les malvoyants.', tab: 'accessibility' });
  if (contrastStats && contrastStats.failures && contrastStats.failures.length > 5) recommendations.push({ category: 'A11y', priority: 'medium', text: contrastStats.failures.length + ' éléments avec un contraste insuffisant détectés', detail: 'Corrigez les couleurs de texte/fond pour atteindre un ratio de contraste minimum de 4.5:1 (AA).', tab: 'accessibility' });

  // ===== Content =====
  if (wordCount < 300) recommendations.push({ category: 'Content', priority: 'high', text: 'Contenu trop court : ' + wordCount + ' mots (minimum recommandé : 300)', detail: 'Les pages avec moins de 300 mots sont rarement bien classées. Les IA considèrent ce contenu comme insuffisant pour une citation.', tab: 'readability' });
  if (wordCount >= 300 && wordCount < 800) recommendations.push({ category: 'Content', priority: 'medium', text: 'Contenu relativement court : ' + wordCount + ' mots — visez 800+ pour une meilleure citabilité IA', detail: 'Les contenus de 800+ mots sont significativement plus cités par les IA génératives.', tab: 'readability' });
  if (sentenceCount > 0) {
    const _passiveRate = passiveCount / sentenceCount * 100;
    if (_passiveRate > 15) recommendations.push({ category: 'Content', priority: 'low', text: 'Trop de voix passive : ' + _passiveRate.toFixed(0) + '% (max recommandé : 15%)', detail: 'La voix passive rend le texte moins engageant et plus difficile à lire. Reformulez en voix active.', tab: 'readability' });
  }
  if (flesch < 30) recommendations.push({ category: 'Content', priority: 'medium', text: 'Texte très difficile à lire (Flesch : ' + flesch.toFixed(0) + '/100)', detail: 'Un score Flesch inférieur à 30 indique un texte de niveau universitaire avancé. Simplifiez les phrases et le vocabulaire pour un public plus large.', tab: 'readability' });
  if (flesch < 50 && flesch >= 30) recommendations.push({ category: 'Content', priority: 'low', text: 'Lisibilité moyenne (Flesch : ' + flesch.toFixed(0) + '/100) — envisagez de simplifier', detail: 'Visez un score Flesch supérieur à 60 pour une lisibilité optimale pour le grand public.', tab: 'readability' });

  // ===== Performance =====
  if (imagesStats.modernFormats === 0 && imageData.length > 0) recommendations.push({ category: 'Perf', priority: 'medium', text: 'Convertissez les images en WebP/AVIF pour réduire le poids', detail: 'Aucune image en format moderne détectée. WebP réduit le poids de 25-35% vs JPEG, AVIF de 50%.', tab: 'images' });
  if (imagesStats.noAlt > 0) recommendations.push({ category: 'A11y', priority: 'high', text: imagesStats.noAlt + ' image(s) sans attribut alt — impact SEO et accessibilité', detail: 'Les images sans alt sont invisibles pour les lecteurs d\'écran et les moteurs de recherche.', tab: 'images' });
  if (imagesStats.noWidth > 0 && imagesStats.noWidth > imageData.length * 0.3) recommendations.push({ category: 'Perf', priority: 'medium', text: 'Définissez width/height sur les images pour éviter le layout shift (CLS)', detail: imagesStats.noWidth + ' image(s) sans dimensions explicites. Cela cause des décalages visuels au chargement.', tab: 'images' });
  if (imagesStats.notLazy > 0 && imagesStats.notLazy > 3) recommendations.push({ category: 'Perf', priority: 'medium', text: 'Activez le lazy loading pour les images sous la ligne de flottaison (' + imagesStats.notLazy + ' sans lazy)', detail: 'Le lazy loading réduit le temps de chargement initial en différant les images hors écran.', tab: 'images' });

  // ===== Schema / Structured Data =====
  if (!schemas || schemas.length === 0) recommendations.push({ category: 'SEO', priority: 'high', text: 'Aucune donnée structurée (JSON-LD) détectée', detail: 'Les données structurées sont essentielles pour les résultats enrichis Google et la compréhension par les IA.', tab: 'schema-val' });

  // ===== Links =====
  if (linksStats && linksStats.broken > 0) recommendations.push({ category: 'SEO', priority: 'high', text: linksStats.broken + ' lien(s) cassé(s) détecté(s)', detail: 'Les liens brisés dégradent l\'expérience utilisateur et gaspillent le crawl budget.', tab: 'links' });
  if (linksStats && linksStats.nofollow > linksStats.total * 0.5 && linksStats.total > 5) recommendations.push({ category: 'SEO', priority: 'medium', text: 'Plus de 50% de vos liens sont en nofollow — vérifiez la stratégie de liens', detail: linksStats.nofollow + '/' + linksStats.total + ' liens sont nofollow. Cela peut limiter le passage de PageRank.', tab: 'links' });

  // ===== Headings =====
  if (headings.h1.length === 0) recommendations.push({ category: 'SEO', priority: 'high', text: 'Aucun H1 détecté — ajoutez un titre principal unique', detail: 'Le H1 est le signal on-page le plus important pour le SEO. Chaque page doit avoir exactement un H1.', tab: 'headings' });
  if (headings.h1.length > 1) recommendations.push({ category: 'SEO', priority: 'medium', text: headings.h1.length + ' H1 détectés — conservez un seul H1 par page', detail: 'Plusieurs H1 diluent le signal SEO. Utilisez H2-H6 pour les sous-titres.', tab: 'headings' });

  // ===== Meta =====
  if (!canonical) recommendations.push({ category: 'SEO', priority: 'medium', text: 'Ajoutez une balise canonical pour éviter le contenu dupliqué', detail: 'La balise canonical indique la version préférée de la page aux moteurs de recherche.', tab: 'metadata' });
  if (!language) recommendations.push({ category: 'SEO', priority: 'low', text: 'Définissez l\'attribut lang sur la balise html', detail: 'L\'attribut lang aide les moteurs de recherche et les technologies d\'assistance à identifier la langue du contenu.', tab: 'metadata' });

  // Clean up caches
  _cachedBodyText = null;
  _cachedOuterHTML = null;

  // ---------- RETURN ----------
  const __result = {
    meta: {
      url, host, protocol, origin,
      title, titleLength: title.length,
      description, descriptionLength: description.length,
      keywords: metaKeywords, robots, viewport, author, canonical, language,
      og, twitter, hreflangs
    },
    scores: {
      seo: seoScore,
      seoGrade: grade(seoScore),
      seoIssues,
      seoChecks,
      geo: geoScore,
      geoGrade: grade(geoScore),
      citability: citabilityScore,
      eeat: eeatScore,
      multimodal: multimodalScore,
      technicalAi: technicalAiScore,
      readability: readabilityScore,
      croScore: cro ? cro.score : 0,
      keywordScore: advancedKeywords ? advancedKeywords.score : 0
    },
    headings: {
      counts: { h1: headings.h1.length, h2: headings.h2.length, h3: headings.h3.length, h4: headings.h4.length, h5: headings.h5.length, h6: headings.h6.length },
      total: headingTotal,
      skips: headingSkips,
      list: headings,
      order: headingOrder.slice(0, 100)
    },
    images: { stats: { ...imagesStats, resized: resizedCount, potentialSavings: imagePotentialSavings }, sample: imageData.slice(0, 30), resources: imageResources.slice(0, 20) },
    links: { stats: { ...linksStats, linkDensity: linkDensity.toFixed(2), anchorDiversity: anchorDiversity.toFixed(2), uniqueAnchors }, topAnchors, sample: linkData.slice(0, 100), mostLinkedPages, suspicious: suspiciousLinks.slice(0, 10), social: socialLinks },
    schemas, microdata, rdfa,
    text: { wordCount, sentenceCount, avgSentenceLength: avgSentenceLength.toFixed(1), syllablesPerWord: avgSyllablesPerWord.toFixed(2), flesch: flesch.toFixed(1), gunningFog: gunningFog.toFixed(1), complexWords, complexRatio: (complexRatio * 100).toFixed(1), textRatio, passiveCount, passiveRate: passiveRate.toFixed(1), lexicalDiversity: lexicalDiversity.toFixed(1), limitedVocab: limitedVocab.toFixed(1), uniqueWords: uniqueWords.size, lengthBuckets },

    // Enhanced keywords (advanced data merged with basic fallback)
    keywords: advancedKeywords ? {
      top: advancedKeywords.top,
      bigrams: advancedKeywords.bigrams,
      entities: topEntities,
      score: advancedKeywords.score,
      placementMatrix: advancedKeywords.placementMatrix,
      stuffingAlerts: advancedKeywords.stuffingAlerts,
      consistencyIssues: advancedKeywords.consistencyIssues,
      trigrams: advancedKeywords.trigrams,
      quadgrams: advancedKeywords.quadgrams,
      boldWords: advancedKeywords.boldWords,
      italicWords: advancedKeywords.italicWords,
      questionKeywords: advancedKeywords.questionKeywords,
      distributionData: advancedKeywords.distributionData,
      positionTracking: advancedKeywords.positionTracking,
      totalWordCount: advancedKeywords.totalWordCount,
      uniqueKeywords: advancedKeywords.uniqueKeywords,
      totalBoldKeywords: advancedKeywords.totalBoldKeywords,
      totalItalicKeywords: advancedKeywords.totalItalicKeywords
    } : { top: topKeywords, bigrams: topBigrams, entities: topEntities },

    technical: { htmlSize, stylesheets, inlineStyles, scripts, inlineScripts, cms, generator, libs, scriptResources, cssResources },
    performance: { cwv, resourceCount, resourceSize, imageBytes, jsBytes, cssBytes, fontBytes },
    accessibility: { contrast: { stats: contrastStats, samples: contrastTests.slice(0, 40) } },
    aiView: { text: aiViewText.slice(0, 5000), fullLength: aiViewText.length, wordCount: aiViewWordCount, ratio: aiCitabilityRatio },
    richResults: { items: richResults, eligibleCount: eligibleResultsCount },
    faq: { score: faqScoreVal, checklist: faqChecklist, questionCount: questionMatches, accordionCount: accordionEls },
    ux: { formCount, inputCount, buttonCount, ctaButtons, mobileFriendly },
    design: { fonts: detectedFonts, palette: colorPalette, usesGoogleFonts, usesAdobeFonts },
    security: { mixedContent: mixedContent.slice(0, 20), mixedContentCount: mixedContent.length, isHttps: protocol === 'https:' },
    embeds: { iframes: iframes.slice(0, 15), iframeCount: iframes.length, videos: videoElements, youtube: youtubeEmbeds, vimeo: vimeoEmbeds },
    thirdParty: { domains: topThirdParty, total: Object.keys(thirdPartyDomains).length },
    schemaValidator: { issues: schemaIssues, validCount: ldJsonNodes.length - new Set(schemaIssues.map(s => s.id)).size, totalNodes: ldJsonNodes.length },
    duplicates: { paragraphs: duplicates, headingDupes: [...new Set(headingDupes)] },
    pwa: { manifest: !!manifestPwa, manifestUrl: manifestPwa, themeColor, ampLink, rssFeed, noscriptCount: noscriptTags },
    totalAIBots,
    recommendations,

    // ---- NEW SECTIONS  ----
    eeatDetailed: eeatDetailed || { experience: { score: 0, signals: [] }, expertise: { score: 0, signals: [] }, authority: { score: 0, signals: [] }, trust: { score: 0, signals: [] }, totalScore: 0 },
    citabilityDetailed: citabilityDetailed || { available: false, score: 0, signals: [], signalCount: 0 },
    cro: cro || { score: 0, cta: {}, trust: {}, product: {}, forms: [], aboveFold: {}, navigation: {}, interstitials: {}, socialProof: {}, content: {}, performance: {} },
    socialProfiles: socialProfiles || { profiles: [], count: 0 },
    pageType: pageType || { type: 'page', confidence: 'low' },
    searchIntent: searchIntent || { primary: 'informational', confidence: 'low', scores: {} },
    serpEligibility: serpEligibility || { features: [], eligibleCount: 0, partialCount: 0 },
    contentGaps: contentGaps || { gaps: [], gapCount: 0 },
    entitiesDetailed: entitiesDetailed || { available: false, entities: [], totalCount: 0, linkedCount: 0, coverageScore: 0 },
    indexationHints: indexationHints || { issues: [], isIndexable: true, hasCanonical: false },
    multiLangSeo: multiLangSeo || { available: false, count: 0, entries: [], issues: [] },
    securitySeo: securitySeo || { checks: [], passed: 0, total: 0 },
    jsErrors: jsErrors || { issues: [], issueCount: 0 },
    videoAnalysis: videoAnalysis || { count: 0, videos: [], hasVideoSchema: false, types: {} },
    advancedTechnical: advancedTechnical || { resourceHints: {}, rendering: {}, performance: {}, contentFreshness: {} },

    timestamp: new Date().toISOString()
  };

  return __result;
})();
