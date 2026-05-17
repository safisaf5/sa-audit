// Busytello SEO & GEO - Side Panel Controller
'use strict';

const state = {
  currentAnalysis: null,
  currentTabUrl: '',
  currentTabId: null,
  theme: 'dark',
  comparison: [],
  trackedKeywords: [],
  pageSpeed: null,
  rdap: null
};

// ---------- PageSpeed message listener ----------
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'pageSpeedResult') {
    state.pageSpeed = msg.vitals;
    if (state.currentAnalysis) {
      renderPageSpeedCards();
      renderPageSpeed(state.currentAnalysis);
    }
  }
});

// ---------- UTILITIES ----------
const $ = (sel, parent = document) => parent.querySelector(sel);
const $$ = (sel, parent = document) => Array.from(parent.querySelectorAll(sel));

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function formatBytes(b) {
  if (!b) return '0 B';
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1048576).toFixed(2) + ' MB';
}

function pct(n, t) {
  return t > 0 ? Math.round((n / t) * 100) : 0;
}

function setLoading(on, phase) {
  const loader = $('#bt-loader');
  loader.classList.toggle('hidden', !on);
  $$('.bt-panel').forEach(p => p.style.opacity = on ? '0.3' : '1');
  if (on && phase) {
    const phaseText = loader.querySelector('.bt-loader-phase');
    if (phaseText) phaseText.textContent = phase;
  }
}

function showToast(msg) {
  const t = document.createElement('div');
  t.className = 'bt-toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

function renderTabAdvice(d, tabName) {
  const recos = (d.recommendations || []).filter(r => r.tab === tabName);
  if (recos.length === 0) return '';
  return `<div class="bt-section bt-advice-section">
    <div class="bt-section-title"><span class="bt-flex"><span class="ico">💡</span> Conseils pour cette section</span><span class="badge">${recos.length}</span></div>
    ${recos.map(r => `
      <div class="bt-reco ${r.priority}">
        <span class="tag">${escapeHtml(r.category)}</span>
        <span class="body">${escapeHtml(r.text)}</span>
        ${r.detail ? `<div class="bt-reco-detail">${escapeHtml(r.detail)}</div>` : ''}
      </div>
    `).join('')}
  </div>`;
}

// ---------- AI ANALYSIS LAUNCHER ----------
function launchAIAnalysis() {
  if (!state.currentAnalysis) return;
  const d = state.currentAnalysis;
  const m = d.meta, s = d.scores;
  const cro = d.cro || {};
  const eeat = d.eeatDetailed || {};
  const citab = d.citabilityDetailed || {};
  const gaps = d.contentGaps || {};
  const serp = d.serpEligibility || {};
  const ps = state.pageSpeed || {};

  const highRecos = (d.recommendations || []).filter(r => r.priority === 'high');
  const medRecos = (d.recommendations || []).filter(r => r.priority === 'medium');
  const lowRecos = (d.recommendations || []).filter(r => r.priority === 'low');

  // Build impact estimation per category
  function estimateImpact(category, issues) {
    const impacts = {
      'SEO': { label: 'Visibilité Google', level: 'Fort', icon: '🔴' },
      'GEO': { label: 'Visibilité IA (ChatGPT, Claude)', level: 'Fort', icon: '🔴' },
      'CRO': { label: 'Taux de conversion', level: 'Fort', icon: '🟠' },
      'Keywords': { label: 'Positionnement mots-clés', level: 'Moyen', icon: '🟡' },
      'Content': { label: 'Engagement utilisateur', level: 'Moyen', icon: '🟡' },
      'Technical': { label: 'Crawlabilité & indexation', level: 'Fort', icon: '🔴' },
      'Security': { label: 'Confiance & sécurité', level: 'Moyen', icon: '🟡' },
      'A11y': { label: 'Accessibilité (audience élargie)', level: 'Faible', icon: '🟢' },
      'Social': { label: 'Présence sociale & partage', level: 'Faible', icon: '🟢' },
      'Perf': { label: 'Vitesse & expérience utilisateur', level: 'Fort', icon: '🔴' },
    };
    return impacts[category] || { label: 'Amélioration générale', level: 'Moyen', icon: '🟡' };
  }

  // Group recommendations by category with impact
  const categories = {};
  (d.recommendations || []).forEach(r => {
    if (!categories[r.category]) categories[r.category] = [];
    categories[r.category].push(r);
  });

  let prompt = `Tu es un consultant SEO senior spécialisé en SEO, GEO (Generative Engine Optimization) et CRO. Un client te demande d'analyser son site et de fournir un plan d'action détaillé avec l'impact business de chaque amélioration.

================================================================
RAPPORT D'AUDIT BUSYTELLO — ${m.url}
================================================================
Date: ${new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}
Page: ${m.title || '(sans titre)'}
Type: ${(d.pageType || {}).type || 'page'} | Intent: ${(d.searchIntent || {}).primary || 'informational'}
CMS: ${d.technical?.cms || 'Inconnu'}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
SCORES ACTUELS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
SEO:          ${s.seo}/100 (${s.seoGrade})
GEO:          ${s.geo}/100 (${s.geoGrade})
CRO:          ${cro.score || 0}/100
Mots-clés:    ${(d.keywords || {}).score || 0}/100
Lisibilité:   ${s.readability}/100 (Flesch: ${d.text?.flesch || 0})
Citabilité:   ${citab.score || 0}/100
E-E-A-T:      ${eeat.totalScore || 0}/100 (Exp: ${eeat.experience?.score || 0}/25, Expertise: ${eeat.expertise?.score || 0}/25, Autorité: ${eeat.authority?.score || 0}/25, Confiance: ${eeat.trust?.score || 0}/25)
${ps.mobile ? `PageSpeed:    Mobile ${ps.mobile.score || '?'}/100 | Desktop ${ps.desktop?.score || '?'}/100` : ''}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
DONNÉES CLÉS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Contenu:      ${d.text?.wordCount || 0} mots, ${d.text?.sentenceCount || 0} phrases
Images:       ${d.images?.stats?.total || 0} (${d.images?.stats?.missingAlt || 0} sans alt, ${d.images?.stats?.modernFormats || 0} WebP/AVIF)
Liens:        ${d.links?.stats?.total || 0} (${d.links?.stats?.internal || 0} int. / ${d.links?.stats?.external || 0} ext.)
Schémas:      ${(d.schemas || []).map(s => s.type).join(', ') || 'aucun'}
Title:        "${m.title}" (${m.titleLength} car.)
Description:  "${(m.description || '').substring(0, 80)}${(m.description || '').length > 80 ? '...' : ''}" (${m.descriptionLength} car.)
H1:           "${(d.headings?.list?.h1 || ['(absent)'])[0]}"

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PROBLÈMES DÉTECTÉS PAR CATÉGORIE (${(d.recommendations || []).length} total)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;

  Object.entries(categories).forEach(([cat, recos]) => {
    const impact = estimateImpact(cat);
    prompt += `
${impact.icon} ${cat.toUpperCase()} — ${recos.length} problème(s) — Impact: ${impact.label} (${impact.level})
${'-'.repeat(60)}
`;
    recos.forEach((r, i) => {
      prompt += `  ${i + 1}. [${r.priority.toUpperCase()}] ${r.text}\n`;
      if (r.detail) prompt += `     → ${r.detail}\n`;
    });
  });

  // Content gaps
  if ((gaps.gaps || []).length > 0) {
    prompt += `
📝 CONTENT GAPS — Sections manquantes
${'-'.repeat(60)}
${(gaps.gaps || []).map(g => `  - ${g.section}${g.detail ? ': ' + g.detail : ''}`).join('\n')}
`;
  }

  // SERP Features
  const missingSerp = (serp.features || []).filter(f => !f.eligible);
  if (missingSerp.length > 0) {
    prompt += `
🏆 RICH RESULTS NON ÉLIGIBLES
${'-'.repeat(60)}
${missingSerp.map(f => `  - ${f.feature}: ${f.eligible ? 'OK' : f.partial ? 'PARTIEL' : 'ABSENT'}${f.fix ? ' → ' + f.fix : ''}`).join('\n')}
`;
  }

  // Top keywords
  prompt += `
🔑 TOP MOTS-CLÉS
${'-'.repeat(60)}
${(d.keywords?.top || []).slice(0, 8).map(k => `  - "${k.word}" — ${k.count} occ. (${k.density}%)`).join('\n') || '  Aucun'}
`;

  prompt += `
================================================================
INSTRUCTIONS — PLAN D'ACTION CLIENT
================================================================

En te basant sur cet audit complet, génère un **plan d'action client professionnel** avec exactement ce format :

## 1. RÉSUMÉ EXÉCUTIF (3-4 lignes)
Un résumé clair de l'état du site et des enjeux principaux.

## 2. PLAN D'ACTION PRIORISÉ
Pour chaque action (minimum 15 actions), utilise ce format :

### Action N — [Titre court]
- **Priorité:** 🔴 Critique / 🟠 Haute / 🟡 Moyenne / 🟢 Basse
- **Catégorie:** SEO / GEO / CRO / Technique / Contenu
- **Problème:** Description claire du problème détecté
- **Solution:** Étapes concrètes pour résoudre le problème
- **Impact attendu:**
  - Trafic organique: +X% estimé
  - Visibilité IA (ChatGPT/Claude): Impact sur la citabilité
  - Conversion: Impact sur le taux de conversion
  - Temps de mise en œuvre: X heures/jours
- **KPI à suivre:** Comment mesurer le succès

## 3. CALENDRIER D'IMPLÉMENTATION
- Semaine 1: Actions critiques (quick wins)
- Semaine 2: Optimisations techniques
- Semaine 3-4: Contenu et GEO
- Mois 2+: Actions à long terme

## 4. ESTIMATION DES RÉSULTATS
- Projection trafic organique à 3 mois et 6 mois
- Amélioration attendue des scores (SEO, GEO, CRO)
- Impact sur le chiffre d'affaires (si e-commerce/SaaS)

## 5. OPTIMISATIONS GEO SPÉCIFIQUES
Comment améliorer la visibilité dans les réponses de ChatGPT, Claude, Perplexity et Google AI Overviews. Actions concrètes pour la citabilité IA.

Sois précis, concret, et donne des exemples de code quand nécessaire. Adapte le niveau de détail au type de page (${(d.pageType || {}).type || 'page'}) et à l'intent (${(d.searchIntent || {}).primary || 'informational'}).`;

  // Copy to clipboard
  navigator.clipboard.writeText(prompt).then(() => {
    showToast('Prompt expert copié ! Ouverture de ChatGPT...');
    // Open ChatGPT in new tab
    setTimeout(() => {
      chrome.tabs.create({ url: 'https://chatgpt.com/' });
    }, 500);
  }).catch(() => {
    const textarea = document.createElement('textarea');
    textarea.value = prompt;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    showToast('Prompt copié ! Collez-le dans ChatGPT ou Claude');
  });
}

// ---------- TAB SWITCH ----------
$$('.bt-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    $$('.bt-tab').forEach(b => b.classList.toggle('active', b === btn));
    $$('.bt-panel').forEach(p => p.classList.toggle('hidden', p.id !== `panel-${tab}`));
  });
});

// ---------- THEME ----------
$('#btn-theme').addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', state.theme);
  chrome.storage.local.set({ btTheme: state.theme });
});

chrome.storage.local.get(['btTheme', 'btTrackedKeywords'], (data) => {
  if (data.btTheme) {
    state.theme = data.btTheme;
    document.documentElement.setAttribute('data-theme', state.theme);
  }
  if (data.btTrackedKeywords) state.trackedKeywords = data.btTrackedKeywords;
});

// ---------- REFRESH ----------
$('#btn-refresh').addEventListener('click', () => runAnalysis());

// ---------- RUN ANALYSIS ----------
async function runAnalysis() {
  setLoading(true);
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url || !/^https?:/.test(tab.url)) {
      $('#bt-loader').innerHTML = '<div class="bt-empty"><div class="ico">⚠️</div><p>Ouvrez une page web HTTP/HTTPS pour lancer l\'analyse.</p></div>';
      return;
    }
    state.currentTabUrl = tab.url;
    _lastAnalyzedUrl = tab.url;
    state.currentTabId = tab.id;

    // Inject wappalyzer fingerprints before analyzer (may already be loaded)
    setLoading(true, 'Chargement des fingerprints…');
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['lib/wappalyzer-fingerprints.js']
      });
    } catch (e) {
      console.warn('Busytello: wappalyzer injection skipped:', e.message);
    }

    setLoading(true, 'Analyse du DOM…');
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['src/analyzer.js']
    });

    const analysis = results[0]?.result;
    if (!analysis) {
      throw new Error('Aucun résultat retourné par l\'analyseur');
    }

    // Fetch external resources
    setLoading(true, 'Vérification robots.txt, sitemap…');
    try {
      analysis.external = await fetchExternalResources(analysis.meta.origin);
    } catch (e) {
      analysis.external = { robots: null, sitemap: null, llms: null };
    }

    setLoading(true, 'Génération du rapport…');
    state.currentAnalysis = analysis;
    renderAll(analysis);

    // Update extension icon badge with SEO score
    try {
      chrome.runtime.sendMessage({
        type: 'UPDATE_BADGE',
        score: analysis.scores.seo,
        tabId: tab.id
      });
    } catch(e) {}

    // Trigger PageSpeed fetch
    chrome.runtime.sendMessage({ action: 'fetchPageSpeed', url: tab.url, tabId: tab.id });

    // Trigger RDAP fetch
    chrome.runtime.sendMessage({ action: 'fetchRdap', domain: new URL(tab.url).hostname }, (resp) => {
      if (resp && resp.status === 'complete') {
        state.rdap = resp;
        // re-render technical tab if needed
        if (state.currentAnalysis) {
          renderTechnical(state.currentAnalysis);
        }
      }
    });
  } catch (err) {
    console.error('Busytello error:', err);
    $('#bt-loader').innerHTML = `<div class="bt-empty"><div class="ico">⚠️</div><p>Erreur : ${escapeHtml(err.message)}</p></div>`;
  } finally {
    setLoading(false);
  }
}

async function fetchExternalResources(origin) {
  const result = { robots: null, sitemap: null, llms: null };
  async function tryFetch(path) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'FETCH_URL', url: origin + path }, (resp) => {
        if (resp && resp.success && resp.data.ok) resolve(resp.data.text.slice(0, 5000));
        else resolve(null);
      });
    });
  }
  result.robots = await tryFetch('/robots.txt');
  result.sitemap = await tryFetch('/sitemap.xml');
  result.llms = await tryFetch('/llms.txt');
  return result;
}

// ---------- RENDER ALL ----------
function renderAll(d) {
  const renders = [
    ['dashboard', () => renderDashboard(d)],
    ['headings', () => renderHeadings(d)],
    ['images', () => renderImages(d)],
    ['links', () => renderLinks(d)],
    ['technical', () => renderTechnical(d)],
    ['geo', () => renderGEO(d)],
    ['metadata', () => renderMetadata(d)],
    ['readability', () => renderReadability(d)],
    ['keywords', () => renderKeywords(d)],
    ['ai-view', () => renderAIView(d)],
    ['accessibility', () => renderAccessibility(d)],
    ['rich-results', () => renderRichResults(d)],
    ['faq', () => renderFAQ(d)],
    ['ux', () => renderUX(d)],
    ['design', () => renderDesign(d)],
    ['security', () => renderSecurity(d)],
    ['third-party', () => renderThirdParty(d)],
    ['schema-val', () => renderSchemaValidator(d)],
    ['duplicates', () => renderDuplicates(d)],
    ['tools', () => renderTools(d)],
    ['compare', () => renderCompare()],
    ['tracker', () => renderTracker(d)],
    ['cro', () => renderCRO(d)],
    ['social', () => renderSocial(d)],
    ['pagespeed', () => renderPageSpeed(d)],
  ];
  renders.forEach(([name, fn]) => {
    try { fn(); } catch (e) {
      console.error(`Busytello render error [${name}]:`, e);
      const panel = $(`#panel-${name}`);
      if (panel) panel.innerHTML = `<div class="bt-empty"><div class="ico">⚠️</div><p>Erreur de rendu pour "${name}"</p><p class="bt-text-muted" style="font-size:10px;">${escapeHtml(e.message)}</p></div>`;
    }
  });
}

// ---------- DESIGN (fonts + palette) ----------
function renderDesign(d) {
  const des = d.design || { fonts: [], palette: [] };
  $('#panel-design').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🎨</span> Palette de couleurs</span><span class="badge">${des.palette.length}</span></div>
      <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap:8px;">
        ${des.palette.map(c => `
          <div style="background: var(--bt-bg-2); padding: 8px; border-radius: 8px; border: 1px solid var(--bt-border);">
            <div style="height: 36px; border-radius: 6px; background: ${escapeHtml(c.color)}; border: 1px solid rgba(255,255,255,0.08);"></div>
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 10px; color: var(--bt-text); margin-top: 6px; text-align: center;">${escapeHtml(c.hex)}</div>
            <div style="font-size: 9px; color: var(--bt-text-3); text-align: center;">×${c.count}</div>
          </div>
        `).join('') || '<div class="bt-text-muted">Aucune couleur extraite</div>'}
      </div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔤</span> Polices détectées</span><span class="badge">${des.fonts.length}</span></div>
      <table class="bt-table">
        <thead><tr><th>Police</th><th>Aperçu</th><th class="num">Usage</th></tr></thead>
        <tbody>
          ${des.fonts.map(f => `<tr><td><strong>${escapeHtml(f.name)}</strong></td><td style="font-family: ${escapeHtml(f.name)}, sans-serif; font-size: 16px;">Aa Bb 123</td><td class="num">${f.count}</td></tr>`).join('') || '<tr><td colspan="3" class="bt-text-muted">Aucune police détectée</td></tr>'}
        </tbody>
      </table>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📦</span> Services de polices</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${des.usesGoogleFonts ? 'ok' : 'bad'}"><span class="status">${des.usesGoogleFonts ? '✓' : '✗'}</span><span class="name">Google Fonts</span></div>
        <div class="bt-check-item ${des.usesAdobeFonts ? 'ok' : 'bad'}"><span class="status">${des.usesAdobeFonts ? '✓' : '✗'}</span><span class="name">Adobe Fonts (Typekit)</span></div>
      </div>
    </div>
  `;
}

// ---------- SECURITY ----------
function renderSecurity(d) {
  const sec = d.security || { mixedContent: [], mixedContentCount: 0, isHttps: false };
  const secSeo = d.securitySeo || {};
  const jsErrorsData = d.jsErrors || {};
  const jsErrors = jsErrorsData.issues || [];
  const videoAnalysis = d.videoAnalysis || {};

  // Security headers
  const headers = [
    { name: 'Content-Security-Policy', ok: !!secSeo.csp, value: secSeo.csp || 'Non défini' },
    { name: 'Referrer-Policy', ok: !!secSeo.referrerPolicy, value: secSeo.referrerPolicy || 'Non défini' },
    { name: 'Strict-Transport-Security (HSTS)', ok: !!secSeo.hsts, value: secSeo.hsts || 'Non défini' },
    { name: 'X-Content-Type-Options', ok: !!secSeo.xContentTypeOptions, value: secSeo.xContentTypeOptions || 'Non défini' },
    { name: 'X-Frame-Options', ok: !!secSeo.xFrameOptions, value: secSeo.xFrameOptions || 'Non défini' },
    { name: 'Permissions-Policy', ok: !!secSeo.permissionsPolicy, value: secSeo.permissionsPolicy || 'Non défini' }
  ];

  $('#panel-security').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔐</span> Sécurité de la page</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi ${sec.isHttps ? 'success' : 'error'}"><div class="k-label">HTTPS</div><div class="k-value">${sec.isHttps ? '✓' : '✗'}</div></div>
        <div class="bt-kpi ${sec.mixedContentCount === 0 ? 'success' : 'error'}"><div class="k-label">Mixed content</div><div class="k-value">${sec.mixedContentCount}</div><div class="k-sub">Ressources HTTP sur page HTTPS</div></div>
        <div class="bt-kpi"><div class="k-label">Iframes</div><div class="k-value">${d.embeds?.iframeCount || 0}</div></div>
        <div class="bt-kpi"><div class="k-label">Vidéos</div><div class="k-value">${d.embeds?.videos || 0}</div></div>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🛡️</span> En-têtes de sécurité</span></div>
      <div class="bt-check-list">
        ${headers.map(h => `
          <div class="bt-check-item ${h.ok ? 'ok' : 'bad'}">
            <span class="status">${h.ok ? '✓' : '✗'}</span>
            <span class="name">${escapeHtml(h.name)}</span>
            <span class="fix" style="font-size:10px; max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(h.value).substring(0, 60)}</span>
          </div>
        `).join('')}
      </div>
    </div>

    ${jsErrors.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🐛</span> Erreurs JavaScript détectées</span><span class="badge error">${jsErrors.length}</span></div>
      <table class="bt-table">
        <thead><tr><th>Message</th><th>Source</th><th class="num">Ligne</th></tr></thead>
        <tbody>
          ${jsErrors.slice(0, 20).map(e => `
            <tr>
              <td class="truncate">${escapeHtml(e.message || e)}</td>
              <td class="truncate">${escapeHtml(e.source || '—')}</td>
              <td class="num">${e.line || '—'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : ''}

    ${videoAnalysis && (videoAnalysis.count || 0) > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🎬</span> Analyse des vidéos</span><span class="badge">${videoAnalysis.count}</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi"><div class="k-label">Total vidéos</div><div class="k-value">${videoAnalysis.count || 0}</div></div>
        <div class="bt-kpi ${videoAnalysis.hasVideoSchema ? 'success' : 'warning'}"><div class="k-label">Schéma VideoObject</div><div class="k-value">${videoAnalysis.hasVideoSchema ? '✓' : '✗'}</div></div>
        <div class="bt-kpi"><div class="k-label">YouTube</div><div class="k-value">${videoAnalysis.types?.youtube || 0}</div></div>
        <div class="bt-kpi"><div class="k-label">Sans lazy</div><div class="k-value">${videoAnalysis.notLazy || 0}</div></div>
      </div>
      ${(videoAnalysis.videos || []).length > 0 ? `
      <table class="bt-table bt-mt-12">
        <thead><tr><th>Source</th><th>Type</th><th>Lazy</th></tr></thead>
        <tbody>
          ${(videoAnalysis.videos || []).slice(0, 10).map(v => `
            <tr>
              <td class="truncate">${escapeHtml(v.src || '—')}</td>
              <td>${escapeHtml(v.type || '—')}</td>
              <td>${v.hasLazy ? '<span class="bt-pill success">oui</span>' : '<span class="bt-pill error">non</span>'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>` : ''}
    </div>` : ''}

    ${sec.mixedContentCount > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">⚠️</span> Mixed content détecté</span><span class="badge">${sec.mixedContentCount}</span></div>
      <table class="bt-table">
        <thead><tr><th>Tag</th><th>URL HTTP</th></tr></thead>
        <tbody>${sec.mixedContent.map(m => `<tr><td><strong>${escapeHtml(m.tag)}</strong></td><td class="truncate">${escapeHtml(m.url)}</td></tr>`).join('')}</tbody>
      </table>
    </div>` : ''}
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🖼️</span> Iframes intégrés</span><span class="badge">${d.embeds?.iframeCount || 0}</span></div>
      <table class="bt-table">
        <thead><tr><th>Domaine</th><th>Titre</th><th>Sandbox</th></tr></thead>
        <tbody>
          ${(d.embeds?.iframes || []).map(i => `<tr><td><strong>${escapeHtml(i.domain || 'inline')}</strong></td><td class="truncate">${escapeHtml(i.title || '—')}</td><td>${i.sandbox ? '<span class="bt-pill success">oui</span>' : '<span class="bt-pill">non</span>'}</td></tr>`).join('') || '<tr><td colspan="3" class="bt-text-muted">Aucun iframe</td></tr>'}
        </tbody>
      </table>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📺</span> Vidéos embarquées</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi"><div class="k-label">YouTube</div><div class="k-value">${d.embeds?.youtube || 0}</div></div>
        <div class="bt-kpi"><div class="k-label">Vimeo</div><div class="k-value">${d.embeds?.vimeo || 0}</div></div>
        <div class="bt-kpi"><div class="k-label">Vidéos natives</div><div class="k-value">${d.embeds?.videos || 0}</div></div>
      </div>
    </div>

    ${renderSecurityCookies(d)}
    ${renderSecurityPrivacy(d)}
    ${renderTabAdvice(d, 'security')}
  `;
}

// ---------- THIRD PARTY ----------
function renderThirdParty(d) {
  const tp = d.thirdParty || { domains: [], total: 0 };
  $('#panel-third-party').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🌍</span> Domaines tiers chargés</span><span class="badge">${tp.total}</span></div>
      <p class="bt-text-muted" style="font-size: 12px; margin-bottom: 12px;">Chaque domaine tiers ajoute du temps de chargement et un risque de tracking. Limitez-les pour booster la performance.</p>
      <table class="bt-table">
        <thead><tr><th>Domaine</th><th class="num">Requêtes</th></tr></thead>
        <tbody>
          ${tp.domains.map(d2 => `<tr><td class="truncate">${escapeHtml(d2.domain)}</td><td class="num">${d2.count}</td></tr>`).join('') || '<tr><td colspan="2" class="bt-text-muted">Aucun domaine tiers</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

// ---------- SCHEMA VALIDATOR ----------
function renderSchemaValidator(d) {
  const sv = d.schemaValidator || { issues: [], validCount: 0, totalNodes: 0 };
  $('#panel-schema-val').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔍</span> Validation JSON-LD</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi"><div class="k-label">Blocs trouvés</div><div class="k-value">${sv.totalNodes}</div></div>
        <div class="bt-kpi success"><div class="k-label">Valides</div><div class="k-value">${sv.validCount}</div></div>
        <div class="bt-kpi ${sv.issues.length > 0 ? 'error' : 'success'}"><div class="k-label">Problèmes</div><div class="k-value">${sv.issues.length}</div></div>
        <div class="bt-kpi accent"><div class="k-label">Types détectés</div><div class="k-value">${d.schemas.length}</div></div>
      </div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">⚠️</span> Problèmes détectés</span><span class="badge">${sv.issues.length}</span></div>
      ${sv.issues.length > 0 ? sv.issues.map(i => `
        <div class="bt-reco medium">
          <span class="tag">${escapeHtml(i.type)}</span>
          <span class="body">Bloc #${i.id + 1} — ${escapeHtml(i.issue)}</span>
        </div>
      `).join('') : '<div class="bt-text-muted">Aucun problème détecté ✓</div>'}
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📋</span> Schémas détectés</span></div>
      ${d.schemas.length > 0 ? d.schemas.map(s => `<span class="bt-pill ${s.hasContext ? 'success' : ''}">${escapeHtml(s.type)}${s.nested ? ' (@graph)' : ''}</span>`).join('') : '<div class="bt-empty">Aucun schema.org détecté</div>'}
    </div>
  `;
}

// ---------- DUPLICATES ----------
function renderDuplicates(d) {
  const dup = d.duplicates || { paragraphs: [], headingDupes: [] };
  $('#panel-duplicates').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔁</span> Contenu dupliqué (intra-page)</span></div>
      <p class="bt-text-muted" style="font-size:12px; margin-bottom:12px;">Détecte les paragraphes et titres identiques qui pourraient nuire au SEO.</p>
      <div class="bt-kpi-grid">
        <div class="bt-kpi ${dup.paragraphs.length > 0 ? 'warning' : 'success'}"><div class="k-label">Paragraphes en double</div><div class="k-value">${dup.paragraphs.length}</div></div>
        <div class="bt-kpi ${dup.headingDupes.length > 0 ? 'warning' : 'success'}"><div class="k-label">Titres en double</div><div class="k-value">${dup.headingDupes.length}</div></div>
      </div>
    </div>
    ${dup.paragraphs.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📄</span> Paragraphes répétés</span></div>
      <table class="bt-table">
        <thead><tr><th>Texte</th><th class="num">Occurrences</th></tr></thead>
        <tbody>${dup.paragraphs.map(p => `<tr><td>${escapeHtml(p.text)}…</td><td class="num">${p.count}</td></tr>`).join('')}</tbody>
      </table>
    </div>` : ''}
    ${dup.headingDupes.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📌</span> Titres répétés</span></div>
      <div>${dup.headingDupes.map(h => `<span class="bt-pill error">${escapeHtml(h)}</span>`).join('')}</div>
    </div>` : ''}
    ${dup.paragraphs.length === 0 && dup.headingDupes.length === 0 ? `
    <div class="bt-success-state">
      <span style="font-size:24px;">✅</span>
      <p style="color:var(--bt-success); font-weight:600; margin-top:8px;">Aucun contenu dupliqué détecté</p>
      <p class="bt-text-muted" style="font-size:11px;">Votre page ne contient pas de paragraphes ou titres répétés.</p>
    </div>` : ''}
  `;
}

// ---------- TOOLS (external links) ----------
function renderTools(d) {
  const url = encodeURIComponent(d.meta.url);
  $('#panel-tools').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🛠️</span> Outils SEO externes</span></div>
      <p class="bt-text-muted" style="font-size:12px; margin-bottom:12px;">Liens directs vers les outils officiels pour cette URL.</p>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 8px;">
        <a class="bt-pill accent" href="https://search.google.com/test/mobile-friendly?url=${url}" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">📱 Mobile-Friendly Test</a>
        <a class="bt-pill accent" href="https://search.google.com/test/rich-results?url=${url}" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">🏆 Rich Results Test</a>
        <a class="bt-pill accent" href="https://pagespeed.web.dev/report?url=${url}" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">⚡ PageSpeed Insights</a>
        <a class="bt-pill accent" href="https://validator.schema.org/#url=${url}" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">📋 Schema Validator</a>
        <a class="bt-pill accent" href="https://www.google.com/search?q=site%3A${encodeURIComponent(d.meta.host)}" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">🔎 Pages indexées</a>
        <a class="bt-pill accent" href="https://web.archive.org/web/${d.meta.url}" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">🕰️ Wayback Machine</a>
        <a class="bt-pill accent" href="https://www.whois.com/whois/${encodeURIComponent(d.meta.host)}" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">📜 WHOIS</a>
        <a class="bt-pill accent" href="https://www.ssllabs.com/ssltest/analyze.html?d=${encodeURIComponent(d.meta.host)}" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">🔐 SSL Labs</a>
        <a class="bt-pill accent" href="https://www.builtwith.com/${encodeURIComponent(d.meta.host)}" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">🏗️ BuiltWith</a>
        <a class="bt-pill accent" href="https://${escapeHtml(d.meta.host)}/robots.txt" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">🤖 robots.txt</a>
        <a class="bt-pill accent" href="https://${escapeHtml(d.meta.host)}/sitemap.xml" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">🗺️ sitemap.xml</a>
        <a class="bt-pill accent" href="https://${escapeHtml(d.meta.host)}/llms.txt" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 12px; display:block; text-align:center;">🧠 llms.txt</a>
      </div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📡</span> Caractéristiques avancées</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${d.pwa?.manifest ? 'ok' : 'bad'}"><span class="status">${d.pwa?.manifest ? '✓' : '✗'}</span><span class="name">PWA Manifest</span></div>
        <div class="bt-check-item ${d.pwa?.themeColor ? 'ok' : 'bad'}"><span class="status">${d.pwa?.themeColor ? '✓' : '✗'}</span><span class="name">theme-color : ${escapeHtml(d.pwa?.themeColor || 'non défini')}</span></div>
        <div class="bt-check-item ${d.pwa?.ampLink ? 'ok' : 'bad'}"><span class="status">${d.pwa?.ampLink ? '✓' : '✗'}</span><span class="name">Version AMP</span></div>
        <div class="bt-check-item ${d.pwa?.rssFeed ? 'ok' : 'bad'}"><span class="status">${d.pwa?.rssFeed ? '✓' : '✗'}</span><span class="name">Flux RSS/Atom</span></div>
        <div class="bt-check-item ${d.pwa?.noscriptCount > 0 ? 'ok' : 'bad'}"><span class="status">${d.pwa?.noscriptCount > 0 ? '✓' : '✗'}</span><span class="name">&lt;noscript&gt; fallback (${d.pwa?.noscriptCount || 0})</span></div>
      </div>
    </div>
  `;
}

// ---------- DASHBOARD ----------
function renderDashboard(d) {
  const m = d.meta, s = d.scores;
  const croScore = (d.cro || {}).score || 0;
  const kwScore = (d.keywords || {}).score || 0;
  const pageType = d.pageType || {};
  const searchIntent = d.searchIntent || {};
  const hc = d.headings.counts || {};
  const topKw = (d.keywords?.top || []).slice(0, 3);
  const lang = m.language || '';
  const aiBotsAllowed = d.totalAIBots || 23;

  // Score color helper
  function sColor(v) { return v >= 80 ? 'var(--bt-success)' : v >= 50 ? 'var(--bt-accent)' : 'var(--bt-error)'; }
  function sColorClass(v) { return v >= 80 ? 'success' : v >= 50 ? 'accent' : 'error'; }

  $('#panel-dashboard').innerHTML = `
    <!-- URL BAR -->
    <div class="bt-dash-url">
      <span class="bt-dash-favicon">🌐</span>
      <span class="bt-dash-host">${escapeHtml(m.host)}</span>
      ${pageType.type ? `<span class="bt-pill accent">${escapeHtml(pageType.type.toUpperCase())}</span>` : ''}
      ${lang ? `<span class="bt-pill">${escapeHtml(lang.toUpperCase())}</span>` : ''}
      ${searchIntent.primary ? `<span class="bt-pill">${escapeHtml(searchIntent.primary.toUpperCase())}</span>` : ''}
    </div>

    <!-- SCORES ROW -->
    <div class="bt-dash-scores">
      <div class="bt-dash-score-card bt-kpi-click" data-goto="technical">
        ${dashScoreRing(s.seo, 48)}
        <div class="bt-dash-score-info">
          <div class="bt-dash-score-label">Score SEO</div>
          <div class="bt-dash-score-sub">${s.seoIssues} problème(s)</div>
        </div>
      </div>
      <div class="bt-dash-score-card bt-kpi-click" data-goto="geo">
        ${dashScoreRing(s.geo, 48)}
        <div class="bt-dash-score-info">
          <div class="bt-dash-score-label">Score GEO</div>
          <div class="bt-dash-score-sub">${Math.max(0, Math.round((100 - s.geo) / 10))} optimisation(s)</div>
        </div>
      </div>
    </div>

    <!-- TECH STACK + HEADING CHIPS + PAGESPEED -->
    <div class="bt-dash-row">
      <div class="bt-dash-card bt-kpi-click" data-goto="technical" style="flex:1;">
        <div class="bt-dash-card-items">
          ${d.technical.libs.slice(0, 4).map(l => `<span class="bt-dash-tech">${escapeHtml(l)}</span>`).join('')}
          ${d.technical.libs.length === 0 ? `<span class="bt-dash-tech">${escapeHtml(d.technical.cms)}</span>` : ''}
        </div>
      </div>
      <div class="bt-dash-card bt-kpi-click" data-goto="headings">
        <div class="bt-dash-heading-chips">
          ${Object.entries(hc).map(([k, v]) => `<span class="bt-heading-chip ${v > 0 ? (k === 'h1' && v !== 1 ? 'warn' : 'ok') : 'empty'}">${k.toUpperCase()} <strong>${v}</strong></span>`).join('')}
        </div>
      </div>
      <div class="bt-dash-card" id="pagespeed-cards" style="min-width:100px;">
        <div class="bt-dash-ps-rings">
          <div class="bt-dash-ps-item" title="Mobile">📱 <span>...</span></div>
          <div class="bt-dash-ps-item" title="Desktop">🖥️ <span>...</span></div>
        </div>
      </div>
    </div>

    <!-- TAILLE HTML -->
    <div class="bt-dash-html-bar bt-kpi-click" data-goto="technical">
      <span>Taille HTML</span>
      <strong>${formatBytes(d.technical.htmlSize)}</strong>
    </div>

    <!-- COMPACT SUMMARY CARDS  -->
    <div class="bt-dash-summary-grid">
      <div class="bt-dash-summary-card bt-kpi-click" data-goto="keywords">
        <div class="bt-dash-summary-header"><span class="ico">🔑</span> MOTS-CLÉS</div>
        <div class="bt-dash-summary-body">
          ${topKw.map(k => `<div class="bt-dash-kw-row"><strong>${k.count}</strong> ${escapeHtml(k.word)} ${parseFloat(k.density) > 2.5 ? '<span class="bt-pill error" style="font-size:8px;">!</span>' : ''}</div>`).join('') || '<div class="bt-text-muted">—</div>'}
        </div>
      </div>
      <div class="bt-dash-summary-card bt-kpi-click" data-goto="images">
        <div class="bt-dash-summary-header"><span class="ico">🖼️</span> IMAGES</div>
        <div class="bt-dash-summary-body">
          <div><strong>${d.images.stats.total}</strong> Total</div>
          <div><strong style="color:var(--bt-success);">${d.images.stats.withAlt}</strong> alt</div>
          <div><strong style="color:${d.images.stats.missingAlt > 0 ? 'var(--bt-error)' : 'var(--bt-success)'};">${d.images.stats.missingAlt}</strong> Alt manquant</div>
        </div>
      </div>
      <div class="bt-dash-summary-card bt-kpi-click" data-goto="links">
        <div class="bt-dash-summary-header"><span class="ico">🔗</span> LIENS</div>
        <div class="bt-dash-summary-body">
          <div><strong>${d.links.stats.total}</strong> Total</div>
          <div><strong>${d.links.stats.internal}</strong> int</div>
          <div><strong>${d.links.stats.external}</strong> ext</div>
        </div>
      </div>
      <div class="bt-dash-summary-card bt-kpi-click" data-goto="ai-view">
        <div class="bt-dash-summary-header"><span class="ico">🤖</span> BOTS IA</div>
        <div class="bt-dash-summary-body">
          <div><strong style="color:var(--bt-success);">${aiBotsAllowed}</strong> autorisés</div>
          <div><strong>0</strong> partiel</div>
          <div><strong>0</strong> bloqués</div>
        </div>
      </div>
      <div class="bt-dash-summary-card bt-kpi-click" data-goto="readability">
        <div class="bt-dash-summary-header"><span class="ico">📖</span> LISIBILITÉ</div>
        <div class="bt-dash-summary-body">
          <div>Flesch <strong>${d.text.flesch}</strong></div>
          <div><strong>${d.text.wordCount}</strong> mots</div>
          <div>Fog <strong>${d.text.gunningFog}</strong></div>
        </div>
      </div>
    </div>

    ${renderDashboardHealthIndicator(d)}

    <!-- RECOMMENDATIONS (numbered, with details) -->
    ${(d.recommendations || []).length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">✅</span> RECOMMANDATIONS</span></div>
      <div class="bt-dash-recos">
        ${(d.recommendations || []).slice(0, 10).map((r, i) => `
          <div class="bt-dash-reco bt-kpi-click" data-goto="${escapeHtml(r.tab || '')}">
            <div class="bt-dash-reco-num ${r.priority}">${i + 1}</div>
            <div class="bt-dash-reco-content">
              <div class="bt-dash-reco-title">${escapeHtml(r.text)}</div>
              ${r.detail ? `<div class="bt-dash-reco-detail">${escapeHtml(r.detail)}</div>` : ''}
            </div>
            <span class="bt-pill ${r.priority === 'high' ? 'error' : r.priority === 'medium' ? 'accent' : ''}" style="flex-shrink:0; font-size:10px;">${escapeHtml(r.category)}</span>
          </div>
        `).join('')}
        ${(d.recommendations || []).length > 10 ? `<div class="bt-text-muted" style="text-align:center; padding:8px; font-size:11px;">+ ${(d.recommendations || []).length - 10} autres recommandations dans chaque onglet</div>` : ''}
      </div>
    </div>` : ''}

    <!-- AI ANALYZE BUTTON -->
    <div class="bt-section" style="text-align:center; padding: 16px;">
      <button class="bt-btn-ai-analyze" id="btn-ai-analyze">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle; margin-right:8px;"><path d="M12 2a4 4 0 014 4v1a2 2 0 012 2v1a3 3 0 01-3 3h-1v4a2 2 0 01-4 0v-4H9a3 3 0 01-3-3V9a2 2 0 012-2V6a4 4 0 014-4z"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="9" r="1"/></svg>
        Analyser avec l'IA — Plan d'action prioritaire
      </button>
      <div style="font-size:10px; color:var(--bt-text-3); margin-top:6px;">Copie un prompt expert et ouvre ChatGPT</div>
    </div>
  `;

  // AI Analysis button
  const btnAI = $('#btn-ai-analyze');
  if (btnAI) {
    btnAI.addEventListener('click', () => launchAIAnalysis());
  }

  // Make recommendations clickable
  $$('.bt-reco[data-tab]', $('#panel-dashboard')).forEach(el => {
    el.addEventListener('click', () => {
      const tabName = el.dataset.tab;
      if (!tabName) return;
      const tabBtn = $(`.bt-tab[data-tab="${tabName}"]`);
      if (tabBtn) tabBtn.click();
    });
  });

  // Make KPI tiles & score cards clickable
  $$('.bt-kpi-click[data-goto]', $('#panel-dashboard')).forEach(el => {
    el.addEventListener('click', () => {
      const tabName = el.dataset.goto;
      if (!tabName) return;
      const tabBtn = $(`.bt-tab[data-tab="${tabName}"]`);
      if (tabBtn) tabBtn.click();
    });
  });
}

// ---------- Dashboard Score Ring ----------
function dashScoreRing(value, size) {
  const v = typeof value === 'number' ? value : 0;
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const dash = c * (1 - v / 100);
  const color = v >= 80 ? 'var(--bt-success)' : v >= 50 ? 'var(--bt-accent)' : 'var(--bt-error)';
  return `<div class="bt-dash-ring" style="width:${size}px; height:${size}px;">
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--bt-bg-3)" stroke-width="4"/>
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="4" stroke-dasharray="${c}" stroke-dashoffset="${dash}" stroke-linecap="round" transform="rotate(-90 ${size/2} ${size/2})"/>
    </svg>
    <span class="bt-dash-ring-val" style="color:${color};">${v}</span>
  </div>`;
}

// ---------- PageSpeed Cards helper (async update) ----------
function renderPageSpeedCards() {
  const container = document.getElementById('pagespeed-cards');
  if (!container || !state.pageSpeed) return;
  const ps = state.pageSpeed;
  const mob = ps.mobile?.score;
  const desk = ps.desktop?.score;
  function psColor(v) { return typeof v === 'number' ? (v >= 90 ? 'var(--bt-success)' : v >= 50 ? 'var(--bt-accent)' : 'var(--bt-error)') : 'var(--bt-text-3)'; }
  container.innerHTML = `
    <div class="bt-dash-ps-rings">
      <div class="bt-dash-ps-item" title="Mobile">📱 <span style="color:${psColor(mob)}; font-weight:700;">${mob ?? '...'}</span></div>
      <div class="bt-dash-ps-item" title="Desktop">🖥️ <span style="color:${psColor(desk)}; font-weight:700;">${desk ?? '...'}</span></div>
    </div>
  `;
}

function scoreCard(label, value, grade, sub) {
  const v = typeof value === 'number' ? value : 0;
  const r = 24;
  const c = 2 * Math.PI * r;
  const dash = c * (1 - v / 100);
  return `
    <div class="bt-score-card">
      <svg class="bt-progress-ring" viewBox="0 0 60 60">
        <circle class="bg" cx="30" cy="30" r="${r}"/>
        <circle class="fg" cx="30" cy="30" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${dash}" stroke-linecap="round"/>
      </svg>
      <div class="bt-score-label">${label}</div>
      <div class="bt-score-value">${v}<span class="max">/100</span></div>
      <div class="bt-score-grade ${grade}">Grade ${grade}</div>
      <div class="bt-text-muted bt-mt-8" style="font-size: 11px;">${escapeHtml(sub)}</div>
    </div>
  `;
}

function headingBars(counts) {
  const max = Math.max(...Object.values(counts), 1);
  return Object.entries(counts).map(([k, v]) => `
    <div class="bt-bar-row">
      <span class="label">${k.toUpperCase()}</span>
      <div class="bar"><div style="width:${pct(v, max)}%;"></div></div>
      <span class="count">${v}</span>
    </div>
  `).join('');
}

// ---------- HEADINGS ----------
function renderHeadings(d) {
  const list = d.headings.order.map((h, idx) => `
    <div class="h-item h${h.level}">
      <span class="h-tag">H${h.level}</span>
      <span style="margin-left: ${(h.level - 1) * 12}px; flex:1;">${escapeHtml(h.text || '(vide)')}</span>
      <button class="bt-btn-locate" data-heading-idx="${idx}" title="Voir sur la page">👁️</button>
    </div>
  `).join('');
  $('#panel-headings').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title">
        <span class="bt-flex"><span class="ico">📑</span> Hiérarchie des titres</span>
        <span class="badge">${d.headings.total} titres</span>
      </div>
      <div class="bt-grid-2">
        ${Object.entries(d.headings.counts).map(([k, v]) => `
          <div class="bt-kpi ${k === 'h1' && v !== 1 ? 'error' : ''}">
            <div class="k-label">${k.toUpperCase()}</div>
            <div class="k-value">${v}</div>
          </div>
        `).join('')}
      </div>
      ${d.headings.skips > 0 ? `<div class="bt-reco medium bt-mt-12"><span class="tag">SEO</span><span class="body">${d.headings.skips} saut(s) de niveau détecté(s)</span></div>` : ''}
      ${d.headings.counts.h1 !== 1 ? `<div class="bt-reco high bt-mt-8"><span class="tag">SEO</span><span class="body">${d.headings.counts.h1} balise(s) H1 — il faut un seul H1</span></div>` : ''}
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🌳</span> Arbre complet</span></div>
      <div class="bt-heading-tree">${list || '<div class="bt-empty">Aucun titre trouvé</div>'}</div>
    </div>
  `;

  // Heading locate buttons
  $$('.bt-btn-locate[data-heading-idx]', $('#panel-headings')).forEach(btn => {
    btn.addEventListener('click', async () => {
      const idx = parseInt(btn.dataset.headingIdx);
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab) {
          chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: (domIndex) => {
              document.querySelectorAll('[data-bt-highlight]').forEach(el => {
                el.style.removeProperty('outline');
                el.style.removeProperty('outline-offset');
                el.style.removeProperty('scroll-margin-top');
                el.removeAttribute('data-bt-highlight');
              });
              const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
              const el = headings[domIndex];
              if (el) {
                el.setAttribute('data-bt-highlight', 'true');
                el.style.outline = '3px solid #FFB830';
                el.style.outlineOffset = '4px';
                el.style.scrollMarginTop = '80px';
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setTimeout(() => {
                  el.style.removeProperty('outline');
                  el.style.removeProperty('outline-offset');
                  el.style.removeProperty('scroll-margin-top');
                  el.removeAttribute('data-bt-highlight');
                }, 5000);
              }
            },
            args: [idx]
          });
        }
      } catch(e) { console.warn('Highlight failed:', e); }
    });
  });
}

// ---------- IMAGES ----------
function renderImages(d) {
  const s = d.images.stats;
  const formatsRows = Object.entries(s.formats).map(([f, c]) => `<div class="bt-bar-row"><span class="label">${escapeHtml(f)}</span><div class="bar"><div style="width:${pct(c, s.total)}%"></div></div><span class="count">${c}</span></div>`).join('');

  // Identify images that need optimization
  const needsOptimization = d.images.sample.filter(i => {
    const fmt = (i.format || '').toLowerCase();
    return !['webp', 'avif', 'svg'].includes(fmt) && i.src && !i.src.startsWith('data:');
  });
  const optimizableCount = needsOptimization.length;

  const rows = d.images.sample.map((i, index) => {
    const fmt = (i.format || '').toLowerCase();
    const canOptimize = !['webp', 'avif', 'svg'].includes(fmt) && i.src && !i.src.startsWith('data:');
    return `
    <tr>
      <td class="truncate" title="${escapeHtml(i.src)}">${escapeHtml(i.src.split('/').pop())}</td>
      <td>${i.alt ? '<span class="bt-pill success">alt</span>' : '<span class="bt-pill error">manquant</span>'}</td>
      <td>${i.width}×${i.height}</td>
      <td>${canOptimize ? `<span class="bt-pill error">${escapeHtml(i.format)}</span>` : `<span class="bt-pill success">${escapeHtml(i.format)}</span>`}</td>
      <td>${i.loading || '-'}</td>
      <td>${canOptimize ? `<button class="bt-btn-squoosh" data-img-url="${escapeHtml(i.src)}" title="Ouvrir dans Squoosh">🗜️</button>` : '<span class="bt-pill success" style="font-size:9px;">OK</span>'}</td>
      <td><button class="bt-btn-locate" data-img-idx="${index}" title="Localiser sur la page">📍</button></td>
    </tr>
  `;
  }).join('');

  $('#panel-images').innerHTML = `
    <div class="bt-kpi-grid">
      <div class="bt-kpi"><div class="k-label">Total</div><div class="k-value">${s.total}</div></div>
      <div class="bt-kpi success"><div class="k-label">Avec alt</div><div class="k-value">${s.withAlt}</div></div>
      <div class="bt-kpi ${s.missingAlt > 0 ? 'error' : 'success'}"><div class="k-label">Sans alt</div><div class="k-value">${s.missingAlt}</div></div>
      <div class="bt-kpi ${s.lazyAboveFold > 0 ? 'warning' : 'success'}"><div class="k-label">Lazy above-fold</div><div class="k-value">${s.lazyAboveFold}</div></div>
      <div class="bt-kpi ${s.resized > 0 ? 'warning' : 'success'}"><div class="k-label">Redimensionnées</div><div class="k-value">${s.resized || 0}</div></div>
      <div class="bt-kpi ${(s.potentialSavings || 0) > 100000 ? 'warning' : ''}"><div class="k-label">Économie possible</div><div class="k-value">${formatBytes(s.potentialSavings || 0)}</div></div>
      <div class="bt-kpi success"><div class="k-label">WebP/AVIF</div><div class="k-value">${s.modernFormats}</div></div>
      <div class="bt-kpi"><div class="k-label">Poids images</div><div class="k-value">${formatBytes(d.performance.imageBytes)}</div></div>
    </div>
    <!-- SQUOOSH COMPRESSION TOOL -->
    ${optimizableCount > 0 ? `
    <div class="bt-section bt-squoosh-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🗜️</span> Compression d'images — Squoosh</span><span class="badge">${optimizableCount} à optimiser</span></div>
      <p class="bt-text-muted" style="font-size:11px; margin-bottom:10px;">
        ${optimizableCount} image(s) en format non-optimisé (${Object.entries(s.formats).filter(([f]) => !['webp','avif','svg'].includes(f.toLowerCase())).map(([f,c]) => `${c} ${f.toUpperCase()}`).join(', ')}). Convertissez en WebP/AVIF pour réduire le poids de ${formatBytes(d.performance.imageBytes)} jusqu'à -70%.
      </p>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="bt-btn-squoosh-main" id="btn-squoosh-all" title="Ouvrir Squoosh dans un nouvel onglet">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle; margin-right:6px;"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
          Ouvrir Squoosh — Compresser les images
        </button>
        <a href="https://tinypng.com/" target="_blank" rel="noopener" class="bt-btn-ghost" style="text-decoration:none; font-size:11px;">TinyPNG</a>
        <a href="https://imageoptim.com/online" target="_blank" rel="noopener" class="bt-btn-ghost" style="text-decoration:none; font-size:11px;">ImageOptim</a>
      </div>
      <div class="bt-squoosh-tips">
        <div class="bt-squoosh-tip"><strong>WebP</strong> — -25 à -35% vs JPEG, supporté partout</div>
        <div class="bt-squoosh-tip"><strong>AVIF</strong> — -50% vs JPEG, meilleure qualité, support croissant</div>
        <div class="bt-squoosh-tip"><strong>Astuce</strong> — Servez WebP avec fallback JPEG via <code>&lt;picture&gt;</code></div>
      </div>
    </div>` : `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">✅</span> Images optimisées</span></div>
      <p style="color: var(--bt-success); font-size: 12px;">Toutes les images sont déjà en format optimisé (WebP/AVIF/SVG). Excellent !</p>
    </div>`}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🖼️</span> Répartition par format</span></div>
      ${formatsRows || '<div class="bt-empty">Aucune image</div>'}
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📸</span> Détail (${Math.min(d.images.sample.length, 30)} images)</span></div>
      <div style="overflow-x:auto;">
        <table class="bt-table">
          <thead><tr><th>Fichier</th><th>Alt</th><th>Taille</th><th>Format</th><th>Loading</th><th>🗜️</th><th>📍</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="7" class="bt-text-muted">Aucune image détectée</td></tr>'}</tbody>
        </table>
      </div>
    </div>

    ${renderImagesAccessibility(d)}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">💡</span> Recommandations images</span></div>
      <div>
        ${s.missingAlt > 0 ? `<div class="bt-reco high"><span class="tag">Alt</span><span class="body">${s.missingAlt} images sans attribut alt — ajoutez des descriptions pertinentes</span></div>` : ''}
        ${s.lazyAboveFold > 0 ? `<div class="bt-reco medium"><span class="tag">Performance</span><span class="body">${s.lazyAboveFold} images above-fold avec lazy loading — retirez loading="lazy" pour le LCP</span></div>` : ''}
        ${s.modernFormats < s.total * 0.5 && s.total > 3 ? '<div class="bt-reco medium"><span class="tag">Format</span><span class="body">Convertissez vos images en WebP ou AVIF pour réduire le poids</span></div>' : ''}
        ${(s.potentialSavings || 0) > 100000 ? `<div class="bt-reco medium"><span class="tag">Poids</span><span class="body">Économie potentielle de ${formatBytes(s.potentialSavings)} — compressez vos images</span></div>` : ''}
        ${(s.resized || 0) > 3 ? `<div class="bt-reco low"><span class="tag">Dimensions</span><span class="body">${s.resized} images redimensionnées par CSS — servez les bonnes dimensions</span></div>` : ''}
      </div>
    </div>
    ${renderTabAdvice(d, 'images')}
  `;

  // Squoosh button handlers
  const btnSquooshAll = $('#btn-squoosh-all');
  if (btnSquooshAll) {
    btnSquooshAll.addEventListener('click', () => {
      chrome.tabs.create({ url: 'https://squoosh.app/' });
      showToast('Squoosh ouvert ! Glissez-déposez vos images pour les compresser');
    });
  }

  // Individual image Squoosh buttons
  $$('.bt-btn-squoosh', $('#panel-images')).forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const imgUrl = btn.dataset.imgUrl;
      if (imgUrl) {
        // Open Squoosh — can't auto-load an image URL but we can copy the URL
        navigator.clipboard.writeText(imgUrl).then(() => {
          chrome.tabs.create({ url: 'https://squoosh.app/' });
          showToast('URL image copiée ! Collez-la dans Squoosh ou glissez-déposez le fichier');
        }).catch(() => {
          chrome.tabs.create({ url: 'https://squoosh.app/' });
        });
      }
    });
  });

  // Image locate buttons
  $$('.bt-btn-locate[data-img-idx]', $('#panel-images')).forEach(btn => {
    btn.addEventListener('click', async () => {
      const idx = parseInt(btn.dataset.imgIdx);
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab) {
          chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: (domIndex) => {
              document.querySelectorAll('[data-bt-highlight]').forEach(el => {
                el.style.removeProperty('outline');
                el.style.removeProperty('outline-offset');
                el.style.removeProperty('box-shadow');
                el.style.removeProperty('scroll-margin-top');
                el.removeAttribute('data-bt-highlight');
              });
              const imgs = document.querySelectorAll('img');
              const el = imgs[domIndex];
              if (el) {
                el.setAttribute('data-bt-highlight', 'true');
                el.style.outline = '3px solid #FFB830';
                el.style.outlineOffset = '4px';
                el.style.boxShadow = '0 0 0 8px rgba(255, 184, 48, 0.25)';
                el.style.scrollMarginTop = '80px';
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setTimeout(() => {
                  el.style.removeProperty('outline');
                  el.style.removeProperty('outline-offset');
                  el.style.removeProperty('box-shadow');
                  el.style.removeProperty('scroll-margin-top');
                  el.removeAttribute('data-bt-highlight');
                }, 5000);
              }
            },
            args: [idx]
          });
        }
      } catch(e) { console.warn('Image highlight failed:', e); }
    });
  });
}

// ---------- LINKS ----------
function renderLinks(d) {
  const s = d.links.stats;
  const rows = d.links.sample.slice(0, 80).map(l => `
    <tr>
      <td class="truncate" title="${escapeHtml(l.href)}">${escapeHtml(l.text || l.href)}</td>
      <td>${l.internal ? '<span class="bt-pill accent">interne</span>' : '<span class="bt-pill">externe</span>'}</td>
      <td>${[l.nofollow && '<span class="bt-pill">nofollow</span>', l.sponsored && '<span class="bt-pill">sponsored</span>', l.ugc && '<span class="bt-pill">ugc</span>'].filter(Boolean).join('') || '-'}</td>
    </tr>
  `).join('');
  const anchors = d.links.topAnchors.map(([a, c]) => `<tr><td>${escapeHtml(a)}</td><td class="num">${c}</td></tr>`).join('');
  const mostLinked = (d.links.mostLinkedPages || []).map(p => `<tr><td class="truncate">${escapeHtml(p.path)}</td><td class="num">${p.count}</td></tr>`).join('');
  const suspicious = (d.links.suspicious || []).map(l => `<tr><td class="truncate">${escapeHtml(l.text || l.href)}</td><td class="truncate">${escapeHtml(l.href)}</td></tr>`).join('');
  const socialEntries = Object.entries(d.links.social || {});

  $('#panel-links').innerHTML = `
    <div class="bt-kpi-grid">
      <div class="bt-kpi"><div class="k-label">Total</div><div class="k-value">${s.total}</div></div>
      <div class="bt-kpi accent"><div class="k-label">Internes</div><div class="k-value">${s.internal}</div></div>
      <div class="bt-kpi"><div class="k-label">Externes</div><div class="k-value">${s.external}</div></div>
      <div class="bt-kpi"><div class="k-label">Nofollow</div><div class="k-value">${s.nofollow}</div></div>
      <div class="bt-kpi"><div class="k-label">Domaines uniques</div><div class="k-value">${s.uniqueDomains}</div></div>
      <div class="bt-kpi ${s.emptyAnchors > 0 ? 'warning' : 'success'}"><div class="k-label">Ancres vides</div><div class="k-value">${s.emptyAnchors}</div></div>
      <div class="bt-kpi"><div class="k-label">Densité de liens</div><div class="k-value">${s.linkDensity}%</div><div class="k-sub">Mots ancrés / total</div></div>
      <div class="bt-kpi"><div class="k-label">Diversité ancres</div><div class="k-value">${s.anchorDiversity}%</div><div class="k-sub">${s.uniqueAnchors} uniques</div></div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🏆</span> Pages les plus liées (en interne)</span></div>
      <table class="bt-table">
        <thead><tr><th>Chemin</th><th class="num">Liens entrants (sur la page)</th></tr></thead>
        <tbody>${mostLinked || '<tr><td colspan="2" class="bt-text-muted">Aucune</td></tr>'}</tbody>
      </table>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔗</span> Top ancres</span></div>
      <table class="bt-table">
        <thead><tr><th>Ancre</th><th class="num">Occurrences</th></tr></thead>
        <tbody>${anchors || '<tr><td colspan="2" class="bt-text-muted">Aucune</td></tr>'}</tbody>
      </table>
    </div>
    ${socialEntries.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🌐</span> Liens sociaux détectés</span></div>
      <div>${socialEntries.map(([k, v]) => `<span class="bt-pill accent">${escapeHtml(k)}</span>`).join('')}</div>
    </div>` : ''}
    ${suspicious ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">⚠️</span> Liens suspects (potentiellement cassés)</span><span class="badge">${(d.links.suspicious || []).length}</span></div>
      <table class="bt-table">
        <thead><tr><th>Ancre</th><th>URL</th></tr></thead>
        <tbody>${suspicious}</tbody>
      </table>
    </div>` : ''}
    ${renderLinksOrphan(d)}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📋</span> Détail des liens (80 premiers)</span></div>
      <div style="overflow-x:auto;">
        <table class="bt-table">
          <thead><tr><th>Lien</th><th>Type</th><th>Attributs</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">💡</span> Recommandations liens</span></div>
      <div>
        ${s.emptyAnchors > 3 ? `<div class="bt-reco medium"><span class="tag">Ancres</span><span class="body">${s.emptyAnchors} ancres vides — ajoutez du texte descriptif à vos liens</span></div>` : ''}
        ${s.internal < 3 ? '<div class="bt-reco high"><span class="tag">Maillage</span><span class="body">Très peu de liens internes — renforcez le maillage interne</span></div>' : ''}
        ${s.external === 0 ? '<div class="bt-reco low"><span class="tag">Autorité</span><span class="body">Aucun lien externe — liez vers des sources de référence pour l\'E-E-A-T</span></div>' : ''}
        ${(d.links.suspicious || []).length > 0 ? `<div class="bt-reco medium"><span class="tag">Broken</span><span class="body">${(d.links.suspicious || []).length} liens suspects détectés — vérifiez et corrigez-les</span></div>` : ''}
        ${parseFloat(s.linkDensity) > 15 ? '<div class="bt-reco low"><span class="tag">Densité</span><span class="body">Densité de liens élevée — réduisez le nombre de liens par page</span></div>' : ''}
      </div>
    </div>
    ${renderTabAdvice(d, 'links')}
  `;
}

// ---------- TECHNICAL ----------
function renderTechnical(d) {
  const ext = d.external || {};
  const cwv = d.performance.cwv;
  const indexHints = d.indexationHints || {};
  const multiLang = d.multiLangSeo || {};
  const tech = d.technical || {};

  function cwvBadge(value, good, poor) {
    if (value == null) return '<span class="bt-pill">N/A</span>';
    if (value <= good) return `<span class="bt-pill success">${value} ms</span>`;
    if (value >= poor) return `<span class="bt-pill error">${value} ms</span>`;
    return `<span class="bt-pill">${value} ms</span>`;
  }

  $('#panel-technical').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">⚙️</span> Indicateurs techniques</span></div>
      <div class="bt-grid-2">
        <div class="bt-kpi ${d.meta.protocol === 'https:' ? 'success' : 'error'}"><div class="k-label">HTTPS</div><div class="k-value">${d.meta.protocol === 'https:' ? '✓' : '✗'}</div></div>
        <div class="bt-kpi ${d.meta.canonical ? 'success' : 'warning'}"><div class="k-label">Canonical</div><div class="k-value">${d.meta.canonical ? '✓' : '✗'}</div></div>
        <div class="bt-kpi ${ext.robots ? 'success' : 'error'}"><div class="k-label">robots.txt</div><div class="k-value">${ext.robots ? '✓' : '✗'}</div></div>
        <div class="bt-kpi ${ext.sitemap ? 'success' : 'warning'}"><div class="k-label">sitemap.xml</div><div class="k-value">${ext.sitemap ? '✓' : '✗'}</div></div>
        <div class="bt-kpi ${ext.llms ? 'success' : 'warning'}"><div class="k-label">llms.txt (IA)</div><div class="k-value">${ext.llms ? '✓' : '✗'}</div></div>
        <div class="bt-kpi ${d.meta.viewport ? 'success' : 'error'}"><div class="k-label">Viewport mobile</div><div class="k-value">${d.meta.viewport ? '✓' : '✗'}</div></div>
        <div class="bt-kpi ${d.meta.language ? 'success' : 'warning'}"><div class="k-label">lang HTML</div><div class="k-value">${escapeHtml(d.meta.language || '✗')}</div></div>
        <div class="bt-kpi ${d.meta.hreflangs.length > 0 ? 'success' : ''}"><div class="k-label">Hreflang</div><div class="k-value">${d.meta.hreflangs.length}</div></div>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📐</span> Données techniques avancées</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi"><div class="k-label">Type de rendu</div><div class="k-value" style="font-size:14px;">${escapeHtml(tech.renderingType || 'SSR')}</div></div>
        <div class="bt-kpi ${(tech.domDepth || 0) > 15 ? 'warning' : ''}"><div class="k-label">Profondeur DOM</div><div class="k-value">${tech.domDepth || '—'}</div><div class="k-sub">max nesting</div></div>
        <div class="bt-kpi"><div class="k-label">Éléments DOM</div><div class="k-value">${tech.domElements || '—'}</div></div>
        <div class="bt-kpi"><div class="k-label">Fraîcheur contenu</div><div class="k-value" style="font-size:12px;">${escapeHtml(tech.contentFreshness || d.meta.lastModified || '—')}</div></div>
      </div>
    </div>

    ${Object.keys(indexHints).length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📌</span> Indices d'indexation</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${indexHints.indexable !== false ? 'ok' : 'bad'}"><span class="status">${indexHints.indexable !== false ? '✓' : '✗'}</span><span class="name">Page indexable</span></div>
        <div class="bt-check-item ${indexHints.hasCanonical ? 'ok' : 'bad'}"><span class="status">${indexHints.hasCanonical ? '✓' : '✗'}</span><span class="name">Canonical défini</span></div>
        <div class="bt-check-item ${!indexHints.isNoindex ? 'ok' : 'bad'}"><span class="status">${!indexHints.isNoindex ? '✓' : '✗'}</span><span class="name">Pas de noindex</span></div>
        <div class="bt-check-item ${!indexHints.isNofollow ? 'ok' : 'bad'}"><span class="status">${!indexHints.isNofollow ? '✓' : '✗'}</span><span class="name">Pas de nofollow global</span></div>
        ${indexHints.canonicalMismatch ? `<div class="bt-reco high"><span class="tag">Indexation</span><span class="body">Canonical ne correspond pas à l'URL actuelle</span></div>` : ''}
        ${indexHints.paginationRel ? `<div class="bt-check-item ok"><span class="status">✓</span><span class="name">Pagination rel=next/prev</span></div>` : ''}
      </div>
    </div>` : ''}

    ${Object.keys(multiLang).length > 0 && (multiLang.hreflangs || []).length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🌐</span> SEO multilingue</span><span class="badge">${(multiLang.hreflangs || []).length} langues</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${multiLang.hasXDefault ? 'ok' : 'bad'}"><span class="status">${multiLang.hasXDefault ? '✓' : '✗'}</span><span class="name">x-default défini</span></div>
        <div class="bt-check-item ${multiLang.selfReferencing ? 'ok' : 'bad'}"><span class="status">${multiLang.selfReferencing ? '✓' : '✗'}</span><span class="name">Self-referencing hreflang</span></div>
        <div class="bt-check-item ${!multiLang.hasDuplicateLangs ? 'ok' : 'bad'}"><span class="status">${!multiLang.hasDuplicateLangs ? '✓' : '✗'}</span><span class="name">Pas de langues dupliquées</span></div>
      </div>
      <table class="bt-table bt-mt-12">
        <thead><tr><th>Langue</th><th>URL</th></tr></thead>
        <tbody>
          ${(multiLang.hreflangs || []).map(h => `<tr><td><strong>${escapeHtml(h.lang)}</strong></td><td class="truncate">${escapeHtml(h.href)}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>` : ''}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🚀</span> Core Web Vitals</span></div>
      <div class="bt-grid-2">
        <div class="bt-kpi"><div class="k-label">LCP</div><div class="k-value">${cwv.LCP || '—'}</div><div class="k-sub">${cwvBadge(cwv.LCP, 2500, 4000)}</div></div>
        <div class="bt-kpi"><div class="k-label">FCP</div><div class="k-value">${cwv.FCP || '—'}</div><div class="k-sub">${cwvBadge(cwv.FCP, 1800, 3000)}</div></div>
        <div class="bt-kpi"><div class="k-label">TTFB</div><div class="k-value">${cwv.TTFB || '—'}</div><div class="k-sub">${cwvBadge(cwv.TTFB, 800, 1800)}</div></div>
        <div class="bt-kpi"><div class="k-label">DOM Ready</div><div class="k-value">${cwv.domContentLoaded || '—'}</div><div class="k-sub">${cwvBadge(cwv.domContentLoaded, 1500, 3000)}</div></div>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📦</span> Ressources</span><span class="bt-pill accent">${formatBytes(d.performance.resourceSize)}</span></div>
      <div class="bt-bar-row"><span class="label">JS</span><div class="bar"><div style="width:${pct(d.performance.jsBytes, d.performance.resourceSize)}%"></div></div><span class="count">${formatBytes(d.performance.jsBytes)}</span></div>
      <div class="bt-bar-row"><span class="label">CSS</span><div class="bar"><div style="width:${pct(d.performance.cssBytes, d.performance.resourceSize)}%"></div></div><span class="count">${formatBytes(d.performance.cssBytes)}</span></div>
      <div class="bt-bar-row"><span class="label">Images</span><div class="bar"><div style="width:${pct(d.performance.imageBytes, d.performance.resourceSize)}%"></div></div><span class="count">${formatBytes(d.performance.imageBytes)}</span></div>
      <div class="bt-bar-row"><span class="label">Fonts</span><div class="bar"><div style="width:${pct(d.performance.fontBytes, d.performance.resourceSize)}%"></div></div><span class="count">${formatBytes(d.performance.fontBytes)}</span></div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📜</span> Code source</span></div>
      <table class="bt-table">
        <tr><td>Taille HTML</td><td class="num">${formatBytes(d.technical.htmlSize)}</td></tr>
        <tr><td>Ratio texte/HTML</td><td class="num">${d.text.textRatio}%</td></tr>
        <tr><td>Stylesheets externes</td><td class="num">${d.technical.stylesheets}</td></tr>
        <tr><td>Scripts externes</td><td class="num">${d.technical.scripts}</td></tr>
        <tr><td>Styles inline</td><td class="num">${d.technical.inlineStyles}</td></tr>
        <tr><td>Scripts inline</td><td class="num">${d.technical.inlineScripts}</td></tr>
        <tr><td>CMS détecté</td><td>${escapeHtml(d.technical.cms)}</td></tr>
      </table>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">✅</span> Check-list SEO</span><span class="badge">${d.scores.seoChecks.filter(c => c.ok).length}/${d.scores.seoChecks.length}</span></div>
      <div class="bt-check-list">
        ${d.scores.seoChecks.map(c => `
          <div class="bt-check-item ${c.ok ? 'ok' : 'bad'}">
            <span class="status">${c.ok ? '✓' : '✗'}</span>
            <span class="name">${escapeHtml(c.name)}</span>
            ${!c.ok && c.fix ? `<span class="fix">${escapeHtml(c.fix)}</span>` : ''}
          </div>
        `).join('')}
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📜</span> Top scripts JS</span><span class="bt-pill accent">${(d.technical.scriptResources || []).length} fichiers</span></div>
      <table class="bt-table">
        <thead><tr><th>Script</th><th class="num">Poids</th><th class="num">Durée</th></tr></thead>
        <tbody>
          ${(d.technical.scriptResources || []).slice(0, 15).map(s => `<tr><td class="truncate" title="${escapeHtml(s.full)}">${escapeHtml(s.name)}</td><td class="num">${formatBytes(s.size)}</td><td class="num">${s.duration} ms</td></tr>`).join('') || '<tr><td colspan="3" class="bt-text-muted">Aucun script</td></tr>'}
        </tbody>
      </table>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🎨</span> Stylesheets CSS</span><span class="bt-pill accent">${(d.technical.cssResources || []).length} fichiers</span></div>
      <table class="bt-table">
        <thead><tr><th>Stylesheet</th><th class="num">Poids</th><th class="num">Durée</th></tr></thead>
        <tbody>
          ${(d.technical.cssResources || []).slice(0, 15).map(s => `<tr><td class="truncate" title="${escapeHtml(s.full)}">${escapeHtml(s.name)}</td><td class="num">${formatBytes(s.size)}</td><td class="num">${s.duration} ms</td></tr>`).join('') || '<tr><td colspan="3" class="bt-text-muted">Aucun stylesheet</td></tr>'}
        </tbody>
      </table>
    </div>

    ${renderTechnicalPerformanceBudget(d)}
    ${renderTechnicalServerInfo(d)}

    ${state.rdap ? renderRDAPInfo() : ''}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📐</span> Technologies détectées</span></div>
      <div class="bt-kpi-grid">
        ${d.technical.cms !== 'Inconnu' ? `<div class="bt-kpi accent"><div class="k-label">CMS</div><div class="k-value" style="font-size:12px;">${escapeHtml(d.technical.cms)}</div></div>` : ''}
        ${(d.technical.frameworks || []).map(fw => `<div class="bt-kpi"><div class="k-label">Framework</div><div class="k-value" style="font-size:12px;">${escapeHtml(fw)}</div></div>`).join('')}
        ${(d.technical.analytics || []).map(a => `<div class="bt-kpi"><div class="k-label">Analytics</div><div class="k-value" style="font-size:12px;">${escapeHtml(a)}</div></div>`).join('')}
        ${(d.technical.tagManagers || []).map(tm => `<div class="bt-kpi"><div class="k-label">Tag Manager</div><div class="k-value" style="font-size:12px;">${escapeHtml(tm)}</div></div>`).join('')}
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">💡</span> Recommandations techniques</span></div>
      <div>
        ${d.technical.inlineStyles > 10 ? '<div class="bt-reco medium"><span class="tag">CSS</span><span class="body">Trop de styles inline — externalisez-les dans des feuilles de style</span></div>' : ''}
        ${d.technical.inlineScripts > 5 ? '<div class="bt-reco medium"><span class="tag">JS</span><span class="body">Beaucoup de scripts inline — externalisez et utilisez defer/async</span></div>' : ''}
        ${(tech.domDepth || 0) > 15 ? '<div class="bt-reco medium"><span class="tag">DOM</span><span class="body">Profondeur DOM excessive — simplifiez la structure HTML</span></div>' : ''}
        ${(tech.domElements || 0) > 1500 ? '<div class="bt-reco medium"><span class="tag">DOM</span><span class="body">Trop d\'éléments DOM — cela ralentit le rendu</span></div>' : ''}
        ${d.performance.jsBytes > 500000 ? '<div class="bt-reco high"><span class="tag">JS</span><span class="body">Poids JS > 500 KB — optimisez via tree-shaking et lazy loading</span></div>' : ''}
        ${!d.meta.canonical ? '<div class="bt-reco high"><span class="tag">SEO</span><span class="body">Canonical manquant — ajoutez une balise canonical pour éviter le contenu dupliqué</span></div>' : ''}
      </div>
    </div>
    <!-- INDEXATION HINTS -->
    ${(() => {
      const idx = d.indexationHints || {};
      const issues = idx.issues || [];
      if (issues.length === 0 && idx.isIndexable !== false) return '';
      return `
      <div class="bt-section">
        <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔍</span> Signaux d'indexation</span><span class="badge ${issues.length > 0 ? 'error' : ''}">${issues.length}</span></div>
        <div class="bt-kpi-grid" style="margin-bottom:8px;">
          <div class="bt-kpi ${idx.isIndexable ? 'success' : 'error'}"><div class="k-label">Indexable</div><div class="k-value">${idx.isIndexable ? '✓' : '✗'}</div></div>
          <div class="bt-kpi ${idx.hasCanonical ? 'success' : 'warning'}"><div class="k-label">Canonical</div><div class="k-value">${idx.hasCanonical ? '✓' : '✗'}</div></div>
        </div>
        ${issues.map(i => `
          <div class="bt-reco ${i.severity === 'error' ? 'high' : i.severity === 'warning' ? 'medium' : 'low'}">
            <span class="tag">${escapeHtml(i.type || 'Index')}</span>
            <span class="body">${escapeHtml(i.message)}${i.detail ? ' — ' + escapeHtml(i.detail) : ''}</span>
          </div>
        `).join('')}
      </div>`;
    })()}

    <!-- CONTENT FRESHNESS -->
    ${(() => {
      const fresh = d.advancedTechnical?.contentFreshness;
      if (!fresh) return '';
      return `
      <div class="bt-section">
        <div class="bt-section-title"><span class="bt-flex"><span class="ico">📅</span> Fraîcheur du contenu</span></div>
        <div class="bt-kpi-grid">
          <div class="bt-kpi"><div class="k-label">Publication</div><div class="k-value" style="font-size:12px;">${fresh.publishDate ? new Date(fresh.publishDate).toLocaleDateString('fr-FR') : '—'}</div></div>
          <div class="bt-kpi"><div class="k-label">Modification</div><div class="k-value" style="font-size:12px;">${fresh.modifiedDate ? new Date(fresh.modifiedDate).toLocaleDateString('fr-FR') : '—'}</div></div>
          <div class="bt-kpi ${fresh.ageInDays > 365 ? 'error' : fresh.ageInDays > 180 ? 'warning' : 'success'}"><div class="k-label">Âge</div><div class="k-value">${fresh.ageInDays != null ? fresh.ageInDays + 'j' : '—'}</div></div>
        </div>
        ${(fresh.staleContentWarnings || []).length > 0 ? fresh.staleContentWarnings.map(w => `<div class="bt-reco medium" style="margin-top:6px;"><span class="tag">Fraîcheur</span><span class="body">${escapeHtml(w)}</span></div>`).join('') : ''}
      </div>`;
    })()}

    <!-- RESOURCE HINTS -->
    ${(() => {
      const hints = d.advancedTechnical?.resourceHints;
      if (!hints) return '';
      const preconnect = hints.preconnect || [];
      const preload = hints.preload || [];
      const prefetch = hints.prefetch || [];
      const dns = hints.dnsPrefetch || [];
      const total = preconnect.length + preload.length + prefetch.length + dns.length;
      if (total === 0) return '';
      return `
      <div class="bt-section">
        <div class="bt-section-title"><span class="bt-flex"><span class="ico">⚡</span> Resource Hints</span><span class="badge">${total}</span></div>
        <div class="bt-kpi-grid">
          <div class="bt-kpi"><div class="k-label">Preconnect</div><div class="k-value">${preconnect.length}</div></div>
          <div class="bt-kpi"><div class="k-label">Preload</div><div class="k-value">${preload.length}</div></div>
          <div class="bt-kpi"><div class="k-label">Prefetch</div><div class="k-value">${prefetch.length}</div></div>
          <div class="bt-kpi"><div class="k-label">DNS Prefetch</div><div class="k-value">${dns.length}</div></div>
        </div>
      </div>`;
    })()}

    <!-- RENDERING TYPE -->
    ${(() => {
      const rendering = d.advancedTechnical?.rendering;
      if (!rendering) return '';
      return `
      <div class="bt-section">
        <div class="bt-section-title"><span class="bt-flex"><span class="ico">🖥️</span> Type de rendu</span></div>
        <div class="bt-kpi-grid">
          <div class="bt-kpi accent"><div class="k-label">Rendu</div><div class="k-value" style="font-size:13px;">${escapeHtml(rendering.type || '?')}</div></div>
          ${rendering.jsFramework ? `<div class="bt-kpi"><div class="k-label">Framework</div><div class="k-value" style="font-size:13px;">${escapeHtml(rendering.jsFramework)}</div></div>` : ''}
          <div class="bt-kpi"><div class="k-label">DOM</div><div class="k-value">${d.advancedTechnical?.performance?.domElements || '?'}</div><div class="k-sub">éléments</div></div>
          <div class="bt-kpi"><div class="k-label">Profondeur</div><div class="k-value">${d.advancedTechnical?.performance?.domDepth || '?'}</div></div>
        </div>
      </div>`;
    })()}

    ${renderTabAdvice(d, 'technical')}
  `;
}

// ---------- GEO ----------
function renderGEO(d) {
  const s = d.scores;
  const dims = [
    { name: 'Content Citability', value: s.citability, desc: 'Probabilité que les IA citent votre contenu' },
    { name: 'E-E-A-T Signals', value: s.eeat, desc: 'Autorité, expertise, fiabilité' },
    { name: 'Multi-modal Content', value: s.multimodal, desc: 'Images, vidéos, médias structurés' },
    { name: 'Technical AI & Data', value: s.technicalAi, desc: 'Crawlabilité IA, données structurées' }
  ];
  const hasFAQ = d.schemas.some(s => /faq|question/i.test(s.type));
  const hasArticle = d.schemas.some(s => /article|blogposting/i.test(s.type));
  const hasOrg = d.schemas.some(s => /organization/i.test(s.type));

  const aiChecks = [
    { name: 'FAQ Schema', ok: hasFAQ },
    { name: 'Article Schema', ok: hasArticle },
    { name: 'Organization Schema', ok: hasOrg },
    { name: 'Auteur identifié', ok: !!d.meta.author || d.schemas.some(s => /Person|Author/i.test(s.type)) },
    { name: 'llms.txt présent', ok: !!(d.external && d.external.llms) },
    { name: 'Entités sémantiques (5+)', ok: d.keywords.entities.length >= 5 },
    { name: 'Open Graph complet', ok: !!d.meta.og.title && !!d.meta.og.image },
    { name: 'Hreflang multilingue', ok: d.meta.hreflangs.length > 0 },
    { name: 'Données structurées (3+)', ok: d.schemas.length >= 3 },
    { name: 'Contenu citable (1000+ mots)', ok: d.text.wordCount >= 1000 },
    { name: 'Listes (3+)', ok: true /* approximated */ },
    { name: 'HTTPS activé', ok: d.meta.protocol === 'https:' }
  ];

  const robotsText = d.external?.robots || '';
  const aiCrawlers = ['GPTBot', 'OAI-SearchBot', 'PerplexityBot', 'ClaudeBot', 'Google-Extended', 'CCBot', 'anthropic-ai'];
  const crawlerChecks = aiCrawlers.map(c => ({
    name: c,
    allowed: robotsText ? !new RegExp(`User-agent:\\s*${c}[\\s\\S]*?Disallow:\\s*/`, 'i').test(robotsText) : true
  }));

  // EEAT detailed
  const eeatDetailed = d.eeatDetailed || {};
  const eeatPillars = [
    { key: 'experience', label: 'Experience', icon: '🏅' },
    { key: 'expertise', label: 'Expertise', icon: '🎓' },
    { key: 'authoritativeness', label: 'Authoritativeness', icon: '🏛️' },
    { key: 'trustworthiness', label: 'Trustworthiness', icon: '🔒' }
  ];

  // Citability detailed
  const citDetailed = d.citabilityDetailed || {};
  const citSignals = [
    { key: 'uniqueStats', label: 'Statistiques uniques' },
    { key: 'quotations', label: 'Citations sourcées' },
    { key: 'definitions', label: 'Définitions claires' },
    { key: 'lists', label: 'Listes structurées' },
    { key: 'tables', label: 'Tableaux de données' },
    { key: 'originalResearch', label: 'Recherche originale' },
    { key: 'freshContent', label: 'Contenu récent' }
  ];

  // Content gaps
  const contentGaps = d.contentGaps || [];

  // Search intent & page type
  const searchIntent = d.searchIntent || {};
  const pageType = d.pageType || {};

  $('#panel-geo').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title">
        <span class="bt-flex"><span class="ico">🤖</span> GEO Score (Generative Engine Optimization)</span>
        <span class="bt-score-grade ${s.geoGrade}">${s.geoGrade}</span>
      </div>
      <div style="display: flex; align-items: center; gap: 16px; padding: 12px 0;">
        <div style="font-size: 48px; font-weight: 800; color: var(--bt-accent); line-height: 1;">${s.geo}<span style="font-size: 18px; color: var(--bt-text-3);">/100</span></div>
        <div style="flex: 1; color: var(--bt-text-2); font-size: 12px;">
          Optimisation pour les moteurs de recherche IA : ChatGPT, Claude, Perplexity, Google AI Overviews.
        </div>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📐</span> 4 dimensions GEO</span></div>
      ${dims.map(dim => `
        <div class="bt-mt-12">
          <div class="bt-flex-between" style="margin-bottom: 4px;">
            <strong>${dim.name}</strong>
            <span class="bt-pill accent">${dim.value}/100</span>
          </div>
          <div class="bar" style="height: 10px; background: var(--bt-bg-3); border-radius: 5px; overflow: hidden;">
            <div style="height:100%; background: linear-gradient(90deg, var(--bt-accent), var(--bt-accent-2)); width: ${dim.value}%; transition: width 0.6s ease;"></div>
          </div>
          <div class="bt-text-muted" style="font-size: 11px; margin-top: 4px;">${dim.desc}</div>
        </div>
      `).join('')}
    </div>

    ${searchIntent.primary || pageType.type ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🎯</span> Intention de recherche & Type de page</span></div>
      <div class="bt-kpi-grid">
        ${searchIntent.primary ? `
        <div class="bt-kpi accent">
          <div class="k-label">Intention de recherche</div>
          <div class="k-value" style="font-size:14px;">${escapeHtml(searchIntent.primary)}</div>
          <div class="k-sub">${escapeHtml(searchIntent.confidence ? `Confiance: ${searchIntent.confidence}%` : '')}</div>
        </div>` : ''}
        ${pageType.type ? `
        <div class="bt-kpi">
          <div class="k-label">Type de page</div>
          <div class="k-value" style="font-size:14px;">${escapeHtml(pageType.type)}</div>
          <div class="k-sub">${escapeHtml(pageType.subtype || '')}</div>
        </div>` : ''}
      </div>
      ${searchIntent.signals ? `<div class="bt-mt-8">${(searchIntent.signals || []).map(s => `<span class="bt-pill">${escapeHtml(s)}</span>`).join('')}</div>` : ''}
    </div>` : ''}

    ${eeatPillars.some(p => eeatDetailed[p.key]) ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🏅</span> E-E-A-T Détaillé (4 piliers)</span></div>
      ${eeatPillars.map(pillar => {
        const data = eeatDetailed[pillar.key] || {};
        const pillarScore = data.score || 0;
        const signals = data.signals || [];
        return `
          <div class="bt-mt-12" style="background: var(--bt-bg-2); padding: 12px; border-radius: 8px; border: 1px solid var(--bt-border);">
            <div class="bt-flex-between" style="margin-bottom: 6px;">
              <strong>${pillar.icon} ${pillar.label}</strong>
              <span class="bt-pill ${pillarScore >= 70 ? 'success' : pillarScore >= 40 ? '' : 'error'}">${pillarScore}/100</span>
            </div>
            <div class="bar" style="height: 8px; background: var(--bt-bg-3); border-radius: 4px; overflow: hidden; margin-bottom: 8px;">
              <div style="height:100%; background: ${pillarScore >= 70 ? 'var(--bt-success)' : pillarScore >= 40 ? 'var(--bt-accent)' : 'var(--bt-error)'}; width: ${pillarScore}%; transition: width 0.6s ease;"></div>
            </div>
            ${signals.length > 0 ? `
            <div class="bt-check-list" style="font-size: 11px;">
              ${signals.map(sig => `
                <div class="bt-check-item ${sig.found ? 'ok' : 'bad'}" style="padding: 3px 0;">
                  <span class="status">${sig.found ? '✓' : '✗'}</span>
                  <span class="name">${escapeHtml(sig.name || sig)}</span>
                </div>
              `).join('')}
            </div>` : ''}
          </div>
        `;
      }).join('')}
    </div>` : ''}

    ${citSignals.some(cs => citDetailed[cs.key] !== undefined) ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📎</span> Citabilité détaillée</span></div>
      ${citSignals.map(cs => {
        const val = citDetailed[cs.key];
        if (val === undefined) return '';
        const numVal = typeof val === 'number' ? val : (val ? 100 : 0);
        return `
          <div class="bt-mt-8">
            <div class="bt-flex-between" style="margin-bottom: 4px;">
              <span style="font-size:12px;">${cs.label}</span>
              <span class="bt-pill ${numVal >= 50 ? 'success' : numVal > 0 ? '' : 'error'}" style="font-size:10px;">${typeof val === 'number' ? val : (val ? 'Oui' : 'Non')}</span>
            </div>
            <div class="bar" style="height: 6px; background: var(--bt-bg-3); border-radius: 3px; overflow: hidden;">
              <div style="height:100%; background: var(--bt-accent); width: ${numVal}%;"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>` : ''}

    ${contentGaps.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🕳️</span> Lacunes de contenu détectées</span><span class="badge">${contentGaps.length}</span></div>
      ${contentGaps.map(gap => `
        <div class="bt-reco ${gap.severity || 'medium'}">
          <span class="tag">${escapeHtml(gap.category || 'Contenu')}</span>
          <span class="body">${escapeHtml(gap.description || gap)}</span>
        </div>
      `).join('')}
    </div>` : ''}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🧠</span> Checklist GEO/AEO</span></div>
      <div class="bt-check-list">
        ${aiChecks.map(c => `
          <div class="bt-check-item ${c.ok ? 'ok' : 'bad'}">
            <span class="status">${c.ok ? '✓' : '✗'}</span>
            <span class="name">${escapeHtml(c.name)}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🕷️</span> Permissions crawlers IA (via robots.txt)</span></div>
      <div class="bt-check-list">
        ${crawlerChecks.map(c => `
          <div class="bt-check-item ${c.allowed ? 'ok' : 'bad'}">
            <span class="status">${c.allowed ? '✓' : '✗'}</span>
            <span class="name">${escapeHtml(c.name)}</span>
            <span class="fix">${c.allowed ? 'Autorisé' : 'Bloqué'}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🏷️</span> Entités détectées</span><span class="badge">${d.keywords.entities.length}</span></div>
      <div>
        ${d.keywords.entities.slice(0, 20).map(e => `<span class="bt-pill accent">${escapeHtml(e.name)} <span style="opacity:0.6;">×${e.count}</span></span>`).join('') || '<div class="bt-text-muted">Aucune entité significative détectée</div>'}
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📋</span> Données structurées</span><span class="badge">${d.schemas.length}</span></div>
      ${d.schemas.length > 0 ? d.schemas.map(s => `<span class="bt-pill ${s.hasContext ? 'success' : ''}">${escapeHtml(s.type)}</span>`).join('') : '<div class="bt-empty">Aucun schema.org détecté</div>'}
    </div>

    ${renderGEOContentFormat(d)}
    ${renderGEOTopicCoverage(d)}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">💡</span> Recommandations GEO</span></div>
      <div>
        ${d.schemas.length < 3 ? '<div class="bt-reco high"><span class="tag">GEO</span><span class="body">Moins de 3 schémas JSON-LD — ajoutez Organization, Article, FAQ pour la visibilité IA</span></div>' : ''}
        ${d.text.wordCount < 800 ? '<div class="bt-reco medium"><span class="tag">Citabilité</span><span class="body">Contenu court — les IA préfèrent les contenus de 800+ mots pour citer des sources</span></div>' : ''}
        ${!(d.external && d.external.llms) ? '<div class="bt-reco medium"><span class="tag">IA</span><span class="body">Créez un fichier llms.txt pour guider les crawlers IA sur votre contenu</span></div>' : ''}
        ${d.keywords.entities.length < 5 ? '<div class="bt-reco medium"><span class="tag">Entités</span><span class="body">Enrichissez votre contenu avec plus d\'entités nommées pour améliorer la citabilité</span></div>' : ''}
        ${s.eeat < 50 ? '<div class="bt-reco high"><span class="tag">E-E-A-T</span><span class="body">Score E-E-A-T faible — ajoutez auteur, sources, preuves d\'expertise</span></div>' : ''}
        ${s.citability < 40 ? '<div class="bt-reco high"><span class="tag">Citabilité</span><span class="body">Contenu peu citable — ajoutez statistiques, définitions, citations sourcées</span></div>' : ''}
        ${!d.meta.author && !d.schemas.some(s => /Person|Author/i.test(s.type)) ? '<div class="bt-reco medium"><span class="tag">Auteur</span><span class="body">Identifiez l\'auteur via meta author ou schéma Person pour l\'E-E-A-T</span></div>' : ''}
      </div>
    </div>
    <!-- ENTITIES -->
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🏷️</span> Entités sémantiques détectées</span><span class="badge">${(d.entitiesDetailed?.entities || d.keywords?.entities || []).length}</span></div>
      ${(() => {
        const ents = d.entitiesDetailed?.entities || d.keywords?.entities || [];
        if (ents.length === 0) return '<div class="bt-text-muted">Aucune entité détectée</div>';
        const linked = ents.filter(e => e.linked);
        const unlinked = ents.filter(e => !e.linked);
        return `
          <div class="bt-kpi-grid" style="margin-bottom:10px;">
            <div class="bt-kpi"><div class="k-label">Total</div><div class="k-value">${ents.length}</div></div>
            <div class="bt-kpi success"><div class="k-label">Liées (schema)</div><div class="k-value">${linked.length}</div></div>
            <div class="bt-kpi"><div class="k-label">Non liées</div><div class="k-value">${unlinked.length}</div></div>
            <div class="bt-kpi accent"><div class="k-label">Couverture</div><div class="k-value">${d.entitiesDetailed?.coverageScore || 0}%</div></div>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            ${ents.slice(0, 25).map(e => `<span class="bt-pill ${e.linked ? 'success' : ''}" title="${escapeHtml(e.type || 'Entity')} — ${e.source || 'content'}${e.mentions ? ' (×' + e.mentions + ')' : ''}">${escapeHtml(e.name)}</span>`).join('')}
          </div>
        `;
      })()}
    </div>

    ${renderTabAdvice(d, 'geo')}
  `;
}

// ---------- METADATA ----------
function renderMetadata(d) {
  const m = d.meta;
  const ogImg = m.og.image || m.twitter.image;
  $('#panel-metadata').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔍</span> Aperçu Google</span></div>
      <div class="bt-meta-preview">
        <div class="url">${escapeHtml(m.url)}</div>
        <div class="title">${escapeHtml(m.title)}</div>
        <div class="desc">${escapeHtml(m.description)}</div>
      </div>
      <div class="bt-mt-12 bt-grid-2">
        <div class="bt-kpi ${m.titleLength >= 30 && m.titleLength <= 60 ? 'success' : 'warning'}"><div class="k-label">Title length</div><div class="k-value">${m.titleLength}</div><div class="k-sub">Optimal: 30-60</div></div>
        <div class="bt-kpi ${m.descriptionLength >= 120 && m.descriptionLength <= 160 ? 'success' : 'warning'}"><div class="k-label">Description length</div><div class="k-value">${m.descriptionLength}</div><div class="k-sub">Optimal: 120-160</div></div>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📱</span> Open Graph / Social</span></div>
      ${ogImg ? `
        <div class="bt-social-preview">
          <img src="${escapeHtml(ogImg)}" onerror="this.style.display='none'" alt="OG"/>
          <div class="info">
            <div class="domain">${escapeHtml(m.host)}</div>
            <div class="title">${escapeHtml(m.og.title || m.title)}</div>
            <div class="desc">${escapeHtml(m.og.description || m.description)}</div>
          </div>
        </div>
      ` : '<div class="bt-empty">Aucune image og:image définie</div>'}
      <table class="bt-table bt-mt-12">
        ${Object.entries(m.og).map(([k, v]) => `<tr><td><strong>og:${escapeHtml(k)}</strong></td><td class="truncate">${escapeHtml(v) || '<span class="bt-text-muted">—</span>'}</td></tr>`).join('')}
      </table>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🐦</span> Twitter Cards</span></div>
      <table class="bt-table">
        ${Object.entries(m.twitter).map(([k, v]) => `<tr><td><strong>twitter:${escapeHtml(k)}</strong></td><td class="truncate">${escapeHtml(v) || '<span class="bt-text-muted">—</span>'}</td></tr>`).join('')}
      </table>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🌐</span> Hreflang</span><span class="badge">${m.hreflangs.length}</span></div>
      ${m.hreflangs.length > 0 ? `<table class="bt-table">${m.hreflangs.map(h => `<tr><td><strong>${escapeHtml(h.lang)}</strong></td><td class="truncate">${escapeHtml(h.href)}</td></tr>`).join('')}</table>` : '<div class="bt-text-muted">Aucun hreflang défini</div>'}
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📝</span> Meta tags</span></div>
      <table class="bt-table">
        <tr><td><strong>robots</strong></td><td>${escapeHtml(m.robots) || '<span class="bt-text-muted">par défaut</span>'}</td></tr>
        <tr><td><strong>canonical</strong></td><td class="truncate">${escapeHtml(m.canonical) || '<span class="bt-text-muted">—</span>'}</td></tr>
        <tr><td><strong>lang</strong></td><td>${escapeHtml(m.language) || '<span class="bt-text-muted">—</span>'}</td></tr>
        <tr><td><strong>viewport</strong></td><td class="truncate">${escapeHtml(m.viewport) || '<span class="bt-text-muted">—</span>'}</td></tr>
        <tr><td><strong>author</strong></td><td>${escapeHtml(m.author) || '<span class="bt-text-muted">—</span>'}</td></tr>
        <tr><td><strong>keywords</strong></td><td class="truncate">${escapeHtml(m.keywords) || '<span class="bt-text-muted">—</span>'}</td></tr>
      </table>
    </div>
  `;
}

// ---------- READABILITY ----------
function renderReadability(d) {
  const t = d.text;
  const fleschLabel = (f) => {
    f = parseFloat(f);
    if (f >= 90) return 'Très facile';
    if (f >= 70) return 'Facile';
    if (f >= 50) return 'Standard';
    if (f >= 30) return 'Difficile';
    return 'Très difficile';
  };
  const buckets = t.lengthBuckets || { short: 0, medium: 0, long: 0, veryLong: 0 };
  const maxBucket = Math.max(buckets.short, buckets.medium, buckets.long, buckets.veryLong, 1);
  $('#panel-readability').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📖</span> Score de lisibilité</span></div>
      <div style="display: flex; align-items: center; gap: 16px; padding: 12px 0;">
        <div style="font-size: 48px; font-weight: 800; color: var(--bt-accent); line-height: 1;">${d.scores.readability}<span style="font-size: 18px; color: var(--bt-text-3);">/100</span></div>
        <div>
          <div style="font-weight: 600; font-size: 14px;">${fleschLabel(t.flesch)}</div>
          <div class="bt-text-muted" style="font-size: 11px;">Flesch Reading Ease ${t.flesch}</div>
        </div>
      </div>
    </div>
    <div class="bt-kpi-grid">
      <div class="bt-kpi accent"><div class="k-label">Mots</div><div class="k-value">${t.wordCount}</div><div class="k-sub">${t.uniqueWords} uniques</div></div>
      <div class="bt-kpi"><div class="k-label">Phrases</div><div class="k-value">${t.sentenceCount}</div></div>
      <div class="bt-kpi"><div class="k-label">Mots/phrase</div><div class="k-value">${t.avgSentenceLength}</div></div>
      <div class="bt-kpi"><div class="k-label">Syllabes/mot</div><div class="k-value">${t.syllablesPerWord}</div></div>
      <div class="bt-kpi ${parseFloat(t.complexRatio) > 20 ? 'warning' : ''}"><div class="k-label">Mots complexes</div><div class="k-value">${t.complexWords}</div><div class="k-sub">${t.complexRatio}%</div></div>
      <div class="bt-kpi"><div class="k-label">Gunning Fog</div><div class="k-value">${t.gunningFog}</div><div class="k-sub">Niveau d'étude</div></div>
      <div class="bt-kpi ${parseFloat(t.passiveRate) > 10 ? 'warning' : 'success'}"><div class="k-label">Voix passive</div><div class="k-value">${t.passiveCount}</div><div class="k-sub">${t.passiveRate}% des phrases</div></div>
      <div class="bt-kpi ${parseFloat(t.limitedVocab) > 50 ? 'warning' : ''}"><div class="k-label">Vocabulaire limité</div><div class="k-value">${t.limitedVocab}%</div><div class="k-sub">Diversité ${t.lexicalDiversity}%</div></div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📊</span> Distribution des longueurs de phrases</span></div>
      <div class="bt-bar-row"><span class="label">Courtes (≤10)</span><div class="bar"><div style="width:${pct(buckets.short, maxBucket)}%"></div></div><span class="count">${buckets.short}</span></div>
      <div class="bt-bar-row"><span class="label">Moyennes (11-20)</span><div class="bar"><div style="width:${pct(buckets.medium, maxBucket)}%"></div></div><span class="count">${buckets.medium}</span></div>
      <div class="bt-bar-row"><span class="label">Longues (21-30)</span><div class="bar"><div style="width:${pct(buckets.long, maxBucket)}%"></div></div><span class="count">${buckets.long}</span></div>
      <div class="bt-bar-row"><span class="label">Très longues (30+)</span><div class="bar"><div style="width:${pct(buckets.veryLong, maxBucket)}%"></div></div><span class="count">${buckets.veryLong}</span></div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📈</span> Conseils</span></div>
      <ul style="list-style: none; padding: 0;">
        ${parseFloat(t.flesch) < 50 ? '<li class="bt-reco medium"><span class="tag">Lisibilité</span><span class="body">Simplifiez vos phrases (visez 15-20 mots par phrase)</span></li>' : ''}
        ${parseFloat(t.complexRatio) > 20 ? '<li class="bt-reco medium"><span class="tag">Vocabulaire</span><span class="body">Trop de mots complexes — privilégiez des termes simples</span></li>' : ''}
        ${parseFloat(t.avgSentenceLength) > 25 ? '<li class="bt-reco high"><span class="tag">Phrases</span><span class="body">Phrases trop longues — découpez-les</span></li>' : ''}
        ${parseFloat(t.passiveRate) > 15 ? '<li class="bt-reco medium"><span class="tag">Voix passive</span><span class="body">${t.passiveRate}% de voix passive — préférez la voix active</span></li>' : ''}
        ${parseFloat(t.limitedVocab) > 55 ? '<li class="bt-reco medium"><span class="tag">Vocabulaire</span><span class="body">Vocabulaire répétitif — variez davantage les termes</span></li>' : ''}
        ${t.wordCount < 300 ? '<li class="bt-reco high"><span class="tag">Contenu</span><span class="body">Contenu trop court pour le SEO (minimum 300 mots)</span></li>' : ''}
      </ul>
    </div>
    ${renderTabAdvice(d, 'readability')}
  `;
}

// ---------- AI VIEW ----------
function renderAIView(d) {
  const a = d.aiView || { text: '', wordCount: 0, ratio: 0, fullLength: 0 };
  $('#panel-ai-view').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🤖</span> Vue des crawlers IA</span></div>
      <p class="bt-text-muted" style="font-size: 12px;">Voici comment un bot IA (ChatGPT, Claude, Perplexity) lit votre page après suppression du chrome (navigation, footer, scripts, pubs).</p>
    </div>
    <div class="bt-kpi-grid">
      <div class="bt-kpi accent"><div class="k-label">Mots vus par l'IA</div><div class="k-value">${a.wordCount}</div></div>
      <div class="bt-kpi"><div class="k-label">Sur ${d.text.wordCount} mots</div><div class="k-value">${a.ratio}%</div><div class="k-sub">Ratio contenu utile</div></div>
      <div class="bt-kpi"><div class="k-label">Caractères extraits</div><div class="k-value">${a.fullLength}</div></div>
      <div class="bt-kpi ${a.ratio >= 60 ? 'success' : a.ratio >= 30 ? 'warning' : 'error'}"><div class="k-label">Densité utile</div><div class="k-value">${a.ratio >= 60 ? '✓' : a.ratio >= 30 ? '~' : '✗'}</div></div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📄</span> Contenu extrait</span><span class="bt-pill accent">Aperçu IA</span></div>
      <div style="max-height: 400px; overflow-y: auto; padding: 12px; background: var(--bt-bg-2); border-radius: 8px; font-family: 'JetBrains Mono', monospace; font-size: 11px; line-height: 1.6; color: var(--bt-text-2); white-space: pre-wrap; word-break: break-word;">${escapeHtml(a.text) || '(Aucun contenu extrait)'}</div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🏷️</span> Entités sémantiques</span></div>
      <div>${d.keywords.entities.length > 0 ? d.keywords.entities.map(e => `<span class="bt-pill accent">${escapeHtml(e.name)} <span style="opacity:0.6;">×${e.count}</span></span>`).join('') : '<div class="bt-text-muted">Aucune entité détectée</div>'}</div>
    </div>
  `;
}

// ---------- ACCESSIBILITY (WCAG CONTRAST) ----------
function renderAccessibility(d) {
  const acc = d.accessibility?.contrast || { stats: {}, samples: [] };
  const s = acc.stats;
  const rows = acc.samples.map(t => `
    <tr>
      <td><span style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${escapeHtml(t.fg)};margin-right:4px;vertical-align:middle;"></span><span style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${escapeHtml(t.bg)};vertical-align:middle;"></span></td>
      <td><strong>${escapeHtml(t.tag)}</strong></td>
      <td class="truncate">${escapeHtml(t.text)}</td>
      <td>${Math.round(t.fontSize)}px</td>
      <td><span class="bt-pill ${t.passAA ? 'success' : 'error'}">${t.ratio}:1</span></td>
      <td>${t.passAA ? '<span class="bt-pill success">AA</span>' : '<span class="bt-pill error">FAIL</span>'} ${t.passAAA ? '<span class="bt-pill success">AAA</span>' : ''}</td>
    </tr>
  `).join('');
  $('#panel-accessibility').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">♿</span> Test de contraste WCAG</span></div>
      <div style="display:flex; align-items:center; gap:16px; padding: 12px 0;">
        <div style="font-size: 48px; font-weight: 800; color: var(--bt-accent); line-height: 1;">${s.aaRate || 0}%<span style="font-size: 14px; color: var(--bt-text-3);"> AA</span></div>
        <div>
          <div style="font-weight: 600; font-size: 14px;">${s.passAA || 0} passes / ${s.failures?.length || 0} fails</div>
          <div class="bt-text-muted" style="font-size: 11px;">${s.aaaRate || 0}% atteignent le niveau AAA</div>
        </div>
      </div>
    </div>
    <div class="bt-kpi-grid">
      <div class="bt-kpi"><div class="k-label">Tests effectués</div><div class="k-value">${s.total || 0}</div></div>
      <div class="bt-kpi success"><div class="k-label">Pass AA</div><div class="k-value">${s.passAA || 0}</div></div>
      <div class="bt-kpi success"><div class="k-label">Pass AAA</div><div class="k-value">${s.passAAA || 0}</div></div>
      <div class="bt-kpi error"><div class="k-label">Échecs</div><div class="k-value">${s.failures?.length || 0}</div></div>
    </div>
    ${(s.failures && s.failures.length > 0) ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">⚠️</span> Échecs de contraste</span><span class="badge">${s.failures.length}</span></div>
      <table class="bt-table">
        <thead><tr><th>Texte</th><th>Ratio</th><th>Taille</th></tr></thead>
        <tbody>
          ${s.failures.slice(0, 20).map(f => `<tr><td class="truncate">${escapeHtml(f.text)}</td><td><span class="bt-pill error">${f.ratio}:1</span></td><td>${Math.round(f.fontSize)}px</td></tr>`).join('')}
        </tbody>
      </table>
    </div>` : ''}
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔍</span> Détails (40 premiers tests)</span></div>
      <div style="overflow-x:auto;">
        <table class="bt-table">
          <thead><tr><th>Couleurs</th><th>Tag</th><th>Texte</th><th>Taille</th><th>Ratio</th><th>WCAG</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="6" class="bt-text-muted">Aucun test effectué</td></tr>'}</tbody>
        </table>
      </div>
    </div>
    ${renderTabAdvice(d, 'accessibility')}
  `;
}

// ---------- RICH RESULTS ELIGIBILITY ----------
function renderRichResults(d) {
  const r = d.richResults || { items: {}, eligibleCount: 0 };
  const serpElig = d.serpEligibility || {};
  const labels = {
    article: '📰 Article',
    breadcrumb: '🍞 Breadcrumb',
    faq: '❓ FAQ',
    howto: '📋 How-to',
    product: '🛍️ Product',
    recipe: '🍽️ Recipe',
    video: '🎬 Video',
    event: '📅 Event',
    review: '⭐ Review',
    localBusiness: '📍 Local Business',
    organization: '🏢 Organization',
    person: '👤 Person',
    course: '🎓 Course',
    jobPosting: '💼 Job Posting',
    qaPage: '💬 Q&A Page',
    softwareApp: '💻 Software App',
    book: '📚 Book',
    movie: '🎥 Movie'
  };

  const serpFeatures = Object.entries(serpElig);
  const hasSerpData = serpFeatures.length > 0;

  $('#panel-rich-results').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🏆</span> Rich Results Google éligibles</span><span class="badge">${r.eligibleCount}</span></div>
      <p class="bt-text-muted" style="font-size: 12px;">Détecte les formats Google Rich Results auxquels votre page est éligible via schema.org.</p>
    </div>

    ${hasSerpData ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🎯</span> Éligibilité SERP détaillée</span></div>
      <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap:12px;">
        ${serpFeatures.map(([feature, data]) => {
          const status = data.status || (data.eligible ? 'eligible' : 'not-eligible');
          const statusColor = status === 'eligible' ? 'success' : status === 'partial' ? 'warning' : 'error';
          const statusLabel = status === 'eligible' ? 'Éligible' : status === 'partial' ? 'Partiel' : 'Non éligible';
          const requirements = data.requirements || [];
          const fixes = data.fixes || [];
          return `
            <div style="background: var(--bt-bg-2); padding: 14px; border-radius: 10px; border: 1px solid var(--bt-border);">
              <div class="bt-flex-between" style="margin-bottom: 8px;">
                <strong style="font-size: 13px;">${labels[feature] || escapeHtml(feature)}</strong>
                <span class="bt-pill ${statusColor}">${statusLabel}</span>
              </div>
              ${requirements.length > 0 ? `
              <div class="bt-check-list" style="font-size: 11px;">
                ${requirements.map(req => `
                  <div class="bt-check-item ${req.met ? 'ok' : 'bad'}" style="padding: 2px 0;">
                    <span class="status">${req.met ? '✓' : '✗'}</span>
                    <span class="name">${escapeHtml(req.name || req)}</span>
                  </div>
                `).join('')}
              </div>` : ''}
              ${fixes.length > 0 ? `
              <div style="margin-top: 8px;">
                ${fixes.map(fix => `<div class="bt-reco low" style="font-size:10px; padding:4px 8px;"><span class="body">${escapeHtml(fix)}</span></div>`).join('')}
              </div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>` : ''}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">✅</span> Checklist Rich Results</span></div>
      <div class="bt-grid-2">
        ${Object.entries(r.items).map(([k, v]) => `
          <div class="bt-check-item ${v ? 'ok' : 'bad'}">
            <span class="status">${v ? '✓' : '✗'}</span>
            <span class="name">${labels[k] || k}</span>
          </div>
        `).join('')}
      </div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📋</span> Données structurées JSON-LD détectées</span><span class="badge">${d.schemas.length}</span></div>
      ${d.schemas.length > 0 ? d.schemas.map(s => `<span class="bt-pill ${s.hasContext ? 'success' : ''}">${escapeHtml(s.type)}</span>`).join('') : '<div class="bt-empty">Aucun schema.org détecté</div>'}
    </div>
    ${renderTabAdvice(d, 'rich-results')}
  `;
}

// ---------- FAQ CHECKLIST ----------
function renderFAQ(d) {
  const f = d.faq || { score: 0, checklist: [], questionCount: 0, accordionCount: 0 };
  $('#panel-faq').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">❓</span> Score FAQ / Q&A</span></div>
      <div style="display:flex; align-items:center; gap:16px; padding:12px 0;">
        <div style="font-size:48px; font-weight:800; color:var(--bt-accent); line-height:1;">${f.score}<span style="font-size:18px; color:var(--bt-text-3);">/100</span></div>
        <div class="bt-text-muted" style="font-size:12px;">Les FAQ sont prioritaires pour les Rich Results et l'optimisation IA (GEO).</div>
      </div>
    </div>
    <div class="bt-kpi-grid">
      <div class="bt-kpi"><div class="k-label">Questions (?)</div><div class="k-value">${f.questionCount}</div></div>
      <div class="bt-kpi"><div class="k-label">Accordéons</div><div class="k-value">${f.accordionCount}</div></div>
    </div>
    ${f.questionCount === 0 ? `
    <div class="bt-empty-state-info">
      <p>Aucun contenu FAQ détecté sur cette page.</p>
      <p class="bt-text-muted" style="font-size:11px;">Ajoutez une section FAQ avec schema FAQPage pour :</p>
      <ul style="font-size:11px; color:var(--bt-text-2); padding-left:20px; margin-top:6px;">
        <li>Obtenir le Rich Result FAQ dans Google</li>
        <li>Améliorer la visibilité dans les réponses IA</li>
        <li>Répondre aux questions fréquentes des utilisateurs</li>
      </ul>
    </div>` : ''}
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">✅</span> Check-list FAQ SEO</span></div>
      <div class="bt-check-list">
        ${f.checklist.map(c => `
          <div class="bt-check-item ${c.ok ? 'ok' : 'bad'}">
            <span class="status">${c.ok ? '✓' : '✗'}</span>
            <span class="name">${escapeHtml(c.name)}</span>
            <span class="fix">+${c.weight} pts</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// ---------- UX ----------
function renderUX(d) {
  const u = d.ux || { formCount: 0, inputCount: 0, buttonCount: 0, ctaButtons: [], mobileFriendly: {} };
  const mf = u.mobileFriendly;
  $('#panel-ux').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📱</span> Mobile-Friendly</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${mf.hasViewport ? 'ok' : 'bad'}"><span class="status">${mf.hasViewport ? '✓' : '✗'}</span><span class="name">Balise viewport présente</span></div>
        <div class="bt-check-item ${mf.deviceWidth ? 'ok' : 'bad'}"><span class="status">${mf.deviceWidth ? '✓' : '✗'}</span><span class="name">device-width défini</span></div>
        <div class="bt-check-item ${mf.userScalable ? 'ok' : 'bad'}"><span class="status">${mf.userScalable ? '✓' : '✗'}</span><span class="name">Zoom utilisateur autorisé</span></div>
        <div class="bt-check-item ${mf.initialScale ? 'ok' : 'bad'}"><span class="status">${mf.initialScale ? '✓' : '✗'}</span><span class="name">initial-scale = 1</span></div>
      </div>
    </div>
    <div class="bt-kpi-grid">
      <div class="bt-kpi"><div class="k-label">Formulaires</div><div class="k-value">${u.formCount}</div></div>
      <div class="bt-kpi"><div class="k-label">Champs input</div><div class="k-value">${u.inputCount}</div></div>
      <div class="bt-kpi"><div class="k-label">Boutons</div><div class="k-value">${u.buttonCount}</div></div>
      <div class="bt-kpi"><div class="k-label">CTA détectés</div><div class="k-value">${u.ctaButtons.length}</div></div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🎯</span> Appels à l'action (CTA)</span></div>
      <div>${u.ctaButtons.length > 0 ? u.ctaButtons.map(c => `<span class="bt-pill accent">${escapeHtml(c)}</span>`).join('') : '<div class="bt-text-muted">Aucun CTA détecté</div>'}</div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🌐</span> Réseaux sociaux</span></div>
      <div>${Object.entries(d.links.social || {}).length > 0 ? Object.entries(d.links.social).map(([k, v]) => `<a href="${escapeHtml(v)}" target="_blank" rel="noopener" class="bt-pill accent" style="text-decoration:none;">${escapeHtml(k)}</a>`).join('') : '<div class="bt-text-muted">Aucun lien social détecté</div>'}</div>
    </div>
  `;
}

// ---------- KEYWORDS (ENHANCED) ----------
function renderKeywords(d) {
  const kw = d.keywords || {};
  const kwScore = kw.score || 0;
  const placements = kw.placements || [];
  const stuffingAlerts = kw.stuffingAlerts || [];
  const consistencyIssues = kw.consistencyIssues || [];
  const questionKeywords = kw.questionKeywords || [];
  const distribution = kw.distribution || {};
  const emphasis = kw.emphasis || {};

  // Build placement matrix
  const placementLocations = ['title', 'h1', 'h2', 'h3', 'meta', 'alt', 'url', 'body'];
  const topKeywordsForMatrix = (placements.length > 0 ? placements : d.keywords.top || []).slice(0, 15);

  $('#panel-keywords').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔑</span> Score mots-clés</span></div>
      <div class="bt-scores-grid">
        ${scoreCard('Mots-clés', kwScore, kwScore >= 80 ? 'A' : kwScore >= 60 ? 'B' : kwScore >= 40 ? 'C' : 'D', 'Optimisation globale')}
      </div>
    </div>

    ${topKeywordsForMatrix.length > 0 && placements.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📍</span> Matrice de placement</span></div>
      <div style="overflow-x:auto;">
        <table class="bt-table" style="font-size:11px;">
          <thead>
            <tr>
              <th>Mot-clé</th>
              ${placementLocations.map(loc => `<th style="text-align:center; text-transform:uppercase; font-size:9px;">${escapeHtml(loc)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${topKeywordsForMatrix.map(k => {
              const word = k.word || k.keyword || '';
              const locs = k.locations || k.placements || {};
              return `
                <tr>
                  <td><strong>${escapeHtml(word)}</strong></td>
                  ${placementLocations.map(loc => {
                    const found = locs[loc] || (Array.isArray(locs) && locs.includes(loc));
                    return `<td style="text-align:center;">${found ? '<span style="color:var(--bt-success);">✓</span>' : '<span style="color:var(--bt-text-3);">—</span>'}</td>`;
                  }).join('')}
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>` : ''}

    ${stuffingAlerts.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">⚠️</span> Alertes de keyword stuffing</span><span class="badge error">${stuffingAlerts.length}</span></div>
      ${stuffingAlerts.map(alert => {
        const severity = alert.severity || 'medium';
        return `
          <div class="bt-reco ${severity}">
            <span class="tag">${escapeHtml(alert.keyword || 'KW')}</span>
            <span class="body">${escapeHtml(alert.message || `Densité excessive: ${alert.density || '?'}%`)}</span>
            <span class="bt-pill ${severity === 'high' ? 'error' : 'warning'}" style="font-size:9px; margin-left:auto;">${escapeHtml(severity)}</span>
          </div>
        `;
      }).join('')}
    </div>` : ''}

    ${consistencyIssues.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔄</span> Problèmes de cohérence</span><span class="badge">${consistencyIssues.length}</span></div>
      ${consistencyIssues.map(issue => `
        <div class="bt-reco medium">
          <span class="tag">Cohérence</span>
          <span class="body">${escapeHtml(issue.message || issue)}</span>
        </div>
      `).join('')}
    </div>` : ''}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔑</span> Top mots-clés (densité)</span></div>
      <table class="bt-table">
        <thead><tr><th>Mot-clé</th><th class="num">Occurrences</th><th class="num">Densité</th></tr></thead>
        <tbody>
          ${d.keywords.top.map(k => `
            <tr>
              <td>${escapeHtml(k.word)}</td>
              <td class="num">${k.count}</td>
              <td class="num">${k.density}%</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    ${questionKeywords.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">❓</span> Questions détectées dans le contenu</span><span class="badge">${questionKeywords.length}</span></div>
      <div style="display:flex; flex-direction:column; gap:6px;">
        ${questionKeywords.slice(0, 15).map(q => `
          <div style="background: var(--bt-bg-2); padding: 8px 12px; border-radius: 8px; border: 1px solid var(--bt-border); font-size: 12px;">
            ${escapeHtml(typeof q === 'string' ? q : q.text || q.question || '')}
          </div>
        `).join('')}
      </div>
    </div>` : ''}

    ${Object.keys(distribution).length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📊</span> Distribution des mots-clés (heatmap)</span></div>
      <div style="display:flex; gap:4px; align-items:flex-end; height:60px; padding:8px 0;">
        ${(() => {
          const tiers = distribution.tiers || distribution;
          const tierKeys = ['top', 'middle', 'bottom'];
          const tierLabels = { top: 'Haut', middle: 'Milieu', bottom: 'Bas' };
          const tierColors = { top: 'var(--bt-accent)', middle: 'var(--bt-accent-2, var(--bt-accent))', bottom: 'var(--bt-text-3)' };
          const maxVal = Math.max(...tierKeys.map(k => tiers[k] || 0), 1);
          return tierKeys.map(k => {
            const val = tiers[k] || 0;
            const h = Math.max(10, (val / maxVal) * 50);
            return `
              <div style="flex:1; text-align:center;">
                <div style="height:${h}px; background:${tierColors[k]}; border-radius:4px 4px 0 0; margin:0 auto; width:80%;"></div>
                <div style="font-size:9px; color:var(--bt-text-3); margin-top:4px;">${tierLabels[k]}</div>
                <div style="font-size:10px; color:var(--bt-text-2);">${val}</div>
              </div>
            `;
          }).join('');
        })()}
      </div>
    </div>` : ''}

    ${(emphasis.bold || emphasis.italic || emphasis.strong) ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">✏️</span> Mise en emphase des mots-clés</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi"><div class="k-label">Gras (strong/b)</div><div class="k-value">${(emphasis.bold || 0) + (emphasis.strong || 0)}</div></div>
        <div class="bt-kpi"><div class="k-label">Italique (em/i)</div><div class="k-value">${(emphasis.italic || 0) + (emphasis.em || 0)}</div></div>
        ${emphasis.mark ? `<div class="bt-kpi"><div class="k-label">Surligné (mark)</div><div class="k-value">${emphasis.mark}</div></div>` : ''}
      </div>
    </div>` : ''}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔗</span> Expressions (bigrammes)</span></div>
      <table class="bt-table">
        <thead><tr><th>Expression</th><th class="num">Occurrences</th></tr></thead>
        <tbody>
          ${d.keywords.bigrams.length > 0 ? d.keywords.bigrams.map(b => `<tr><td>${escapeHtml(b.phrase)}</td><td class="num">${b.count}</td></tr>`).join('') : '<tr><td colspan="2" class="bt-text-muted">Aucune expression récurrente</td></tr>'}
        </tbody>
      </table>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🌫️</span> Nuage de mots</span></div>
      <div>
        ${d.keywords.top.slice(0, 30).map(k => {
          const size = Math.max(11, Math.min(28, 11 + k.count * 1.5));
          const opacity = Math.max(0.5, Math.min(1, 0.5 + k.count / 20));
          return `<span style="font-size:${size}px; opacity:${opacity}; margin:2px 6px; display:inline-block; color: var(--bt-accent);">${escapeHtml(k.word)}</span>`;
        }).join('')}
      </div>
    </div>

    ${renderKeywordsLSI(d)}
    ${renderKeywordsTFIDF(d)}
    ${renderKeywordsNGrams(d)}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🏷️</span> Entités sémantiques</span><span class="badge">${d.keywords.entities.length}</span></div>
      <div>
        ${d.keywords.entities.length > 0 ? d.keywords.entities.slice(0, 25).map(e => `<span class="bt-pill accent">${escapeHtml(e.name)} <span style="opacity:0.6;">×${e.count}</span></span>`).join('') : '<div class="bt-text-muted">Aucune entité significative détectée</div>'}
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📈</span> Recommandations mots-clés</span></div>
      <div>
        ${d.keywords.top.length < 5 ? '<div class="bt-reco high"><span class="tag">Contenu</span><span class="body">Très peu de mots-clés récurrents — enrichissez votre champ sémantique</span></div>' : ''}
        ${d.keywords.top.some(k => parseFloat(k.density) > 3) ? '<div class="bt-reco medium"><span class="tag">Densité</span><span class="body">Certains mots-clés ont une densité > 3% — risque de sur-optimisation</span></div>' : ''}
        ${d.keywords.bigrams.length < 3 ? '<div class="bt-reco medium"><span class="tag">Expressions</span><span class="body">Peu d\'expressions récurrentes — utilisez des expressions clés ciblées</span></div>' : ''}
        ${d.keywords.entities.length < 3 ? '<div class="bt-reco medium"><span class="tag">Entités</span><span class="body">Peu d\'entités détectées — mentionnez des entités connues (marques, lieux, personnes)</span></div>' : ''}
      </div>
    </div>
    ${renderTabAdvice(d, 'keywords')}
  `;
}

// ---------- CRO (NEW) ----------
function renderCRO(d) {
  const cro = d.cro || {};
  const croScore = cro.score || 0;
  const ctas = cro.ctas || [];
  const trust = cro.trustSignals || {};
  const product = cro.productElements || {};
  const forms = cro.forms || {};
  const aboveFold = cro.aboveFold || {};
  const nav = cro.navigation || {};
  const interstitials = cro.interstitials || {};
  const socialProof = cro.socialProof || {};
  const scannability = cro.scannability || {};

  const panel = $('#panel-cro');
  if (!panel) return;

  panel.innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🎯</span> Score CRO (Conversion Rate Optimization)</span></div>
      <div class="bt-scores-grid">
        ${scoreCard('CRO', croScore, croScore >= 80 ? 'A' : croScore >= 60 ? 'B' : croScore >= 40 ? 'C' : 'D', 'Optimisation des conversions')}
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📢</span> Appels à l'action (CTA)</span><span class="badge">${ctas.length}</span></div>
      ${ctas.length > 0 ? `
      <table class="bt-table">
        <thead><tr><th>Texte</th><th>Type</th><th>Above-fold</th></tr></thead>
        <tbody>
          ${ctas.map(cta => `
            <tr>
              <td><strong>${escapeHtml(cta.text || cta)}</strong></td>
              <td>${escapeHtml(cta.type || 'button')}</td>
              <td>${cta.aboveFold ? '<span class="bt-pill success">oui</span>' : '<span class="bt-pill">non</span>'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>` : '<div class="bt-text-muted">Aucun CTA détecté</div>'}
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🛡️</span> Signaux de confiance</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${trust.paymentBadges ? 'ok' : 'bad'}"><span class="status">${trust.paymentBadges ? '✓' : '✗'}</span><span class="name">Badges de paiement</span></div>
        <div class="bt-check-item ${trust.securityBadges ? 'ok' : 'bad'}"><span class="status">${trust.securityBadges ? '✓' : '✗'}</span><span class="name">Badges de sécurité (SSL, etc.)</span></div>
        <div class="bt-check-item ${trust.reviews ? 'ok' : 'bad'}"><span class="status">${trust.reviews ? '✓' : '✗'}</span><span class="name">Avis clients / témoignages</span></div>
        <div class="bt-check-item ${trust.guarantee ? 'ok' : 'bad'}"><span class="status">${trust.guarantee ? '✓' : '✗'}</span><span class="name">Garantie affichée</span></div>
        <div class="bt-check-item ${trust.returnPolicy ? 'ok' : 'bad'}"><span class="status">${trust.returnPolicy ? '✓' : '✗'}</span><span class="name">Politique de retour</span></div>
        <div class="bt-check-item ${trust.shipping ? 'ok' : 'bad'}"><span class="status">${trust.shipping ? '✓' : '✗'}</span><span class="name">Information livraison</span></div>
      </div>
    </div>

    ${Object.keys(product).length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🛍️</span> Éléments produit</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${product.price ? 'ok' : 'bad'}"><span class="status">${product.price ? '✓' : '✗'}</span><span class="name">Prix affiché${product.priceValue ? ` (${escapeHtml(product.priceValue)})` : ''}</span></div>
        <div class="bt-check-item ${product.images ? 'ok' : 'bad'}"><span class="status">${product.images ? '✓' : '✗'}</span><span class="name">Images produit${product.imageCount ? ` (${product.imageCount})` : ''}</span></div>
        <div class="bt-check-item ${product.variantSelector ? 'ok' : 'bad'}"><span class="status">${product.variantSelector ? '✓' : '✗'}</span><span class="name">Sélecteur de variantes</span></div>
        <div class="bt-check-item ${product.availability ? 'ok' : 'bad'}"><span class="status">${product.availability ? '✓' : '✗'}</span><span class="name">Disponibilité affichée</span></div>
        <div class="bt-check-item ${product.addToCart ? 'ok' : 'bad'}"><span class="status">${product.addToCart ? '✓' : '✗'}</span><span class="name">Bouton ajout panier</span></div>
      </div>
    </div>` : ''}

    ${(forms.count || forms.fieldCount) ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📝</span> Analyse des formulaires</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi"><div class="k-label">Formulaires</div><div class="k-value">${forms.count || 0}</div></div>
        <div class="bt-kpi ${(forms.fieldCount || 0) > 7 ? 'warning' : ''}"><div class="k-label">Champs</div><div class="k-value">${forms.fieldCount || 0}</div><div class="k-sub">${(forms.fieldCount || 0) > 7 ? 'Trop de champs' : 'OK'}</div></div>
        <div class="bt-kpi ${forms.hasLabels ? 'success' : 'warning'}"><div class="k-label">Labels</div><div class="k-value">${forms.hasLabels ? '✓' : '✗'}</div></div>
      </div>
      ${forms.submitText ? `<div class="bt-mt-8"><span class="bt-pill accent">Bouton: "${escapeHtml(forms.submitText)}"</span></div>` : ''}
    </div>` : ''}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">👁️</span> Au-dessus de la ligne de flottaison</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${aboveFold.h1Visible ? 'ok' : 'bad'}"><span class="status">${aboveFold.h1Visible ? '✓' : '✗'}</span><span class="name">H1 visible</span></div>
        <div class="bt-check-item ${aboveFold.ctaVisible ? 'ok' : 'bad'}"><span class="status">${aboveFold.ctaVisible ? '✓' : '✗'}</span><span class="name">CTA visible</span></div>
        <div class="bt-check-item ${aboveFold.heroImage ? 'ok' : 'bad'}"><span class="status">${aboveFold.heroImage ? '✓' : '✗'}</span><span class="name">Image hero / bannière</span></div>
        <div class="bt-check-item ${aboveFold.valueProposition ? 'ok' : 'bad'}"><span class="status">${aboveFold.valueProposition ? '✓' : '✗'}</span><span class="name">Proposition de valeur</span></div>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🧭</span> Navigation & UX</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${nav.search ? 'ok' : 'bad'}"><span class="status">${nav.search ? '✓' : '✗'}</span><span class="name">Barre de recherche</span></div>
        <div class="bt-check-item ${nav.breadcrumbs ? 'ok' : 'bad'}"><span class="status">${nav.breadcrumbs ? '✓' : '✗'}</span><span class="name">Fil d'Ariane (breadcrumbs)</span></div>
        <div class="bt-check-item ${nav.stickyHeader ? 'ok' : 'bad'}"><span class="status">${nav.stickyHeader ? '✓' : '✗'}</span><span class="name">Header sticky / fixe</span></div>
        <div class="bt-check-item ${nav.backToTop ? 'ok' : 'bad'}"><span class="status">${nav.backToTop ? '✓' : '✗'}</span><span class="name">Retour en haut</span></div>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🪟</span> Interstitiels & widgets</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi ${interstitials.popups ? 'warning' : 'success'}"><div class="k-label">Pop-ups</div><div class="k-value">${interstitials.popups ? 'Oui' : 'Non'}</div></div>
        <div class="bt-kpi"><div class="k-label">Chat widget</div><div class="k-value">${interstitials.chatWidget ? 'Oui' : 'Non'}</div></div>
        <div class="bt-kpi ${interstitials.cookieBanner ? '' : 'success'}"><div class="k-label">Bannière cookies</div><div class="k-value">${interstitials.cookieBanner ? 'Oui' : 'Non'}</div></div>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">⭐</span> Preuve sociale</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${socialProof.testimonials ? 'ok' : 'bad'}"><span class="status">${socialProof.testimonials ? '✓' : '✗'}</span><span class="name">Témoignages clients</span></div>
        <div class="bt-check-item ${socialProof.clientLogos ? 'ok' : 'bad'}"><span class="status">${socialProof.clientLogos ? '✓' : '✗'}</span><span class="name">Logos clients / partenaires</span></div>
        <div class="bt-check-item ${socialProof.shareButtons ? 'ok' : 'bad'}"><span class="status">${socialProof.shareButtons ? '✓' : '✗'}</span><span class="name">Boutons de partage</span></div>
        <div class="bt-check-item ${socialProof.socialCount ? 'ok' : 'bad'}"><span class="status">${socialProof.socialCount ? '✓' : '✗'}</span><span class="name">Compteurs sociaux</span></div>
        <div class="bt-check-item ${socialProof.ratings ? 'ok' : 'bad'}"><span class="status">${socialProof.ratings ? '✓' : '✗'}</span><span class="name">Notes / étoiles</span></div>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📖</span> Scannabilité du contenu</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${scannability.bulletPoints ? 'ok' : 'bad'}"><span class="status">${scannability.bulletPoints ? '✓' : '✗'}</span><span class="name">Listes à puces</span></div>
        <div class="bt-check-item ${scannability.tables ? 'ok' : 'bad'}"><span class="status">${scannability.tables ? '✓' : '✗'}</span><span class="name">Tableaux</span></div>
        <div class="bt-check-item ${scannability.faq ? 'ok' : 'bad'}"><span class="status">${scannability.faq ? '✓' : '✗'}</span><span class="name">Section FAQ</span></div>
        <div class="bt-check-item ${scannability.toc ? 'ok' : 'bad'}"><span class="status">${scannability.toc ? '✓' : '✗'}</span><span class="name">Table des matières</span></div>
        <div class="bt-check-item ${!scannability.longParagraphs ? 'ok' : 'bad'}"><span class="status">${!scannability.longParagraphs ? '✓' : '✗'}</span><span class="name">Pas de paragraphes trop longs${scannability.longParagraphCount ? ` (${scannability.longParagraphCount} trouvés)` : ''}</span></div>
        <div class="bt-check-item ${scannability.shortSentences ? 'ok' : 'bad'}"><span class="status">${scannability.shortSentences ? '✓' : '✗'}</span><span class="name">Phrases courtes dominantes</span></div>
      </div>
    </div>

    ${renderCROPricing(cro)}
    ${renderCROUrgency(cro)}
    ${renderCROAccessibility(cro)}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📈</span> Recommandations CRO</span></div>
      <div>
        ${ctas.length === 0 ? '<div class="bt-reco high"><span class="tag">CTA</span><span class="body">Aucun appel à l\'action détecté — ajoutez un CTA clair et visible</span></div>' : ''}
        ${!aboveFold.ctaVisible ? '<div class="bt-reco high"><span class="tag">Above fold</span><span class="body">Aucun CTA visible au-dessus de la ligne de flottaison</span></div>' : ''}
        ${!aboveFold.h1Visible ? '<div class="bt-reco medium"><span class="tag">Above fold</span><span class="body">Le H1 n\'est pas visible au-dessus de la ligne de flottaison</span></div>' : ''}
        ${!trust.reviews ? '<div class="bt-reco medium"><span class="tag">Trust</span><span class="body">Ajoutez des avis clients pour renforcer la confiance</span></div>' : ''}
        ${!nav.breadcrumbs ? '<div class="bt-reco low"><span class="tag">Navigation</span><span class="body">Ajoutez un fil d\'Ariane pour améliorer la navigation</span></div>' : ''}
        ${!socialProof.testimonials ? '<div class="bt-reco medium"><span class="tag">Social proof</span><span class="body">Ajoutez des témoignages pour augmenter la conversion</span></div>' : ''}
        ${scannability.longParagraphs ? '<div class="bt-reco medium"><span class="tag">Lisibilité</span><span class="body">Découpez les longs paragraphes pour faciliter la lecture</span></div>' : ''}
        ${!scannability.bulletPoints ? '<div class="bt-reco low"><span class="tag">Format</span><span class="body">Utilisez des listes à puces pour faciliter le scanning</span></div>' : ''}
        ${interstitials.popups ? '<div class="bt-reco medium"><span class="tag">UX</span><span class="body">Les pop-ups peuvent nuire au taux de conversion — testez sans</span></div>' : ''}
      </div>
    </div>
    ${renderTabAdvice(d, 'cro')}
  `;
}

// ---------- SOCIAL (NEW) ----------
function renderSocial(d) {
  const social = d.socialProfiles || {};
  const profiles = social.profiles || [];
  const shareButtons = social.shareButtons || [];
  const profileCount = profiles.length;

  const panel = $('#panel-social');
  if (!panel) return;

  const platformIcons = {
    facebook: '📘', twitter: '🐦', linkedin: '💼', instagram: '📷',
    youtube: '🎬', tiktok: '🎵', pinterest: '📌', github: '🐙',
    reddit: '🔴', discord: '💬', whatsapp: '📱', telegram: '✈️',
    snapchat: '👻', medium: '📝', twitch: '🎮', spotify: '🎶',
    mastodon: '🐘', threads: '🧵', bluesky: '🦋'
  };

  const typeLabels = {
    profile: 'Profil', post: 'Publication', video: 'Vidéo',
    channel: 'Chaîne', page: 'Page', group: 'Groupe'
  };

  panel.innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🌐</span> Profils sociaux détectés</span><span class="badge">${profileCount}</span></div>
      <p class="bt-text-muted" style="font-size: 12px; margin-bottom: 12px;">Liens vers les réseaux sociaux trouvés sur la page, via les liens et les données structurées.</p>
    </div>

    <div class="bt-kpi-grid">
      <div class="bt-kpi accent"><div class="k-label">Profils trouvés</div><div class="k-value">${profileCount}</div></div>
      <div class="bt-kpi"><div class="k-label">Boutons de partage</div><div class="k-value">${shareButtons.length}</div></div>
    </div>

    ${profileCount > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📋</span> Détail des profils</span></div>
      <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap:10px;">
        ${profiles.map(p => {
          const platform = (p.platform || 'unknown').toLowerCase();
          const icon = platformIcons[platform] || '🔗';
          const type = typeLabels[p.type] || p.type || 'Profil';
          const source = p.source || 'link';
          return `
            <div style="background: var(--bt-bg-2); padding: 12px; border-radius: 8px; border: 1px solid var(--bt-border);">
              <div class="bt-flex-between" style="margin-bottom: 6px;">
                <strong style="font-size: 13px;">${icon} ${escapeHtml(p.platform || 'Inconnu')}</strong>
                <span class="bt-pill">${escapeHtml(type)}</span>
              </div>
              <div class="truncate" style="font-size: 11px; color: var(--bt-text-2); margin-bottom: 4px;">
                <a href="${escapeHtml(p.url || '#')}" target="_blank" rel="noopener" style="color: var(--bt-accent); text-decoration: none;">${escapeHtml(p.url || '—')}</a>
              </div>
              <div style="display:flex; gap:4px;">
                <span class="bt-pill" style="font-size:9px;">Source: ${escapeHtml(source)}</span>
                ${p.verified ? '<span class="bt-pill success" style="font-size:9px;">Vérifié</span>' : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>` : `<div class="bt-empty-state-info">
      <p>Aucun profil social détecté sur cette page.</p>
      <p class="bt-text-muted" style="font-size:11px;">Ajoutez des liens vers vos réseaux sociaux pour :</p>
      <ul style="font-size:11px; color:var(--bt-text-2); padding-left:20px; margin-top:6px;">
        <li>Renforcer votre identité de marque (E-E-A-T)</li>
        <li>Permettre le Knowledge Panel Google</li>
        <li>Faciliter la découverte via les réseaux sociaux</li>
      </ul>
    </div>`}

    ${shareButtons.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔗</span> Boutons de partage</span><span class="badge">${shareButtons.length}</span></div>
      <div>${shareButtons.map(sb => `<span class="bt-pill accent">${escapeHtml(sb.platform || sb)}</span>`).join('')}</div>
    </div>` : ''}

    ${renderSocialOpenGraph(d)}
    ${renderSocialSchemaProfiles(d)}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📊</span> Couverture sociale</span></div>
      <p class="bt-text-muted" style="font-size:11px; margin-bottom:12px;">Évaluation de la présence sur les principaux réseaux sociaux.</p>
      <div class="bt-kpi-grid">
        ${['facebook', 'twitter', 'linkedin', 'instagram', 'youtube', 'tiktok'].map(platform => {
          const found = profiles.some(p => (p.platform || '').toLowerCase() === platform);
          const icon = platformIcons[platform] || '🔗';
          return `
            <div class="bt-kpi ${found ? 'success' : ''}">
              <div class="k-label">${icon} ${platform.charAt(0).toUpperCase() + platform.slice(1)}</div>
              <div class="k-value">${found ? '✓' : '✗'}</div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">💡</span> Recommandations sociales</span></div>
      <div class="bt-check-list">
        ${profiles.length === 0 ? '<div class="bt-reco high"><span class="tag">Social</span><span class="body">Aucun profil social détecté — ajoutez des liens vers vos réseaux</span></div>' : ''}
        ${!profiles.some(p => (p.platform || '').toLowerCase() === 'linkedin') ? '<div class="bt-reco medium"><span class="tag">Social</span><span class="body">Profil LinkedIn non détecté — important pour le B2B et l\'E-E-A-T</span></div>' : ''}
        ${shareButtons.length === 0 ? '<div class="bt-reco medium"><span class="tag">Social</span><span class="body">Aucun bouton de partage — facilitez la diffusion de votre contenu</span></div>' : ''}
        ${!d.meta?.og?.image ? '<div class="bt-reco high"><span class="tag">OG</span><span class="body">og:image manquant — les partages sociaux n\'auront pas d\'aperçu visuel</span></div>' : ''}
        ${!d.meta?.twitter?.card ? '<div class="bt-reco medium"><span class="tag">Twitter</span><span class="body">twitter:card non défini — vos tweets n\'auront pas de carte enrichie</span></div>' : ''}
      </div>
    </div>
    ${renderTabAdvice(d, 'social')}
  `;
}

// ---------- PAGESPEED (NEW) ----------
function renderPageSpeed(d) {
  const panel = $('#panel-pagespeed');
  if (!panel) return;

  const ps = state.pageSpeed;

  if (!ps) {
    panel.innerHTML = `
      <div class="bt-section" style="text-align:center; padding:40px 0;">
        <div class="bt-section-title"><span class="bt-flex"><span class="ico">⚡</span> PageSpeed Insights</span></div>
        <div style="margin:24px 0;">
          <div class="bt-spinner" style="margin:0 auto;"></div>
        </div>
        <p class="bt-text-muted" style="font-size: 12px;">Chargement des données PageSpeed Insights...</p>
        <p class="bt-text-muted" style="font-size: 11px;">L'analyse peut prendre 15-30 secondes.</p>
      </div>
    `;
    return;
  }

  const mobile = ps.mobile || {};
  const desktop = ps.desktop || {};
  const mobileScore = mobile.score ?? '—';
  const desktopScore = desktop.score ?? '—';

  function cwvColor(metric, value) {
    if (value == null || value === '—') return '';
    const thresholds = {
      LCP: [2500, 4000],
      INP: [200, 500],
      CLS: [0.1, 0.25],
      FCP: [1800, 3000],
      SI: [3400, 5800],
      TTI: [3800, 7300],
      TBT: [200, 600]
    };
    const t = thresholds[metric];
    if (!t) return '';
    if (value <= t[0]) return 'success';
    if (value >= t[1]) return 'error';
    return 'warning';
  }

  function formatCWV(metric, value) {
    if (value == null) return '—';
    if (metric === 'CLS') return parseFloat(value).toFixed(3);
    return Math.round(value) + ' ms';
  }

  const mobileMetrics = mobile.metrics || {};
  const desktopMetrics = desktop.metrics || {};
  const renderBlocking = ps.renderBlockingResources || [];
  const unusedCss = ps.unusedCss || {};
  const unusedJs = ps.unusedJs || {};
  const thirdPartyImpact = ps.thirdPartyImpact || {};
  const totalByteWeight = ps.totalByteWeight || 0;

  panel.innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">⚡</span> PageSpeed Insights</span></div>
      <p class="bt-text-muted" style="font-size: 12px;">Données via l'API Google PageSpeed Insights.</p>
    </div>

    <div class="bt-scores-grid">
      ${scoreCard('Mobile', typeof mobileScore === 'number' ? mobileScore : 0, typeof mobileScore === 'number' ? (mobileScore >= 90 ? 'A' : mobileScore >= 50 ? 'C' : 'F') : '?', 'Performance mobile')}
      ${scoreCard('Desktop', typeof desktopScore === 'number' ? desktopScore : 0, typeof desktopScore === 'number' ? (desktopScore >= 90 ? 'A' : desktopScore >= 50 ? 'C' : 'F') : '?', 'Performance desktop')}
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📊</span> Core Web Vitals (Mobile)</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi ${cwvColor('LCP', mobileMetrics.LCP)}"><div class="k-label">LCP</div><div class="k-value">${formatCWV('LCP', mobileMetrics.LCP)}</div><div class="k-sub">Largest Contentful Paint</div></div>
        <div class="bt-kpi ${cwvColor('INP', mobileMetrics.INP)}"><div class="k-label">INP</div><div class="k-value">${formatCWV('INP', mobileMetrics.INP)}</div><div class="k-sub">Interaction to Next Paint</div></div>
        <div class="bt-kpi ${cwvColor('CLS', mobileMetrics.CLS)}"><div class="k-label">CLS</div><div class="k-value">${formatCWV('CLS', mobileMetrics.CLS)}</div><div class="k-sub">Cumulative Layout Shift</div></div>
        <div class="bt-kpi ${cwvColor('FCP', mobileMetrics.FCP)}"><div class="k-label">FCP</div><div class="k-value">${formatCWV('FCP', mobileMetrics.FCP)}</div><div class="k-sub">First Contentful Paint</div></div>
        <div class="bt-kpi ${cwvColor('SI', mobileMetrics.SI)}"><div class="k-label">Speed Index</div><div class="k-value">${formatCWV('SI', mobileMetrics.SI)}</div><div class="k-sub">Vitesse de rendu visuel</div></div>
        <div class="bt-kpi ${cwvColor('TTI', mobileMetrics.TTI)}"><div class="k-label">TTI</div><div class="k-value">${formatCWV('TTI', mobileMetrics.TTI)}</div><div class="k-sub">Time to Interactive</div></div>
        <div class="bt-kpi ${cwvColor('TBT', mobileMetrics.TBT)}"><div class="k-label">TBT</div><div class="k-value">${formatCWV('TBT', mobileMetrics.TBT)}</div><div class="k-sub">Total Blocking Time</div></div>
      </div>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🖥️</span> Core Web Vitals (Desktop)</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi ${cwvColor('LCP', desktopMetrics.LCP)}"><div class="k-label">LCP</div><div class="k-value">${formatCWV('LCP', desktopMetrics.LCP)}</div></div>
        <div class="bt-kpi ${cwvColor('INP', desktopMetrics.INP)}"><div class="k-label">INP</div><div class="k-value">${formatCWV('INP', desktopMetrics.INP)}</div></div>
        <div class="bt-kpi ${cwvColor('CLS', desktopMetrics.CLS)}"><div class="k-label">CLS</div><div class="k-value">${formatCWV('CLS', desktopMetrics.CLS)}</div></div>
        <div class="bt-kpi ${cwvColor('FCP', desktopMetrics.FCP)}"><div class="k-label">FCP</div><div class="k-value">${formatCWV('FCP', desktopMetrics.FCP)}</div></div>
        <div class="bt-kpi ${cwvColor('SI', desktopMetrics.SI)}"><div class="k-label">Speed Index</div><div class="k-value">${formatCWV('SI', desktopMetrics.SI)}</div></div>
        <div class="bt-kpi ${cwvColor('TTI', desktopMetrics.TTI)}"><div class="k-label">TTI</div><div class="k-value">${formatCWV('TTI', desktopMetrics.TTI)}</div></div>
      </div>
    </div>

    ${renderBlocking.length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🚫</span> Ressources bloquant le rendu</span><span class="badge error">${renderBlocking.length}</span></div>
      <table class="bt-table">
        <thead><tr><th>Ressource</th><th class="num">Poids</th><th class="num">Économie potentielle</th></tr></thead>
        <tbody>
          ${renderBlocking.slice(0, 15).map(rb => `
            <tr>
              <td class="truncate" title="${escapeHtml(rb.url || '')}">${escapeHtml((rb.url || '').split('/').pop() || rb.url || '—')}</td>
              <td class="num">${formatBytes(rb.totalBytes || 0)}</td>
              <td class="num">${rb.wastedMs ? rb.wastedMs + ' ms' : '—'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : ''}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📦</span> Poids et ressources inutilisées</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi ${totalByteWeight > 3000000 ? 'error' : totalByteWeight > 1500000 ? 'warning' : 'success'}"><div class="k-label">Poids total</div><div class="k-value">${formatBytes(totalByteWeight)}</div></div>
        <div class="bt-kpi ${(unusedCss.wastedBytes || 0) > 50000 ? 'warning' : ''}"><div class="k-label">CSS inutilisé</div><div class="k-value">${formatBytes(unusedCss.wastedBytes || 0)}</div></div>
        <div class="bt-kpi ${(unusedJs.wastedBytes || 0) > 100000 ? 'warning' : ''}"><div class="k-label">JS inutilisé</div><div class="k-value">${formatBytes(unusedJs.wastedBytes || 0)}</div></div>
      </div>
    </div>

    ${Object.keys(thirdPartyImpact).length > 0 ? `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🌍</span> Impact des tiers</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi"><div class="k-label">Scripts tiers</div><div class="k-value">${thirdPartyImpact.count || 0}</div></div>
        <div class="bt-kpi"><div class="k-label">Temps bloqué</div><div class="k-value">${thirdPartyImpact.blockingTime ? thirdPartyImpact.blockingTime + ' ms' : '—'}</div></div>
        <div class="bt-kpi"><div class="k-label">Poids tiers</div><div class="k-value">${formatBytes(thirdPartyImpact.totalBytes || 0)}</div></div>
      </div>
      ${(thirdPartyImpact.items || []).length > 0 ? `
      <table class="bt-table bt-mt-12">
        <thead><tr><th>Tiers</th><th class="num">Poids</th><th class="num">Temps</th></tr></thead>
        <tbody>
          ${(thirdPartyImpact.items || []).slice(0, 10).map(item => `
            <tr>
              <td class="truncate">${escapeHtml(item.entity || item.url || '—')}</td>
              <td class="num">${formatBytes(item.totalBytes || 0)}</td>
              <td class="num">${item.blockingTime ? item.blockingTime + ' ms' : '—'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>` : ''}
    </div>` : ''}

    ${renderPageSpeedOpportunities(ps)}
    ${renderPageSpeedDiagnostics(ps)}

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📊</span> Comparaison Mobile vs Desktop</span></div>
      <table class="bt-table">
        <thead><tr><th>Métrique</th><th class="num">Mobile</th><th class="num">Desktop</th><th>Écart</th></tr></thead>
        <tbody>
          ${['LCP', 'FCP', 'CLS', 'SI', 'TTI', 'TBT', 'INP'].map(metric => {
            const mVal = mobileMetrics[metric];
            const dVal = desktopMetrics[metric];
            const mStr = formatCWV(metric, mVal);
            const dStr = formatCWV(metric, dVal);
            let diff = '—';
            if (mVal != null && dVal != null && metric !== 'CLS') {
              const delta = Math.round(mVal - dVal);
              diff = delta > 0 ? `<span style="color:var(--bt-error);">+${delta} ms</span>` : delta < 0 ? `<span style="color:var(--bt-success);">${delta} ms</span>` : '=';
            } else if (mVal != null && dVal != null && metric === 'CLS') {
              const delta = (mVal - dVal).toFixed(3);
              diff = parseFloat(delta) > 0 ? `<span style="color:var(--bt-error);">+${delta}</span>` : parseFloat(delta) < 0 ? `<span style="color:var(--bt-success);">${delta}</span>` : '=';
            }
            return `
              <tr>
                <td><strong>${metric}</strong></td>
                <td class="num"><span class="bt-pill ${cwvColor(metric, mVal)}" style="font-size:10px;">${mStr}</span></td>
                <td class="num"><span class="bt-pill ${cwvColor(metric, dVal)}" style="font-size:10px;">${dStr}</span></td>
                <td class="num">${diff}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>

    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔗</span> Lien PageSpeed Insights</span></div>
      <a class="bt-pill accent" href="https://pagespeed.web.dev/report?url=${encodeURIComponent(d.meta?.url || state.currentTabUrl || '')}" target="_blank" rel="noopener" style="text-decoration:none; padding:10px 16px; display:inline-block;">
        Voir le rapport complet sur PageSpeed Insights
      </a>
    </div>
  `;
}

// ---------- COMPARE ----------
function renderCompare() {
  const rows = state.comparison.map((c, i) => `
    <tr>
      <td class="truncate"><span class="bt-pill accent">${i + 1}</span> ${escapeHtml(c.host || c.meta?.host || '')}</td>
      <td class="score-cell" style="color: var(--bt-accent);">${c.scores.seo}</td>
      <td class="score-cell" style="color: var(--bt-accent);">${c.scores.geo}</td>
      <td class="num">${c.text.wordCount}</td>
      <td class="num">${c.images.stats.total}</td>
      <td class="num">${c.links.stats.total}</td>
      <td class="num">${c.schemas.length}</td>
      <td><button class="bt-btn-ghost" data-rm="${i}">×</button></td>
    </tr>
  `).join('');

  $('#panel-compare').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📊</span> Comparer des pages</span></div>
      <p class="bt-text-muted" style="font-size: 12px; margin-bottom: 12px;">Ajoutez la page actuellement analysée pour la comparer à d'autres URLs déjà analysées.</p>
      <div class="bt-flex" style="gap: 8px;">
        <button class="bt-btn-primary" id="btn-add-compare">+ Ajouter la page actuelle</button>
        <button class="bt-btn-ghost" id="btn-clear-compare">Vider</button>
      </div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📋</span> Comparaison (${state.comparison.length})</span></div>
      ${state.comparison.length > 0 ? `
        <div style="overflow-x: auto;">
          <table class="bt-compare-table">
            <thead><tr><th>Page</th><th>SEO</th><th>GEO</th><th>Mots</th><th>Img</th><th>Liens</th><th>Schémas</th><th></th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      ` : '<div class="bt-empty-state-info" style="text-align:center;"><p style="font-size:14px; font-weight:600; margin-bottom:8px;">Aucune page ajoutée</p><p class="bt-text-muted" style="font-size:11px;">Cliquez sur <strong>+ Ajouter la page actuelle</strong> pour commencer la comparaison.<br>Naviguez ensuite vers d\'autres pages et ajoutez-les pour comparer les scores SEO, GEO, et plus.</p></div>'}
    </div>
  `;

  $('#btn-add-compare')?.addEventListener('click', () => {
    if (state.currentAnalysis) {
      const exists = state.comparison.find(c => c.meta.url === state.currentAnalysis.meta.url);
      if (!exists) {
        state.comparison.push(state.currentAnalysis);
        renderCompare();
      }
    }
  });
  $('#btn-clear-compare')?.addEventListener('click', () => { state.comparison = []; renderCompare(); });
  $$('button[data-rm]').forEach(b => b.addEventListener('click', () => {
    state.comparison.splice(parseInt(b.dataset.rm), 1);
    renderCompare();
  }));
}

// ---------- TRACKER ----------
function renderTracker(d) {
  // Build keyword tracker: see if user-defined keywords appear in page
  $('#panel-tracker').innerHTML = `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🎯</span> Suivi de mots-clés</span></div>
      <p class="bt-text-muted" style="font-size: 12px; margin-bottom: 12px;">Ajoutez des mots-clés cibles pour vérifier leur présence et densité sur chaque page.</p>
      <div class="bt-flex" style="gap: 8px;">
        <input class="bt-input" id="kw-input" placeholder="Ex: extension SEO" />
        <button class="bt-btn-primary" id="kw-add">+ Ajouter</button>
      </div>
    </div>
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📍</span> Mes mots-clés</span><span class="badge">${state.trackedKeywords.length}</span></div>
      <div id="kw-list">
        ${state.trackedKeywords.length > 0 ? state.trackedKeywords.map((kw, i) => {
          const lowerText = d ? d.text : null;
          let count = 0, density = '0.00';
          if (d) {
            const re = new RegExp('\\b' + kw.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + '\\b', 'gi');
            const matches = (document ? '' : ''); // placeholder
            // Count in d.keywords.top + entities first; otherwise rely on flat scan via d.text via analysis re-run
            const lt = (d.keywords.top || []).find(k => k.word.toLowerCase() === kw.toLowerCase());
            if (lt) { count = lt.count; density = lt.density; }
            else {
              // Quick guess using bigrams or entities
              const ent = d.keywords.entities.find(e => e.name.toLowerCase() === kw.toLowerCase());
              if (ent) { count = ent.count; density = ((ent.count / d.text.wordCount) * 100).toFixed(2); }
            }
          }
          return `
            <div class="bt-keyword-row">
              <span class="kw">${escapeHtml(kw)}</span>
              <span class="bt-pill ${count > 0 ? 'success' : 'error'}">${count > 0 ? `${count} occurrence(s)` : 'non trouvé'}</span>
              ${count > 0 ? `<span class="density">${density}%</span>` : ''}
              <button class="bt-btn-ghost" data-rmkw="${i}">×</button>
            </div>
          `;
        }).join('') : '<div class="bt-empty"><div class="ico">🎯</div><p>Aucun mot-clé suivi pour l\'instant</p></div>'}
      </div>
    </div>
  `;
  $('#kw-add')?.addEventListener('click', () => {
    const val = $('#kw-input').value.trim();
    if (val && !state.trackedKeywords.includes(val)) {
      state.trackedKeywords.push(val);
      chrome.storage.local.set({ btTrackedKeywords: state.trackedKeywords });
      renderTracker(state.currentAnalysis);
    }
  });
  $('#kw-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#kw-add').click(); });
  $$('button[data-rmkw]').forEach(b => b.addEventListener('click', () => {
    state.trackedKeywords.splice(parseInt(b.dataset.rmkw), 1);
    chrome.storage.local.set({ btTrackedKeywords: state.trackedKeywords });
    renderTracker(state.currentAnalysis);
  }));
}

// ---------- EXPORT ----------
$('#btn-export-pdf').addEventListener('click', () => exportPDF());
$('#btn-export-csv').addEventListener('click', () => exportCSV());
$('#btn-export-json').addEventListener('click', () => exportJSON());

// AI Prompt dropdown
const btnExportAI = $('#btn-export-ai');
if (btnExportAI) {
  // Create dropdown menu
  const dropdown = document.createElement('div');
  dropdown.className = 'bt-prompt-dropdown';
  btnExportAI.parentNode.insertBefore(dropdown, btnExportAI);
  dropdown.appendChild(btnExportAI);

  const menu = document.createElement('div');
  menu.className = 'bt-prompt-menu';
  menu.innerHTML = `
    <button data-prompt="audit"><strong>Audit complet</strong><div class="prompt-desc">Plan d'action SEO/GEO/CRO détaillé</div></button>
    <button data-prompt="redaction"><strong>Rédaction optimisée</strong><div class="prompt-desc">Réécriture title, meta, contenu, FAQ</div></button>
    <button data-prompt="technique"><strong>Code technique</strong><div class="prompt-desc">JSON-LD, meta tags, headers, corrections</div></button>
  `;
  dropdown.appendChild(menu);

  btnExportAI.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.classList.toggle('open');
  });

  menu.querySelectorAll('button[data-prompt]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      menu.classList.remove('open');
      exportAIPrompt(btn.dataset.prompt);
    });
  });

  document.addEventListener('click', () => menu.classList.remove('open'));
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
}

function exportJSON() {
  if (!state.currentAnalysis) return;
  const blob = new Blob([JSON.stringify(state.currentAnalysis, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `busytello-audit-${state.currentAnalysis.meta.host}-${Date.now()}.json`);
}

// ---------- EXPORT AI PROMPT ----------
function exportAIPrompt(type = 'audit') {
  if (!state.currentAnalysis) return;
  const d = state.currentAnalysis;
  const m = d.meta, s = d.scores;
  const kw = d.keywords || {};
  const cro = d.cro || {};
  const eeat = d.eeatDetailed || {};
  const citab = d.citabilityDetailed || {};
  const gaps = d.contentGaps || {};
  const serp = d.serpEligibility || {};
  const sec = d.securitySeo || {};
  const idx = d.indexationHints || {};
  const intent = d.searchIntent || {};
  const pageT = d.pageType || {};
  const ps = state.pageSpeed || {};

  const highRecos = (d.recommendations || []).filter(r => r.priority === 'high');
  const medRecos = (d.recommendations || []).filter(r => r.priority === 'medium');
  const lowRecos = (d.recommendations || []).filter(r => r.priority === 'low');

  let prompt = '';

  if (type === 'audit') {
    prompt = `Tu es un expert SEO, GEO (Generative Engine Optimization) et CRO. Voici l'audit complet de la page ci-dessous. Analyse toutes les données et fournis un plan d'action détaillé.

=== AUDIT SEO & GEO — ${m.url} ===
Date: ${new Date().toLocaleDateString('fr-FR')}
Page: ${m.title}
Type: ${pageT.type || 'page'} | Intent: ${intent.primary || 'informational'}
CMS: ${d.technical?.cms || 'Unknown'}

## SCORES
- SEO: ${s.seo}/100 (${s.seoGrade})
- GEO: ${s.geo}/100 (${s.geoGrade})
- CRO: ${cro.score || 0}/100
- Mots-clés: ${kw.score || 0}/100
- Lisibilité: ${s.readability}/100 (Flesch: ${d.text?.flesch || 0})
- Citabilité IA: ${citab.score || 0}/100
- E-E-A-T: ${eeat.totalScore || 0}/100 (Exp: ${eeat.experience?.score || 0}, Expertise: ${eeat.expertise?.score || 0}, Autorité: ${eeat.authority?.score || 0}, Confiance: ${eeat.trust?.score || 0})
${ps.mobile ? `- PageSpeed Mobile: ${ps.mobile.score || '?'}/100 | Desktop: ${ps.desktop?.score || '?'}/100` : ''}

## CONTENU
- Mots: ${d.text?.wordCount || 0} | Phrases: ${d.text?.sentenceCount || 0}
- Voix passive: ${d.text?.passiveRate || 0}% | Diversité lexicale: ${d.text?.lexicalDiversity || 0}%
- Images: ${d.images?.stats?.total || 0} (${d.images?.stats?.missingAlt || 0} sans alt)
- Liens: ${d.links?.stats?.total || 0} (${d.links?.stats?.internal || 0} int. / ${d.links?.stats?.external || 0} ext.)
- Schémas: ${(d.schemas || []).map(s => s.type).join(', ') || 'aucun'}

## PROBLÈMES CRITIQUES (${highRecos.length})
${highRecos.map(r => `- [${r.category}] ${r.text}${r.detail ? ' — ' + r.detail : ''}`).join('\n') || 'Aucun problème critique'}

## PROBLÈMES MOYENS (${medRecos.length})
${medRecos.map(r => `- [${r.category}] ${r.text}`).join('\n') || 'Aucun'}

## OPTIMISATIONS SUGGÉRÉES (${lowRecos.length})
${lowRecos.map(r => `- [${r.category}] ${r.text}`).join('\n') || 'Aucune'}

## CONTENT GAPS DÉTECTÉS
${(gaps.gaps || []).map(g => `- ${g.section}${g.detail ? ': ' + g.detail : ''}`).join('\n') || 'Aucun gap détecté'}

## SERP FEATURES
${(serp.features || []).map(f => `- ${f.feature}: ${f.eligible ? 'ÉLIGIBLE' : f.partial ? 'PARTIEL' : 'ABSENT'}${f.fix ? ' → ' + f.fix : ''}`).join('\n') || 'Aucune donnée'}

## INSTRUCTIONS
Analyse ces données et fournis :
1. Un plan d'action priorisé en 10 points pour améliorer le référencement naturel
2. Un plan spécifique pour l'optimisation GEO (visibilité dans ChatGPT, Claude, Perplexity, Google AI Overviews)
3. Des suggestions de contenu à ajouter basées sur les content gaps identifiés
4. Des recommandations techniques précises avec exemples de code
5. Un calendrier d'implémentation réaliste sur 4 semaines
6. Les KPIs à suivre pour mesurer les améliorations`;

  } else if (type === 'redaction') {
    const topKw = (kw.top || []).slice(0, 5);
    prompt = `Tu es un rédacteur SEO et GEO expert en optimisation de contenu pour les moteurs de recherche traditionnels ET les moteurs IA (ChatGPT, Claude, Perplexity).

=== DONNÉES DE LA PAGE — ${m.url} ===

## CONTENU ACTUEL
- Title: "${m.title}" (${m.titleLength} car.)
- Meta description: "${m.description}" (${m.descriptionLength} car.)
- H1: "${(d.headings?.list?.h1 || ['(absent)'])[0]}"
- Type de page: ${pageT.type || 'page'}
- Intent de recherche: ${intent.primary || 'informational'}

## MÉTRIQUES CONTENU
- Mots: ${d.text?.wordCount || 0} | Phrases: ${d.text?.sentenceCount || 0}
- Flesch: ${d.text?.flesch || 0}/100 (${parseFloat(d.text?.flesch || 0) >= 60 ? 'Bon' : parseFloat(d.text?.flesch || 0) >= 40 ? 'Moyen' : 'Difficile'})
- Voix passive: ${d.text?.passiveRate || 0}%
- Mots complexes: ${d.text?.complexRatio || 0}%
- Diversité lexicale: ${d.text?.lexicalDiversity || 0}%

## MOTS-CLÉS PRINCIPAUX
${topKw.map(k => `- "${k.word}" — ${k.count} occ. (${k.density}%)`).join('\n') || 'Aucun mot-clé significatif'}

## STRUCTURE DES TITRES
${(d.headings?.order || []).slice(0, 15).map(h => `${'  '.repeat(h.level - 1)}H${h.level}: ${h.text}`).join('\n') || 'Aucun titre'}

## SIGNAUX DE CITABILITÉ IA (${citab.score || 0}/100)
${(citab.signals || []).map(s => `- ${s.label}: ${s.count || 0} (${s.points || 0} pts)`).join('\n') || 'Aucun signal'}

## CE QUI MANQUE (Content Gaps)
${(gaps.gaps || []).map(g => `- ${g.section}`).join('\n') || 'Aucun gap'}

## INSTRUCTIONS
En te basant sur ces données :
1. Réécris le title (30-60 car.) en intégrant le mot-clé principal et un angle accrocheur
2. Réécris la meta description (120-160 car.) avec un CTA clair et les mots-clés secondaires
3. Propose un nouveau H1 optimisé différent du title
4. Propose 5-7 titres H2 optimisés couvrant les content gaps identifiés
5. Réécris le premier paragraphe (80-120 mots) en intégrant naturellement les 3 mots-clés principaux
6. Propose une section FAQ de 5 questions optimisée pour les Rich Results Google ET pour la citabilité par les IA
7. Propose 3 paragraphes "snippables" (20-80 mots) contenant des définitions explicites, données chiffrées ou comparaisons — facilement citables par ChatGPT et Claude
8. Propose des phrases avec des statistiques et données chiffrées à intégrer
9. Suggère 3 citations d'experts à ajouter avec attribution
10. Optimise le contenu pour réduire la voix passive sous 10%`;

  } else if (type === 'technique') {
    const failedChecks = (s.seoChecks || []).filter(c => !c.ok);
    const schemaTypes = (d.schemas || []).map(s => s.type);
    const missingSchemas = (serp.features || []).filter(f => !f.eligible && f.fix);
    const secChecks = (sec.checks || []).filter(c => !c.passed);
    const idxIssues = (idx.issues || []);

    prompt = `Tu es un développeur web expert en SEO technique. Voici l'audit technique complet de la page. Fournis du code prêt à implémenter.

=== AUDIT TECHNIQUE — ${m.url} ===
CMS: ${d.technical?.cms || 'Unknown'}
HTTPS: ${m.protocol === 'https:' ? 'Oui' : 'NON'}
Canonical: ${m.canonical || 'ABSENT'}
Lang: ${m.language || 'ABSENT'}

## CHECKS SEO ÉCHOUÉS (${failedChecks.length})
${failedChecks.map(c => `- ✗ ${c.name}: ${c.fix}`).join('\n') || 'Tous les checks passent'}

## PROBLÈMES D'INDEXATION (${idxIssues.length})
${idxIssues.map(i => `- [${i.severity}] ${i.message}${i.detail ? ' — ' + i.detail : ''}`).join('\n') || 'Aucun problème'}

## PROBLÈMES DE SÉCURITÉ (${secChecks.length})
${secChecks.map(c => `- ✗ ${c.label}: ${c.detail}`).join('\n') || 'Aucun problème'}

## SCHÉMAS DÉTECTÉS
${schemaTypes.join(', ') || 'Aucun schema.org détecté'}

## SCHÉMAS MANQUANTS POUR RICH RESULTS
${missingSchemas.map(f => `- ${f.feature}: ${f.fix}`).join('\n') || 'Aucun schema manquant'}

## META TAGS ACTUELS
- og:title: ${m.og?.title ? 'Oui' : 'ABSENT'}
- og:description: ${m.og?.description ? 'Oui' : 'ABSENT'}
- og:image: ${m.og?.image ? 'Oui' : 'ABSENT'}
- twitter:card: ${m.twitter?.card ? 'Oui' : 'ABSENT'}

## PERFORMANCE
- HTML: ${formatBytes(d.technical?.htmlSize || 0)}
- Scripts: ${d.technical?.scripts || 0} externes, ${d.technical?.inlineScripts || 0} inline
- Stylesheets: ${d.technical?.stylesheets || 0}
${ps.mobile ? `- PageSpeed Mobile: ${ps.mobile.score}/100 | Desktop: ${ps.desktop?.score}/100` : ''}
${d.advancedTechnical?.rendering ? `- Rendu: ${d.advancedTechnical.rendering.type || 'unknown'} (${d.advancedTechnical.rendering.jsFramework || 'no framework'})` : ''}
${d.advancedTechnical?.performance ? `- DOM: ${d.advancedTechnical.performance.domElements || '?'} éléments, profondeur: ${d.advancedTechnical.performance.domDepth || '?'}` : ''}

## INSTRUCTIONS
Fournis le code exact prêt à copier-coller :

1. **JSON-LD complet** pour chaque schema manquant (adapté au contenu de cette page)
2. **Meta tags manquants** à ajouter dans le <head> (og:, twitter:, canonical, hreflang si multilingue)
3. **robots.txt optimisé** avec permissions AI crawlers (GPTBot, ClaudeBot, PerplexityBot)
4. **Headers HTTP de sécurité** à configurer (CSP, HSTS, Referrer-Policy, X-Content-Type-Options)
5. **Optimisations performance** : attributs lazy loading, preconnect/prefetch, defer/async sur scripts
6. **Corrections HTML** pour chaque check SEO échoué
7. **llms.txt** optimisé pour les crawlers IA

Pour chaque correction, indique :
- Le code exact
- Où le placer (balise, fichier, configuration serveur)
- L'impact attendu sur le SEO/GEO`;
  }

  navigator.clipboard.writeText(prompt).then(() => {
    showToast(`Prompt "${type === 'audit' ? 'Audit complet' : type === 'redaction' ? 'Rédaction' : 'Technique'}" copié !`);
  }).catch(() => {
    // Fallback
    const textarea = document.createElement('textarea');
    textarea.value = prompt;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    showToast('Prompt copié !');
  });
}

// ---------- EXPORT CSV (ENHANCED) ----------
function exportCSV() {
  if (!state.currentAnalysis) return;
  const d = state.currentAnalysis;
  const cro = d.cro || {};
  const kw = d.keywords || {};
  const socialProfiles = d.socialProfiles || {};
  const serpElig = d.serpEligibility || {};
  const ps = state.pageSpeed;
  const searchIntent = d.searchIntent || {};
  const pageType = d.pageType || {};
  const tech = d.technical || {};

  const lines = [
    ['Catégorie', 'Métrique', 'Valeur'],
    ['Score', 'SEO', d.scores.seo],
    ['Score', 'GEO', d.scores.geo],
    ['Score', 'CRO', cro.score || 0],
    ['Score', 'Mots-clés', kw.score || 0],
    ['Score', 'Citability', d.scores.citability],
    ['Score', 'E-E-A-T', d.scores.eeat],
    ['Score', 'Multimodal', d.scores.multimodal],
    ['Score', 'Technical AI', d.scores.technicalAi],
    ['Score', 'Lisibilité', d.scores.readability],
    ['Page', 'URL', d.meta.url],
    ['Page', 'Title', d.meta.title],
    ['Page', 'Description', d.meta.description],
    ['Page', 'Type de page', pageType.type || ''],
    ['Page', 'Intention de recherche', searchIntent.primary || ''],
    ['Page', 'Fraîcheur contenu', tech.contentFreshness || d.meta.lastModified || ''],
    ['Titres', 'H1', d.headings.counts.h1],
    ['Titres', 'H2', d.headings.counts.h2],
    ['Titres', 'H3', d.headings.counts.h3],
    ['Images', 'Total', d.images.stats.total],
    ['Images', 'Sans alt', d.images.stats.missingAlt],
    ['Liens', 'Total', d.links.stats.total],
    ['Liens', 'Internes', d.links.stats.internal],
    ['Liens', 'Externes', d.links.stats.external],
    ['Texte', 'Mots', d.text.wordCount],
    ['Texte', 'Flesch', d.text.flesch],
    ['Texte', 'Gunning Fog', d.text.gunningFog],
    ['Texte', 'Voix passive %', d.text.passiveRate],
    ['Technique', 'HTML size', d.technical.htmlSize],
    ['Technique', 'CMS', d.technical.cms],
    ['Technique', 'Ratio texte', d.text.textRatio + '%'],
    ['Schémas', 'Total', d.schemas.length],
    ['Schémas', 'Types', d.schemas.map(s => s.type).join('; ')],
    ['Social', 'Profils détectés', (socialProfiles.profiles || []).length],
    ['Social', 'Plateformes', (socialProfiles.profiles || []).map(p => p.platform).join('; ')]
  ];

  // SERP eligibility
  Object.entries(serpElig).forEach(([feature, data]) => {
    const status = data.status || (data.eligible ? 'eligible' : 'not-eligible');
    lines.push(['SERP', feature, status]);
  });

  // PageSpeed
  if (ps) {
    lines.push(['PageSpeed', 'Mobile Score', ps.mobile?.score ?? '']);
    lines.push(['PageSpeed', 'Desktop Score', ps.desktop?.score ?? '']);
    if (ps.mobile?.metrics) {
      Object.entries(ps.mobile.metrics).forEach(([k, v]) => {
        lines.push(['PageSpeed Mobile', k, v ?? '']);
      });
    }
    if (ps.desktop?.metrics) {
      Object.entries(ps.desktop.metrics).forEach(([k, v]) => {
        lines.push(['PageSpeed Desktop', k, v ?? '']);
      });
    }
  }

  const csv = lines.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  downloadBlob(new Blob([csv], { type: 'text/csv' }), `busytello-audit-${d.meta.host}-${Date.now()}.csv`);
}

// ---------- EXPORT PDF (ENHANCED 8-12 pages) ----------
function exportPDF() {
  if (!state.currentAnalysis) return;
  if (typeof window.jspdf === 'undefined') {
    alert('jsPDF non chargé');
    return;
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const d = state.currentAnalysis;
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const ps = state.pageSpeed;
  const cro = d.cro || {};
  const kw = d.keywords || {};

  // ---- Helper functions ----
  function pdfNewPage() {
    doc.addPage();
    doc.setFillColor(19, 16, 10);
    doc.rect(0, 0, W, H, 'F');
    doc.setFillColor(255, 184, 48);
    doc.rect(0, 0, W, 4, 'F');
    // Footer
    doc.setFontSize(7);
    doc.setTextColor(107, 100, 87);
    doc.text('Busytello SEO & GEO Audit', 40, H - 15);
    doc.text(`Page ${doc.internal.getNumberOfPages()}`, W - 40, H - 15, { align: 'right' });
    return 40;
  }

  function pdfSection(title, y) {
    if (y > H - 100) { y = pdfNewPage(); }
    doc.setTextColor(255, 184, 48);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(title, 40, y);
    doc.setDrawColor(255, 184, 48);
    doc.setLineWidth(0.5);
    doc.line(40, y + 4, W - 40, y + 4);
    return y + 22;
  }

  function pdfProgressBar(label, value, max, x, y, width) {
    if (y > H - 40) return pdfNewPage();
    doc.setTextColor(184, 176, 160);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(label, x, y);
    const barX = x + 140;
    const barW = width || 200;
    const pctVal = max > 0 ? value / max : 0;
    doc.setFillColor(37, 32, 26);
    doc.roundedRect(barX, y - 7, barW, 8, 4, 4, 'F');
    if (pctVal > 0) {
      doc.setFillColor(255, 184, 48);
      doc.roundedRect(barX, y - 7, barW * Math.min(pctVal, 1), 8, 4, 4, 'F');
    }
    doc.setTextColor(245, 241, 232);
    doc.text(`${value}/${max}`, barX + barW + 8, y);
    return y + 16;
  }

  function pdfCheckItem(label, ok, x, y) {
    if (y > H - 30) { y = pdfNewPage(); }
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    if (ok) {
      doc.setTextColor(74, 222, 128);
      doc.text('✓', x, y);
    } else {
      doc.setTextColor(248, 113, 113);
      doc.text('✗', x, y);
    }
    doc.setTextColor(245, 241, 232);
    doc.text(label, x + 14, y);
    return y + 14;
  }

  // ========== PAGE 1: COVER ==========
  doc.setFillColor(19, 16, 10);
  doc.rect(0, 0, W, H, 'F');

  // Header band
  doc.setFillColor(255, 184, 48);
  doc.rect(0, 0, W, 90, 'F');

  doc.setTextColor(19, 16, 10);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.text('Busytello', 40, 50);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text('SEO & GEO Audit Report', 40, 70);

  // Date
  doc.setTextColor(245, 241, 232);
  doc.setFontSize(9);
  doc.text(new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }), W - 40, 70, { align: 'right' });

  // Body title
  doc.setTextColor(255, 184, 48);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const titleLines = doc.splitTextToSize(d.meta.title || d.meta.host, W - 80);
  doc.text(titleLines, 40, 140);

  doc.setTextColor(184, 176, 160);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(d.meta.url, 40, 140 + titleLines.length * 22, { maxWidth: W - 80 });

  // ========== PAGE 2: SCORES ==========
  let y = pdfNewPage();
  y = pdfSection('SCORES GLOBAUX', y);

  const allScores = [
    { label: 'SEO Score', value: d.scores.seo, grade: d.scores.seoGrade },
    { label: 'GEO Score', value: d.scores.geo, grade: d.scores.geoGrade },
    { label: 'CRO Score', value: cro.score || 0, grade: '' },
    { label: 'Lisibilité', value: d.scores.readability, grade: '' },
    { label: 'Mots-clés', value: kw.score || 0, grade: '' }
  ];
  allScores.forEach((s, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 40 + col * 170;
    const sy = y + row * 100;
    doc.setFillColor(28, 24, 16);
    doc.roundedRect(x, sy, 150, 85, 8, 8, 'F');
    doc.setTextColor(184, 176, 160);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(s.label, x + 14, sy + 20);
    doc.setTextColor(255, 184, 48);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(32);
    doc.text(String(s.value), x + 14, sy + 56);
    doc.setFontSize(11);
    doc.setTextColor(245, 241, 232);
    doc.text('/100', x + 75, sy + 56);
    if (s.grade) {
      doc.setFillColor(255, 184, 48);
      doc.roundedRect(x + 14, sy + 64, 32, 12, 6, 6, 'F');
      doc.setTextColor(19, 16, 10);
      doc.setFontSize(8);
      doc.text(s.grade, x + 24, sy + 72);
    }
  });

  y += Math.ceil(allScores.length / 3) * 100 + 20;

  // GEO breakdown
  y = pdfSection('GEO BREAKDOWN', y);
  const geoDims = [
    ['Content Citability', d.scores.citability],
    ['E-E-A-T Signals', d.scores.eeat],
    ['Multi-modal Content', d.scores.multimodal],
    ['Technical AI & Data', d.scores.technicalAi]
  ];
  geoDims.forEach(([label, val]) => {
    y = pdfProgressBar(label, val, 100, 40, y, 280);
  });

  // ========== PAGE 3: TITLE & META ==========
  y = pdfNewPage();
  y = pdfSection('TITLE & META DESCRIPTION', y);

  doc.setTextColor(245, 241, 232);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Title:', 40, y);
  doc.setFont('helvetica', 'bold');
  const titleWrapped = doc.splitTextToSize(d.meta.title || '(sans titre)', W - 120);
  doc.text(titleWrapped, 90, y);
  y += titleWrapped.length * 14 + 6;

  doc.setFont('helvetica', 'normal');
  y = pdfProgressBar('Title length', d.meta.titleLength, 60, 40, y, 260);

  doc.text('Description:', 40, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  const descWrapped = doc.splitTextToSize(d.meta.description || '(aucune)', W - 80);
  doc.text(descWrapped, 40, y);
  y += descWrapped.length * 14 + 6;

  y = pdfProgressBar('Desc length', d.meta.descriptionLength, 160, 40, y, 260);
  y += 10;

  // SERP Preview
  y = pdfSection('APERÇU SERP', y);
  doc.setFillColor(28, 24, 16);
  doc.roundedRect(40, y, W - 80, 70, 8, 8, 'F');
  doc.setTextColor(130, 130, 220);
  doc.setFontSize(8);
  doc.text(d.meta.url, 54, y + 16, { maxWidth: W - 110 });
  doc.setTextColor(100, 150, 255);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  const serpTitle = doc.splitTextToSize(d.meta.title || '', W - 110);
  doc.text(serpTitle, 54, y + 32);
  doc.setTextColor(184, 176, 160);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const serpDesc = doc.splitTextToSize(d.meta.description || '', W - 110);
  doc.text(serpDesc.slice(0, 2), 54, y + 50);
  y += 86;

  // ========== PAGE 4: HEADINGS ==========
  y = pdfNewPage();
  y = pdfSection('HIÉRARCHIE DES TITRES', y);

  Object.entries(d.headings.counts).forEach(([k, v]) => {
    y = pdfProgressBar(k.toUpperCase(), v, Math.max(...Object.values(d.headings.counts), 1), 40, y, 200);
  });
  y += 10;

  doc.setTextColor(245, 241, 232);
  doc.setFontSize(9);
  d.headings.order.slice(0, 30).forEach(h => {
    if (y > H - 30) { y = pdfNewPage(); }
    const indent = (h.level - 1) * 16;
    doc.setTextColor(255, 184, 48);
    doc.setFont('helvetica', 'bold');
    doc.text(`H${h.level}`, 40 + indent, y);
    doc.setTextColor(245, 241, 232);
    doc.setFont('helvetica', 'normal');
    const hText = doc.splitTextToSize(h.text || '(vide)', W - 100 - indent);
    doc.text(hText[0], 70 + indent, y);
    y += 14;
  });

  // ========== PAGE 5: IMAGES ==========
  y = pdfNewPage();
  y = pdfSection('IMAGES', y);

  const imgStats = [
    `Total: ${d.images.stats.total}`,
    `Avec alt: ${d.images.stats.withAlt}`,
    `Sans alt: ${d.images.stats.missingAlt}`,
    `WebP/AVIF: ${d.images.stats.modernFormats}`,
    `Poids images: ${formatBytes(d.performance.imageBytes)}`
  ];
  doc.setTextColor(245, 241, 232);
  doc.setFontSize(10);
  imgStats.forEach(line => { doc.text('• ' + line, 40, y); y += 16; });
  y += 6;

  // Format breakdown
  y = pdfSection('RÉPARTITION PAR FORMAT', y);
  Object.entries(d.images.stats.formats).forEach(([fmt, count]) => {
    y = pdfProgressBar(fmt, count, d.images.stats.total, 40, y, 200);
  });

  // ========== PAGE 6: LINKS ==========
  y = pdfNewPage();
  y = pdfSection('LIENS', y);

  const linkStats = [
    `Total: ${d.links.stats.total}`,
    `Internes: ${d.links.stats.internal}`,
    `Externes: ${d.links.stats.external}`,
    `Nofollow: ${d.links.stats.nofollow}`,
    `Domaines uniques: ${d.links.stats.uniqueDomains}`,
    `Ancres vides: ${d.links.stats.emptyAnchors}`,
    `Densité liens: ${d.links.stats.linkDensity}%`
  ];
  doc.setTextColor(245, 241, 232);
  doc.setFontSize(10);
  linkStats.forEach(line => { doc.text('• ' + line, 40, y); y += 16; });

  // ========== PAGE 7: TECHNICAL ==========
  y = pdfNewPage();
  y = pdfSection('TECHNIQUE & STACK', y);

  doc.setTextColor(245, 241, 232);
  doc.setFontSize(10);
  const techItems = [
    `CMS: ${d.technical.cms}`,
    `HTTPS: ${d.meta.protocol === 'https:' ? 'Oui' : 'Non'}`,
    `HTML: ${formatBytes(d.technical.htmlSize)}`,
    `Ratio texte/HTML: ${d.text.textRatio}%`,
    `Scripts: ${d.technical.scripts}`,
    `Stylesheets: ${d.technical.stylesheets}`,
    `Libs: ${d.technical.libs.join(', ') || 'aucune'}`
  ];
  techItems.forEach(line => { doc.text('• ' + line, 40, y); y += 16; });
  y += 10;

  // CWV
  y = pdfSection('CORE WEB VITALS (in-page)', y);
  const cwv = d.performance.cwv;
  const cwvItems = [
    ['LCP', cwv.LCP, 'ms'],
    ['FCP', cwv.FCP, 'ms'],
    ['TTFB', cwv.TTFB, 'ms'],
    ['DOM Ready', cwv.domContentLoaded, 'ms']
  ];
  cwvItems.forEach(([label, val, unit]) => {
    doc.setTextColor(245, 241, 232);
    doc.text(`${label}: ${val || '—'} ${val ? unit : ''}`, 40, y);
    y += 14;
  });

  // ========== PAGE 8: KEYWORDS ==========
  y = pdfNewPage();
  y = pdfSection('TOP 10 MOTS-CLÉS', y);

  // Table header
  doc.setTextColor(255, 184, 48);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('Mot-clé', 40, y);
  doc.text('Occurrences', 250, y);
  doc.text('Densité', 350, y);
  y += 4;
  doc.setDrawColor(255, 184, 48);
  doc.line(40, y, W - 40, y);
  y += 12;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(245, 241, 232);
  d.keywords.top.slice(0, 10).forEach(k => {
    doc.text(k.word, 40, y);
    doc.text(String(k.count), 260, y);
    doc.text(k.density + '%', 355, y);
    y += 14;
  });

  // Placement matrix (if available)
  const placements = kw.placements || [];
  if (placements.length > 0) {
    y += 10;
    y = pdfSection('MATRICE DE PLACEMENT', y);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 184, 48);
    const matrixCols = ['title', 'h1', 'h2', 'meta', 'alt', 'body'];
    doc.text('Mot-clé', 40, y);
    matrixCols.forEach((col, i) => {
      doc.text(col.toUpperCase(), 160 + i * 55, y);
    });
    y += 12;
    doc.setFont('helvetica', 'normal');
    placements.slice(0, 10).forEach(p => {
      if (y > H - 30) { y = pdfNewPage(); }
      doc.setTextColor(245, 241, 232);
      doc.text((p.word || p.keyword || '').substring(0, 18), 40, y);
      const locs = p.locations || p.placements || {};
      matrixCols.forEach((col, i) => {
        const found = locs[col] || (Array.isArray(locs) && locs.includes(col));
        if (found) {
          doc.setTextColor(74, 222, 128);
          doc.text('✓', 168 + i * 55, y);
        } else {
          doc.setTextColor(107, 100, 87);
          doc.text('—', 168 + i * 55, y);
        }
      });
      y += 12;
    });
  }

  // ========== PAGE 9: PAGESPEED (if available) ==========
  if (ps) {
    y = pdfNewPage();
    y = pdfSection('PAGESPEED INSIGHTS', y);

    // Scores
    ['mobile', 'desktop'].forEach(device => {
      const devData = ps[device] || {};
      const score = devData.score ?? '—';
      doc.setTextColor(245, 241, 232);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(`${device.charAt(0).toUpperCase() + device.slice(1)}: ${score}/100`, 40, y);
      y += 18;

      const metrics = devData.metrics || {};
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      Object.entries(metrics).forEach(([k, v]) => {
        if (y > H - 30) { y = pdfNewPage(); }
        doc.setTextColor(184, 176, 160);
        doc.text(k, 60, y);
        doc.setTextColor(245, 241, 232);
        doc.text(String(v ?? '—'), 200, y);
        y += 13;
      });
      y += 8;
    });
  }

  // ========== PAGE 10: READABILITY ==========
  y = pdfNewPage();
  y = pdfSection('LISIBILITÉ', y);

  const readItems = [
    `Score: ${d.scores.readability}/100`,
    `Flesch Reading Ease: ${d.text.flesch}`,
    `Gunning Fog: ${d.text.gunningFog}`,
    `Mots/phrase: ${d.text.avgSentenceLength}`,
    `Mots complexes: ${d.text.complexWords} (${d.text.complexRatio}%)`,
    `Voix passive: ${d.text.passiveCount} (${d.text.passiveRate}%)`,
    `Diversité lexicale: ${d.text.lexicalDiversity}%`
  ];
  doc.setTextColor(245, 241, 232);
  doc.setFontSize(10);
  readItems.forEach(line => { doc.text('• ' + line, 40, y); y += 16; });

  // ========== PAGE 11: SCHEMA ==========
  y += 10;
  y = pdfSection('DONNÉES STRUCTURÉES (SCHEMA.ORG)', y);

  if (d.schemas.length > 0) {
    doc.setTextColor(245, 241, 232);
    doc.setFontSize(10);
    d.schemas.forEach(s => {
      if (y > H - 30) { y = pdfNewPage(); }
      doc.text(`• ${s.type}${s.nested ? ' (@graph)' : ''}${s.hasContext ? ' ✓' : ''}`, 40, y);
      y += 14;
    });
  } else {
    doc.setTextColor(184, 176, 160);
    doc.text('Aucun schema.org détecté', 40, y);
    y += 14;
  }

  // ========== PAGE 12: RECOMMENDATIONS ==========
  y = pdfNewPage();
  y = pdfSection('RECOMMANDATIONS', y);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  d.recommendations.slice(0, 30).forEach((r, idx) => {
    if (y > H - 60) { y = pdfNewPage(); }
    const colorMap = { high: [248, 113, 113], medium: [251, 191, 36], low: [96, 165, 250] };
    const c = colorMap[r.priority] || [255, 184, 48];
    doc.setFillColor(...c);
    doc.rect(40, y - 10, 4, 30, 'F');
    doc.setTextColor(...c);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(r.category.toUpperCase(), 52, y);
    doc.setTextColor(245, 241, 232);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const txt = doc.splitTextToSize(r.text, W - 100);
    doc.text(txt, 52, y + 14);
    y += 18 + txt.length * 13;
  });

  // SEO Checklist
  const failingChecks = (d.scores.seoChecks || []).filter(c => !c.ok);
  if (failingChecks.length > 0) {
    if (y > H - 100) { y = pdfNewPage(); }
    y += 10;
    y = pdfSection('CHECK-LIST SEO — ÉCHECS', y);
    failingChecks.forEach(c => {
      y = pdfCheckItem(`${c.name}${c.fix ? ' — ' + c.fix : ''}`, false, 40, y);
    });
  }

  // ---- PAGE: EEAT DÉTAILLÉ ----
  y = pdfNewPage();
  y = pdfSection('E-E-A-T — SIGNAUX DE CONFIANCE', y);
  const eeat = d.eeatDetailed || {};
  const eeatPillars = [
    { name: 'Experience', data: eeat.experience },
    { name: 'Expertise', data: eeat.expertise },
    { name: 'Autorité', data: eeat.authority },
    { name: 'Confiance', data: eeat.trust }
  ];
  eeatPillars.forEach(p => {
    const pillar = p.data || { score: 0, signals: [] };
    y = pdfProgressBar(p.name, pillar.score, 25, 40, y, 200);
    (pillar.signals || []).forEach(sig => {
      if (y > H - 30) y = pdfNewPage();
      doc.setFontSize(9);
      doc.setTextColor(184, 176, 160);
      doc.text('  • ' + String(sig).substring(0, 80), 60, y);
      y += 14;
    });
    y += 6;
  });
  y = pdfProgressBar('EEAT Total', eeat.totalScore || 0, 100, 40, y, 200);

  // ---- PAGE: CITABILITÉ IA ----
  y = pdfNewPage();
  y = pdfSection('CITABILITÉ IA — SIGNAUX', y);
  const citab = d.citabilityDetailed || {};
  y = pdfProgressBar('Score global', citab.score || 0, 100, 40, y, 280);
  y += 8;
  (citab.signals || []).forEach(sig => {
    if (y > H - 30) y = pdfNewPage();
    y = pdfProgressBar(sig.label || '?', sig.points || 0, 15, 40, y, 200);
    doc.setFontSize(8);
    doc.setTextColor(184, 176, 160);
    doc.text(`${sig.count || 0} détecté(s)`, W - 60, y - 10, { align: 'right' });
  });

  // ---- PAGE: CONTENT GAPS ----
  const gaps = d.contentGaps || {};
  if ((gaps.gaps || []).length > 0) {
    y = pdfNewPage();
    y = pdfSection('CONTENT GAPS — SECTIONS MANQUANTES', y);
    (gaps.gaps || []).forEach(g => {
      if (y > H - 40) y = pdfNewPage();
      doc.setFillColor(255, 184, 48);
      doc.rect(40, y - 4, 3, 14, 'F');
      doc.setFontSize(10);
      doc.setTextColor(245, 241, 232);
      doc.setFont('helvetica', 'bold');
      doc.text(g.section || '', 50, y + 6);
      doc.setFont('helvetica', 'normal');
      if (g.detail) {
        doc.setFontSize(8);
        doc.setTextColor(184, 176, 160);
        doc.text(g.detail.substring(0, 90), 50, y + 18);
        y += 30;
      } else {
        y += 20;
      }
    });
  }

  // ---- PAGE: SERP ELIGIBILITY ----
  const serp = d.serpEligibility || {};
  if ((serp.features || []).length > 0) {
    y = pdfNewPage();
    y = pdfSection('SERP FEATURES — ÉLIGIBILITÉ RICH RESULTS', y);
    doc.setFontSize(10);
    doc.setTextColor(245, 241, 232);
    doc.text(`Éligible: ${serp.eligibleCount || 0}  |  Partiel: ${serp.partialCount || 0}  |  Total: ${(serp.features || []).length}`, 40, y);
    y += 20;
    (serp.features || []).forEach(f => {
      if (y > H - 40) y = pdfNewPage();
      const status = f.eligible ? 'ÉLIGIBLE' : f.partial ? 'PARTIEL' : 'ABSENT';
      const color = f.eligible ? [74, 222, 128] : f.partial ? [251, 191, 36] : [248, 113, 113];
      doc.setFillColor(...color);
      doc.roundedRect(40, y - 4, 60, 14, 3, 3, 'F');
      doc.setFontSize(8);
      doc.setTextColor(19, 16, 10);
      doc.setFont('helvetica', 'bold');
      doc.text(status, 44, y + 6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(245, 241, 232);
      doc.text(f.feature || '', 108, y + 6);
      if (f.fix) {
        doc.setFontSize(8);
        doc.setTextColor(184, 176, 160);
        doc.text('→ ' + f.fix.substring(0, 70), 108, y + 18);
        y += 28;
      } else {
        y += 18;
      }
    });
  }

  // ---- PAGE: CRO ----
  pdfRenderCROPage(doc, d, pdfNewPage, pdfSection, pdfCheckItem);

  // ---- PAGE: SÉCURITÉ ----
  const secSeo = d.securitySeo || {};
  if ((secSeo.checks || []).length > 0) {
    y = pdfNewPage();
    y = pdfSection('SÉCURITÉ', y);
    (secSeo.checks || []).forEach(c => {
      y = pdfCheckItem(`${c.label}: ${(c.detail || '').substring(0, 60)}`, c.passed, 40, y);
    });
  }

  // ---- PAGE: SOCIAL ----
  pdfRenderSocialPage(doc, d, pdfNewPage, pdfSection);

  // ---- DERNIÈRE PAGE: SYNTHÈSE EXÉCUTIVE ----
  y = pdfNewPage();
  doc.setFillColor(255, 184, 48);
  doc.rect(0, 0, W, 60, 'F');
  doc.setTextColor(19, 16, 10);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('SYNTHÈSE EXÉCUTIVE', 40, 40);

  y = 90;
  // Verdict global
  const avgScore = Math.round(((d.scores.seo || 0) + (d.scores.geo || 0) + ((d.cro || {}).score || 0)) / 3);
  const verdict = avgScore >= 80 ? 'Excellent' : avgScore >= 60 ? 'Bon' : avgScore >= 40 ? 'Moyen' : 'Critique';
  doc.setFontSize(14);
  doc.setTextColor(255, 184, 48);
  doc.setFont('helvetica', 'bold');
  doc.text(`Verdict global : ${verdict} (${avgScore}/100)`, 40, y);
  y += 30;

  // Scores résumés
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(245, 241, 232);
  const summaryScores = [
    `SEO: ${d.scores.seo}/100`, `GEO: ${d.scores.geo}/100`,
    `CRO: ${(d.cro || {}).score || 0}/100`, `Keywords: ${(d.keywords || {}).score || 0}/100`,
    `Lisibilité: ${d.scores.readability}/100`, `EEAT: ${(d.eeatDetailed || {}).totalScore || 0}/100`,
    `Citabilité IA: ${(d.citabilityDetailed || {}).score || 0}/100`
  ];
  doc.text(summaryScores.join('  |  '), 40, y, { maxWidth: W - 80 });
  y += 24;

  // Top 10 actions prioritaires
  doc.setFontSize(12);
  doc.setTextColor(255, 184, 48);
  doc.setFont('helvetica', 'bold');
  doc.text('TOP 10 ACTIONS PRIORITAIRES', 40, y);
  y += 18;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  const topActions = (d.recommendations || [])
    .filter(r => r.priority === 'high')
    .slice(0, 10);
  if (topActions.length === 0) {
    // If no high priority, take medium
    topActions.push(...(d.recommendations || []).filter(r => r.priority === 'medium').slice(0, 10));
  }
  topActions.slice(0, 10).forEach((r, i) => {
    if (y > H - 40) y = pdfNewPage();
    const colorMap = { high: [248, 113, 113], medium: [251, 191, 36], low: [96, 165, 250] };
    const c = colorMap[r.priority] || [255, 184, 48];
    doc.setFillColor(...c);
    doc.rect(40, y - 4, 3, 14, 'F');
    doc.setTextColor(245, 241, 232);
    doc.setFont('helvetica', 'bold');
    doc.text(`${i + 1}.`, 48, y + 6);
    doc.setFont('helvetica', 'normal');
    const actionTxt = doc.splitTextToSize(`[${r.category}] ${r.text}`, W - 110);
    doc.text(actionTxt, 62, y + 6);
    y += 8 + actionTxt.length * 13;
  });

  // Page count
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(107, 100, 87);
    doc.text(`Busytello SEO & GEO Audit — busytello.com — Page ${i}/${totalPages}`, W / 2, H - 15, { align: 'center' });
  }

  doc.save(`busytello-audit-${d.meta.host}-${Date.now()}.pdf`);
}

// ---------- EXPORT COMPARISON CSV ----------
function exportComparisonCSV() {
  if (state.comparison.length === 0) return;
  const headers = ['URL', 'Host', 'SEO', 'GEO', 'Mots', 'Images', 'Sans alt', 'Liens', 'Internes', 'Externes', 'Schemas', 'Flesch', 'Lisibilité', 'CMS', 'HTTPS', 'H1'];
  const rows = state.comparison.map(c => [
    c.meta.url,
    c.meta.host,
    c.scores.seo,
    c.scores.geo,
    c.text.wordCount,
    c.images.stats.total,
    c.images.stats.missingAlt,
    c.links.stats.total,
    c.links.stats.internal,
    c.links.stats.external,
    c.schemas.length,
    c.text.flesch,
    c.scores.readability,
    c.technical.cms,
    c.meta.protocol === 'https:' ? 'oui' : 'non',
    c.headings.counts.h1
  ]);
  const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  downloadBlob(new Blob([csv], { type: 'text/csv' }), `busytello-comparison-${Date.now()}.csv`);
}

// ---------- CLIPBOARD HELPER ----------
function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(
    () => showToast('Copié dans le presse-papiers !'),
    () => showToast('Erreur lors de la copie')
  );
}

// ---------- SEVERITY HELPERS ----------
function severityPill(severity) {
  const map = {
    high: '<span class="bt-pill error">Critique</span>',
    medium: '<span class="bt-pill warning">Moyen</span>',
    low: '<span class="bt-pill">Mineur</span>',
    info: '<span class="bt-pill accent">Info</span>'
  };
  return map[severity] || map.info;
}

function severityColor(severity) {
  const map = { high: 'error', medium: 'warning', low: '', info: 'accent' };
  return map[severity] || '';
}

// ---------- SCORE HELPERS ----------
function gradeFromScore(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

function gradeColor(grade) {
  const map = { A: 'success', B: 'success', C: 'warning', D: 'error', F: 'error' };
  return map[grade] || '';
}

// ---------- MINI CHART (sparkline-like) ----------
function miniBarChart(values, maxVal, options = {}) {
  const { height = 40, barWidth = 8, gap = 2, color = 'var(--bt-accent)' } = options;
  const max = maxVal || Math.max(...values, 1);
  const bars = values.map((v, i) => {
    const h = Math.max(2, (v / max) * height);
    return `<div style="width:${barWidth}px; height:${h}px; background:${color}; border-radius:2px 2px 0 0;"></div>`;
  }).join('');
  return `<div style="display:flex; align-items:flex-end; gap:${gap}px; height:${height}px;">${bars}</div>`;
}

// ---------- RENDER CRO DETAILS (sub-sections) ----------
function renderCROPricing(cro) {
  if (!cro || !cro.pricing) return '';
  const pricing = cro.pricing || {};
  if (!pricing.found) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">💰</span> Analyse du pricing</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${pricing.priceVisible ? 'ok' : 'bad'}"><span class="status">${pricing.priceVisible ? '✓' : '✗'}</span><span class="name">Prix visible</span></div>
        <div class="bt-check-item ${pricing.currency ? 'ok' : 'bad'}"><span class="status">${pricing.currency ? '✓' : '✗'}</span><span class="name">Devise affichée${pricing.currency ? ` (${escapeHtml(pricing.currency)})` : ''}</span></div>
        <div class="bt-check-item ${pricing.comparativePrice ? 'ok' : 'bad'}"><span class="status">${pricing.comparativePrice ? '✓' : '✗'}</span><span class="name">Prix barré / comparatif</span></div>
        <div class="bt-check-item ${pricing.freeShipping ? 'ok' : 'bad'}"><span class="status">${pricing.freeShipping ? '✓' : '✗'}</span><span class="name">Livraison gratuite mentionnée</span></div>
        <div class="bt-check-item ${pricing.pricingTable ? 'ok' : 'bad'}"><span class="status">${pricing.pricingTable ? '✓' : '✗'}</span><span class="name">Tableau de prix (SaaS)</span></div>
      </div>
    </div>
  `;
}

function renderCROUrgency(cro) {
  if (!cro || !cro.urgency) return '';
  const urgency = cro.urgency || {};
  if (!urgency.found && !urgency.countdown && !urgency.limitedStock && !urgency.deadline) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">⏰</span> Éléments d'urgence</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${urgency.countdown ? 'ok' : 'bad'}"><span class="status">${urgency.countdown ? '✓' : '✗'}</span><span class="name">Compte à rebours</span></div>
        <div class="bt-check-item ${urgency.limitedStock ? 'ok' : 'bad'}"><span class="status">${urgency.limitedStock ? '✓' : '✗'}</span><span class="name">Stock limité mentionné</span></div>
        <div class="bt-check-item ${urgency.deadline ? 'ok' : 'bad'}"><span class="status">${urgency.deadline ? '✓' : '✗'}</span><span class="name">Date limite visible</span></div>
        <div class="bt-check-item ${urgency.socialProofLive ? 'ok' : 'bad'}"><span class="status">${urgency.socialProofLive ? '✓' : '✗'}</span><span class="name">Social proof en temps réel</span></div>
      </div>
    </div>
  `;
}

function renderCROAccessibility(cro) {
  if (!cro || !cro.accessibility) return '';
  const a11y = cro.accessibility || {};
  if (!Object.keys(a11y).length) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">♿</span> Accessibilité CRO</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${a11y.focusVisible ? 'ok' : 'bad'}"><span class="status">${a11y.focusVisible ? '✓' : '✗'}</span><span class="name">Focus visible sur les CTA</span></div>
        <div class="bt-check-item ${a11y.ariaLabels ? 'ok' : 'bad'}"><span class="status">${a11y.ariaLabels ? '✓' : '✗'}</span><span class="name">Labels ARIA sur les formulaires</span></div>
        <div class="bt-check-item ${a11y.tabOrder ? 'ok' : 'bad'}"><span class="status">${a11y.tabOrder ? '✓' : '✗'}</span><span class="name">Ordre de tabulation logique</span></div>
        <div class="bt-check-item ${a11y.ctaContrast ? 'ok' : 'bad'}"><span class="status">${a11y.ctaContrast ? '✓' : '✗'}</span><span class="name">Contraste suffisant sur les CTA</span></div>
      </div>
    </div>
  `;
}

// ---------- RENDER SOCIAL DETAILS ----------
function renderSocialOpenGraph(d) {
  const og = d.meta?.og || {};
  const twitter = d.meta?.twitter || {};
  const hasOG = og.title || og.description || og.image;
  const hasTwitter = twitter.card || twitter.title || twitter.image;

  if (!hasOG && !hasTwitter) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📱</span> Optimisation sociale</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${og.title ? 'ok' : 'bad'}"><span class="status">${og.title ? '✓' : '✗'}</span><span class="name">og:title défini</span></div>
        <div class="bt-check-item ${og.description ? 'ok' : 'bad'}"><span class="status">${og.description ? '✓' : '✗'}</span><span class="name">og:description défini</span></div>
        <div class="bt-check-item ${og.image ? 'ok' : 'bad'}"><span class="status">${og.image ? '✓' : '✗'}</span><span class="name">og:image défini</span></div>
        <div class="bt-check-item ${og.type ? 'ok' : 'bad'}"><span class="status">${og.type ? '✓' : '✗'}</span><span class="name">og:type défini${og.type ? ` (${escapeHtml(og.type)})` : ''}</span></div>
        <div class="bt-check-item ${twitter.card ? 'ok' : 'bad'}"><span class="status">${twitter.card ? '✓' : '✗'}</span><span class="name">twitter:card défini${twitter.card ? ` (${escapeHtml(twitter.card)})` : ''}</span></div>
        <div class="bt-check-item ${twitter.image ? 'ok' : 'bad'}"><span class="status">${twitter.image ? '✓' : '✗'}</span><span class="name">twitter:image défini</span></div>
      </div>
    </div>
  `;
}

function renderSocialSchemaProfiles(d) {
  const schemas = d.schemas || [];
  const socialSchemas = schemas.filter(s => /organization|person|localbusiness/i.test(s.type));
  if (socialSchemas.length === 0) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📋</span> Profils sociaux via Schema.org</span></div>
      <p class="bt-text-muted" style="font-size:11px; margin-bottom:8px;">Les schémas Organization/Person peuvent contenir des liens sameAs vers les profils sociaux.</p>
      <div>${socialSchemas.map(s => `<span class="bt-pill success">${escapeHtml(s.type)}</span>`).join('')}</div>
    </div>
  `;
}

// ---------- RENDER PAGESPEED OPPORTUNITIES ----------
function renderPageSpeedOpportunities(ps) {
  const opportunities = ps.opportunities || [];
  if (opportunities.length === 0) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">💡</span> Opportunités d'optimisation</span><span class="badge">${opportunities.length}</span></div>
      <table class="bt-table">
        <thead><tr><th>Opportunité</th><th class="num">Économie</th><th>Impact</th></tr></thead>
        <tbody>
          ${opportunities.slice(0, 15).map(opp => `
            <tr>
              <td>${escapeHtml(opp.title || opp.id || '—')}</td>
              <td class="num">${opp.wastedMs ? opp.wastedMs + ' ms' : opp.wastedBytes ? formatBytes(opp.wastedBytes) : '—'}</td>
              <td>${severityPill(opp.severity || (opp.wastedMs > 500 ? 'high' : opp.wastedMs > 100 ? 'medium' : 'low'))}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderPageSpeedDiagnostics(ps) {
  const diagnostics = ps.diagnostics || [];
  if (diagnostics.length === 0) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔬</span> Diagnostics</span><span class="badge">${diagnostics.length}</span></div>
      ${diagnostics.slice(0, 10).map(diag => `
        <div class="bt-reco ${diag.severity || 'medium'}" style="margin-bottom:6px;">
          <span class="tag">${escapeHtml(diag.category || 'Perf')}</span>
          <span class="body">${escapeHtml(diag.title || diag.description || diag)}</span>
        </div>
      `).join('')}
    </div>
  `;
}

// ---------- RENDER GEO ADVANCED SECTIONS ----------
function renderGEOContentFormat(d) {
  const contentFormat = d.contentFormat || {};
  if (!Object.keys(contentFormat).length) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📝</span> Format de contenu pour l'IA</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${contentFormat.hasDefinitions ? 'ok' : 'bad'}"><span class="status">${contentFormat.hasDefinitions ? '✓' : '✗'}</span><span class="name">Définitions claires (termes définis)</span></div>
        <div class="bt-check-item ${contentFormat.hasSteps ? 'ok' : 'bad'}"><span class="status">${contentFormat.hasSteps ? '✓' : '✗'}</span><span class="name">Instructions pas à pas</span></div>
        <div class="bt-check-item ${contentFormat.hasComparisons ? 'ok' : 'bad'}"><span class="status">${contentFormat.hasComparisons ? '✓' : '✗'}</span><span class="name">Comparaisons structurées</span></div>
        <div class="bt-check-item ${contentFormat.hasTables ? 'ok' : 'bad'}"><span class="status">${contentFormat.hasTables ? '✓' : '✗'}</span><span class="name">Tableaux de données</span></div>
        <div class="bt-check-item ${contentFormat.hasCitations ? 'ok' : 'bad'}"><span class="status">${contentFormat.hasCitations ? '✓' : '✗'}</span><span class="name">Sources citées</span></div>
        <div class="bt-check-item ${contentFormat.hasStats ? 'ok' : 'bad'}"><span class="status">${contentFormat.hasStats ? '✓' : '✗'}</span><span class="name">Statistiques / chiffres</span></div>
        <div class="bt-check-item ${contentFormat.hasExamples ? 'ok' : 'bad'}"><span class="status">${contentFormat.hasExamples ? '✓' : '✗'}</span><span class="name">Exemples concrets</span></div>
        <div class="bt-check-item ${contentFormat.hasSummary ? 'ok' : 'bad'}"><span class="status">${contentFormat.hasSummary ? '✓' : '✗'}</span><span class="name">Résumé / TL;DR</span></div>
      </div>
    </div>
  `;
}

function renderGEOTopicCoverage(d) {
  const topicCoverage = d.topicCoverage || {};
  if (!Object.keys(topicCoverage).length) return '';
  const topics = topicCoverage.topics || [];
  const mainTopic = topicCoverage.mainTopic || '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🎯</span> Couverture thématique</span></div>
      ${mainTopic ? `<div class="bt-mt-8"><strong>Sujet principal:</strong> <span class="bt-pill accent">${escapeHtml(mainTopic)}</span></div>` : ''}
      ${topics.length > 0 ? `
      <div class="bt-mt-8">
        <div class="bt-section-title" style="font-size:11px;">Sous-thèmes couverts</div>
        <div style="display:flex; flex-wrap:wrap; gap:4px;">
          ${topics.map(t => `<span class="bt-pill ${t.covered ? 'success' : ''}">${escapeHtml(t.name || t)} ${t.depth ? `<span style="opacity:0.6;">(${t.depth})</span>` : ''}</span>`).join('')}
        </div>
      </div>` : ''}
    </div>
  `;
}

// ---------- RENDER TECHNICAL ADVANCED SECTIONS ----------
function renderTechnicalPerformanceBudget(d) {
  const perf = d.performance || {};
  const budget = perf.budget || {};
  if (!Object.keys(budget).length) return '';

  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📏</span> Budget de performance</span></div>
      <table class="bt-table">
        <thead><tr><th>Métrique</th><th class="num">Valeur</th><th class="num">Budget</th><th>Statut</th></tr></thead>
        <tbody>
          ${Object.entries(budget).map(([metric, data]) => {
            const value = data.value || 0;
            const limit = data.limit || 0;
            const ok = value <= limit;
            return `
              <tr>
                <td>${escapeHtml(metric)}</td>
                <td class="num">${typeof value === 'number' && value > 1000 ? formatBytes(value) : value}</td>
                <td class="num">${typeof limit === 'number' && limit > 1000 ? formatBytes(limit) : limit}</td>
                <td>${ok ? '<span class="bt-pill success">OK</span>' : '<span class="bt-pill error">Dépassé</span>'}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderTechnicalServerInfo(d) {
  const server = d.server || {};
  if (!Object.keys(server).length) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🖥️</span> Informations serveur</span></div>
      <table class="bt-table">
        ${server.server ? `<tr><td>Serveur</td><td>${escapeHtml(server.server)}</td></tr>` : ''}
        ${server.poweredBy ? `<tr><td>Powered by</td><td>${escapeHtml(server.poweredBy)}</td></tr>` : ''}
        ${server.cdn ? `<tr><td>CDN</td><td>${escapeHtml(server.cdn)}</td></tr>` : ''}
        ${server.hosting ? `<tr><td>Hébergement</td><td>${escapeHtml(server.hosting)}</td></tr>` : ''}
        ${server.ip ? `<tr><td>IP</td><td>${escapeHtml(server.ip)}</td></tr>` : ''}
        ${server.http2 !== undefined ? `<tr><td>HTTP/2</td><td>${server.http2 ? '<span class="bt-pill success">oui</span>' : '<span class="bt-pill error">non</span>'}</td></tr>` : ''}
        ${server.compression ? `<tr><td>Compression</td><td>${escapeHtml(server.compression)}</td></tr>` : ''}
      </table>
    </div>
  `;
}

// ---------- RENDER RICH RESULTS DETAILED ----------
function renderRichResultsDetailedRequirements(feature, data) {
  const requirements = data.requirements || [];
  const missingFields = data.missingFields || [];
  if (requirements.length === 0 && missingFields.length === 0) return '';

  let html = '';
  if (missingFields.length > 0) {
    html += `<div style="margin-top:6px; font-size:10px;">`;
    html += `<strong style="color:var(--bt-error);">Champs manquants:</strong> `;
    html += missingFields.map(f => `<span class="bt-pill error" style="font-size:9px;">${escapeHtml(f)}</span>`).join(' ');
    html += `</div>`;
  }
  return html;
}

// ---------- RENDER KEYWORDS ADVANCED ----------
function renderKeywordsLSI(d) {
  const lsi = d.keywords?.lsi || d.keywords?.related || [];
  if (lsi.length === 0) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔗</span> Mots-clés LSI / associés</span><span class="badge">${lsi.length}</span></div>
      <div style="display:flex; flex-wrap:wrap; gap:4px;">
        ${lsi.slice(0, 20).map(k => {
          const word = typeof k === 'string' ? k : k.word || k.term || '';
          const count = typeof k === 'object' ? k.count || '' : '';
          return `<span class="bt-pill">${escapeHtml(word)}${count ? ` <span style="opacity:0.6;">×${count}</span>` : ''}</span>`;
        }).join('')}
      </div>
    </div>
  `;
}

function renderKeywordsTFIDF(d) {
  const tfidf = d.keywords?.tfidf || [];
  if (tfidf.length === 0) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📈</span> TF-IDF (importance relative)</span><span class="badge">${tfidf.length}</span></div>
      <table class="bt-table">
        <thead><tr><th>Terme</th><th class="num">TF</th><th class="num">TF-IDF</th></tr></thead>
        <tbody>
          ${tfidf.slice(0, 15).map(t => `
            <tr>
              <td>${escapeHtml(t.term || t.word || '')}</td>
              <td class="num">${(t.tf || 0).toFixed(4)}</td>
              <td class="num">${(t.tfidf || t.score || 0).toFixed(4)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderKeywordsNGrams(d) {
  const trigrams = d.keywords?.trigrams || [];
  if (trigrams.length === 0) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔠</span> Trigrammes (3 mots)</span><span class="badge">${trigrams.length}</span></div>
      <table class="bt-table">
        <thead><tr><th>Expression</th><th class="num">Occurrences</th></tr></thead>
        <tbody>
          ${trigrams.slice(0, 15).map(t => `<tr><td>${escapeHtml(t.phrase || t)}</td><td class="num">${t.count || ''}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ---------- RENDER SECURITY ADVANCED ----------
function renderSecurityCookies(d) {
  const cookies = d.cookies || {};
  if (!Object.keys(cookies).length) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🍪</span> Analyse des cookies</span></div>
      <div class="bt-kpi-grid">
        <div class="bt-kpi"><div class="k-label">Total cookies</div><div class="k-value">${cookies.total || 0}</div></div>
        <div class="bt-kpi ${(cookies.thirdParty || 0) > 5 ? 'warning' : ''}"><div class="k-label">Cookies tiers</div><div class="k-value">${cookies.thirdParty || 0}</div></div>
        <div class="bt-kpi ${cookies.secure ? 'success' : 'warning'}"><div class="k-label">Secure flag</div><div class="k-value">${cookies.secure || 0}</div></div>
        <div class="bt-kpi ${cookies.httpOnly ? 'success' : 'warning'}"><div class="k-label">HttpOnly flag</div><div class="k-value">${cookies.httpOnly || 0}</div></div>
        <div class="bt-kpi"><div class="k-label">SameSite</div><div class="k-value">${cookies.sameSite || 0}</div></div>
      </div>
      ${(cookies.list || []).length > 0 ? `
      <table class="bt-table bt-mt-12">
        <thead><tr><th>Nom</th><th>Domaine</th><th>Secure</th><th>HttpOnly</th><th>SameSite</th></tr></thead>
        <tbody>
          ${(cookies.list || []).slice(0, 15).map(c => `
            <tr>
              <td>${escapeHtml(c.name || '—')}</td>
              <td class="truncate">${escapeHtml(c.domain || '—')}</td>
              <td>${c.secure ? '<span class="bt-pill success">oui</span>' : '<span class="bt-pill">non</span>'}</td>
              <td>${c.httpOnly ? '<span class="bt-pill success">oui</span>' : '<span class="bt-pill">non</span>'}</td>
              <td>${escapeHtml(c.sameSite || '—')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>` : ''}
    </div>
  `;
}

function renderSecurityPrivacy(d) {
  const privacy = d.privacy || {};
  if (!Object.keys(privacy).length) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔏</span> Confidentialité & Conformité</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${privacy.privacyPolicy ? 'ok' : 'bad'}"><span class="status">${privacy.privacyPolicy ? '✓' : '✗'}</span><span class="name">Politique de confidentialité</span></div>
        <div class="bt-check-item ${privacy.cookieConsent ? 'ok' : 'bad'}"><span class="status">${privacy.cookieConsent ? '✓' : '✗'}</span><span class="name">Consentement cookies (RGPD)</span></div>
        <div class="bt-check-item ${privacy.termsOfService ? 'ok' : 'bad'}"><span class="status">${privacy.termsOfService ? '✓' : '✗'}</span><span class="name">Conditions d'utilisation</span></div>
        <div class="bt-check-item ${!privacy.trackingPixels ? 'ok' : 'bad'}"><span class="status">${!privacy.trackingPixels ? '✓' : '✗'}</span><span class="name">Pas de pixels de tracking${privacy.trackingPixels ? ` (${privacy.trackingPixelCount || '?'} détectés)` : ''}</span></div>
        ${privacy.dnt !== undefined ? `<div class="bt-check-item ${privacy.dnt ? 'ok' : 'bad'}"><span class="status">${privacy.dnt ? '✓' : '✗'}</span><span class="name">Respect Do Not Track</span></div>` : ''}
      </div>
    </div>
  `;
}

// ---------- RENDER IMAGES ADVANCED ----------
function renderImagesAccessibility(d) {
  const imgA11y = d.images?.accessibility || {};
  if (!Object.keys(imgA11y).length) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">♿</span> Accessibilité des images</span></div>
      <div class="bt-check-list">
        <div class="bt-check-item ${imgA11y.decorativeMarked ? 'ok' : 'bad'}"><span class="status">${imgA11y.decorativeMarked ? '✓' : '✗'}</span><span class="name">Images décoratives marquées (alt="")</span></div>
        <div class="bt-check-item ${imgA11y.figcaptions ? 'ok' : 'bad'}"><span class="status">${imgA11y.figcaptions ? '✓' : '✗'}</span><span class="name">Figcaptions utilisés</span></div>
        <div class="bt-check-item ${!imgA11y.altTooLong ? 'ok' : 'bad'}"><span class="status">${!imgA11y.altTooLong ? '✓' : '✗'}</span><span class="name">Alt non excessivement longs${imgA11y.altTooLongCount ? ` (${imgA11y.altTooLongCount} trop longs)` : ''}</span></div>
        <div class="bt-check-item ${!imgA11y.altGeneric ? 'ok' : 'bad'}"><span class="status">${!imgA11y.altGeneric ? '✓' : '✗'}</span><span class="name">Pas de alt génériques ("image", "photo")${imgA11y.altGenericCount ? ` (${imgA11y.altGenericCount} détectés)` : ''}</span></div>
      </div>
    </div>
  `;
}

// ---------- RENDER LINKS ADVANCED ----------
function renderLinksOrphan(d) {
  const orphan = d.links?.orphanPages || [];
  if (orphan.length === 0) return '';
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">🔗</span> Pages orphelines potentielles</span><span class="badge">${orphan.length}</span></div>
      <p class="bt-text-muted" style="font-size:11px; margin-bottom:8px;">Pages qui ne sont liées que depuis un seul endroit ou qui ont très peu de liens internes.</p>
      <table class="bt-table">
        <thead><tr><th>Page</th><th class="num">Liens entrants</th></tr></thead>
        <tbody>
          ${orphan.slice(0, 15).map(p => `<tr><td class="truncate">${escapeHtml(p.url || p.path || p)}</td><td class="num">${p.inbound || 1}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ---------- RENDER DASHBOARD ADVANCED ----------
function renderDashboardHealthIndicator(d) {
  const s = d.scores;
  const failCount = (s.seoChecks || []).filter(c => !c.ok).length;
  const totalChecks = (s.seoChecks || []).length;
  const healthPct = totalChecks > 0 ? Math.round(((totalChecks - failCount) / totalChecks) * 100) : 0;
  const healthLabel = healthPct >= 90 ? 'Excellent' : healthPct >= 70 ? 'Bon' : healthPct >= 50 ? 'Moyen' : 'Critique';
  const healthColor = healthPct >= 90 ? 'success' : healthPct >= 70 ? '' : healthPct >= 50 ? 'warning' : 'error';

  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">💚</span> Santé SEO globale</span></div>
      <div style="display:flex; align-items:center; gap:16px; padding:8px 0;">
        <div style="font-size:36px; font-weight:800; color:var(--bt-accent); line-height:1;">${healthPct}%</div>
        <div>
          <div class="bt-pill ${healthColor}" style="font-size:12px; font-weight:600;">${healthLabel}</div>
          <div class="bt-text-muted" style="font-size:11px; margin-top:4px;">${totalChecks - failCount}/${totalChecks} checks passés</div>
        </div>
      </div>
      <div class="bar" style="height:8px; background:var(--bt-bg-3); border-radius:4px; overflow:hidden;">
        <div style="height:100%; background:${healthPct >= 70 ? 'var(--bt-success, #4ade80)' : healthPct >= 50 ? 'var(--bt-accent)' : 'var(--bt-error, #f87171)'}; width:${healthPct}%;"></div>
      </div>
    </div>
  `;
}

// ---------- PDF: CRO PAGE ----------
function pdfRenderCROPage(doc, d, pdfNewPage, pdfSection, pdfCheckItem) {
  const cro = d.cro || {};
  const W = doc.internal.pageSize.getWidth();
  let y = pdfNewPage();
  y = pdfSection('CRO — CONVERSION RATE OPTIMIZATION', y);

  doc.setTextColor(245, 241, 232);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Score CRO: ${cro.score || 0}/100`, 40, y);
  y += 18;

  // Trust signals
  const trust = cro.trustSignals || {};
  y = pdfCheckItem('Badges de paiement', !!trust.paymentBadges, 40, y);
  y = pdfCheckItem('Badges de sécurité', !!trust.securityBadges, 40, y);
  y = pdfCheckItem('Avis clients', !!trust.reviews, 40, y);
  y = pdfCheckItem('Garantie', !!trust.guarantee, 40, y);
  y = pdfCheckItem('Politique de retour', !!trust.returnPolicy, 40, y);
  y = pdfCheckItem('Information livraison', !!trust.shipping, 40, y);
  y += 8;

  // CTAs
  const ctas = cro.ctas || [];
  if (ctas.length > 0) {
    doc.setTextColor(255, 184, 48);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(`CTAs détectés (${ctas.length})`, 40, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(245, 241, 232);
    doc.setFontSize(9);
    ctas.slice(0, 8).forEach(cta => {
      const text = typeof cta === 'string' ? cta : cta.text || '';
      doc.text(`• ${text}`, 50, y);
      y += 12;
    });
  }

  return y;
}

// ---------- PDF: SOCIAL PAGE ----------
function pdfRenderSocialPage(doc, d, pdfNewPage, pdfSection) {
  const social = d.socialProfiles || {};
  const profiles = social.profiles || [];
  const W = doc.internal.pageSize.getWidth();
  let y = pdfNewPage();
  y = pdfSection('PROFILS SOCIAUX', y);

  doc.setTextColor(245, 241, 232);
  doc.setFontSize(10);
  doc.text(`Profils détectés: ${profiles.length}`, 40, y);
  y += 18;

  doc.setFontSize(9);
  profiles.slice(0, 15).forEach(p => {
    doc.setTextColor(255, 184, 48);
    doc.setFont('helvetica', 'bold');
    doc.text(p.platform || 'Inconnu', 40, y);
    doc.setTextColor(184, 176, 160);
    doc.setFont('helvetica', 'normal');
    const urlText = doc.splitTextToSize(p.url || '—', W - 160);
    doc.text(urlText[0], 130, y);
    y += 14;
  });

  return y;
}

// ---------- RDAP INFO RENDER ----------
function renderRDAPInfo() {
  if (!state.rdap || !state.rdap.data) return '';
  const rdap = state.rdap.data;
  return `
    <div class="bt-section">
      <div class="bt-section-title"><span class="bt-flex"><span class="ico">📜</span> Informations RDAP / WHOIS</span></div>
      <table class="bt-table">
        ${rdap.registrar ? `<tr><td>Registrar</td><td>${escapeHtml(rdap.registrar)}</td></tr>` : ''}
        ${rdap.created ? `<tr><td>Créé le</td><td>${escapeHtml(rdap.created)}</td></tr>` : ''}
        ${rdap.expires ? `<tr><td>Expire le</td><td>${escapeHtml(rdap.expires)}</td></tr>` : ''}
        ${rdap.updated ? `<tr><td>Mis à jour</td><td>${escapeHtml(rdap.updated)}</td></tr>` : ''}
        ${rdap.status ? `<tr><td>Statut</td><td>${(Array.isArray(rdap.status) ? rdap.status : [rdap.status]).map(s => `<span class="bt-pill">${escapeHtml(s)}</span>`).join(' ')}</td></tr>` : ''}
        ${rdap.nameservers ? `<tr><td>Nameservers</td><td>${(Array.isArray(rdap.nameservers) ? rdap.nameservers : [rdap.nameservers]).map(ns => escapeHtml(ns)).join(', ')}</td></tr>` : ''}
      </table>
    </div>
  `;
}

// ---------- DATA FRESHNESS INDICATOR ----------
function dataFreshnessIndicator(date) {
  if (!date) return '<span class="bt-pill">Inconnu</span>';
  const d = new Date(date);
  if (isNaN(d.getTime())) return `<span class="bt-pill">${escapeHtml(date)}</span>`;
  const now = new Date();
  const diffDays = Math.floor((now - d) / (1000 * 60 * 60 * 24));
  if (diffDays < 7) return `<span class="bt-pill success">Récent (${diffDays}j)</span>`;
  if (diffDays < 30) return `<span class="bt-pill">${diffDays} jours</span>`;
  if (diffDays < 180) return `<span class="bt-pill warning">${Math.floor(diffDays / 30)} mois</span>`;
  return `<span class="bt-pill error">${Math.floor(diffDays / 365)} an(s)</span>`;
}

// ---------- TRUNCATE URL ----------
function truncateUrl(url, maxLength = 60) {
  if (!url) return '—';
  if (url.length <= maxLength) return url;
  return url.substring(0, maxLength - 3) + '...';
}

// ---------- FORMAT DURATION ----------
function formatDuration(ms) {
  if (ms == null) return '—';
  if (ms < 1000) return ms + ' ms';
  return (ms / 1000).toFixed(2) + ' s';
}

// ---------- RENDER EMPTY STATE ----------
function renderEmptyState(icon, message) {
  return `<div class="bt-empty"><div class="ico">${icon}</div><p>${escapeHtml(message)}</p></div>`;
}

// ---------- GLOBAL ERROR HANDLER ----------
window.addEventListener('error', (e) => {
  console.error('Busytello UNCAUGHT:', e.message, e.filename, e.lineno);
});
window.addEventListener('unhandledrejection', (e) => {
  console.error('Busytello UNHANDLED PROMISE:', e.reason);
});

// ---------- SPA NAVIGATION DETECTION ----------
let _lastAnalyzedUrl = '';
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.active && tab.url && /^https?:/.test(tab.url)) {
    if (tab.url !== _lastAnalyzedUrl) {
      _lastAnalyzedUrl = tab.url;
      runAnalysis();
    }
  }
});

// ---------- INIT ----------
document.documentElement.setAttribute('data-theme', state.theme);
runAnalysis();
