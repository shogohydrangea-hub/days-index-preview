// 招待者用DAYSのページ（#17）。
// 招待リンクの # に入った鍵で配布データ（data.bin）を開く。鍵は数字5桁の合言葉で暗号化して、この端末にだけ保存する。
// 取得した中身はメモリにだけ置き、文字（textContent）だけで描画する。保存するのは、暗号化した鍵・読み位置・文字の大きさだけ。
"use strict";
(() => {
  const VAULT = "kaori-vault", PREFS = "kaori-prefs", AAD = new TextEncoder().encode("days-kaori-v1");
  const ITERATIONS = 600000;
  const $ = id => document.getElementById(id);
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null) e.append(k);
    return e;
  }
  function store(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function load(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  const prefs = Object.assign({ fs: 1.08, pos: 0, fails: 0, waitUntil: 0 }, load(PREFS) || {});
  const savePrefs = () => store(PREFS, prefs);
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const unb64url = s => unb64(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4));

  let book = null; // { text, chars, version, built }
  let gen = 0; // 閉じるたびに進め、途中の読み込みの結果を捨てる
  let unlocked = false; // 合言葉で開いた（または決め終えた）あとだけ本文を出す

  // ---- 暗号 ----
  async function pinKey(pin, salt, it) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: it, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function sealKey(raw, pin, g) {
    try {
      const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await pinKey(pin, salt, ITERATIONS), raw);
      if (g !== gen) return false;
      if (!store(VAULT, { v: 1, it: ITERATIONS, salt: b64(salt), iv: b64(iv), ct: b64(ct) })) return false;
      const back = await openKey(pin);
      if (back.length !== raw.length || back.some((x, i) => x !== raw[i])) { store(VAULT, null); return false; }
      return true;
    } catch (e) { store(VAULT, null); return false; }
  }
  async function openKey(pin) {
    const v = load(VAULT);
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(v.iv) }, await pinKey(pin, unb64(v.salt), v.it), unb64(v.ct)));
  }
  async function openBook(raw) {
    const res = await fetch("data.bin", { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
    if (!res.ok) throw new Error("読み込めませんでした（" + res.status + "）。");
    const blob = new Uint8Array(await res.arrayBuffer());
    const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: blob.slice(0, 12), additionalData: AAD }, key, blob.slice(12));
    const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream("gzip"));
    return JSON.parse(await new Response(stream).text());
  }

  // ---- 描画 ----
  const CHAPTER = /^(序章|終章|[一二三四五六七八九十]+章)　/;
  let heads = [], blocks = [], posTimer = null;
  function barHeight() { return document.querySelector(".bar").offsetHeight; }
  function syncBar() { document.documentElement.style.setProperty("--barh", (barHeight() + 8) + "px"); }
  function renderText(text) {
    const box = el("div", { class: "text" });
    heads = [];
    for (const line of text.replace(/\r/g, "").split("\n")) {
      const t = line.trim();
      if (CHAPTER.test(line)) { const h = el("h2", { id: "h" + heads.length, text: t }); heads.push([t.split("　")[0], h.id]); box.append(h); continue; }
      if (/^(━+|-{3,}|\*{3,})$/.test(t)) { if (!/^━+$/.test(t)) box.append(el("hr")); continue; }
      box.append(t ? el("p", { text: line }) : el("p", { class: "gap" }));
    }
    blocks = [...box.children];
    return box;
  }
  let active = -1;
  const volumes = () => [{...book, title:"第一部　名もなき月"}, ...(book.more || [])];
  const lastOpen = () => Math.min(prefs.openThrough || 0, volumes().length - 1);
  const positionKey = n => n === 0 ? "pos" : "pos" + (n + 1);
  const lines = n => volumes()[n].text.replace(/^##? /gm, "");
  function savePos() {
    if (!blocks.length || active < 0 || document.body.classList.contains("photo-open")) return;
    let lo = 0, hi = blocks.length - 1, ans = 0;
    const edge = barHeight() + 12;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (blocks[m].getBoundingClientRect().top < edge) { ans = m; lo = m + 1; } else hi = m - 1; }
    prefs[positionKey(active)] = ans;
    prefs[positionKey(active)+"Offset"] = barHeight()+8-blocks[ans].getBoundingClientRect().top;
    prefs.lastPart = active;
    savePrefs();
  }
  function leave() {
    clearTimeout(posTimer); savePos(); active = -1; blocks = []; heads = []; updateChapterButtons = null;
    closeToc(); $("tocpanel").replaceChildren();
  }
  addEventListener("scroll", () => { if (!blocks.length) return; clearTimeout(posTimer); posTimer = setTimeout(savePos, 300); }, { passive:true });
  addEventListener("pagehide", savePos);
  document.addEventListener("visibilitychange", () => { if (document.hidden) savePos(); });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  function setTab(name) { document.body.dataset.tab = name; for (const a of document.querySelectorAll(".tabs a")) a.dataset.tab === name ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); }
  function closeToc() { $("tocpanel").hidden = true; $("tocbtn").setAttribute("aria-expanded", "false"); }
  function toggleToc() {
    if (!$("tocpanel").hidden) return closeToc();
    const list=shelf();
    bookTabs.picker(list,volumes().slice(0,lastOpen()+1).map(v=>v.title),currentPart(),document.body.dataset.tab,closeToc);
    $("tocpanel").replaceChildren(list);
    $("tocpanel").hidden = false; $("tocbtn").setAttribute("aria-expanded", "true");
  }
  let updateChapterButtons = null;
  function syncChapterButtons() { updateChapterButtons?.(); }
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

  function visit(n, chapter) {
    if (!unlocked || n < 0 || n > lastOpen()) return;
    const dest = "#volume-" + n;
    if (location.hash !== dest) history.pushState(null, "", dest);
    showRead(n, chapter);
  }
  function shelf() {
    const box = el("section", {class:"shelf"});
    volumes().slice(0, lastOpen()+1).forEach((v,i) => {
      const group = el("details", {open:i === active ? "" : null}, el("summary", {text:v.title}));
      const list = el("div", {class:"chapter-list"});
      lines(i).split("\n").filter(l=>CHAPTER.test(l)).forEach((t,j)=>{
        list.append(el("button", {text:t.trim(),onclick:()=>visit(i,j)}));
      });
      const canResume = prefs.lastPart === i || prefs[positionKey(i)] > 0 || prefs[positionKey(i)+"Offset"] != null;
      const actions = el("div",{class:"part-actions"},
        el("button",{type:"button",text:"最初から",onclick:()=>visit(i,0)}),
        el("button",{type:"button",text:"続きから",disabled:canResume?null:"",onclick:()=>visit(i)}));
      group.append(actions,list); box.append(group);
    });
    return box;
  }
  function showShelf() {
    leave(); setTab("read"); $("tocbtn").hidden = true;
    bookTabs.context(null,currentPart());
    const list = shelf();
    const n = prefs.lastPart ?? 0;
    if (n <= lastOpen() && (prefs.lastPart != null || prefs.pos))
      list.prepend(el("button",{type:"button",class:"resume",text:"続きから読む",onclick:()=>visit(n)}));
    else list.prepend(el("button",{type:"button",class:"resume",text:"第一部を読む",onclick:()=>visit(0,0)}));
    $("view").replaceChildren(el("h1",{class:"books-title",text:"目次"}),list);
    syncBar(); scrollTo(0,0);
  }
  function resume() {
    const n = Math.min(prefs.lastPart ?? 0,lastOpen());
    showRead(n, prefs.lastPart == null && !prefs.pos ? 0 : undefined);
  }
  function showRead(n, chapter) {
    leave(); active = n; setTab("read"); $("tocbtn").hidden = false;
    selectPart(n);
    const box = renderText(lines(n));
    const headings = heads.map(([,id])=>box.querySelector("#"+id));
    const navigation = chapterNavigation(headings);
    const next = volumes()[n+1];
    if (next) box.append(el("div",{class:"next-book"},el("button",{text:next.title.split("　")[0]+"を開く",onclick:()=>{
      prefs.openThrough = Math.max(lastOpen(), n+1);
      if (!savePrefs()) { $("banner").hidden=false; $("banner").textContent="この端末には保存できません。"; }
      visit(n+1,0);
    }})));
    if (n === 0 && next) {
      box.querySelector(".next-book").before(extras(next.chars.filter(c=>c.afterFirst)));
    }
    $("view").replaceChildren(box, ...(navigation ? [navigation] : []));
    syncBar();
    const target = chapter == null ? blocks[prefs[positionKey(n)]] : headings[chapter];
    if (target) {
      if (chapter != null) target.scrollIntoView();
      else scrollTo(0, scrollY + target.getBoundingClientRect().top - barHeight() - 8 + (prefs[positionKey(n)+"Offset"] || 0));
    } else scrollTo(0,0);
    savePos(); syncChapterButtons();
  }
  function roster(chars) {
    const list = el("div", {class:"roster"});
    for (const c of chars) {
      const img = el("img", { alt:c.name, loading:"lazy" });
      if (/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(c.img)) img.src = c.img;
      list.append(el("article",{class:"person"},el("button",{type:"button",class:"portrait","aria-label":c.name+"の画像を拡大"},img),el("div",{class:"profile"},el("h3",{text:c.name}),el("span",{class:"role",text:c.role}),el("p",{text:c.desc}))));
    }
    return list;
  }
  function extras(chars) {
    const group = el("details",{class:"extras"},el("summary",{text:"人物と三段階地形図"}));
    group.addEventListener("toggle",()=>{
      if (!group.open || group.children.length > 1) return;
      const frame = bookTabs.terrain();
      group.append(roster(chars),el("h3",{text:"千年前・隔絶中・完全崩壊後"}),frame,
        el("button",{class:"fold-end",type:"button",text:"閉じる",onclick:()=>{
          group.open=false;
          group.querySelector("summary").focus({preventScroll:true});
          group.scrollIntoView({block:"center"});
        }}));
    });
    return group;
  }
  const currentPart=()=>{
    const m=/^#(?:people|map|scenes)-(\d+)$/.exec(location.hash);
    return m && +m[1]<=lastOpen() ? +m[1] : Math.min(lastOpen(),prefs.lastPart ?? 0);
  };
  function selectPart(n) { bookTabs.context(volumes()[n].title,n,"#volume-"+n); }
  function showPeople() {
    leave(); setTab("people"); $("tocbtn").hidden = true;
    const cast = el("div",{class:"cast"});
    const n=currentPart(), parts=volumes(), v=parts[n];
    selectPart(n);
    let chars=v.chars || [];
    if(n===1 || n===2) {
      const pool=[...chars,...parts.slice(0,n).flatMap(part=>part.chars || [])];
      const trio=[/^ワイズ$/, /^ヤン$/, /^燈月(?:（|$)/];
      chars=[...trio.map(re=>pool.find(c=>re.test(c.name))).filter(Boolean),
        ...chars.filter(c=>!trio.some(re=>re.test(c.name)))];
    }
    if(chars.length) cast.append(el("h2",{text:v.title}),roster(chars));
    $("view").replaceChildren(el("header",{class:"cast-head"},el("h1",{text:"登場人物"})),cast);
    scrollTo(0,0); syncBar();
  }
  $("tabs").querySelector('[data-tab="read"]').addEventListener("click",e=>{
    if(active >= 0) { e.preventDefault(); closeToc(); }
  });
  function route() {
    if (!book || !unlocked) return;
    const match = /^#volume-(\d+)$/.exec(location.hash);
    if (match && +match[1] <= lastOpen()) showRead(+match[1]);
    else if (/^#people(?:-\d+)?$/.test(location.hash)) showPeople();
    else if (/^#(?:map|scenes)(?:-\d+)?$/.test(location.hash)) {
      const kind = location.hash.slice(1).split("-")[0];
      leave(); setTab(kind); selectPart(currentPart());
      $("view").replaceChildren(bookTabs.panel(kind,currentPart()));
      syncBar(); scrollTo(0,0);
    } else if (location.hash === "#read") resume();
    else showShelf();
  }

  // ---- 開く ----
  function gate(which, message) {
    $("gate").hidden = false; $("view").hidden = true; $("tabs").hidden = true; $("tools").hidden = true;
    $("setpin").hidden = which !== "set"; $("unlock").hidden = which !== "unlock"; $("noinvite").hidden = which !== "none";
    $("msg").textContent = message || "";
  }
  function lock(which, message) {
    leave();
    bookTabs.maps.clear(); bookTabs.context(null); $("tocbtn").hidden=true;
    gen++; book = null; unlocked = false; pendingKey = null; blocks = []; heads = []; clearTimeout(posTimer);
    for (const i of ["newpin", "newpin2", "pin"]) $(i).value = "";
    $("view").replaceChildren(); $("tocpanel").replaceChildren(); closeToc(); $("banner").hidden = true;
    gate(which || (load(VAULT) ? "unlock" : "none"), message);
  }
  function opened(note) {
    volumes().forEach((v, i) => { if (i > 0 && v.maps?.length) bookTabs.maps.set(i, () => v.maps); });
    $("banner").textContent = note || ""; $("banner").hidden = !note;
    $("gate").hidden = true; $("view").hidden = false; $("tabs").hidden = false; $("tools").hidden = false;
    for (const i of ["newpin", "newpin2", "pin"]) $(i).value = "";
    history.replaceState(null, "", location.pathname + "#books");
    showShelf();
  }
  let pendingKey = null, busy = false;
  async function guarded(form, job) {
    if (busy) return; busy = true;
    for (const b of form.querySelectorAll("button")) b.disabled = true;
    try { await job(); } finally { busy = false; for (const b of form.querySelectorAll("button")) b.disabled = false; }
  }
  $("setpin").addEventListener("submit", e => { e.preventDefault(); guarded($("setpin"), async () => {
    const a = $("newpin").value, b = $("newpin2").value;
    if (!/^\d{5}$/.test(a)) { $("msg").textContent = "数字5桁にしてください。"; return; }
    if (a !== b) { $("msg").textContent = "二つが違います。"; return; }
    $("msg").textContent = "準備しています…";
    const g = gen, ok = await sealKey(pendingKey, a, g);
    if (g !== gen) return;
    unlocked = true;
    pendingKey = null;
    opened(ok ? "" : "この端末に覚えさせられませんでした。次も招待リンクから開いてください。");
  }); });
  $("unlock").addEventListener("submit", e => { e.preventDefault(); guarded($("unlock"), async () => {
    const now = Date.now();
    if (prefs.waitUntil > now) { $("msg").textContent = "少し待ってから、もう一度入れてください。"; return; }
    $("msg").textContent = "開いています…";
    const g = gen;
    let raw;
    try { raw = await openKey($("pin").value); if (g !== gen) return; }
    catch (err) {
      if (g !== gen) return;
      prefs.fails++; if (prefs.fails % 5 === 0) prefs.waitUntil = Date.now() + 30000; savePrefs();
      $("msg").textContent = "合言葉が違います。忘れたときは、もう一度招待リンクから開けば決め直せます。"; $("pin").select(); return;
    }
    try { const b = await openBook(raw); if (g !== gen) return; book = b; unlocked = true; prefs.fails = 0; savePrefs(); opened(); }
    catch (err) { if (g === gen) $("msg").textContent = "読み込めませんでした。時間をおいて開いてください。"; }
  }); });
  $("tocbtn").addEventListener("click", toggleToc);
  $("lock").addEventListener("click", () => lock(null, "閉じました。"));
  function zoom(d) { prefs.fs = Math.min(1.6, Math.max(.85, Math.round((prefs.fs + d) * 100) / 100)); savePrefs(); document.documentElement.style.setProperty("--fs", prefs.fs + "rem"); }
  $("smaller").addEventListener("click", () => zoom(-.06));
  $("larger").addEventListener("click", () => zoom(.06));
  document.documentElement.style.setProperty("--fs", prefs.fs + "rem");
  addEventListener("hashchange", () => { if (location.hash.startsWith("#k=")) start(); else route(); });
  addEventListener("resize", syncBar);
  addEventListener("keydown", e => { if (e.key === "Escape") closeToc(); });

  async function start() {
    const m = /^#k=([A-Za-z0-9_-]{43})$/.exec(location.hash);
    if (m) {
      // 招待リンク：鍵をすぐ URL から消す
      history.replaceState(null, "", location.pathname + "#read");
      const raw = unb64url(m[1]);
      lock("none", "読み込んでいます…");
      const g = gen;
      try { const b = await openBook(raw); if (g !== gen) return; book = b; }
      catch (err) { if (g === gen) gate("none", "招待リンクが正しくないか、読み込めませんでした。"); return; }
      pendingKey = raw; gate("set"); $("newpin").focus(); return;
    }
    if (book && unlocked) return route();
    if (load(VAULT)) { gate("unlock"); $("pin").focus(); }
    else gate("none");
  }
  start();
})();
