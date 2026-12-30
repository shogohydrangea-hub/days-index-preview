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
  document.addEventListener("keydown", e=>{ if(e.key==="Escape") close(); });
  addEventListener("hashchange",close);
  document.getElementById("lock").addEventListener("click", close);
  document.getElementById("tabs").addEventListener("click", close);
})();
