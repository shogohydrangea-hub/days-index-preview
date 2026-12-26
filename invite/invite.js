// かおり用ページへの招待メッセージを、コピーして送るためのページ（しょうご用）。
// 招待リンクの鍵は公開のファイルに書かない。#k= で受け取るか貼り付けてもらい、このブラウザにだけ残す（#17）。
(() => {
  "use strict";
  const STORE = "days-invite-key", TEXT = "days-invite-text", MARK = "［招待リンク］";
  const SITE = "https://shogohydrangea-hub.github.io/", PAGE = SITE + "days-index-preview/kaori/";
  const BASE = `アプリの入口を作ったよ！
ゲームとDAYSが並んでる。

${SITE}apps/kaori/

DAYSは、いつも読んでるブラウザで開けば、前に決めた5桁で続きから読めるよ。

もし「招待されたかただけが読めます」と出たら、先にこっちを開いて、5桁を決め直してね。

${MARK}`;
  const $ = id => document.getElementById(id);
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } };
  const find = s => (/#k=([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(s) || [])[1] || null;
  let link = "";

  function show(key) {
    $("wait").hidden = true; $("set").hidden = !!key; $("use").hidden = !key;
    link = key ? PAGE + "#k=" + key : "";
    if (key) { $("msg").value = (get(TEXT) || BASE).split(MARK).join(link); $("open").href = link; }
    else { $("msg").value = ""; $("open").removeAttribute("href"); }
  }
  function accept(text) {
    const key = find(text);
    if (key) { put(STORE, key); show(key); }
    return !!key;
  }
  function start() {
    const hash = location.hash;
    if (hash) history.replaceState(null, "", location.pathname);
    if (!accept(hash)) show(find("#k=" + (get(STORE) || "")));
  }
  async function copy(b, text) {
    let ok = true;
    try { await navigator.clipboard.writeText(text); }
    catch { $("msg").focus(); $("msg").select(); ok = false; }
    const old = b.dataset.label ||= b.textContent;
    b.textContent = ok ? "コピーしました" : "コピーできません。文面を長押ししてコピーしてください";
    clearTimeout(b.timer); b.timer = setTimeout(() => { b.textContent = old; }, ok ? 1800 : 5000);
  }
  $("set").addEventListener("submit", e => {
    e.preventDefault();
    const ok = accept($("paste").value); $("err").textContent = ok ? "" : "招待リンクではないようです。最後まで全部コピーできているか確かめてください。";
    if (ok) $("paste").value = "";
  });
  // 書き直した文面も残す（鍵は印に置きかえて、別々に置く）
  $("msg").addEventListener("input", () => put(TEXT, $("msg").value.split(link).join(MARK)));
  $("all").onclick = e => copy(e.currentTarget, $("msg").value);
  $("one").onclick = e => copy(e.currentTarget, link);
  $("forget").onclick = () => { put(STORE, null); show(null); };
  addEventListener("hashchange", start);
  start();
})();
