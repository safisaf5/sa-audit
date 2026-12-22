// Montre des éléments sur la page. Appelé par le panneau : SA_SHOW(kind, label, index)
globalThis.SA_SHOW = (kind, label, index = 0) => {
  const old = document.getElementById('sa-audit-overlay'); old?.remove();
  clearInterval(globalThis.__saTimer);
  if (!kind) return 0;
  const list = (globalThis.__saEls?.[kind] || []).filter(e => e.isConnected);
  if (!list.length) return 0;
  const host = document.createElement('div');
  host.id = 'sa-audit-overlay';
  host.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = '<style>div{position:absolute;box-sizing:border-box;border:2px solid #2f6bff;background:rgba(47,107,255,.10)}div.on{border-width:4px}span{position:absolute;left:-2px;bottom:100%;background:#0c1626;color:#fff;font:600 12px/1.5 system-ui,sans-serif;padding:1px 6px;white-space:nowrap;max-width:320px;overflow:hidden;text-overflow:ellipsis}</style>';
  const boxes = list.slice(0, 300).map((el, i) => {
    const b = document.createElement('div'); if (i === index) b.className = 'on';
    const s = document.createElement('span'); s.textContent = kind === 'headings' ? el.tagName + ' ' + (el.textContent || '').trim().slice(0, 50) : label; b.append(s); root.append(b); return [el, b];
  });
  document.documentElement.append(host);
  const place = () => {
    if (!host.isConnected) return clearInterval(globalThis.__saTimer);
    const o = host.getBoundingClientRect();
    boxes.forEach(([el, b]) => { const r = el.getBoundingClientRect(); b.style.display = r.width || r.height ? '' : 'none'; b.style.left = r.left - o.left + 'px'; b.style.top = r.top - o.top + 'px'; b.style.width = Math.max(r.width, 8) + 'px'; b.style.height = Math.max(r.height, 8) + 'px'; });
  };
  place(); globalThis.__saTimer = setInterval(place, 400);
  const target = list[Math.min(index, list.length - 1)];
  target.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  return list.length;
};
