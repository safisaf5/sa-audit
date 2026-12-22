// Rapport PDF à remettre à un client : fond blanc, lisible à l'impression
import { AREAS } from './rules.js';
import { ROLE_LABEL } from './robots.js';
import { siteIssues } from './net.js';
const NAVY = [12, 22, 38], BLUE = [47, 107, 255], RED = [198, 40, 40], GREEN = [23, 128, 61], GREY = [90, 104, 121], LINE = [214, 222, 233];
const COLOR = { fail: RED, warn: BLUE, info: GREY, ok: GREEN };
// Les polices standard du PDF ne couvrent que l'alphabet latin occidental
const safe = s => String(s ?? '').normalize('NFC').replace(/[\u202f\u2009\u00a0]/g, ' ').replace(/[−‑]/g, '-').replace(/→/g, 'vers').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[^\n\x20-\x7e\u00a1-\u00ff\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u2013\u2014\u2018\u2019\u201a\u201c\u201d\u201e\u2020\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]/g, '').replace(/ {2,}/g, ' ');

export function buildPdf(jsPDF, d, r, { psi, crawl, sitemap, query } = {}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const W = 595.28, H = 841.89, X = 48, R = W - 48, CW = R - X;
  let y = 0;
  const font = (size, style = 'normal', color = NAVY) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };
  const page = () => { doc.addPage(); y = 58; };
  const need = h => { if (y + h > H - 56) page(); };
  const text = (s, { x = X, w = CW, size = 10, style = 'normal', color = NAVY, lh = 1.38, gap = 4 } = {}) => {
    font(size, style, color);
    for (const l of doc.splitTextToSize(safe(s), w)) { need(size * lh); font(size, style, color); doc.text(l, x, y + size * 0.8); y += size * lh; }
    y += gap;
  };
  const title = s => { need(70); y += 14; text(s, { size: 16, style: 'bold', gap: 3 }); doc.setDrawColor(...NAVY); doc.setLineWidth(1); doc.line(X, y, R, y); y += 12; };
  const strip = (x, yy, w, key) => {
    const o = { ok: 0, warn: 1, fail: 2 }, l = r.checks.filter(c => c[key] && c.status !== 'info').sort((a, b) => o[a.status] - o[b.status]);
    const sum = l.reduce((a, c) => a + c[key], 0), g = 1.5; let cx = x; const unit = (w - g * (l.length - 1)) / sum;
    l.forEach(c => { doc.setFillColor(...COLOR[c.status]); doc.rect(cx, yy, c[key] * unit, 9, 'F'); cx += c[key] * unit + g; });
  };
  const grid = (head, body, widths) => {
    const line = (cells, bold) => { const size = 9; font(size, bold ? 'bold' : 'normal'); const split = cells.map((c, i) => doc.splitTextToSize(safe(c), widths[i] - 8)); const h = Math.max(...split.map(s => s.length)) * 12 + 6; need(h); font(size, bold ? 'bold' : 'normal', bold ? GREY : NAVY); let x = X; split.forEach((s, i) => { doc.text(s, x, y + 10); x += widths[i]; }); y += h; doc.setDrawColor(...LINE); doc.setLineWidth(0.5); doc.line(X, y - 1, R, y - 1); y += 2; };
    line(head, true); body.forEach(b => line(b, false)); y += 8;
  };

  // ---- Première page ----
  doc.setFillColor(...NAVY); doc.rect(0, 0, W, 196, 'F');
  font(11, 'bold', [255, 255, 255]); doc.text('SA Audit', X, 48);
  font(10, 'normal', [168, 181, 198]); doc.text(new Date(d.at).toLocaleDateString('fr-CH', { day: 'numeric', month: 'long', year: 'numeric' }), R, 48, { align: 'right' });
  font(23, 'bold', [255, 255, 255]);
  const t = doc.splitTextToSize(safe(d.meta.title || d.meta.host), CW).slice(0, 3); doc.text(t, X, 92, { lineHeightFactor: 1.2 });
  font(10, 'normal', [168, 181, 198]); doc.text(doc.splitTextToSize(safe(d.meta.url), CW)[0], X, 176);
  y = 226;
  const cols = [['SEO', r.seo, 'seo'], ['Visibilité IA', r.ia, 'ia']], half = (CW - 28) / 2;
  cols.forEach(([name, v, k], i) => { const x = X + i * (half + 28); font(44, 'bold'); doc.text(String(v), x, y + 34); const nw = doc.getTextWidth(String(v)); font(11, 'normal', GREY); doc.text('sur 100', x + nw + 6, y + 34); font(11, 'bold'); doc.text(name, x, y + 54); strip(x, y + 64, half, k); });
  y += 92;
  const by = s => r.checks.filter(c => c.status === s);
  const pl = (k, one, many) => `${k} ${k > 1 ? many : one}`;
  text(`${pl(by('fail').length, 'point à corriger', 'points à corriger')}, ${pl(by('warn').length, 'point à améliorer', 'points à améliorer')}, ${pl(by('ok').length, 'point en ordre', 'points en ordre')}.${psi?.mobile?.score != null ? ` Vitesse mobile : ${psi.mobile.score} sur 100.` : ''}${query ? ` Requête visée : ${query}.` : ''}`, { size: 11, gap: 2 });
  text('Chaque trait est un contrôle : vert réussi, bleu à améliorer, rouge à corriger. Sa largeur suit son importance.', { size: 9, color: GREY });

  const item = (c, full) => {
    font(11, 'bold'); const lines = doc.splitTextToSize(safe(c.title), CW - 130).length; need(lines * 15 + (full ? 34 : 4));
    const top = y; doc.setFillColor(...COLOR[c.status]); doc.rect(X, y + 1.5, 7, 7, 'F');
    font(9, 'normal', GREY); doc.text(safe(AREAS[c.area]), R, y + 8.5, { align: 'right' });
    text(c.title, { x: X + 16, w: CW - 130, size: 11, style: 'bold', gap: 1 });
    if (!full) { y += 2; return; }
    if (c.detail) text(c.detail.split('\n').slice(0, 6).join('\n'), { x: X + 16, w: CW - 16, size: 9, color: GREY, gap: 2 });
    if (c.why) text(c.why, { x: X + 16, w: CW - 16, gap: 1 });
    if (c.fix) text(c.fix, { x: X + 16, w: CW - 16, style: 'bold', gap: 2 });
    if (c.code) { doc.setFont('courier', 'normal'); doc.setFontSize(8.5); const l = c.code.split('\n').slice(0, 10).flatMap(s => doc.splitTextToSize(safe(s), CW - 34)); const h = l.length * 11 + 10; need(h + 6); doc.setFillColor(241, 245, 250); doc.rect(X + 16, y, CW - 16, h, 'F'); doc.setFont('courier', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...NAVY); doc.text(l, X + 24, y + 13, { lineHeightFactor: 1.29 }); y += h + 5; }
    if (c.src) { need(12); font(8.5, 'normal', BLUE); doc.textWithLink(safe(c.src.label), X + 16, y + 7, { url: c.src.url }); y += 13; }
    y += top === y ? 0 : 9;
  };
  if (by('fail').length) { title('À corriger'); by('fail').forEach(c => item(c, true)); }
  if (by('warn').length) { title('À améliorer'); by('warn').forEach(c => item(c, true)); }

  const f = psi?.mobile;
  if (f?.lab) {
    title('Vitesse sur mobile');
    const s = v => v == null ? 'non mesuré' : v < 1000 ? `${Math.round(v)} ms` : `${(v / 1000).toFixed(1).replace('.', ',')} s`, c2 = v => v == null ? 'non mesuré' : v.toFixed(2).replace('.', ',');
    grid(['Mesure', 'Objectif', 'Vos visiteurs', 'Laboratoire'], [['Affichage du contenu (LCP)', '2,5 s ou moins', f.field ? s(f.field.lcp) : 'trop peu de visites', s(f.lab.lcp)], ['Réactivité (INP)', '200 ms ou moins', f.field ? s(f.field.inp) : 'trop peu de visites', 'ne se mesure pas'], ['Stabilité (CLS)', '0,10 ou moins', f.field ? c2(f.field.cls) : 'trop peu de visites', c2(f.lab.cls)]], [180, 105, 110, 104]);
    if (f.tips.length) { text('Pistes données par Google', { style: 'bold', size: 11 }); f.tips.slice(0, 6).forEach(x => text(`${x.title}${x.value ? ` (${x.value})` : ''}`, { gap: 1 })); }
  }
  if (r.bots) { title('Accès des robots IA'); grid(['Robot', 'Éditeur', 'Rôle', 'robots.txt'], r.bots.map(b => [b.id, b.by, ROLE_LABEL[b.role], b.allowed ? 'autorisé' : `bloqué, ligne ${b.rule.line}`]), [150, 110, 110, 129]); }
  if (crawl && !crawl.busy && crawl.pages.length) {
    title('Audit du site'); text(`${crawl.pages.length} pages lues.`);
    siteIssues(crawl.pages, sitemap).forEach(i => { need(40); text(`${i.title} : ${i.urls.length}`, { style: 'bold', size: 11, gap: 1 }); text(i.fix, { gap: 1 }); text(i.urls.slice(0, 8).map(u => u.url + (u.note ? ` (${u.note.slice(0, 60)})` : '')).join('\n') + (i.urls.length > 8 ? `\net ${i.urls.length - 8} de plus` : ''), { size: 8.5, color: GREY, gap: 8 }); });
  }
  if (by('info').length) { title('À savoir'); by('info').forEach(c => item(c, false)); }
  if (by('ok').length) { title('En ordre'); by('ok').forEach(c => item(c, false)); }

  const N = doc.getNumberOfPages();
  for (let i = 1; i <= N; i++) { doc.setPage(i); font(8.5, 'normal', GREY); doc.textWithLink('safwan.ch', X, H - 28, { url: 'https://safwan.ch' }); doc.text(`${i} / ${N}`, R, H - 28, { align: 'right' }); }
  doc.setProperties({ title: safe(`Audit de ${d.meta.host}`), author: 'Safwan Abdirahman', creator: 'SA Audit' });
  return doc;
}
