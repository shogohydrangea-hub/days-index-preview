const viewer = document.querySelector("#portrait-viewer");

if (viewer && typeof viewer.showModal === "function") {
  const stage = document.querySelector("#portrait-stage");
  const image = document.querySelector("#portrait-image");
  const name = document.querySelector("#portrait-name");
  const download = document.querySelector("#portrait-download");
  const close = document.querySelector("#portrait-close");
  const previous = stage.querySelector(".viewer-prev");
  const next = stage.querySelector(".viewer-next");
  let images = [];
  let active = 0;
  let swipe = null;
  let opener = null;

  function show(index) {
    active = (index + images.length) % images.length;
    const portrait = images[active];
    name.textContent = portrait.title;
    image.alt = portrait.alt;
    image.src = portrait.src;
    download.href = portrait.src;
    download.download = portrait.title + ".webp";
  }

  for (const portrait of document.querySelectorAll("a[data-image-name]")) {
    portrait.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = portrait;
      images = [{
        src: portrait.href,
        title: portrait.dataset.imageName,
        alt: portrait.querySelector("img").alt,
      }];
      for (const slot of ["second", "third"]) {
        const src = portrait.dataset[slot + "Src"];
        const title = portrait.dataset[slot + "Name"];
        if (src) images.push({
          src,
          title,
          alt: portrait.dataset[slot + "Alt"] || title + "の顔を近くから描いたイラスト",
        });
      }
      previous.hidden = next.hidden = images.length < 2;
      show(0);
      viewer.showModal();
    });
  }

  close.addEventListener("click", () => viewer.close());
  viewer.addEventListener("close", () => {
    swipe = null;
    opener?.focus({ preventScroll: true });
  });
  previous.addEventListener("click", () => show(active - 1));
  next.addEventListener("click", () => show(active + 1));
  viewer.addEventListener("keydown", event => {
    if (images.length > 1 && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      show(active + (event.key === "ArrowRight" ? 1 : -1));
    }
  });

  stage.addEventListener("pointerdown", event => {
    if (images.length < 2 || !event.isPrimary || event.pointerType !== "touch" || event.target.closest("button")) return;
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
