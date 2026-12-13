const viewer = document.querySelector("#portrait-viewer");

if (viewer && typeof viewer.showModal === "function") {
  const portraits = [...document.querySelectorAll("a[data-image-name]")];
  const stage = document.querySelector("#portrait-stage");
  const image = document.querySelector("#portrait-image");
  const name = document.querySelector("#portrait-name");
  const download = document.querySelector("#portrait-download");
  const close = document.querySelector("#portrait-close");
  let active = 0;
  let swipe = null;
  let opener = null;

  function show(index) {
    active = (index + portraits.length) % portraits.length;
    const portrait = portraits[active];
    const title = portrait.dataset.imageName;
    name.textContent = title;
    image.alt = portrait.querySelector("img").alt;
    image.src = portrait.href;
    download.href = portrait.href;
    download.download = title + ".webp";
  }

  portraits.forEach((portrait, index) => {
    portrait.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = portrait;
      show(index);
      viewer.showModal();
    });
  });

  close.addEventListener("click", () => viewer.close());
  viewer.addEventListener("close", () => opener?.focus({ preventScroll: true }));
  stage.querySelector(".viewer-prev").addEventListener("click", () => show(active - 1));
  stage.querySelector(".viewer-next").addEventListener("click", () => show(active + 1));
  viewer.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      show(active + (event.key === "ArrowRight" ? 1 : -1));
    }
  });

  stage.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.pointerType !== "touch" || event.target.closest("button")) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    stage.setPointerCapture(event.pointerId);
  });

  stage.addEventListener("pointerup", event => {
    if (event.pointerId !== swipe?.id) return;
    const horizontal = event.clientX - swipe.x;
    const vertical = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(horizontal) >= 45 && Math.abs(horizontal) > Math.abs(vertical) * 1.4) {
      show(active + (horizontal < 0 ? 1 : -1));
    }
  });

  stage.addEventListener("pointercancel", () => { swipe = null; });
  stage.addEventListener("lostpointercapture", () => { swipe = null; });
}
