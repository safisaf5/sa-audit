export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = (x, d = 0) => x == null ? '' : Number(x).toLocaleString('fr-CH', { maximumFractionDigits: d });
export const plural = (x, one, many) => `${num(x)} ${x > 1 ? many || one + 's' : one}`;
export const kb = b => b == null ? '' : b < 1024 ? `${b} o` : b < 1048576 ? `${num(b / 1024)} Ko` : `${num(b / 1048576, 1)} Mo`;
export const sec = ms => ms == null ? 'non mesuré' : ms < 1000 ? `${Math.round(ms)} ms` : `${num(ms / 1000, 1)} s`;
export const day = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('fr-CH', { day: 'numeric', month: 'long', year: 'numeric' }); };
export const short = (u, l = 60) => { let s = u; try { const x = new URL(u); s = x.pathname + x.search; if (s === '/') s = x.host; } catch { /* texte libre */ } return s.length > l ? s.slice(0, l - 1) + '…' : s; };
export const STATUS = { fail: 'À corriger', warn: 'À améliorer', info: 'À savoir', ok: 'En ordre' };
const ctx = document.createElement('canvas').getContext('2d');
export const textWidth = (s, font = '20px Arial') => { ctx.font = font; return ctx.measureText(s).width; };
export function save(name, data, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name }); a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function toast(msg) {
  const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600);
}
export async function copy(text, msg = 'Copié') {
  try { await navigator.clipboard.writeText(text); } catch { const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast(msg);
}
