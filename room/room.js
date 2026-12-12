// 相談部屋のトピックを読む（目次と相談部屋のページで共通）
window.DaysRoom = (() => {
  const REPO = 'shogohydrangea-hub/days-index-preview', BR = 'main', DIR = 'room/topics';
  const ST = [['未決', '#e8916c', '作者が決めること'], ['相談中', '#d9c27a', '話し合いの途中'], ['合意', '#86b9d2', '作者が決めた・まだ反映していない'], ['実装済', '#93c58d', '地球儀や資料に入れた'], ['見送り', '#8d9499', 'やらないことにした']];
  const color = s => (ST.find(x => x[0] === s) || ['', '#8d9499'])[1];
  const rank = s => { const i = ST.findIndex(x => x[0] === s); return i < 0 ? 9 : i; };
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  function md(src) {
    const out = []; let list = null, pre = null;
    for (const line of src.split('\n')) {
      if (pre !== null) { if (line.startsWith('```')) { out.push('<pre>' + esc(pre.join('\n')) + '</pre>'); pre = null; } else pre.push(line); continue; }
      if (line.startsWith('```')) { pre = []; continue; }
      const li = line.match(/^\s*[-*] (.*)/);
      if (li) { (list = list || []).push('<li>' + inline(li[1]) + '</li>'); continue; }
      if (list) { out.push('<ul>' + list.join('') + '</ul>'); list = null; }
      const h = line.match(/^#{1,4} (.*)/);
      if (h) { const m = h[1].match(/^(\S+ \S+) (.*)$/); out.push('<h3>' + (m ? '<span>' + esc(m[1]) + '</span> ' + esc(m[2]) : esc(h[1])) + '</h3>'); continue; }
      if (line.trim()) out.push('<p>' + inline(line) + '</p>');
    }
    if (list) out.push('<ul>' + list.join('') + '</ul>');
    return out.join('');
  }
  function parse(name, text) {
    const m = text.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/), head = {};
    if (m) for (const l of m[1].split('\n')) { const i = l.indexOf(':'); if (i > 0) head[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
    return { name, title: head.title || name, status: head.status || '相談中', updated: head.updated || '', next: head.next || '', body: m ? m[2] : text };
  }
  async function names(base) {
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${DIR}?ref=${BR}`);
      if (r.ok) { const n = (await r.json()).filter(f => f.name.endsWith('.md')).map(f => f.name); if (n.length) return n; }
    } catch (e) { }
    const r = await fetch(base + 'room/list.txt', { cache: 'no-store' });
    return (await r.text()).split('\n').map(s => s.trim()).filter(s => s.endsWith('.md'));
  }
  async function load(base = '') {
    const list = await names(base);
    const got = await Promise.all(list.map(async n => {
      try { const r = await fetch(`${base}${DIR}/${encodeURIComponent(n)}`, { cache: 'no-store' }); return r.ok ? parse(n, await r.text()) : null; } catch (e) { return null; }
    }));
    return got.filter(Boolean).sort((a, b) => rank(a.status) - rank(b.status) || b.updated.localeCompare(a.updated) || a.name.localeCompare(b.name));
  }
  const editUrl = n => `https://github.com/${REPO}/edit/${BR}/${DIR}/${encodeURIComponent(n)}`;
  const newUrl = `https://github.com/${REPO}/new/${BR}/${DIR}`;
  return { ST, color, esc, md, load, editUrl, newUrl };
})();
