// Public illustrations only. Each reader supplies its own character list.
(() => {
  const root = new URL(".", document.currentScript.src);
  const url = path => new URL(path, root).href;
  const node = (tag, text, cls) => {
    const out = document.createElement(tag);
    if (text) out.textContent = text;
    if (cls) out.className = cls;
    return out;
  };
  function enlarge(pictures) {
    const box = node("dialog", "", "book-picture");
    const tools = node("div", "", "picture-tools");
    const title = node("strong"), close = node("button", "閉じる"), zoom = node("button", "拡大");
    const pane = node("div"), image = node("img");
    pane.append(image); tools.append(title,zoom,close); box.append(tools,pane);
    const reset = () => {
      pane.classList.remove("large"); zoom.textContent = "拡大"; pane.scrollTo(0,0);
    };
    function show(i) {
      const [path,name] = pictures[i];
      image.src = url(path); image.alt = title.textContent = name;
      box.setAttribute("aria-label", name); reset();
    }
    if (pictures.length > 1) {
      let i = 0;
      const swap = node("button","切替");
      swap.onclick = () => show(i = (i+1)%pictures.length);
      tools.insertBefore(swap,zoom);
    }
    function toggle(e) {
      const r = image.getBoundingClientRect();
      const x = e.target === image ? (e.clientX-r.left)/r.width : .5;
      const y = e.target === image ? (e.clientY-r.top)/r.height : .5;
      if (pane.classList.contains("large")) return reset();
      pane.classList.add("large"); zoom.textContent = "全体";
      pane.scrollTo(image.offsetWidth*x-pane.clientWidth/2,image.offsetHeight*y-pane.clientHeight/2);
    }
    zoom.onclick = image.onclick = toggle;
    close.onclick = () => box.close();
    box.onclick = e => { if(e.target===box) box.close(); };
    box.onclose = () => box.remove();
    document.getElementById("view").append(box);
    show(0); box.showModal(); close.focus();
  }
  function picture(src, title, pictures=[[src,title]]) {
    const button = node("button","","book-thumb"), img=node("img");
    button.type="button"; button.setAttribute("aria-label",title+"を拡大");
    img.alt=title; img.src=url(src); img.loading="lazy";
    button.append(img); button.onclick=()=>enlarge(pictures);
    return button;
  }
  function panel(kind, profiles) {
    const box=node("section","","book-panel");
    box.append(node("h1", {map:"地図",scenes:"風景",people:"登場人物"}[kind]));
    if(kind==="map") {
      box.append(node("h2","バネス周辺"),picture("kaori/banes-map.png","バネス周辺の地図"));
    } else if(kind==="scenes") {
      for(const [file,title] of [["vuana","港町ヴアナ"],["banes-village","三つ子岩の入江の村"]])
        box.append(node("h2",title),picture("landscapes/"+file+".webp",title),node("p","ミラルディア王国・バネス辺境伯領"));
    } else {
      for (const [heading,characters] of profiles) {
        const grid=node("div","","book-cast");
        for(const {name,img,role,desc,pictures} of characters) {
          const card=node("article");
          card.append(picture(img,name,pictures),node("h3",name),node("small",role),node("p",desc));
          grid.append(card);
        }
        box.append(node("h2",heading),grid);
      }
    }
    return box;
  }
  window.bookTabs={panel,terrain:()=>picture("kaori/terrain.png","千年前・隔絶中・完全崩壊後の地形図")};
})();
