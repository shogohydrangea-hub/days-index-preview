"""room/topics/*.md の見出しから、状態つきの一覧表を作り直す（room/README.md とトップの README.md の印の間）。
ページ（room.html）は公開しないと開けないので、非公開のあいだは GitHub の画面でこの表を使う。"""
import os, re, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOP = os.path.join(ROOT, 'room', 'topics')
ORDER = ['未決', '相談中', '合意', '実装済', '見送り']
MARK = {'未決': '🔴 未決', '相談中': '🟡 相談中', '合意': '🔵 合意', '実装済': '🟢 実装済', '見送り': '⚪ 見送り'}
rows = []
for n in sorted(os.listdir(TOP)):
    if not n.endswith('.md'): continue
    t = open(os.path.join(TOP, n), encoding='utf-8').read()
    m = re.match(r'---\s*\n(.*?)\n---', t, re.S); h = {}
    if m:
        for l in m.group(1).split('\n'):
            if ':' in l: k, v = l.split(':', 1); h[k.strip()] = v.strip()
    rows.append((ORDER.index(h.get('status')) if h.get('status') in ORDER else 9, n, h))
rows.sort(key=lambda r: (r[0], r[1]))
def table(prefix, only=None):
    out = ['| 状態 | トピック | 次にすること | 更新 |', '|---|---|---|---|']
    for o, n, h in rows:
        if only and h.get('status') not in only: continue
        link = prefix + 'room/topics/' + urllib.parse.quote(n)
        out.append(f"| {MARK.get(h.get('status'), h.get('status',''))} | [{h.get('title', n)}]({link}) | {h.get('next','')} | {h.get('updated','')} |")
    return '\n'.join(out)
counts = '　'.join(f"{MARK[s]} {sum(1 for r in rows if r[2].get('status')==s)}" for s in ORDER)
def put(path, body):
    s = open(path, encoding='utf-8').read()
    s = re.sub(r'<!-- 表ここから -->.*?<!-- 表ここまで -->', '<!-- 表ここから -->\n' + body + '\n<!-- 表ここまで -->', s, flags=re.S)
    open(path, 'w', encoding='utf-8').write(s)
put(os.path.join(ROOT, 'room', 'README.md'), counts + '\n\n' + table('../'))
put(os.path.join(ROOT, 'README.md'), counts + '\n\n**まだ決まっていない・話し合い中**\n\n' + table('', ['未決', '相談中', '合意']) + '\n\n[すべてのトピック（実装済・見送りも）](room/README.md)')
print(len(rows), counts)
