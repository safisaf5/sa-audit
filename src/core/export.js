import { AREAS } from './rules.js';
const LABEL = { fail: 'À corriger', warn: 'À améliorer', info: 'À savoir', ok: 'En ordre' };
export const csv = rows => '\uFEFF' + rows.map(r => r.map(v => { let s = String(v ?? '').replace(/\r?\n/g, ' '); if (/^[=+\-@\t]/.test(s) && !/^-?\d+(?:[.,]\d+)?$/.test(s)) s = "'" + s; return /[";]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(';')).join('\r\n');
export const fileName = (d, ext) => `sa-audit-${d.meta.host.replace(/^www\./, '')}${new URL(d.meta.url).pathname.replace(/\/$/, '').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}-${new Date(d.at).toISOString().slice(0, 10)}.${ext}`;
export const reportCsv = (d, r) => csv([['Statut', 'Domaine', 'Constat', 'Détail', 'Pourquoi', 'Correctif', 'Source'], ...r.checks.map(c => [LABEL[c.status], AREAS[c.area], c.title, c.detail, c.why, [c.fix, c.code].filter(Boolean).join(' '), c.src?.url])]);
export const crawlCsv = pages => csv([['Adresse', 'Code', 'Redirige vers', 'Titre', 'Description', 'H1', 'Mots', 'Images', 'Sans alt', 'noindex', 'Canonical', 'Liens reçus', 'Profondeur', 'Données structurées'], ...pages.map(p => [p.url, p.status || p.error, p.to, p.title, p.description, p.h1, p.words, p.images, p.noAlt, p.noindex ? 'oui' : '', p.canonical, p.inbound, p.depth, p.types?.join(', ')])]);
export const historyCsv = list => csv([['Date', 'Adresse', 'Titre', 'SEO', 'Visibilité IA', 'Vitesse mobile'], ...list.map(h => [new Date(h.at).toISOString().slice(0, 16).replace('T', ' '), h.url, h.title, h.seo, h.ia, h.perf])]);

export function markdown(d, r, { psi, query } = {}) {
  const part = s => { const l = r.checks.filter(c => c.status === s); return l.length ? `\n## ${LABEL[s]} (${l.length})\n${l.map(c => `\n- ${c.title} [${AREAS[c.area]}]${c.detail ? `\n  Mesuré : ${c.detail.replace(/\n/g, ' ; ')}` : ''}${c.fix ? `\n  Correctif : ${c.fix}` : ''}`).join('')}\n` : ''; };
  const f = psi?.mobile?.field, m = d.meta;
  return `# Audit de ${m.url}\n\nDate : ${new Date(d.at).toLocaleDateString('fr-CH')}\nSEO : ${r.seo}/100. Visibilité IA : ${r.ia}/100.${psi?.mobile?.score != null ? ` Vitesse mobile : ${psi.mobile.score}/100.` : ''}\nTitre : ${m.title || '(absent)'}\nDescription : ${m.description || '(absente)'}\nH1 : ${d.headings.find(h => h.level === 1)?.text || '(absent)'}\n${query ? `Requête visée : ${query}\n` : ''}Mots : ${d.words}. Langue : ${m.lang || 'non déclarée'}. Technologies : ${d.tech.map(t => t.name).join(', ') || 'inconnues'}.${f?.lcp ? `\nVisiteurs réels : LCP ${f.lcp} ms, INP ${f.inp ?? 'inconnu'} ms, CLS ${f.cls ?? 'inconnu'}.` : ''}\n${part('fail')}${part('warn')}${part('info')}`;
}
export const prompt = (d, r, x) => `Voici l'audit SEO et de visibilité IA d'une page. Rédige un plan d'action en français pour la personne qui gère le site.

Règles :
- Appuie-toi uniquement sur les constats ci-dessous. N'invente aucun chiffre ni aucune prévision de trafic.
- Classe les actions par effet attendu, puis par effort. Regroupe celles qui se règlent au même endroit.
- Pour chaque action : quoi changer, où, le texte ou le code prêt à coller, et comment vérifier.
- Propose un nouveau titre (60 caractères au plus) et une description (155 au plus).
- Signale ce que tu ne peux pas savoir à partir de ces données.

${markdown(d, r, x)}
## Début du texte de la page

${globalThis.SA_TEXT.mainBlocks(d.blocks).map(b => b.text).join('\n').slice(0, 5000)}`;
export const metaPrompt = (d, query) => `Écris 3 propositions de titre et de description pour cette page web, dans la langue de la page (${d.meta.lang || 'fr'}).
Titre : 60 caractères au plus. Description : 155 caractères au plus. Utilise seulement des faits présents dans le texte.
Réponds ainsi, sans rien ajouter :
Titre : …
Description : …
${query ? `\nRequête visée : ${query}` : ''}
Titre actuel : ${d.meta.title}
Description actuelle : ${d.meta.description}
Texte de la page :
${globalThis.SA_TEXT.mainBlocks(d.blocks).map(b => b.text).join('\n').slice(0, 3500)}`;
