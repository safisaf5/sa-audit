// Modèle local (Ollama) : aucune donnée ne quitte l'ordinateur.
const HOST = 'http://localhost:11434';
const RULE = 7101, UA_RULE = 7102;
// Ollama refuse les requêtes qui portent l'origine d'une extension : on retire cet en-tête, pour lui seul
export async function allowOllama() {
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [RULE], addRules: [{ id: RULE, action: { type: 'modifyHeaders', requestHeaders: [{ header: 'origin', operation: 'remove' }] }, condition: { urlFilter: '||localhost:11434/', initiatorDomains: [chrome.runtime.id], resourceTypes: ['xmlhttprequest'] } }] });
}
export async function models() {
  try {
    await allowOllama();
    const r = await fetch(HOST + '/api/tags', { signal: AbortSignal.timeout(2500) });
    if (!r.ok) return [];
    return (await r.json()).models.filter(m => !/embed|bge|minilm|ocr/i.test(m.name)).map(m => ({ name: m.name, gb: +(m.size / 1e9).toFixed(1), family: m.details?.family || '' }));
  } catch { return []; }
}
export async function ask(model, prompt, onText, signal) {
  const r = await fetch(HOST + '/api/chat', { method: 'POST', signal, body: JSON.stringify({ model, stream: true, think: false, options: { temperature: 0.4, num_ctx: 8192 }, messages: [{ role: 'system', content: 'Tu écris en français de Suisse romande, avec des phrases courtes et concrètes. Tu n’inventes aucun chiffre, prix, délai ni fait absent des données. Pas de tiret long, pas de superlatif, pas d’introduction.' }, { role: 'user', content: prompt }] }) });
  if (r.status === 400) return ask2(model, prompt, onText, signal);
  if (!r.ok) throw new Error(`Ollama répond ${r.status}`);
  return read(r, onText);
}
async function ask2(model, prompt, onText, signal) { // modèles qui n'acceptent pas l'option think
  const r = await fetch(HOST + '/api/chat', { method: 'POST', signal, body: JSON.stringify({ model, stream: true, options: { temperature: 0.4, num_ctx: 8192 }, messages: [{ role: 'user', content: prompt }] }) });
  if (!r.ok) throw new Error(`Ollama répond ${r.status}`);
  return read(r, onText);
}
async function read(r, onText) {
  const rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '', all = '';
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    buf += value; const lines = buf.split('\n'); buf = lines.pop();
    for (const l of lines) if (l.trim()) { const j = JSON.parse(l); if (j.error) throw new Error(j.error); all += j.message?.content || ''; onText?.(all.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim()); }
  }
  return all.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}
// Test serveur : relit la page avec le nom d'un robot, pour repérer un pare-feu qui le bloque
export async function fetchAs(url, ua, get) {
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [UA_RULE], addRules: [{ id: UA_RULE, action: { type: 'modifyHeaders', requestHeaders: [{ header: 'user-agent', operation: 'set', value: ua }] }, condition: { urlFilter: '|' + url.split('#')[0], initiatorDomains: [chrome.runtime.id], resourceTypes: ['xmlhttprequest'] } }] });
  try { return await get(url, { timeout: 12000 }); } finally { await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [UA_RULE] }); }
}
