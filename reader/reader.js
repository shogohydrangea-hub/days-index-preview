// DAYS 読むページ。本文・資料・編集会議を、しょうごの読み取り専用の鍵で GitHub から取得して表示する。
// 安全のための決まり（#16）：外部のプログラムを読み込まない／取得した中身は textContent だけで描画する／
// 鍵と本文は URL・ログ・永続保存に残さない（保存するのは、合言葉で暗号化した鍵・読み位置・文字の大きさ・並び順・議題の折りたたみ状態と投稿ID／読み位置・試作を前に開いた版の識別子だけ）。
"use strict";
(() => {
  const OWNER = "shogohydrangea-hub", REPO = "days-manuscripts";
  const API = "https://api.github.com/repos/" + OWNER + "/" + REPO;
  const WEB = "https://github.com/" + OWNER + "/" + REPO;
  const DOCS = [
    { key: "part1", shelf: "本文", name: "第一部『名もなき月』", path: "text/第一部_名もなき月.txt", novel: true },
    { key: "part2", shelf: "本文", name: "第二部『歩みの先に』", path: "text/第二部_歩みの先に.md", novel: true },
    { key: "part3", shelf: "本文", name: "第三部（仮題）", path: "text/第三部.md", novel: true },
    { key: "part3draft79", shelf: "検討中", name: "第三部試作（七〜九章）", path: "work/第三部_七章〜九章_試作.md", novel: true },
    { key: "s01", shelf: "常設資料", name: "世界設定資料集", path: "setting/01_世界設定資料集.txt" },
    { key: "s02", shelf: "常設資料", name: "物語構想・展開案", path: "setting/02_物語構想・展開案.txt" },
    { key: "s03", shelf: "常設資料", name: "言語・命名規則", path: "setting/03_言語・命名規則.txt" },
    { key: "s04", shelf: "常設資料", name: "執筆・推敲指針", path: "setting/04_執筆・推敲指針.txt" },
    { key: "s05a", shelf: "常設資料", name: "本文記録 第一部", path: "setting/05_本文記録_第一部.md" },
    { key: "s05b", shelf: "常設資料", name: "本文記録 第二部", path: "setting/05_本文記録_第二部.md" },
    { key: "s05c", shelf: "常設資料", name: "本文記録 第三部", path: "setting/05_本文記録_第三部.md" },
    { key: "quick", shelf: "常設資料", name: "早見表", path: "setting/DAYS_早見表.txt" },
    { key: "rules", shelf: "編集会議", name: "編集会議の決まり", path: "編集会議.md" },
    { key: "readme", shelf: "編集会議", name: "README（入口）", path: "README.md" },
  ];
  const NEW_TOPIC = WEB + "/issues/new?labels=DAYS%E7%9B%B8%E8%AB%87%2C%E7%9B%B8%E8%AB%87%E4%B8%AD";
  const NEW_DEBATE = WEB + "/issues/new?labels=DAYS%E7%9B%B8%E8%AB%87%2CDAYS%E5%8D%94%E8%AD%B0%2C%E7%9B%B8%E8%AB%87%E4%B8%AD%2C%E5%8D%94%E8%AD%B0%EF%BC%9A%E6%8B%A1%E6%95%A3&title=%E3%80%90%E5%8D%94%E8%AD%B0%E3%80%91&body=%E6%AE%B5%E9%9A%8E%EF%BC%9A%E6%8B%A1%E6%95%A3%0A%0A%23%23%20%E6%B1%BA%E3%82%81%E3%82%8B%E3%81%93%E3%81%A8%0A%EF%BC%881%E8%A1%8C%E3%81%A7%EF%BC%89%0A%0A%23%23%20%E5%95%8F%E3%81%84%E3%83%BB%E8%83%8C%E6%99%AF%0A%0A%0A%23%23%20%E6%A1%88%E3%81%AE%E4%B8%80%E8%A6%A7%0A-%20%0A%0A%23%23%20%E3%81%9D%E3%82%8C%E3%81%9E%E3%82%8C%E3%81%AE%E6%8E%A8%E3%81%97%E3%81%A8%E7%90%86%E7%94%B1%0A-%20%E3%83%A9%E3%82%A4%E3%83%A9%EF%BC%9A%0A-%20%E3%83%AA%E3%83%AA%E3%82%A3%EF%BC%9A%0A%0A%23%23%20%E5%89%B2%E3%82%8C%E3%81%9F%E7%82%B9%E3%81%A8%E7%90%86%E7%94%B1%0A%0A%0A%23%23%20%E3%81%97%E3%82%87%E3%81%86%E3%81%94%E3%81%B8%E3%81%AE%E8%B3%AA%E5%95%8F%0A1.%20%0A";
  const STATES = ["相談中", "決定待ち", "合意", "実装済", "見送り"];
  const DONE = ["実装済", "見送り"];
  const VAULT = "days-reader-vault", PREFS = "days-reader-prefs";

  // ---- 状態（メモリだけ） ----
  let token = null, unlocked = false;
  const cache = new Map(); // 本文・議題の中身。メモリにだけ置き、タブを閉じれば消える
  // ロックのたびに世代を進め、通信中の応答を捨てる。画面を切り替えるたびに routeSeq を進め、古い画面の応答で上書きしない。
  let gen = 0, routeSeq = 0, ctrl = new AbortController();
  class Stale extends Error { }

  // ---- 小さな道具 ----
  const $ = id => document.getElementById(id);
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null) e.append(k);
    return e;
  }
  function store(key, value) { try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } }
  function load(key) { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; } }
  for (const k of ["days-invite-key", "days-invite-text"]) store(k, null); // 12/26 の招待ページの初版が端末に残した鍵を消す
  const prefs = Object.assign({ fs: 1.06, order: "old", pos: {}, seen: {} }, load(PREFS) || {});
  if (!prefs.seen || typeof prefs.seen !== "object") prefs.seen = {};
  for (const key of ["foldedPosts", "issuePos"]) {
    if (!prefs[key] || typeof prefs[key] !== "object" || Array.isArray(prefs[key])) prefs[key] = {};
  }
  function savePrefs() { store(PREFS, prefs); }
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  function jst(iso) {
    const t = new Date(iso);
    return new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(t);
  }

  // ---- 合言葉で鍵を暗号化（PBKDF2 + AES-GCM） ----
  const ITERATIONS = 600000; // OWASP の PBKDF2-HMAC-SHA256 の目安
  async function deriveKey(pass, salt, iterations) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function seal(tok, pass, g) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await deriveKey(pass, salt, ITERATIONS), new TextEncoder().encode(tok));
    if (g !== gen) throw new Stale();
    if (!store(VAULT, { v: 2, it: ITERATIONS, salt: b64(salt), iv: b64(iv), ct: b64(ct) })) return false;
    let ok = false;
    try { ok = (await unseal(pass)) === tok; } catch (e) { /* 照合失敗 */ }
    if (g !== gen) throw new Stale();
    if (!ok) store(VAULT, null);
    return ok;
  }
  async function unseal(pass) {
    const v = load(VAULT);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(v.iv) }, await deriveKey(pass, unb64(v.salt), v.it || 310000), unb64(v.ct));
    return new TextDecoder().decode(pt);
  }
  function weakPass(p) { return p.length < 12 || /^\d+$/.test(p); }

  // ---- GitHub ----
  class AuthError extends Error { }
  async function gh(path, raw) {
    if (path && !path.startsWith("/")) throw new Error("取得先が不正です。");
    const g = gen;
    const res = await fetch(API + path, {
      headers: { Authorization: "Bearer " + token, Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal: ctrl.signal,
    });
    if (g !== gen) throw new Stale();
    if (res.status === 401) throw new AuthError("鍵が無効か、期限が切れています。");
    if (!res.ok) throw new Error("取得できませんでした（" + res.status + "）。鍵の権限か、ファイルの場所を確かめてください。");
    const body = raw ? await res.text() : await res.json();
    if (g !== gen) throw new Stale();
    return body;
  }
  function keep(key, value, g) { if (g === gen) cache.set(key, value); return value; }
  const enc = p => p.split("/").map(encodeURIComponent).join("/");
  async function getDoc(d) {
    if (cache.has("doc:" + d.key)) return cache.get("doc:" + d.key);
    const g = gen;
    return keep("doc:" + d.key, await gh("/contents/" + enc(d.path), true), g);
  }
  // 第二部以降の地図は非公開側の maps/ から読む（公開側に画像を置かない）
  async function getMaps(part) {
    const key = "maps:" + part;
    if (cache.has(key)) return cache.get(key);
    const g = gen;
    const list = JSON.parse(await gh("/contents/maps/maps.json", true)).filter(m => m.part === part);
    const out = await Promise.all(list.map(async m => {
      const f = await gh("/contents/" + enc("maps/" + m.file));
      if (f.encoding !== "base64" || !f.content) throw new Error("地図を読めませんでした。");
      return { title: m.title, src: "data:image/webp;base64," + f.content.replace(/\s/g, "") };
    }));
    return keep(key, out, g);
  }
  bookTabs.maps.set(1, () => getMaps(2));
  // 検討中の試作だけ、閲覧版・保存履歴・初版との違いに色を付ける。版はコミットの識別子で覚える（本文は保存しない）。
  const SHA = /^[0-9a-f]{40}$/;
  const SAVED_MODES = Array.from({ length: 5 }, (_, i) => "saved" + (i + 1));
  const HISTORY_LIMIT = SAVED_MODES.length + 2; // 最新版・比較可能な5版・古い履歴の有無を判定する1版
  const tracksChanges = d => d.shelf === "検討中";
  async function recentHistory(d) {
    const g = gen;
    const list = await gh("/commits?path=" + encodeURIComponent(d.path) + "&per_page=" + HISTORY_LIMIT);
    if (!Array.isArray(list) || !list.length || list.some(c => !SHA.test(c?.sha || ""))) {
      throw new Error("版を確かめられませんでした。");
    }
    if (g !== gen) throw new Stale();
    return list.map(c => c.sha);
  }
  // 現在の版を起点にファイルのコミット履歴を最後まで辿り、最初の登録版を取る。
  // 初版は閲覧履歴に依存しない。取得に失敗しても別の版に置き換えない。
  async function initialSha(d, head) {
    const k = "initial:" + d.key + "@" + head;
    if (cache.has(k)) return cache.get(k);
    const g = gen;
    let first;
    for (let page = 1; page <= 100; page++) {
      const list = await gh("/commits?sha=" + head + "&path=" + encodeURIComponent(d.path) + "&per_page=100&page=" + page);
      if (!Array.isArray(list)) throw new Error("初版を確かめられませんでした。");
      if (list.length) first = list[list.length - 1].sha;
      if (list.length < 100) {
        if (!SHA.test(first || "")) throw new Error("初版を確かめられませんでした。");
        if (g !== gen) throw new Stale();
        return keep(k, first, g);
      }
    }
    throw new Error("初版を確かめられませんでした。");
  }
  const docVersion = src => cleanLines(src).find(line => line.startsWith("版識別："))?.match(/R\d+(?:-\d+)?\s*$/)?.[0].trim();

  async function getDocAt(d, sha) {
    const k = "doc:" + d.key + "@" + sha;
    if (cache.has(k)) return cache.get(k);
    const g = gen;
    return keep(k, await gh("/contents/" + enc(d.path) + "?ref=" + sha, true), g);
  }

  async function getIssues() {
    if (!cache.has("issues")) {
      const g = gen, all = [];
      for (let page = 1; page <= 5; page++) {
        const batch = await gh("/issues?labels=" + encodeURIComponent("DAYS相談") + "&state=all&per_page=100&page=" + page);
        all.push(...batch.filter(i => !i.pull_request));
        if (batch.length < 100) break;
      }
      return keep("issues", all, g);
    }
    return cache.get("issues");
  }
  async function getThread(n) {
    if (!cache.has("issue:" + n)) {
      const g = gen;
      const issue = await gh("/issues/" + n);
      const comments = [];
      for (let page = 1; page <= 10; page++) {
        const batch = await gh("/issues/" + n + "/comments?per_page=100&page=" + page);
        comments.push(...batch);
        if (batch.length < 100) break;
      }
      return keep("issue:" + n, { issue, comments }, g);
    }
    return cache.get("issue:" + n);
  }

  // ---- 文字だけで描画する簡単な Markdown ----
  const CHAPTER_TXT = /^(序章|終章|[一二三四五六七八九十]+章)　/;
  function inline(text) {
    // **太字**、`コード`、[文字](https://…)、https://… だけを扱う。ほかはすべて文字として出す。
    const out = [];
    const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>」』）)]+)/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
      if (m[1] != null) out.push(el("strong", { text: m[1] }));
      else if (m[2] != null) out.push(el("code", { text: m[2] }));
      else {
        const href = m[4] || m[5], label = m[3] || m[5];
        out.push(el("a", { href, text: label, target: "_blank", rel: "noopener noreferrer" }));
      }
      last = re.lastIndex;
    }
    if (last < text.length) out.push(document.createTextNode(text.slice(last)));
    return out;
  }
  function cleanLines(src) {
    return src.replace(/(^|\n)---\n_Generated by \[Claude Code\]\([^)]*\)_\s*$/, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<\/?sub>/g, "").replace(/\r/g, "").split("\n");
  }
  // 行単位の差分（最長共通部分列）。版の見出し行は毎回変わるので数えない。
  const DIFF_IGNORED = /^(?:(?:版識別|更新日時|比較元)：|[━*\-]+$)/;
  function diffLines(a, b) {
    const changed = new Map(), removed = new Map(), starts = new Set();
    const n = a.length, m = b.length;
    if (n * m > 6e6) return null; // 大きすぎる資料は比べない
    const w = m + 1, L = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      L[i * w + j] = a[i] === b[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    let i = 0, j = 0, hunks = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) { i++; j++; continue; }
      const gone = [], added = [];
      while (i < n || j < m) {
        if (i < n && j < m && a[i] === b[j]) break;
        if (j < m && (i >= n || L[i * w + j + 1] >= L[(i + 1) * w + j])) added.push(j++);
        else gone.push(a[i++]);
      }
      const goneText = gone.filter(t => t.trim() && !DIFF_IGNORED.test(t.trim()));
      const addedReal = added.filter(k => b[k].trim() && !DIFF_IGNORED.test(b[k].trim()));
      if (!goneText.length && !addedReal.length) continue;
      hunks++;
      if (addedReal.length) {
        starts.add(addedReal[0]);
        for (const k of addedReal) changed.set(k, goneText.length ? "chg" : "add");
        if (goneText.length) removed.set(addedReal[addedReal.length - 1] + 1, { kind: "mod", lines: goneText });
      } else removed.set(j, { kind: "del", lines: goneText });
    }
    return { changed, removed, starts, hunks };
  }
  function render(src, opts) {
    const box = el("div", { class: "text" + (opts.novel ? " novel" : "") });
    const heads = [];
    const lines = cleanLines(src);
    const marks = opts.marks || null;
    // 変わった行に印を付け、消えた行・変更前の文をその位置へ差し込む
    const mark = (node, i) => {
      if (marks && marks.changed.has(i)) node.classList.add(marks.changed.get(i));
      if (marks && marks.starts.has(i)) node.classList.add("change-start");
      return node;
    };
    const removed = i => {
      const r = marks && marks.removed.get(i);
      if (!r) return;
      flush();
      if (r.kind === "mod") box.append(el("details", { class: "was" }, el("summary", { text: "変更前" }), ...r.lines.map(t => el("p", { text: t }))));
      else box.append(el("div", { class: "gone change-start" }, el("span", { class: "tag", text: "削除" }), ...r.lines.map(t => el("p", { text: t }))));
    };
    let list = null, table = null;
    const flush = () => { list = null; table = null; };
    lines.forEach((line, i) => {
      removed(i);
      const t = line.trim();
      let m;
      if (opts.txt && CHAPTER_TXT.test(line)) {
        flush();
        const h = mark(el("h2", { id: "h" + heads.length, text: line.trim() }), i);
        heads.push([line.trim().split("　")[0], h.id]); box.append(h); return;
      }
      if ((m = /^(#{1,6})\s+(.*)$/.exec(t)) && !opts.txt) {
        flush();
        const level = Math.min(4, Math.max(2, m[1].length));
        const h = mark(el("h" + level, { id: "h" + heads.length }, inline(m[2])), i);
        if (m[1].length === 2) heads.push([m[2].split("　")[0].slice(0, 12), h.id]);
        box.append(h); return;
      }
      if (/^(━+|-{3,}|\*{3,})$/.test(t)) { flush(); if (!/^━+$/.test(t)) box.append(el("hr")); return; }
      if (t.startsWith("|") && t.endsWith("|")) {
        if (/^\|[\s:|-]+\|$/.test(t)) return;
        if (!table) { table = el("table"); box.append(table); list = null; }
        const tr = el("tr");
        for (const cell of t.slice(1, -1).split("|")) tr.append(el("td", {}, inline(cell.trim().replace(/\\\./g, "."))));
        table.append(mark(tr, i)); return;
      }
      if ((m = /^\s*(?:[-*・]|\d+\.)\s+(.*)$/.exec(line)) && !opts.novel) {
        if (!list) { list = el("ul"); box.append(list); table = null; }
        list.append(mark(el("li", {}, inline(m[1])), i)); return;
      }
      flush();
      if ((m = /^>\s?(.*)$/.exec(t))) { box.append(mark(el("blockquote", {}, inline(m[1])), i)); return; }
      if (!t) { box.append(el("p", { class: "gap" })); return; }
      box.append(mark(el("p", {}, inline(line.replace(/\\\./g, "."))), i));
    });
    removed(lines.length);
    return { box, heads };
  }

  // ---- 読み位置 ----
  function barHeight() { return document.querySelector(".bar").offsetHeight; }
  function syncBar() { document.documentElement.style.setProperty("--barh", (barHeight() + 8) + "px"); }
  addEventListener("resize", syncBar);
  let posTimer = null, current = null;
  const readOffsets = {};
  let lastDraft = null;
  addEventListener("pagehide",()=>current?.());
  function trackPosition(key, box) {
    const blocks = [...box.children].filter(node => !node.classList.contains("was") && !node.classList.contains("gone"));
    current = () => {
      let lo = 0, hi = blocks.length - 1, ans = 0;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (blocks[mid].getBoundingClientRect().top < barHeight() + 12) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
      if (blocks[ans]) readOffsets[key] = barHeight()+8-blocks[ans].getBoundingClientRect().top;
      prefs.pos[key] = ans; savePrefs();
    };
    return blocks;
  }
  addEventListener("scroll", () => { if (!current) return; clearTimeout(posTimer); posTimer = setTimeout(current, 400); }, { passive: true });

  // ---- 画面 ----
  const view = () => $("view");
  // 読んでいる途中でも開ける目次（上の「目次」ボタン）
  let tocHeads = [];
  let tocBook = null;
  const books = DOCS.filter(d=>d.shelf==="本文");
  const titleOf = d=>d.name.replace("『","　").replace("』","");
  function novelShelf() {
    const box=el("section",{class:"novel-shelf"});
    function visit(d,ch) {
      closeToc();
      const hash="#doc="+d.key+(ch ? "&ch="+encodeURIComponent(ch) : "");
      if(location.hash===hash) route();
      else location.hash=hash;
    }
    const last=books.find(d=>d.key===prefs.lastBook);
    for(const d of books) {
      box.append(el("section",{},el("h2",{class:"part-heading",text:titleOf(d)}),
        el("div",{class:"part-actions"},
          el("button",{text:"最初から",onclick:()=>visit(d,"序章")}),
          el("button",{text:"続きから",disabled:last!==d && prefs.pos[d.key]==null,onclick:()=>visit(d)}))));
    }
    return box;
  }
  function setToc(heads,book=null) {
    $("tocpanel").replaceChildren();
    tocBook=book;
    bookTabs.context(book ? titleOf(book) : null,book ? books.indexOf(book) : undefined,book ? "#doc="+book.key : "#read");
    tocHeads = heads || [];
    $("tocbtn").hidden = !book && tocHeads.length < 2;
    closeToc();
  }
  function closeToc() { $("tocpanel").hidden = true; $("tocbtn").setAttribute("aria-expanded", "false"); }
  function chapterEntries(box,heads) {
    const entries=[];
    Array.from(box.children).forEach((h,index)=>{
      const heading=heads[entries.length];
      if(heading && h.id===heading[1]) entries.push({text:h.textContent,index,key:heading[0]});
    });
    return entries;
  }
  async function toggleToc() {
    if (!$("tocpanel").hidden) return closeToc();
    const grid = el("div", { class: "toc-grid" });
    for (const [name, id] of tocHeads) grid.append(el("a", { href: "#", text: name, onclick: e => { e.preventDefault(); closeToc(); const h = $(id); if (h) h.scrollIntoView(); } }));
    if(tocBook) {
      const d=tocBook,seq=routeSeq;
      if(tocHeads.length) current?.();
      try {
        let entries=cache.get("chapters:"+d.key);
        if(!entries) {
          const src=await getDoc(d);
          if(!unlocked || seq!==routeSeq || tocBook!==d) return;
          const rendered=render(src,{novel:true,txt:d.path.endsWith(".txt")});
          entries=chapterEntries(rendered.box,rendered.heads);
          cache.set("chapters:"+d.key,entries);
        }
        bookTabs.chapters(titleOf(d),entries,prefs.pos[d.key]??0,i=>{
          closeToc();
          if(tocHeads.length) $(tocHeads[i][1]).scrollIntoView();
          else location.hash="#doc="+d.key+"&ch="+encodeURIComponent(entries[i].key);
        });
      } catch {
        if(seq!==routeSeq || !unlocked) return;
        $("tocpanel").textContent="目次を取得できませんでした。";
        $("tocpanel").hidden=false; $("tocbtn").setAttribute("aria-expanded","true");
      }
      return;
    } else $("tocpanel").replaceChildren(grid);
    $("tocpanel").scrollTop=0;
    $("tocpanel").hidden = false; $("tocbtn").setAttribute("aria-expanded", "true");
  }
  function setTab(name) {
    $("tabs").hidden=false;
    if (name !== "doc") setToc([]);
    for (const a of document.querySelectorAll(".tabs a")) {
      if (a.dataset.tab === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    }
  }
  function busy(text) { view().replaceChildren(el("p", { class: "note", text: text || "読み込み中…" })); }
  function ticket() { const r = ++routeSeq, g = gen; return () => r === routeSeq && g === gen && unlocked && token != null; }
  function fail(e, live) {
    if (e instanceof Stale || e.name === "AbortError" || (live && !live())) return;
    if (e instanceof AuthError) { lock(e.message); return; }
    view().replaceChildren(el("p", { class: "msg", text: e.message || String(e) }));
  }

  // かおりへの招待メッセージ（しょうご用）。文面と招待リンクは非公開の正本にだけ置き、ここには書かない。端末にも保存しない。
  const INVITE = "tools/kaori/invite.txt";
  async function showInvite() {
    setTab(""); current = null;
    const live = ticket();
    busy();
    try {
      const text = (await gh("/contents/" + enc(INVITE), true)).trim();
      if (!live()) return;
      const link = (/https:\/\/shogohydrangea-hub\.github\.io\/days-index-preview\/kaori\/#k=[A-Za-z0-9_-]{43}/.exec(text) || [])[0];
      if (!link) throw new Error("文面に招待リンクが見つかりません。");
      const box = el("textarea", { class: "invite-text", "aria-label": "メッセージの文面", spellcheck: "false" });
      box.value = text;
      const copy = get => async () => {
        try { await navigator.clipboard.writeText(get()); toast("コピーしました。"); }
        catch (e) { toast("コピーできませんでした。文面を長押ししてコピーしてください。"); }
      };
      view().replaceChildren(el("div", { class: "invite" },
        el("h1", { text: "招待メッセージ" }), box,
        el("button", { type: "button", class: "strong", onclick: copy(() => box.value), text: "メッセージをコピー" }),
        el("button", { type: "button", onclick: copy(() => link), text: "招待リンクだけコピー" }),
        el("h2", { text: "中を確認する" }),
        el("p", { text: "開いて数字5桁を決めると、かおりと同じ中身が見られます。かおりの5桁や読んでいる場所は変わりません。" }),
        el("a", { class: "btn", href: link, target: "_blank", rel: "noopener noreferrer", text: "かおり用ページを開く" })));
    } catch (e) { fail(e, live); }
  }
  function showLibrary() {
    setTab("lib"); current = null; routeSeq++;
    $("tabs").hidden=true;
    const v = view(); v.replaceChildren(el("h1", {class:"books-title",text:"目次"}),novelShelf());
    for (const shelf of ["常設資料", "検討中", "編集会議"]) {
      v.append(el("h2", { class: "shelf-title", text: shelf }));
      const ul = el("ul", { class: "shelf" });
      for (const d of DOCS.filter(d => d.shelf === shelf)) {
        const at = prefs.pos[d.key];
        ul.append(el("li", {}, el("a", { href: "#doc=" + d.key }, d.name, at ? el("span", { text: "続きから" }) : null)));
      }
      v.append(ul);
    }
  }

  // 前に開いた試作版の識別子を保持する。初版比較はこの基準を変更しない。
  async function changesFor(d, mode) {
    let head, src, history;
    try {
      history = await recentHistory(d);
      head = history[0];
      src = await getDocAt(d, head);
    } catch (e) {
      if (e instanceof Stale || e instanceof AuthError) throw e;
      return { src: await getDoc(d), marks: null };
    }
    const rec = prefs.seen[d.key];
    const valid = rec && SHA.test(rec.head || "") && SHA.test(rec.base || "");
    const base = valid ? (rec.head === head ? rec.base : rec.head) : head;
    const result = { src, seen: { base, head } };
    if (mode === "manuscript") return result;
    try {
      // 直前から5つ前までは閲覧履歴や「確認した」と独立し、同一パスの保存履歴で決める。
      const savedIndex = SAVED_MODES.indexOf(mode) + 1;
      const ref = savedIndex ? history[savedIndex]
        : mode === "first" ? (history.length < HISTORY_LIMIT ? history.at(-1) : await initialSha(d, head)) : base;
      if (!ref) return { ...result, marks: null, missing: true };
      const old = ref === head ? src : await getDocAt(d, ref);
      return { ...result, marks: ref === head ? diffLines([], []) : diffLines(cleanLines(old), cleanLines(src)), version: docVersion(old) };
    } catch (e) {
      if (e instanceof Stale || e instanceof AuthError) throw e;
      return { ...result, marks: null };
    }
  }

  function manuscriptChapters(lines) {
    const chapters = new Map();
    let current;
    for (const line of lines) {
      const heading = /^##\s+(\S+)/.exec(line)?.[1];
      if (heading) {
        current = [];
        chapters.set(heading, current);
      }
      if (current) current.push(line);
    }
    return chapters;
  }

  async function compareWithManuscript(d, src) {
    try {
      const baseDoc = DOCS.find(doc => doc.key === d.compare.key);
      const official = cleanLines(await getDoc(baseDoc)).map(line => baseDoc.path.endsWith(".txt") && CHAPTER_TXT.test(line) ? "## " + line : line);
      const draft = cleanLines(src);
      const wanted = manuscriptChapters(draft);
      const available = manuscriptChapters(official);
      if (!wanted.size || [...wanted.keys()].some(ch => !available.has(ch))) return {};
      const firstChapter = draft.findIndex(line => /^##\s+\S/.test(line));
      const old = draft.slice(0, firstChapter).concat(...[...wanted.keys()].map(ch => available.get(ch)));
      const marks = diffLines(old, draft);
      const version = official.find(line => line.startsWith("版識別："))?.match(/R\d+\s*$/)?.[0].trim();
      return { marks, version };
    } catch (e) {
      if (e instanceof Stale || e instanceof AuthError) throw e;
      return {};
    }
  }

  const previousChange = el("button", {
    type: "button", "aria-label": "前の変更へ", text: "差分↑", disabled: true,
  });
  const nextChange = el("button", {
    id: "next-change", type: "button", "aria-label": "次の変更へ", text: "差分↓", disabled: true,
  });
  const foldOldDiff = el("button", { type: "button", class: "diff-fold", hidden: true, text: "変更前を畳む・削除を隠す" });
  let hideDeletedDiff = false; // 表示だけの設定。比較版を切り替えても、このタブでは維持する。
  const diffNav = el("div", { class: "diff-nav", role: "group", "aria-label": "試作の差分操作", hidden: true }, previousChange, nextChange, foldOldDiff);
  const latestReply = el("button", {
    type: "button", "aria-label": "最新の返信へ", text: "最新レス", hidden: true,
  });
  const prevReply = el("button", { type: "button", "aria-label": "前の投稿へ", text: "前レス ↑" });
  const nextReply = el("button", { type: "button", "aria-label": "次の投稿へ", text: "次レス ↓" });
  const replyNav = el("nav", { class: "reply-nav", "aria-label": "投稿間を移動", hidden: true }, prevReply, nextReply);
  const githubPost = el("a", { class: "btn", target: "_blank", rel: "noopener noreferrer", hidden: true });
  const readerActions = el("div", { class: "reader-actions", role: "group", "aria-label": "読むページの操作" },
    diffNav, latestReply, githubPost, $("refresh"), replyNav);
  document.body.append(readerActions);

  function setLatestReply(target) {
    latestReply.hidden = !target;
    latestReply.onclick = target ? () => {
      const top = target.getBoundingClientRect().top + scrollY - barHeight() - 12;
      scrollTo({ top, behavior: "auto" });
    } : null;
  }

  function setGitHubPost(href, label) {
    githubPost.hidden = !href;
    if (!href) {
      githubPost.removeAttribute("href");
      return;
    }
    githubPost.href = href;
    githubPost.textContent = label;
  }

  function setChangeJump(jump) {
    previousChange.onclick = jump ? () => jump(-1) : null;
    nextChange.onclick = jump ? () => jump(1) : null;
    previousChange.disabled = nextChange.disabled = !jump;
  }
  let diffPickerObserver = null;
  function resetDiffNav() {
    setChangeJump(null);
    foldOldDiff.hidden = true;
    foldOldDiff.onclick = null;
    diffPickerObserver?.disconnect();
    diffPickerObserver = null;
    readerActions.style.removeProperty("--diff-picker-height");
    diffNav.hidden = true;
    diffNav.querySelector(".diff-picker")?.remove();
  }
  function fitDiffButtons(picker, live) {
    diffPickerObserver?.disconnect();
    const fit = () => {
      if (!live() || !picker.isConnected) return;
      const height = picker.getBoundingClientRect().height;
      if (height > 0) readerActions.style.setProperty("--diff-picker-height", height + "px");
    };
    fit();
    if (typeof ResizeObserver !== "undefined") {
      diffPickerObserver = new ResizeObserver(fit);
      diffPickerObserver.observe(picker);
    }
  }

  function adjacentChange(positions, current, direction) {
    if (direction > 0) return positions.find(top => top > current + 3) ?? positions[0];
    return positions.findLast(top => top < current - 3) ?? positions.at(-1);
  }

  function changeControls(d, box, live, { marks, seen, mode, version, missing }) {
    if (!tracksChanges(d)) return null;
    const hunks = marks?.hunks || 0;
    const buttons = [];
    const savedIndex = SAVED_MODES.indexOf(mode) + 1;
    const target = savedIndex ? (savedIndex === 1 ? "直前の保存版" : savedIndex + "つ前の保存版")
      : { first: "初版", previous: "前に開いた試作版", manuscript: "現行本文" }[mode];
    const label = target + (version ? " " + version : "") + "との差分";
    const description = missing ? target + "はまだありません。"
      : marks ? (hunks ? label + "（" + hunks + "か所）" : label + "はありません。")
      : label + "を表示できませんでした。";
    if (hunks) {
      const spots = [...box.querySelectorAll(".change-start")];
      const before = [...box.querySelectorAll("details.was")];
      const deleted = [...box.querySelectorAll(".gone")];
      const updateJump = () => {
        const visible = spots.filter(spot => !spot.hidden);
        setChangeJump(visible.length ? direction => {
          if (!live()) return;
          const current = scrollY;
          const offset = barHeight() + 12;
          const max = document.scrollingElement.scrollHeight - document.scrollingElement.clientHeight;
          const positions = visible.map(spot => Math.min(max, Math.max(0, spot.getBoundingClientRect().top + current - offset)));
          const top = adjacentChange(positions, current, direction);
          scrollTo({ top, behavior: "auto" });
        } : null);
      };
      const updateOld = collapse => {
        if (collapse) for (const old of before) old.open = false;
        for (const old of deleted) old.hidden = hideDeletedDiff;
        const hiding = deleted.length && hideDeletedDiff;
        foldOldDiff.textContent = hiding ? "削除を表示" : before.length && deleted.length ? "変更前を畳む・削除を隠す" : before.length ? "変更前を畳む" : "削除を隠す";
        foldOldDiff.title = hiding ? "非表示の削除箇所を再表示（変更前は個別に開けます）" : "変更前を一括で畳み、削除箇所を非表示にする";
        foldOldDiff.classList.toggle("is-compact", !!hiding);
        updateJump();
      };
      if (before.length || deleted.length) {
        foldOldDiff.hidden = false;
        foldOldDiff.onclick = () => {
          if (!live()) return;
          const edge = barHeight() + 12;
          // 旧文が上方で大きく縮んでも、現在読んでいる本文を目印にして位置を保つ。
          const anchor = [...box.children].find(node => !node.matches(".was, .gone, .gap") && node.getBoundingClientRect().bottom > edge);
          const anchorTop = anchor?.getBoundingClientRect().top;
          const restore = deleted.length && hideDeletedDiff;
          if (deleted.length) hideDeletedDiff = !hideDeletedDiff;
          updateOld(!restore);
          if (anchor && anchorTop != null) {
            const desiredTop = anchorTop >= innerHeight ? edge : anchorTop;
            scrollBy({ top: anchor.getBoundingClientRect().top - desiredTop, behavior: "auto" });
          }
        };
      }
      updateOld(hideDeletedDiff);
      if (mode === "previous" && seen) {
        const seenIt = () => { if (!live()) return; prefs.seen[d.key] = { base: seen.head, head: seen.head }; savePrefs(); route(true); };
        buttons.push(el("button", { type: "button", class: "btn", text: "確認した", onclick: seenIt }));
      }
    }
    // 版選択は差分移動と同じ追従操作列に置く。差分がなくても比較対象は切り替えられる。
    const targets = SAVED_MODES.map((key, i) => [key, i === 0 ? "直前版" : (i + 1) + "つ前"]);
    targets.push(["first", "初版"], ["previous", "閲覧版"]);
    if (d.compare) targets.push(["manuscript", "現行本文"]);
    const picker = el("select", { class: "btn diff-picker", "aria-label": "差分の比較対象", title: "差分の比較対象", onchange: e => {
      if (!live()) return;
      const selected = e.target.value;
      if (targets.some(([key]) => key === selected)) location.hash = "#doc=" + d.key + (selected === "manuscript" ? "" : "&compare=" + selected);
    } }, targets.map(([key, name]) => el("option", { value: key, selected: key === mode, text: name + (key === mode && version ? " " + version : "") })));
    diffNav.querySelector(".diff-picker")?.remove();
    diffNav.prepend(picker);
    diffNav.hidden = false;
    fitDiffButtons(picker, live);
    return el("div", { class: "changes" }, el("span", { text: description }), buttons);
  }

  let updateChapterButtons = null;
  function syncChapterButtons() { updateChapterButtons?.(); }
  function ttsStopSafe() { try { ttsStop(); } catch (e) { /* 読み上げ未初期化 */ } }
  addEventListener("scroll", syncChapterButtons, { passive: true });
  addEventListener("resize", syncChapterButtons);

  function chapterNavigation(headings) {
    if (headings.length < 2) return null;
    const position = () => {
      const edge = barHeight() + 12;
      const scroller = document.scrollingElement;
      if (scrollY > 0 && scrollY >= scroller.scrollHeight - scroller.clientHeight - 2) return headings.length - 1;
      return headings.findLastIndex(heading => heading.getBoundingClientRect().top <= edge);
    };
    const jump = step => {
      const chapter = headings[position() + step];
      if (!chapter) return;
      closeToc();
      chapter.scrollIntoView({ block: "start" });
      syncChapterButtons();
    };
    const prev = el("button", { type: "button", text: "← 前の章", onclick: () => jump(-1) });
    const next = el("button", { type: "button", text: "次の章 →", onclick: () => jump(1) });
    const nav = el("div", { class: "chapter-nav", role: "group", "aria-label": "章を移動" }, prev, next);
    updateChapterButtons = () => {
      if (!nav.isConnected) { updateChapterButtons = null; return; }
      const i = position();
      prev.disabled = i <= 0;
      next.disabled = i === headings.length - 1;
    };
    return nav;
  }

  const profiles = [
  [
    "第一部『名もなき月』",
    [
      {
        "name": "ワイズ",
        "img": "portraits/wise.webp",
        "role": "ミラルディア第三王子",
        "desc": "魔法と学問に通じる。沿岸で起きた異変の調査に赴く。",
        "pictures": [
          [
            "portraits/full/wise.webp",
            "ワイズ"
          ],
          [
            "portraits/full/wise-tozuki.webp",
            "ワイズと燈月"
          ]
        ]
      },
      {
        "name": "ヤン",
        "img": "portraits/yan.webp",
        "role": "牛頭隊隊長",
        "desc": "巨躯の剣士で、ワイズの護衛を務める友人。物言いは率直で、よく笑う。",
        "pictures": [
          [
            "portraits/full/yan.webp",
            "ヤン"
          ]
        ]
      },
      {
        "name": "レオン",
        "img": "portraits/leon.webp",
        "role": "観測官・宮廷書記官補",
        "desc": "記録と観測を得意とする。現地とワイズの間に立ち、調査の実務を取りまとめる。",
        "pictures": [
          [
            "portraits/full/leon.webp",
            "レオン"
          ]
        ]
      },
      {
        "name": "ジルド",
        "img": "portraits/jirudo.webp",
        "role": "バネス辺境伯領の徴税官",
        "desc": "港や商人の事情に通じ、沿岸の調査でワイズたちと関わる。",
        "pictures": [
          [
            "portraits/full/jirudo.webp",
            "ジルド"
          ]
        ]
      }
    ]
  ],
  [
    "第二部『歩みの先に』",
    [
      {
        "name": "アンジュ",
        "img": "portraits/ange.webp",
        "role": "サジュラン侯爵の娘",
        "desc": "快活で礼儀正しい。館の手配から領内の相談まで、細かいところにも目が届く。",
        "pictures": [
          [
            "portraits/full/ange.webp",
            "アンジュ"
          ]
        ]
      },
      {
        "name": "ジュシオ",
        "img": "portraits/jushio.webp",
        "role": "アンジュの弟",
        "desc": "人懐こく、剣の稽古が好き。村へよく足を運び、住民や職人と一緒に手を動かす。",
        "pictures": [
          [
            "portraits/full/jushio.webp",
            "ジュシオ"
          ]
        ]
      },
      {
        "name": "マサルド・サジュラン",
        "img": "portraits/masarudo.webp",
        "role": "サジュラン侯爵",
        "desc": "アンジュとジュシオの父。侯爵家の当主として領地を治め、ハルシオン帝国の宮廷にも仕える。",
        "pictures": [
          [
            "portraits/full/masarudo.webp",
            "マサルド・サジュラン"
          ]
        ]
      }
    ]
  ],
  [
    "招待者非表示",
    [
      {
        "name": "燈月（とおづき）",
        "img": "portraits/tozuki.webp",
        "role": "旅の途中で出会う少女",
        "desc": "長い黒髪の少女。聞き慣れない言葉を一つずつ覚え、自分から人に話しかけるようになる。",
        "pictures": [
          [
            "portraits/full/tozuki.webp",
            "燈月（とおづき）"
          ],
          [
            "portraits/full/wise-tozuki.webp",
            "ワイズと燈月"
          ]
        ]
      },
      {
        "name": "ミラゴナイト",
        "img": "portraits/miragonite.webp?v=b033acb4",
        "role": "ミラルディア王太子",
        "desc": "ワイズの異母兄。近衛を率いて、異変の調査が進む沿岸へ向かう。",
        "pictures": [
          [
            "portraits/full/miragonite.webp?v=f7a41fdb",
            "ミラゴナイト"
          ]
        ]
      },
      {
        "name": "ウルムリタ",
        "img": "portraits/ulmurita.webp",
        "role": "王太子に同行する謎の女性",
        "desc": "薄布をまとい、王太子の一行とともに集積所へ向かう。",
        "pictures": [
          [
            "portraits/full/ulmurita.webp",
            "ウルムリタ"
          ]
        ]
      },
      {
        "name": "アティア",
        "img": "portraits/atia.webp",
        "role": "伝承に名を残す始祖の一人",
        "desc": "外界から隔てられた地で、その名が語り継がれている。",
        "pictures": [
          [
            "portraits/full/atia.webp",
            "アティア"
          ]
        ]
      }
    ]
  ]
];
  function afterFirst() {
    const group = el("details",{class:"extras"},el("summary",{text:"人物と三段階地形図"}));
    const dialog = el("dialog",{class:"portrait-view"});
    const photo = el("img",{alt:""});
    dialog.append(photo,el("p",{text:"タップで閉じる"}));
    dialog.onclick = () => dialog.close();
    group.addEventListener("toggle",()=>{
      if (!group.open || group.children.length > 1) return;
      const pair = el("div",{class:"pair"});
      for (const c of profiles[2][1].slice(0,2)) {
        const button = el("button",{type:"button","aria-label":c.name+"の画像を拡大",onclick:()=>{
          photo.src=c.pictures[0][0]; photo.alt=c.name;
          dialog.setAttribute("aria-label",c.name);
          dialog.showModal();
        }},el("img",{src:c.img,alt:c.name}));
        pair.append(el("article",{},button,el("h3",{text:c.name}),el("small",{text:c.role}),el("p",{text:c.desc})));
      }
      const frame = bookTabs.terrain();
      group.append(pair,el("h3",{text:"千年前・隔絶中・完全崩壊後"}),frame,
        el("button",{class:"fold-end",text:"閉じる",onclick:()=>{
          group.open=false;group.querySelector("summary").focus({preventScroll:true});
          group.scrollIntoView({block:"center"});
        }}));
    });
    return el("section",{class:"after-first"},group,dialog,
      el("a",{class:"btn",href:"#doc=part2&ch=序章",text:"第二部を開く"}));
  }

  async function showDoc(key, chapter, comparison) {
    const d = DOCS.find(d => d.key === key);
    if (!d) return showLibrary();
    setTab(d.novel ? "read" : "lib");
    setToc([]);
    const live = ticket();
    busy();
    try {
      const mode = (["first", "previous"].includes(comparison) || SAVED_MODES.includes(comparison)) ? comparison : d.compare ? "manuscript" : "previous";
      let src, marks, seen, version, missing;
      if (tracksChanges(d)) {
        ({ src, marks, seen, version, missing } = await changesFor(d, mode));
        if (!live()) return;
        if (mode === "manuscript") ({ marks, version } = await compareWithManuscript(d, src));
      } else src = await getDoc(d);
      if (!live()) return;
      const { box, heads } = render(src, { novel: d.novel, txt: d.path.endsWith(".txt"), marks });
      const bar = el("div", { class: "docbar" },
        el("span", { class: "title", text: d.name }),
        el("a", { class: "btn", href: "#", text: "一覧へ" }),
        el("a", { class: "btn", href: WEB + "/blob/main/" + enc(d.path), target: "_blank", rel: "noopener noreferrer", text: "GitHubで開く" }));
      const kids = [bar];
      if (d.shelf!=="本文" && heads.length > 1) {
        const grid = el("div", { class: "toc-grid" });
        for (const [name, id] of heads) grid.append(el("a", { href: "#", text: name, onclick: e => { e.preventDefault(); $(id).scrollIntoView(); } }));
        kids.push(el("details", { class: "toc" }, el("summary", { text: "目次（" + heads.length + "）" }), grid));
      }
      const controls = changeControls(d, box, live, { marks, seen, mode, version, missing });
      if (controls) kids.push(controls);
      kids.push(box);
      if (d.key === "part1") kids.push(afterFirst());
      if (d.shelf === "本文") {
        const navigation = chapterNavigation(heads.map(([, id]) => box.querySelector("#" + id)));
        if (navigation) readerActions.prepend(navigation);
      }
      view().replaceChildren(...kids);
      if (seen) {
        prefs.seen[d.key] = seen;
        savePrefs();
      }
      if(d.shelf==="本文") cache.set("chapters:"+d.key,chapterEntries(box,heads));
      setToc(heads,d.shelf==="本文"?d:null);
      $("ttsbtn").hidden = !d.novel;
      if (d.novel) lastDraft = d.shelf === "本文" ? null : {key:d.key, comparison};
      if (d.shelf === "本文") { prefs.lastBook = d.key; savePrefs(); }
      syncBar();
      const blocks = trackPosition(d.key, box);
      const target = chapter ? heads.find(([n]) => n === chapter) : null;
      if (target) $(target[1]).scrollIntoView();
      else if (blocks[prefs.pos[d.key]] && (prefs.pos[d.key] || readOffsets[d.key] != null)) {
        const y = blocks[prefs.pos[d.key]].getBoundingClientRect().top + scrollY;
        scrollTo(0, y - barHeight() - 8 + (readOffsets[d.key] || 0));
      }
      else scrollTo(0, 0);
      syncChapterButtons();
    } catch (e) { fail(e, live); }
  }

  function stateOf(issue) { const names = issue.labels.map(l => l.name); return STATES.find(s => names.includes(s)) || (issue.state === "closed" ? "閉" : ""); }
  // 書き込みの最後の行だけを見る（引用の中の署名は数えない）。署名は本人の証明ではない。
  // 状態ごとに色を分ける（GitHub のラベルと同じ色）
  function badge(state) { const i = STATES.indexOf(state); return el("span", { class: "badge" + (i >= 0 ? " st" + i : ""), text: state || "—" }); }
  function signer(body) {
    const lines = (body || "").replace(/(^|\n)---\n_Generated[\s\S]*$/, "").split("\n").map(s => s.trim()).filter(Boolean);
    const m = /^—\s*(リリィ|ライラ|しょうご|Lily|Lyra)$/.exec(lines[lines.length - 1] || "");
    return m ? ({ Lily: "リリィ", Lyra: "ライラ" }[m[1]] || m[1]) : "しょうご";
  }

  async function showMeeting(all) {
    setTab("meeting"); current = null;
    const live = ticket();
    busy();
    try {
      const fetched = await getIssues();
      if (!live()) return;
      const issues = fetched.filter(i => all || (i.state === "open" && !DONE.includes(stateOf(i))));
      issues.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      const ul = el("ul", { class: "issues" });
      for (const i of issues) {
        ul.append(el("li", {}, el("a", { href: "#issue=" + i.number },
          el("span", {}, "#" + i.number + " " + i.title),
          el("span", { class: "meta" }, badge(stateOf(i)), el("span", { text: "更新 " + jst(i.updated_at) }), el("span", { text: "返信 " + i.comments })))));
      }
      view().replaceChildren(
        el("h1", { text: "編集会議" }),
        el("div", { class: "actions" },
          el("button", { type: "button", "aria-pressed": String(!all), onclick: () => { location.hash = "#meeting"; } , text: "進行中" }),
          el("button", { type: "button", "aria-pressed": String(!!all), onclick: () => { location.hash = "#meeting=all"; }, text: "すべて" })),
        el("div", { class: "actions" },
          el("a", { class: "btn", href: NEW_DEBATE, target: "_blank", rel: "noopener noreferrer", text: "新しい協議（GitHub）" })),
        issues.length ? ul : el("p", { class: "note", text: "該当する議題はありません。" }));
      setGitHubPost(NEW_TOPIC, "GitHubで投稿");
    } catch (e) { fail(e, live); }
  }

  function quoteFor(body) {
    const lines = (body || "").replace(/<\/?sub>/g, "").split("\n").map(s => s.trim()).filter(s => s && !s.startsWith("（元の書き込み") && !s.startsWith("（相談部屋"));
    return lines.slice(0, 3).map(s => "> " + s).join("\n") + "\n\n";
  }
  let toastTimer = null;
  function toast(text) { $("toast").textContent = text; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $("toast").textContent = ""; }, 4000); }
  // リンクそのもので GitHub を開く（ポップアップとして止められないように）。クリックの間に引用を写す。
  function quoteLink(body, url) {
    return el("a", { class: "btn", href: url, target: "_blank", rel: "noopener noreferrer", text: "引用して返信", onclick: () => {
      try {
        navigator.clipboard.writeText(quoteFor(body)).then(() => toast("引用を写しました。GitHub の返信欄に貼ってください。"), () => toast("引用を写せませんでした。GitHub で直接引用してください。"));
      } catch (e) { toast("引用を写せませんでした。GitHub で直接引用してください。"); }
    } });
  }

  // 保存するのは投稿IDと表示位置だけ。議題の本文は保存しない。
  const replyEdge = () => barHeight() + 12;
  function issuePosts(n) {
    return [...view().querySelectorAll(".post[data-thread='" + n + "']")];
  }
  function anchorIssue(n, posts) {
    if (!posts.length) return;
    const edge = replyEdge();
    const post = posts.findLast(p => p.getBoundingClientRect().top <= edge) || posts[0];
    prefs.issuePos[n] = { id: post.id, offset: edge - post.getBoundingClientRect().top };
    savePrefs();
  }
  function restoreIssue(n, posts) {
    const saved = prefs.issuePos[n];
    const post = saved && posts.find(p => p.id === saved.id);
    if (!post) { scrollTo(0, 0); return; }
    const offset = Number.isFinite(saved.offset) ? Math.min(saved.offset, Math.max(0, post.offsetHeight - 10)) : 0;
    scrollTo({ top: Math.max(0, post.getBoundingClientRect().top + scrollY + offset - replyEdge()), behavior: "auto" });
  }
  let updateReplyButtons = null;
  function setReplyNavigation(posts = []) {
    updateReplyButtons = null;
    replyNav.hidden = posts.length < 2;
    prevReply.onclick = nextReply.onclick = null;
    if (posts.length < 2) return;
    const position = () => {
      const root = document.scrollingElement;
      if (scrollY > 0 && root.scrollHeight - root.clientHeight - scrollY <= 2) return posts.length - 1;
      return posts.findLastIndex(p => p.getBoundingClientRect().top <= replyEdge() + 3);
    };
    updateReplyButtons = () => {
      if (!posts[0].isConnected) return;
      const index = position();
      prevReply.disabled = index <= 0;
      nextReply.disabled = index >= posts.length - 1;
    };
    const jump = step => {
      const post = posts[position() + step];
      if (!post) return;
      scrollTo({ top: Math.max(0, post.getBoundingClientRect().top + scrollY - replyEdge()), behavior: "auto" });
      updateReplyButtons?.();
    };
    prevReply.onclick = () => jump(-1);
    nextReply.onclick = () => jump(1);
    updateReplyButtons();
  }
  addEventListener("scroll", () => updateReplyButtons?.(), { passive: true });
  addEventListener("resize", () => updateReplyButtons?.());
  addEventListener("pagehide", () => current?.());

  async function showIssue(n) {
    setTab("meeting"); 
    const previous = issuePosts(n);
    if (previous.length) anchorIssue(n, previous);
    current = null;
    setLatestReply(null);
    setReplyNavigation();
    const live = ticket();
    // 同じ議題の更新中は現在の投稿を残し、画面を先頭に戻さない。
    if (!previous.length) busy();
    try {
      const { issue, comments } = await getThread(n);
      if (!live()) return;
      if (previous.length) anchorIssue(n, previous);
      const url = WEB + "/issues/" + n;
      const post = (who, when, body, first, id) => {
        const key = "issue-" + n + "-" + id;
        const content = render(body || "", {}).box;
        content.id = key + "-text";
        const fold = el("button", { type: "button", class: "fold-post", "aria-controls": content.id });
        const endFold = el("button", { type: "button", class: "fold-end", "aria-controls": content.id, "aria-label": "この投稿を畳む", title: "畳む", text: "∧" });
        const end = el("div", { class: "post-end" }, endFold);
        const article = el("article", { id: key, "data-thread": n, class: "post" + (first ? " first" : "") },
          el("header", {},
            el("span", { class: "who", text: who }),
            el("span", { class: "meta", text: jst(when) }),
            quoteLink(body, url + "#partial-timeline"), fold), content, end);
        const setFold = (closed, save = true) => {
          content.hidden = closed;
          end.hidden = closed;
          endFold.setAttribute("aria-expanded", String(!closed));
          article.classList.toggle("is-collapsed", closed);
          fold.textContent = closed ? "開く ▸" : "畳む ▾";
          fold.setAttribute("aria-expanded", String(!closed));
          if (save) {
            if (closed) prefs.foldedPosts[key] = true; else delete prefs.foldedPosts[key];
            savePrefs();
          }
        };
        setFold(prefs.foldedPosts[key] === true, false);
        const toggleFold = (fromEnd = false) => {
          const closing = !content.hidden;
          setFold(closing);
          if (fromEnd && closing) fold.focus({ preventScroll: true });
          if (closing && article.getBoundingClientRect().top < replyEdge()) {
            scrollTo({ top: Math.max(0, article.getBoundingClientRect().top + scrollY - replyEdge()), behavior: "auto" });
          }
          current?.();
          updateReplyButtons?.();
        };
        fold.addEventListener("click", () => toggleFold());
        endFold.addEventListener("click", () => toggleFold(true));
        return { article, setFold };
      };
      const entries = comments.map(c => post(signer(c.body), c.created_at, c.body, false, "comment-" + c.id));
      const latest = entries.at(-1)?.article;
      if (prefs.order === "new") entries.reverse();
      entries.unshift(post(signer(issue.body), issue.created_at, issue.body, true, "body"));
      const posts = entries.map(e => e.article);
      const toggle = el("button", { type: "button", onclick: () => { current?.(); prefs.order = prefs.order === "new" ? "old" : "new"; savePrefs(); showIssue(n); }, text: prefs.order === "new" ? "新しい順（古い順にする）" : "古い順（新しい順にする）" });
      const foldAll = closed => {
        anchorIssue(n, posts);
        entries.forEach(e => e.setFold(closed));
        restoreIssue(n, posts);
        current?.();
        updateReplyButtons?.();
      };
      const collapse = el("button", { type: "button", text: "すべて畳む", onclick: () => foldAll(true) });
      const expand = el("button", { type: "button", text: "すべて開く", onclick: () => foldAll(false) });
      view().replaceChildren(
        el("div", { class: "docbar" }, el("span", { class: "title", text: "#" + n + " " + issue.title }), el("a", { class: "btn", href: "#meeting", text: "一覧へ" })),
        el("p", { class: "meta" }, badge(stateOf(issue)), " ", issue.labels.map(l => l.name).filter(x => !STATES.includes(x)).join("・")),
        el("div", { class: "actions" }, toggle, collapse, expand),
        ...posts);
      setGitHubPost(url + "#partial-timeline", "GitHubで返信");
      setLatestReply(latest);
      restoreIssue(n, posts);
      current = () => anchorIssue(n, posts);
      setReplyNavigation(posts);
    } catch (e) { fail(e, live); }
  }

  function route(restorePosition = false) {
    if (!unlocked || !token) return;
    if (current) current();
    current = null; clearTimeout(posTimer);
    resetDiffNav();
    setGitHubPost(null);
    setLatestReply(null);
    setReplyNavigation();
    readerActions.querySelector(".chapter-nav")?.remove();
    syncChapterButtons();
    ttsStopSafe(); $("ttsbtn").hidden = true;
    let p = {};
    try {
      p = Object.fromEntries(location.hash.slice(1).split("&").filter(Boolean).map(s => { const i = s.indexOf("="); return i < 0 ? [s, ""] : [s.slice(0, i), decodeURIComponent(s.slice(i + 1))]; }));
    } catch (e) { p = {}; }
    const resource=/^#(people|map|scenes)(?:-([012]))?$/.exec(location.hash);
    if (resource) {
      routeSeq++;
      const kind = resource[1];
      setTab(kind);
      const part=resource[2]!=null ? +resource[2] : lastDraft ? 2 : Math.max(0,books.findIndex(d=>d.key===prefs.lastBook));
      setToc([],books[part]);
      if(lastDraft && part===2 && resource[2]==null) $("tabs").querySelector('[data-tab="read"]').href="#read";
      if(kind==="people") {
        const trio=[...profiles[0][1].slice(0,2),profiles[2][1][0]];
        const visible=[profiles[0][1], [...trio,profiles[2][1][1],...profiles[1][1]], trio][part];
        const cast=el("div",{class:"cast"},el("h2",{text:titleOf(books[part])}));
        if(visible.length) cast.append(bookTabs.roster(visible));
        const hidden=profiles[2][1].filter(c=>!visible.includes(c));
        cast.append(el("details",{class:"owner-only"},el("summary",{text:"招待者非表示"}),bookTabs.roster(hidden)));
        view().replaceChildren(el("header",{class:"cast-head"},el("h1",{text:"登場人物"})),cast);
      } else view().replaceChildren(bookTabs.panel(kind,part));
      syncBar();scrollTo(0,0);
    } else if ("read" in p) {
      const last = DOCS.find(d=>d.shelf==="本文" && d.key===prefs.lastBook);
      if (lastDraft) showDoc(lastDraft.key, undefined, lastDraft.comparison);
      else showDoc(last?.key || "part1");
    } else if ("doc" in p) showDoc(p.doc, restorePosition === true ? undefined : p.ch, p.compare);
    else if ("issue" in p && /^[1-9]\d{0,5}$/.test(p.issue)) showIssue(Number(p.issue));
    else if ("meeting" in p) showMeeting(p.meeting === "all");
    else if ("invite" in p) showInvite();
    else showLibrary();
  }

  // 解錠状態を保ったまま、古い通信とメモリ内キャッシュを破棄して現在の画面を読み直す。
  function refresh() {
    if (!unlocked || !token) return;
    if (current) current();
    current = null; clearTimeout(posTimer);
    gen++; routeSeq++; ctrl.abort(); ctrl = new AbortController(); cache.clear();
    route(true);
  }

  // ---- 鍵 ----
  // 解錠前の行き先。題名は公開TOPから渡された表示用文字列だけを使う（APIへの参照は既存のID）。
  function showGateDestination() {
    const heading = $("gate-title");
    if (!heading) return;
    const p = new URLSearchParams(location.hash.slice(1));
    let name = "本文・資料";
    if (p.has("doc")) {
      const d = DOCS.find(d => d.key === p.get("doc"));
      name = d ? d.name : "本文・資料";
      const ch = p.get("ch");
      if (d && d.novel && ch && /^(序章|[一二三四五六七八九十]+章)$/.test(ch)) name += " ／ " + ch;
    } else if (/^[1-9]\d{0,5}$/.test(p.get("issue") || "")) {
      const title = (p.get("title") || "").replace(/[\r\n]/g, " ").trim().slice(0, 180);
      name = "編集会議 #" + p.get("issue") + (title ? " " + title : "");
    } else if (p.has("invite")) name = "招待メッセージ";
    else if (p.has("meeting")) name = p.get("meeting") === "all" ? "編集会議（履歴・全議題）" : "編集会議";
    heading.textContent = name;
  }
  function gate(message) {
    showGateDestination();
    $("tabs").hidden = true; $("gate").hidden = false; view().hidden = true; $("tools").hidden = true;
    const saved = !!load(VAULT);
    $("setup").hidden = saved; $("unlock").hidden = !saved;
    $("keymgmt").hidden = !saved; $("keymgmt").open = false;
    $("gate-msg").textContent = message || "";
    (saved ? $("pass") : $("token")).focus();
    if (saved) startPassWatch();
  }
  function opened() {
    unlocked = true; clearTimeout(autoTimer); stopPassWatch();
    $("tabs").hidden = false; $("gate").hidden = true; view().hidden = false; $("tools").hidden = false; syncBar();
    $("token").value = ""; $("newpass").value = ""; $("pass").value = "";
    route();
  }
  function lock(message) {
    gen++; routeSeq++; ctrl.abort(); ctrl = new AbortController();
    unlocked = false; token = null; cache.clear(); current = null; clearTimeout(posTimer); setToc([]);
    clearTimeout(autoTimer); stopPassWatch(); passRevision++; composing = false;
    $("token").value = ""; $("newpass").value = ""; $("pass").value = "";
    view().replaceChildren(); gate(message);
    resetDiffNav();
    setGitHubPost(null);
    setLatestReply(null);
    setReplyNavigation();
  }
  // 本文と議題を実際に読めるかを確かめる（読み取り専用かどうかは、ここでは確かめられない。鍵を作る画面で確かめる）。
  async function check(tok, g) {
    if (g !== gen) return false;
    token = tok;
    try {
      await gh("");
      await gh("/contents/" + enc("README.md"), true);
      await gh("/issues?per_page=1");
      return g === gen;
    } catch (e) {
      if (g !== gen) return false;
      token = null;
      $("gate-msg").textContent = e instanceof AuthError ? e.message : "本文か議題を読む権限がありません。鍵の権限（Contents と Issues の読み取り）を確かめてください。";
      return false;
    }
  }
  let submitting = false, autoTimer = null, passRevision = 0, composing = false;
  let passWatch = null, seenPass = "";
  async function once(form, job) {
    if (submitting) return;
    submitting = true;
    for (const b of form.querySelectorAll("button")) b.disabled = true;
    try { await job(); } finally { submitting = false; for (const b of form.querySelectorAll("button")) b.disabled = false; }
  }

  $("remember").addEventListener("change", e => { $("pass-row").hidden = !e.target.checked; });
  $("setup").addEventListener("submit", e => { e.preventDefault(); once($("setup"), async () => {
    const g = gen, tok = $("token").value.trim();
    if (!tok) return;
    if ($("remember").checked && weakPass($("newpass").value)) { $("gate-msg").textContent = "合言葉は12文字以上にしてください（数字だけは不可）。"; return; }
    $("gate-msg").textContent = "確かめています…";
    if (!(await check(tok, g)) || g !== gen) return;
    let note = "";
    if ($("remember").checked) {
      $("gate-msg").textContent = "保存しています…";
      try { if (!(await seal(tok, $("newpass").value, g))) note = "この端末には保存できませんでした。次も鍵を入れてください。"; }
      catch (err) { if (g !== gen) return; note = "この端末には保存できませんでした。次も鍵を入れてください。"; }
    }
    if (g !== gen) return;
    opened();
    if (note) toast(note);
  }); });
  // 入力の確定はボタン・Enterに加え、入力が止まった時にも行う。
  // 入力途中の照合は成功しても、入力が変わった後やロック後には開かない。
  function canAutoUnlock() {
    return !unlocked && !$("gate").hidden && !$("unlock").hidden && !composing && $("pass").value.length > 0;
  }
  function scheduleUnlock() {
    clearTimeout(autoTimer);
    if (!canAutoUnlock() || submitting) return;
    autoTimer = setTimeout(() => { if (canAutoUnlock()) attemptUnlock(true); }, 300);
  }
  function stopPassWatch() {
    clearInterval(passWatch); passWatch = null; seenPass = "";
  }
  // iOS等の自動入力が input/change を発火しない場合にも、値の変化だけを検出する。
  // 解錠画面の間だけ監視し、同じ値を繰り返し照合しない。保存時の強度条件は変更しない。
  function startPassWatch() {
    stopPassWatch();
    if ($("pass").value) passChanged();
    passWatch = setInterval(() => {
      if (!unlocked && !$("gate").hidden && !$("unlock").hidden && !composing && $("pass").value !== seenPass) passChanged();
    }, 250);
  }
  function passChanged() {
    seenPass = $("pass").value;
    passRevision++;
    if (!unlocked && !$("unlock").hidden) $("gate-msg").textContent = "";
    scheduleUnlock();
  }
  async function attemptUnlock(auto) {
    clearTimeout(autoTimer);
    if (submitting || unlocked || $("gate").hidden || $("unlock").hidden || composing || !$("pass").value) return;
    const g = gen, revision = passRevision, entered = $("pass").value;
    const valid = () => g === gen && revision === passRevision && !$("unlock").hidden && !composing && $("pass").value === entered;
    await once($("unlock"), async () => {
      $("gate-msg").textContent = "開いています…";
      let tok;
      try { tok = await unseal(entered); } catch (err) {
        if (valid()) {
          $("gate-msg").textContent = auto ? "合言葉が違うか、入力の途中です。" : "合言葉が違います。";
          if (!auto) $("pass").select();
        }
        return;
      }
      if (!valid()) return;
      const ok = await check(tok, g);
      if (!valid()) { if (g === gen) { token = null; $("gate-msg").textContent = ""; } return; }
      if (ok) opened();
    });
    if (g === gen && !unlocked && revision !== passRevision) scheduleUnlock();
  }
  $("pass").addEventListener("input", passChanged);
  $("pass").addEventListener("change", () => { if ($("pass").value !== seenPass) passChanged(); });
  $("pass").addEventListener("compositionstart", () => { composing = true; passRevision++; clearTimeout(autoTimer); });
  $("pass").addEventListener("compositionend", () => { composing = false; passChanged(); });
  $("unlock").addEventListener("submit", e => { e.preventDefault(); attemptUnlock(false); });
  $("forget").addEventListener("click", () => { store(VAULT, null); lock("この端末から鍵を消しました。"); });
  $("lock")?.remove();
  $("refresh").addEventListener("click", refresh);
  function zoom(d) { prefs.fs = Math.min(1.6, Math.max(.85, Math.round((prefs.fs + d) * 100) / 100)); savePrefs(); document.documentElement.style.setProperty("--fs", prefs.fs + "rem"); }
  $("tocbtn").addEventListener("click", toggleToc);
  addEventListener("keydown", e => { if (e.key === "Escape") closeToc(); });
  $("smaller").addEventListener("click", () => zoom(-.06));
  $("larger").addEventListener("click", () => zoom(.06));
  document.documentElement.style.setProperty("--fs", prefs.fs + "rem");
  addEventListener("hashchange", () => { if (!unlocked) showGateDestination(); route(); });
  // GitHub で書き込んで戻ってきたら、議題を取り直す
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { current?.(); hiddenAt = Date.now(); return; }
    if (!unlocked || !token || Date.now() - hiddenAt < 5000 || !/^#(meeting|issue)/.test(location.hash)) return;
    refresh();
  });

  // ---- 読み上げ（本文だけ。端末内の日本語音声に限る：本文を外部へ送らない） ----
  const TTS_READINGS = [["燈月", "とおづき"]];
  const TTS_VOICE_ORDER = ["Kyoko", "O-ren", "Otoya", "Hattori", "Ayumi", "Haruka", "Ichiro", "Sayaka", "Nanami"];
  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
  const tts = { blocks: [], bi: 0, chunks: [], ci: 0, playing: false, gen: 0, now: null };
  if (typeof prefs.ttsRate !== "number") prefs.ttsRate = 1;
  const ttsPlay = el("button", { type: "button", "aria-label": "一時停止", text: "⏸" });
  const ttsSlower = el("button", { type: "button", "aria-label": "遅く", text: "遅" });
  const ttsRateLabel = el("span", { class: "tts-rate", "aria-live": "polite" });
  const ttsFaster = el("button", { type: "button", "aria-label": "速く", text: "速" });
  const ttsVoiceSel = el("select", { "aria-label": "声" });
  const ttsClose = el("button", { type: "button", "aria-label": "読み上げを終える", text: "×" });
  const ttsPanel = el("div", { class: "tts-panel", role: "group", "aria-label": "読み上げ", hidden: true },
    ttsPlay, ttsSlower, ttsRateLabel, ttsFaster, ttsVoiceSel, ttsClose);
  readerActions.prepend(ttsPanel);
  function ttsLocalVoices() {
    if (!synth) return [];
    const vs = synth.getVoices().filter(v => /^ja\b|^ja-|^ja_/i.test(v.lang) && v.localService);
    const rank = v => { const i = TTS_VOICE_ORDER.findIndex(n => v.name.toLowerCase().includes(n.toLowerCase())); return i < 0 ? 99 : i; };
    return vs.sort((a, b) => rank(a) - rank(b));
  }
  function ttsVoice() {
    const vs = ttsLocalVoices();
    return vs.find(v => v.voiceURI === prefs.ttsVoice) || vs[0] || null;
  }
  function ttsFillVoices() {
    const vs = ttsLocalVoices(), cur = ttsVoice();
    ttsVoiceSel.replaceChildren(...vs.map(v => el("option", { value: v.voiceURI, text: v.name.replace(/\s*\(.*\)\s*$/, "") })));
    if (cur) ttsVoiceSel.value = cur.voiceURI;
    ttsVoiceSel.hidden = vs.length < 2;
  }
  if (synth) synth.addEventListener?.("voiceschanged", ttsFillVoices);
  function ttsRateText() { ttsRateLabel.textContent = prefs.ttsRate.toFixed(1) + "×"; }
  function ttsSplit(text) {
    for (const [a, b] of TTS_READINGS) text = text.split(a).join(b);
    const parts = text.replace(/([。！？!?」』])/g, "$1\n").split("\n").map(t => t.trim()).filter(Boolean);
    const out = [];
    for (const t of parts) {
      if (out.length && (out[out.length - 1] + t).length <= 120) out[out.length - 1] += t; else out.push(t);
    }
    return out.flatMap(t => t.length <= 160 ? [t] : t.match(/[\s\S]{1,140}(?:[、，,]|$)|[\s\S]{1,140}/g));
  }
  function ttsMark(node) {
    tts.now?.classList.remove("tts-now");
    tts.now = node;
    if (!node) return;
    node.classList.add("tts-now");
    const r = node.getBoundingClientRect();
    if (r.top < barHeight() + 8 || r.bottom > innerHeight - 90) node.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function ttsSpeak() {
    if (!tts.playing) return;
    while (tts.bi < tts.blocks.length && tts.ci >= tts.chunks.length) {
      if (tts.chunks.length) { tts.bi++; }
      if (tts.bi >= tts.blocks.length) break;
      tts.chunks = ttsSplit(tts.blocks[tts.bi].textContent || ""); tts.ci = 0;
      if (!tts.chunks.length) { tts.chunks = [""]; tts.ci = 1; }
    }
    if (tts.bi >= tts.blocks.length) { ttsStop(); toast("最後まで読みました。"); return; }
    ttsMark(tts.blocks[tts.bi]);
    const voice = ttsVoice();
    if (!voice) { ttsStop(); toast("端末内の日本語音声が見つかりません。"); return; }
    const u = new SpeechSynthesisUtterance(tts.chunks[tts.ci]);
    u.voice = voice; u.lang = voice.lang; u.rate = prefs.ttsRate;
    const g = ++tts.gen;
    u.onend = () => { if (g !== tts.gen || !tts.playing) return; tts.ci++; ttsSpeak(); };
    u.onerror = e => { if (g !== tts.gen || ["interrupted", "canceled"].includes(e.error)) return; ttsStop(); toast("読み上げを続けられませんでした。"); };
    synth.speak(u);
  }
  function ttsBlocks() {
    const box = view().querySelector(".text.novel");
    if (!box) return [];
    return [...box.children].filter(n => /^(P|H2|H3|H4|BLOCKQUOTE)$/.test(n.tagName) && !n.classList.contains("gap") && (n.textContent || "").trim());
  }
  function ttsStart() {
    if (!synth) { toast("この端末では読み上げを使えません。"); return; }
    ttsFillVoices();
    if (!ttsVoice()) {
      // 声の一覧が後から届く端末がある
      setTimeout(() => { ttsFillVoices(); if (ttsVoice()) ttsStart(); else toast("端末内の日本語音声が見つかりません。端末の設定で日本語の音声を追加してください。"); }, 600);
      return;
    }
    tts.blocks = ttsBlocks();
    if (!tts.blocks.length) return;
    const top = barHeight() + 4;
    let i = tts.blocks.findIndex(n => n.getBoundingClientRect().bottom > top);
    tts.bi = i < 0 ? 0 : i; tts.chunks = ttsSplit(tts.blocks[tts.bi].textContent || ""); tts.ci = 0;
    tts.playing = true; synth.cancel();
    ttsPanel.hidden = false; $("ttsbtn").setAttribute("aria-pressed", "true");
    ttsPlay.textContent = "⏸"; ttsPlay.setAttribute("aria-label", "一時停止"); ttsRateText();
    ttsSpeak();
  }
  function ttsPause() { tts.playing = false; tts.gen++; synth?.cancel(); ttsPlay.textContent = "▶"; ttsPlay.setAttribute("aria-label", "続きを読む"); }
  function ttsResume() { tts.playing = true; ttsPlay.textContent = "⏸"; ttsPlay.setAttribute("aria-label", "一時停止"); ttsSpeak(); }
  function ttsStop() {
    tts.playing = false; tts.gen++; synth?.cancel();
    ttsMark(null); ttsPanel.hidden = true; $("ttsbtn").setAttribute("aria-pressed", "false");
  }
  function ttsRate(d) {
    prefs.ttsRate = Math.min(1.8, Math.max(.6, Math.round((prefs.ttsRate + d) * 10) / 10)); savePrefs(); ttsRateText();
    if (tts.playing) { tts.gen++; synth.cancel(); ttsSpeak(); }
  }
  $("ttsbtn").addEventListener("click", () => { if (ttsPanel.hidden) ttsStart(); else ttsStop(); });
  ttsPlay.addEventListener("click", () => tts.playing ? ttsPause() : ttsResume());
  ttsSlower.addEventListener("click", () => ttsRate(-.1));
  ttsFaster.addEventListener("click", () => ttsRate(.1));
  ttsClose.addEventListener("click", ttsStop);
  ttsVoiceSel.addEventListener("change", () => { prefs.ttsVoice = ttsVoiceSel.value; savePrefs(); if (tts.playing) { tts.gen++; synth.cancel(); ttsSpeak(); } });
  // 読んでいる段落を押したら、そこから読み直す
  document.addEventListener("click", e => {
    if (ttsPanel.hidden) return;
    const n = e.target.closest?.(".text.novel > p, .text.novel > h2, .text.novel > h3, .text.novel > blockquote");
    if (!n || e.target.closest("a, button, summary")) return;
    const i = tts.blocks.indexOf(n); if (i < 0) return;
    tts.gen++; synth.cancel(); tts.bi = i; tts.chunks = ttsSplit(n.textContent || ""); tts.ci = 0; ttsResume();
  });
  syncBar();
  gate();
})();
