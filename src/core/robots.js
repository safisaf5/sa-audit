// robots.txt selon la RFC 9309 : la règle la plus longue gagne, Allow l'emporte à égalité.
export function parseRobots(text) {
  const groups = [], sitemaps = [], signals = [];
  let agents = [], open = false;
  String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, i) => {
    const m = raw.replace(/#.*$/, '').match(/^\s*([A-Za-z-]+)\s*:\s*(.*?)\s*$/);
    if (!m) return;
    const key = m[1].toLowerCase(), value = m[2];
    if (key === 'user-agent') {
      if (!open) { agents = []; open = true; groups.push({ agents, rules: [], delay: null }); }
      agents.push(value.toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      open = false;
      const g = groups[groups.length - 1];
      if (g && (value || key === 'allow')) g.rules.push({ allow: key === 'allow', path: value, line: i + 1 });
    } else if (key === 'crawl-delay') {
      open = false;
      const g = groups[groups.length - 1];
      if (g) g.delay = parseFloat(value) || null;
    } else if (key === 'sitemap') sitemaps.push(value);
    else if (key === 'content-signal' || key === 'content-usage') signals.push(value);
  });
  return { groups, sitemaps, signals };
}

function toRegex(path) {
  const end = path.endsWith('$');
  const body = (end ? path.slice(0, -1) : path).split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + body + (end ? '$' : ''));
}

export function isAllowed(robots, agent, url) {
  const token = agent.toLowerCase();
  let used = robots.groups.filter(g => g.agents.includes(token));
  const own = used.length > 0;
  if (!own) used = robots.groups.filter(g => g.agents.includes('*'));
  const u = new URL(url);
  const path = u.pathname + u.search;
  let best = null;
  for (const r of used.flatMap(g => g.rules)) {
    let hit = false;
    try { hit = !!r.path && toRegex(r.path).test(path); } catch { /* motif illisible */ }
    if (!hit) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return { allowed: best ? best.allow : true, rule: best, own };
}

// Rôle de chaque robot d'après la documentation de son éditeur (décembre 2026)
export const AI_BOTS = [
  { id: 'OAI-SearchBot', by: 'OpenAI', role: 'search', use: 'Résultats de recherche de ChatGPT' },
  { id: 'ChatGPT-User', by: 'OpenAI', role: 'user', use: 'Page ouverte à la demande d’une personne' },
  { id: 'Claude-SearchBot', by: 'Anthropic', role: 'search', use: 'Recherche de Claude' },
  { id: 'Claude-User', by: 'Anthropic', role: 'user', use: 'Page ouverte à la demande d’une personne' },
  { id: 'PerplexityBot', by: 'Perplexity', role: 'search', use: 'Résultats de Perplexity' },
  { id: 'Perplexity-User', by: 'Perplexity', role: 'user', use: 'Page ouverte à la demande d’une personne' },
  { id: 'Googlebot', by: 'Google', role: 'search', use: 'Google, AI Overviews et AI Mode' },
  { id: 'Bingbot', by: 'Microsoft', role: 'search', use: 'Bing et Copilot' },
  { id: 'Applebot', by: 'Apple', role: 'search', use: 'Siri et Spotlight' },
  { id: 'DuckAssistBot', by: 'DuckDuckGo', role: 'user', use: 'Réponses de DuckDuckGo' },
  { id: 'MistralAI-User', by: 'Mistral', role: 'user', use: 'Page ouverte à la demande d’une personne' },
  { id: 'MistralAI-Index', by: 'Mistral', role: 'search', use: 'Recherche de Mistral' },
  { id: 'Amzn-SearchBot', by: 'Amazon', role: 'search', use: 'Recherche d’Alexa et d’Amazon' },
  { id: 'Amzn-User', by: 'Amazon', role: 'user', use: 'Page ouverte à la demande d’une personne' },
  { id: 'Google-Agent', by: 'Google', role: 'user', use: 'Agents de Google qui agissent pour une personne' },
  { id: 'GPTBot', by: 'OpenAI', role: 'train', use: 'Entraînement des modèles' },
  { id: 'ClaudeBot', by: 'Anthropic', role: 'train', use: 'Entraînement des modèles' },
  { id: 'Google-Extended', by: 'Google', role: 'train', use: 'Entraînement et ancrage de Gemini, sans effet sur Google' },
  { id: 'Applebot-Extended', by: 'Apple', role: 'train', use: 'Entraînement des modèles Apple' },
  { id: 'meta-externalagent', by: 'Meta', role: 'train', use: 'Entraînement et indexation Meta' },
  { id: 'CCBot', by: 'Common Crawl', role: 'train', use: 'Archive publique réutilisée pour l’entraînement' },
  { id: 'Amazonbot', by: 'Amazon', role: 'train', use: 'Services et modèles Amazon' },
  { id: 'MistralAI-Training', by: 'Mistral', role: 'train', use: 'Entraînement des modèles' },
  { id: 'Bytespider', by: 'ByteDance', role: 'train', use: 'Entraînement des modèles ByteDance' }
];
// Refus d'entraînement commun à plusieurs éditeurs : un groupe « __usage_ai-training » dans robots.txt.
// Les règles de « User-agent: * » ne comptent pas comme une préférence.
export function trainingPreference(robots, url) {
  const shared = isAllowed(robots, '__usage_ai-training', url), said = robots.signals.join(' ').toLowerCase();
  const signal = /(?:ai-train|train-ai)\s*=\s*no?\b/.test(said) ? 'non' : /(?:ai-train|train-ai)\s*=\s*y(?:es)?\b/.test(said) ? 'oui' : null;
  return { shared: shared.own ? (shared.allowed ? 'oui' : 'non') : null, signal };
}
export const ROLE_LABEL = { search: 'Recherche', user: 'À la demande', train: 'Entraînement' };
