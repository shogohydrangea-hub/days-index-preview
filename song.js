// DAYSのテーマ（LOOP GARDENで作った曲）。資料目次と招待者用のページで使う。
// 自動で鳴らせないブラウザでは、最初に画面をさわった時（リンク以外）か、ボタンで鳴り始める。止めたことは、この端末が覚える。
"use strict";
(() => {
  const b = document.getElementById("song"); if (!b) return;
  const here = new URL(".", document.currentScript.src), volume = Number(b.dataset.volume) || .6;
  let ac, g, ready, begun = false, on = false, off = false;
  try { off = localStorage.getItem("days.song") === "off"; } catch (e) {}
  const show = () => { const p = on && ac?.state === "running"; b.classList.toggle("on", !!p); b.setAttribute("aria-label", p ? "曲を止める" : "曲を流す"); };
  const load = () => ready ||= (async () => {
    ac = new (window.AudioContext || window.webkitAudioContext)(); ac.onstatechange = show;
    g = ac.createGain(); g.gain.value = 0; g.connect(ac.destination);
    const res = await fetch(new URL("song.m4a?v=1", here)); if (!res.ok) throw new Error();
    const data = await res.arrayBuffer(), buf = await new Promise((ok, ng) => ac.decodeAudioData(data, ok, ng));
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(g); return s;
  })().catch(() => { ready = null; on = false; show(); });
  const play = async () => {
    on = true; const r = load(); ac?.resume(); const s = await r; if (!s || !on) return;
    if (!begun) { begun = true; s.start(); }
    g.gain.setTargetAtTime(volume, ac.currentTime, .25); show();
  };
  const stop = () => { on = false; g?.gain.setTargetAtTime(0, ac.currentTime, .12); setTimeout(() => on || ac?.suspend(), 600); show(); };
  const keep = v => { try { localStorage.setItem("days.song", v); } catch (e) {} };
  b.addEventListener("click", e => {
    e.stopPropagation();
    if (on && ac?.state === "running") { stop(); off = true; keep("off"); } else { off = false; keep("on"); play(); }
  });
  if (!off) {
    play();
    document.addEventListener("click", e => { if (!off && !e.target.closest("a") && ac?.state !== "running") play(); });
  }
  // 別のアプリへ移ったり画面を閉じたりしたら止め、戻ったら続きから
  const rest = () => { if (ac && on) document.hidden ? ac.suspend() : ac.resume(); };
  document.addEventListener("visibilitychange", rest);
  addEventListener("pagehide", () => ac?.suspend());
  addEventListener("pageshow", e => { if (e.persisted) rest(); });
})();
