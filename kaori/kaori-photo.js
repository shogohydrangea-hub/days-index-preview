// 人物の画像と地図を、ポップで大きく見られるようにする（見た目だけ。鍵や本文の処理には触れない）
(() => {
  "use strict";
  const box = document.getElementById("photo");
  const big = document.getElementById("photoimg");
  const cap = document.getElementById("photocap");
  let from = null;
  function close() {
    if (box.hidden) return;
    box.hidden = true;
    big.removeAttribute("src");
    document.body.classList.remove("photo-open");
    if (from) from.focus({preventScroll:true});
    from = null;
  }
  document.getElementById("view").addEventListener("click", e => {
    const img = e.target.closest(".portrait")?.querySelector("img");
    if (!img || !img.src) return;
    from = img.parentElement;
    big.src = img.src;
    big.alt = img.alt;
    cap.textContent = img.alt;
    box.hidden = false;
    document.body.classList.add("photo-open");
    box.focus({preventScroll:true});
  });
  box.addEventListener("click", close);
  // 地図のポップ
  const map = document.getElementById("map"), inner = map.querySelector(".map-in"), pane = map.querySelector(".map-view"), pic = map.querySelector("img");
  const link = document.getElementById("maplink"), shut = document.getElementById("mapclose"), hint = document.getElementById("maphint");
  function size(big) { inner.classList.toggle("big", big); hint.textContent = big ? "もう一度押すと全体" : "地図を押すと拡大"; }
  function closeMap() {
    if (map.hidden) return;
    map.hidden = true; document.body.classList.remove("photo-open"); link.focus();
  }
  link.addEventListener("click", e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); close(); size(false);
    if (!pic.src) pic.src = link.href;
    map.hidden = false; document.body.classList.add("photo-open"); shut.focus();
  });
  pic.addEventListener("click", e => {
    const r = pic.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, big = !inner.classList.contains("big");
    size(big);
    if (big) pane.scrollTo(x * pic.offsetWidth - pane.clientWidth / 2, y * pic.offsetHeight - pane.clientHeight / 2);
  });
  map.addEventListener("click", e => { if (e.target === map) closeMap(); });
  map.addEventListener("keydown", e => { if (e.key === "Tab") { e.preventDefault(); shut.focus(); } });
  shut.addEventListener("click", closeMap);
  document.addEventListener("keydown", e => { if (e.key === "Escape") { close(); closeMap(); } });
  document.getElementById("lock").addEventListener("click", close);
  document.getElementById("tabs").addEventListener("click", close);
})();
