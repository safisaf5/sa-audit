// Historique et réglages, gardés sur cet ordinateur (chrome.storage.local)
const DEF = { theme: 'auto', psiKey: '', psiAuto: false, model: '', crawlMax: 30 };
const L = chrome.storage.local;
// Clé personnelle facultative, dans un fichier ignoré par git
const local = async () => { try { return await (await fetch(chrome.runtime.getURL('config.local.json'))).json(); } catch { return {}; } };
export async function settings() {
  const { saSettings, btTheme } = await L.get(['saSettings', 'btTheme']);
  const s = { ...DEF, ...(btTheme && !saSettings ? { theme: btTheme } : {}), ...saSettings };
  return { ...s, psiKey: s.psiKey || (await local()).psiKey || '' };
}
export const setSettings = s => L.set({ saSettings: s });
export const pageKey = u => { try { const x = new URL(u); return x.origin + x.pathname.replace(/\/$/, '') + x.search; } catch { return u; } };
export const history = async () => (await L.get('saAudits')).saAudits || [];
export async function remember(entry) {
  const all = await history(), k = pageKey(entry.url);
  const past = all.filter(a => pageKey(a.url) === k), last = past.at(-1);
  // Deux analyses rapprochées comptent pour une seule
  const recent = last && entry.at - last.at < 30 * 6e4;
  const previous = recent ? past.at(-2) : last;
  if (recent) Object.assign(last, entry, { perf: entry.perf ?? last.perf }); else all.push(entry);
  await L.set({ saAudits: all.slice(-400) });
  return previous || null;
}
export const clearHistory = () => L.remove('saAudits');
export async function query(url, value) {
  const { saQueries = {} } = await L.get('saQueries'), k = pageKey(url);
  if (value === undefined) return saQueries[k] || '';
  if (value) saQueries[k] = value; else delete saQueries[k];
  await L.set({ saQueries });
}
