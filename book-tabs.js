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
  // 第二部以降の地図は公開側に置かず、各ページが解錠後に渡す。maps.set(部, () => [{title, src}] か、その Promise)
  const maps = new Map();
  const scenes = new Map([
    [0, [
      ["vuana-tavern", "ヴアナの酒場", "ミラルディア王国・バネス辺境伯領", "png"],
      ["vuana", "港町ヴアナ", "ミラルディア王国・バネス辺境伯領"],
      ["banes-village", "三つ子岩の入江の村", "ミラルディア王国・バネス辺境伯領"],
      ["rainy-shore", "雨の浜", "ミラルディア王国・バネス辺境伯領", "png", "rainy-shore-crop.jpeg"],
      ["moon-at-sea", "船上の月", "雨上がりの海", "png"],
    ]],
    [1, [
      ["nelsa", "港町ネルサ", "ハルシオン帝国"],
      ["roadside", "街道の木陰", "ハルシオン帝国"],
      ["river-hill", "丘から望む川", "サジュラン侯爵領"],
      ["moonless-garden", "月のない庭", "帝都ハルシオン"],
    ]],
  ]);
  const has = (kind, part) => !(part > 0) || (kind === "map" && maps.has(part)) || (kind === "scenes" && scenes.has(part));
  function supplied(part) {
    const box = node("div"), wait = node("p", "読み込んでいます…");
    box.append(wait);
    Promise.resolve().then(maps.get(part)).then(list => {
      box.replaceChildren(...list.flatMap(({title, src}) => [node("h2", title), picture(src, title)]));
    }).catch(() => { wait.textContent = "地図を読み込めませんでした。少し待って、もう一度開いてください。"; });
    return box;
  }
  function panel(kind, part=0) {
    const box=node("section","","book-panel");
    box.append(node("h1", {map:"地図",scenes:"風景",people:"登場人物"}[kind]));
    if(kind==="scenes" && scenes.has(part)) {
      for(const [file,title,place,ext="webp",preview] of scenes.get(part)) {
        const full = "landscapes/"+file+"."+ext;
        const thumb = picture(preview ? "landscapes/"+preview : full, title, [[full,title]]);
        if(preview) thumb.setAttribute("aria-label",title+"の全体画像を見る");
        box.append(node("h2",title),thumb,node("p",place));
      }
      return box;
    }
    if(part>0 && kind==="map" && has(kind,part)) { box.append(supplied(part)); return box; }
    if(part>0) {
      box.append(node("p",["第一部","第二部","第三部"][part]+"の"+box.firstChild.textContent+"はまだ登録されていません。"));
      return box;
    }
    if(kind==="map") {
      box.append(node("h2","バネス周辺"),picture("kaori/banes-map.webp?v=2","バネス周辺の地図"));
    }
    return box;
  }
  function roster(chars) {
    const grid=node("div","","roster");
    for(const {name,img,role,desc,pictures} of chars) {
      const card=node("article","","person"), info=node("div","","profile");
      const thumb=picture(img,name,pictures?.slice(0,1));
      thumb.className="portrait";
      thumb.onclick=()=>{
        const dialog=node("dialog","","cast-photo"), image=node("img");
        image.src=url(pictures?.[0]?.[0] || img); image.alt=name;
        dialog.append(image,node("p",name+"　タップで閉じる"));
        dialog.onclick=()=>dialog.close();
        dialog.onclose=()=>dialog.remove();
        document.getElementById("view").append(dialog);
        dialog.showModal();
      };
      info.append(node("h3",name),node("span",role,"role"),node("p",desc));
      card.append(thumb,info); grid.append(card);
    }
    return grid;
  }
  const trigger=document.getElementById("tocbtn"), tabs=document.getElementById("tabs");
  const menu=document.getElementById("tocpanel");
  trigger.setAttribute("aria-controls","tocpanel");
  const back=document.querySelector(".bar .back"), home=back?.href;
  const mark=document.querySelector(".part-mark");
  function context(title,n,read) {
    mark.hidden=!title;
    mark.textContent=title ? title.split(/[　（]/)[0] : "";
    if(back) back.href=title?"#books":home;
    if(title) trigger.hidden=false;
    for(const link of tabs.querySelectorAll("a")) {
      const kind=link.dataset.tab;
      const empty=(kind==="map" || kind==="scenes") && !has(kind,n);
      if(empty) {
        link.removeAttribute("href"); link.setAttribute("aria-disabled","true");
        link.title="この部にはまだ登録されていません";
      } else {
        link.removeAttribute("aria-disabled"); link.removeAttribute("title");
        link.href=kind==="read" ? read || "#read" : "#"+kind+(n==null?"":"-"+n);
      }
    }
  }
  function chapters(title,entries,pos,visit) {
    const list=node("div","","chapter-list");
    list.append(node("strong",title));
    const selected=Math.max(0,entries.findLastIndex(e=>e.index<=pos));
    entries.forEach((entry,i)=>{
      const b=node("button",entry.text);
      if(i===selected) b.setAttribute("aria-current","location");
      b.onclick=()=>visit(i);
      list.append(b);
    });
    menu.replaceChildren(list);
    menu.hidden=false;
    trigger.setAttribute("aria-expanded","true");
    const here=list.querySelector("[aria-current]");
    menu.scrollTop=here ? here.offsetTop-menu.clientHeight/2 : 0;
  }
  document.addEventListener("click",e=>{
    if(!menu.hidden && !menu.contains(e.target) && !trigger.contains(e.target)) trigger.click();
  },true);
  window.bookTabs={maps,context,chapters,panel,roster,terrain:()=>picture("kaori/terrain.webp?v=3","千年前・隔絶中・完全崩壊後の地形図")};
})();
