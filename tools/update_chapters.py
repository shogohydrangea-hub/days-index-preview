"""本文の章の目次を index.html に書き込む（章の名前は公開ページに出さず、番号と行だけ）。
使い方：python3 tools/update_chapters.py <days-manuscripts のフォルダ>
本文の版が上がって行がずれたら、これを走らせて push する。"""
import json
import pathlib
import re
import sys
import urllib.parse

source = pathlib.Path(sys.argv[1])
index = pathlib.Path(__file__).resolve().parent.parent / "index.html"
files = {
    "text/第一部_名もなき月.txt": r"^(序章|[一二三四五六七八九十]+章|終章)　",
    "text/第二部_歩みの先に.md": r"^## (序章|[一二三四五六七八九十]+章|終章)　",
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
    print(path, len(chapters), "章")
index.write_text(html)
