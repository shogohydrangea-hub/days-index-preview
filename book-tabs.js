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
  const has = (kind, part) => !(part > 0) || (kind === "map" && maps.has(part));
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
    if(part>0 && has(kind,part)) { box.append(supplied(part)); return box; }
    if(part>0) {
      box.append(node("p",["第一部","第二部","第三部"][part]+"の"+box.firstChild.textContent+"はまだ登録されていません。"));
      return box;
    }
    if(kind==="map") {
      box.append(node("h2","バネス周辺"),picture("kaori/banes-map.png","バネス周辺の地図"));
    } else if(kind==="scenes") {
      for(const [file,title] of [["vuana","港町ヴアナ"],["banes-village","三つ子岩の入江の村"]])
        box.append(node("h2",title),picture("landscapes/"+file+".webp",title),node("p","ミラルディア王国・バネス辺境伯領"));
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
  function context(title,n,read) {
    trigger.classList.toggle("part-title",!!title);
    trigger.textContent=title ? title+"　目次 ▾" : "目次";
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
  function picker(list,titles,n,kind,close) {
    const row=node("div","","part-picker");
    const label={read:"目次",people:"人物",map:"地図",scenes:"風景"}[kind];
    if(label && titles.length>1) {
      row.append(node("strong",kind==="read"?"部を選ぶ":label+"を切り替える"));
      titles.forEach((title,i)=>{
        const b=node("button",title.split("　")[0]);
        if(i===n) b.setAttribute("aria-pressed","true");
        b.disabled=["map","scenes"].includes(kind) && !has(kind,i);
        b.onclick=()=>{
          if(kind==="read") {
            list.querySelectorAll("details").forEach((group,j)=>group.open=i===j);
            row.querySelectorAll("button").forEach(btn=>btn.removeAttribute("aria-pressed"));
            b.setAttribute("aria-pressed","true");
            menu.scrollTop=0;
          } else { close(); if(n!==i) location.hash=kind+"-"+i; }
        };
        row.append(b);
      });
    }
    const dismiss=node("button","閉じる");
    dismiss.onclick=()=>{close();trigger.focus({preventScroll:true});};
    row.append(dismiss);
    list.prepend(row,node("strong","本文の目次","part-caption"));
    menu.scrollTop=0;
  }
  document.addEventListener("click",e=>{
    if(!menu.hidden && !menu.contains(e.target) && !trigger.contains(e.target)) trigger.click();
  },true);
  window.bookTabs={maps,context,picker,panel,roster,terrain:()=>picture("kaori/terrain.png","千年前・隔絶中・完全崩壊後の地形図")};
})();
