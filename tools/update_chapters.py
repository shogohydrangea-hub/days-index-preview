"""本文の章の目次を index.html に書き込む（章の名前は公開ページに出さず、番号と行だけ）。
使い方：python3 tools/update_chapters.py <days-manuscripts のフォルダ>
本文が更新されたら、ライラが手元の正本の写しで走らせて push する（自動にはしない。2026-12-13 しょうご）。
見出しの決まり：行頭が「序章」「一章」〜「四十章」（漢数字）「終章」のあとに全角空白。第二部・第三部（.md）は「## 」で始まる行。
見つかった章だけボタンになる。
本文の下の小さい行の、章数・文字数（04 執筆・推敲指針の定義）・ファイルの大きさもここで書き直す。版と日時は更新した人が書く。"""
import json
import pathlib
import re
import sys
import urllib.parse

source = pathlib.Path(sys.argv[1])
index = pathlib.Path(__file__).resolve().parent.parent / "index.html"
NUMBERS = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"]
NUMBERS += ["十" + n for n in NUMBERS[:9]] + ["二十"] + ["二十" + n for n in NUMBERS[:9]] + ["三十"] + ["三十" + n for n in NUMBERS[:9]] + ["四十"]
CHAPTER = "^(序章|" + "|".join(n + "章" for n in sorted(NUMBERS, key=len, reverse=True)) + "|終章)　"
files = {
    "text/第一部_名もなき月.txt": CHAPTER,
    "text/第二部_歩みの先に.md": "^## " + CHAPTER[1:],
    "text/第三部.md": "^## " + CHAPTER[1:],
}
html = index.read_text()
for path, heading in files.items():
    lines = (source / path).read_text().splitlines()
    chapters = [[m.group(1), number] for number, line in enumerate(lines, 1) if (m := re.match(heading, line))]
    data = json.dumps(chapters, ensure_ascii=False, separators=(",", ":"))
    href = "https://github.com/shogohydrangea-hub/days-manuscripts/blob/main/" + urllib.parse.quote(path)
    link = re.compile(r'(<a href="' + re.escape(href) + r'"[^>]*?)(?: data-chapters=\'[^\']*\')?(>)')
    html, count = link.subn(lambda m: m.group(1) + " data-chapters='" + data + "'" + m.group(2), html)
    assert count == 1, (path, count)
    # 文字数は 04 執筆・推敲指針の定義：章見出し・巻頭の書誌情報・区切り記号・空白・改行を除く。句読点・括弧は含む
    chars, inside = 0, False
    for line in lines:
        if re.match(heading, line):
            inside = True
            continue
        if not inside or re.fullmatch(r"━+|-{3,}|\*{3,}", line.strip()):
            continue
        chars += len(re.sub(r"\s", "", line))
    size = (source / path).stat().st_size
    stats = f"{len(chapters)}章 · {chars:,}字 · {size / 1024:.0f} KB"
    meta = re.compile(r'(<a href="' + re.escape(href) + r'"[^>]*>[^<]*</a><small class="meta">)([^<]*)(</small>)')
    def keep_version(m):
        parts = m.group(2).split(" · ")[:2]
        return m.group(1) + " · ".join(parts + [stats]) + m.group(3)
    html, count = meta.subn(keep_version, html)
    assert count == 1, (path, "meta", count)
    print(path, stats)
index.write_text(html)
