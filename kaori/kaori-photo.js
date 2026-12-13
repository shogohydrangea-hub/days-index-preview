// 人物の画像をタップすると、画面いっぱいで見られるようにする（見た目だけ。鍵や本文の処理には触れない）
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
    if (from) from.focus();
    from = null;
  }
  document.getElementById("view").addEventListener("click", e => {
    const img = e.target.closest(".person img");
    if (!img || !img.src) return;
    from = img;
    big.src = img.src;
    big.alt = img.alt;
    cap.textContent = img.alt;
    box.hidden = false;
    document.body.classList.add("photo-open");
    box.focus();
  });
  // 小さい画像は顔のあたりを大きく見せる：画像を枠（.thumb）で包む
  new MutationObserver(() => {
    for (const img of document.querySelectorAll("#view .person > img")) {
      const frame = document.createElement("span");
      frame.className = "thumb";
      img.before(frame);
      frame.append(img);
    }
  }).observe(document.getElementById("view"), { childList: true, subtree: true });
  box.addEventListener("click", close);
  document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  document.getElementById("lock").addEventListener("click", close);
  document.getElementById("tabs").addEventListener("click", close);
})();
