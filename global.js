(() => {
  'use strict';
  const data = window.ATLAS_ALL;
  if (!data || !Array.isArray(data.points) || !data.sets) return;
  const $ = id => document.getElementById(id);
  const el = key => $('global-' + key);
  const svg = $('map');
  const NS = 'http://www.w3.org/2000/svg';
  function graphic(tag, attrs, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v);
    if(parent) parent.append(node);
    return node;
  }
  function html(tag, text, cls) {
    const node = document.createElement(tag);
    if(text != null) node.textContent = text;
    if(cls) node.className = cls;
    return node;
  }
  function button(text, fn, cls='btn') {
    const node = html('button', text, cls);
    node.type = 'button'; node.addEventListener('click', fn); return node;
  }
  const sets = data.sets, ordinal = Object.create(null), allowed = Object.create(null);
  const normalize = s => String(s || '').toLocaleLowerCase('ru').replace(/ё/g,'е');
  const points = data.points.map((r,index) => {
    const [slug,id,x,y,name,area,hint,underwater,photo] = r;
    const set = sets[slug], n = (ordinal[slug] || 0) + 1;
    ordinal[slug] = n; (allowed[slug] ||= new Set()).add(id);
    return {slug,id,x,y,name,area,hint,underwater,photo,set,index,n,sx:(x+9500)/10,sy:(8700-y)/10,
      terms:normalize([name,area,hint,set?.title].join(' '))};
  });
  const saved = Object.create(null), memory = Object.create(null);
  for(const slug of Object.keys(allowed)) saved[slug] = new Set();
  function read(slug, fallback=true) {
    let v;
    try {
      v = JSON.parse(localStorage.getItem(sets[slug].key) || '[]');
      if(!Array.isArray(v)) v = [];
    } catch { v = fallback ? [...(saved[slug] || [])] : []; }
    const ids = new Set(v.filter(x=>allowed[slug].has(x)));
    if(memory[slug]) for(const [id,value] of memory[slug]) value ? ids.add(id) : ids.delete(id);
    return ids;
  }
  function refreshSaved() { for (const slug of Object.keys(allowed)) saved[slug] = read(slug); }
  refreshSaved();
  const found = p => saved[p.slug].has(p.id);
  const defaultView = [-50,-80,1300,1870];
  const START_KEY='gta6-atlas-player-start-v1';
  function loadStart() {
    try {
      const v=JSON.parse(localStorage.getItem(START_KEY)||'null');
      if(Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)) return v;
    } catch {}
    return null;
  }
  function saveStart(value) {
    try { if(value) localStorage.setItem(START_KEY,JSON.stringify(value));else localStorage.removeItem(START_KEY); } catch {}
  }
  let viewBox = defaultView.slice(), start = loadStart(), anchor = null, selected = null, route = [];
  let pending = false, token = 0, workers = null, busyInput = null, show = 100, picking = false, noSave = false;
  const fmt = new Intl.NumberFormat('ru', {minimumFractionDigits:1, maximumFractionDigits:1});
  const svgPoint = svg.createSVGPoint(), loaded = new Map(), requests = new Set();
  window.CARD_TILES ||= {};
  const defs = graphic('defs',{},svg), icons = Object.create(null);
  let iconIndex = 0;
  for(const [slug, s] of Object.entries(sets)) {
    if(!s.icon) continue;
    const id = 'global-glyph-' + iconIndex++;
    const symbol = graphic('symbol',{id,viewBox:'0 0 32 32'},defs);
    graphic('image',{width:32,height:32,href:s.icon},symbol);
    icons[slug] = '#'+id;
  }
  function tiles() {
    const [x,y,w,h] = viewBox, bounds = svg.getBoundingClientRect();
    const scale = Math.min(bounds.width/w,bounds.height/h);
    const wanted = new Set();
    if(scale >= 1.8) {
      for(const t of (data.tiles || [])) {
        if(t.x>x+w+50 || t.y>y+h+50 || t.x+150<x || t.y+150<y) continue;
        const key = t.x+','+t.y; wanted.add(key);
        if(window.CARD_TILES[key]) {
          if(!loaded.has(key)) loaded.set(key,graphic('image',{x:t.x,y:t.y,width:100,height:100,href:window.CARD_TILES[key]},el('tiles')));
        } else if(!requests.has(t.group)) {
          requests.add(t.group);
          const script = document.createElement('script');
          script.src='tile-'+t.group+'.js'; script.async=true;
          script.onload=()=>{script.remove();tiles();};
          script.onerror=()=>script.remove();
          document.head.append(script);
        }
      }
    }
    for(const [key,img] of loaded) if(!wanted.has(key)){img.remove();loaded.delete(key);}
  }
  function setView(v, redraw=true) {
    viewBox = v;
    svg.setAttribute('viewBox', v.join(' '));
    if(redraw){tiles();paintPins();}
  }
  function fromScreen(x,y) {
    const m=svg.getScreenCTM(); if(!m) return null;
    svgPoint.x=x;svgPoint.y=y;
    const q=svgPoint.matrixTransform(m.inverse());return [q.x,q.y];
  }
  function zoom(f, about) {
    const [x,y,w,h]=viewBox;
    if(w*f<44 || w*f>4000) return;
    const [cx,cy]=about || [x+w/2,y+h/2];
    setView([cx+(x-cx)*f,cy+(y-cy)*f,w*f,h*f]);
  }
  function select(p, focus=false) {
    selected = p;
    if(focus && p && (p.sx<viewBox[0] || p.sy<viewBox[1] || p.sx>viewBox[0]+viewBox[2] || p.sy>viewBox[1]+viewBox[3])) {
      setView([p.sx-viewBox[2]/2,p.sy-viewBox[3]/2,viewBox[2],viewBox[3]],false);
      tiles();
    }
    paintPins(); paintDetail(); paintList();
  }
  function paintPins() {
    const layer = el('pins'), origin = el('start');
    layer.replaceChildren(); origin.replaceChildren();
    const scale=svg.getScreenCTM(), px=scale && scale.a ? 1/Math.abs(scale.a) : 1;
    const size = (viewBox[2]>950 ? 10 : viewBox[2]>450 ? 14 : 19)*px;
    const [x,y,w,h]=viewBox, frag=document.createDocumentFragment(), hits=[];
    function pin(p, active=false) {
      if(p.sx<x-2*size || p.sy<y-2*size || p.sx>x+w+2*size || p.sy>y+h+2*size) return;
      const n = active ? Math.max(size,22*px) : size;
      const group = graphic('g',{'data-route-index':p.index},frag);
      if(active) graphic('circle',{cx:p.sx,cy:p.sy,r:n*.62,fill:'#131b25',stroke:'#ffb55d','stroke-width':px*1.65,'pointer-events':'none'},group);
      if(icons[p.slug]) graphic('use',{href:icons[p.slug],x:p.sx-n/2,y:p.sy-n/2,width:n,height:n,'pointer-events':'none'},group);
      else graphic('circle',{cx:p.sx,cy:p.sy,r:n*.28,fill:'#f1ba6d','pointer-events':'none'},group);
      const touch=Math.max(n,16*px);
      const hit=graphic('rect',{x:p.sx-touch/2,y:p.sy-touch/2,width:touch,height:touch,fill:'transparent','pointer-events':'all'},group);
      hits.push([hit,p]);
      graphic('title',{},group).textContent=p.name+' · '+p.set.title;
    }
    for(const p of route) if(p!==selected) pin(p);
    if(selected && route.includes(selected)) pin(selected,true);
    layer.append(frag);
    for(const [hit,p] of hits) hit.addEventListener('click',e=>{if(picking || performance.now()<noClickUntil)return; e.stopPropagation(); select(p);});
    if(anchor) {
      const sx=(anchor[0]+9500)/10,sy=(8700-anchor[1])/10;
      graphic('circle',{cx:sx,cy:sy,r:7*px,fill:'#152126',stroke:'#71e2ce','stroke-width':2*px,'pointer-events':'none'},origin);
      graphic('circle',{cx:sx,cy:sy,r:2.4*px,fill:'#71e2ce','pointer-events':'none'},origin);
      graphic('title',{},origin).textContent=start?'Твой старт':'Старт маршрута';
    }
  }
  function paintPath() {
    const line=el('path'); line.replaceChildren();
    if(!route.length || pending) return;
    let d='M'+(anchor ? [(anchor[0]+9500)/10,(8700-anchor[1])/10].join(',') : [route[0].sx,route[0].sy].join(','));
    for(const p of route) d+='L'+p.sx+','+p.sy;
    for(const [s,w] of [['#fff',4.2],['#0096d9',2.2]]) graphic('path',{d,fill:'none',stroke:s,'stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round','vector-effect':'non-scaling-stroke','pointer-events':'none'},line);
  }
  function totalMeters() {
    if(!anchor) return 0;
    let [x,y]=anchor, total=0;
    for(const p of route){total+=Math.hypot(p.x-x,p.y-y);x=p.x;y=p.y;}
    return total;
  }
  function paintStatus() {
    let got=0;
    for(const s of Object.values(saved)) got+=s.size;
    el('pct').textContent=got+' из '+points.length;
    const progress=el('progress');
    progress.max=points.length;progress.value=got;
    const status=el('status');
    if(picking) status.textContent='Нажми на карте там, где ты сейчас. Esc отменяет выбор.';
    else if(pending) status.textContent='Строю маршрут…';
    else if(!route.length) status.textContent='Все точки с текущими настройками уже отмечены.';
    else status.textContent=route.length+' · '+fmt.format(totalMeters()/1000)+' км по прямой · '+(start?'твой старт':'автостарт');
    if(noSave) status.textContent+=' · Отметки не сохраняются в этом браузере.';
  }
  function paintList() {
    const q=normalize(el('query').value.trim()), byNo=/^#?\d+$/.test(q)?Number(q.replace('#','')):0;
    const target=el('list'), frag=document.createDocumentFragment(); let match=0;
    for(let i=0;i<route.length;i++) {
      const p=route[i]; if(q && (byNo ? i+1!==byNo : !p.terms.includes(q))) continue;
      if(++match>show) continue;
      const row=button(null,()=>select(p,true),'global-row btn');
      if(p===selected){row.setAttribute('aria-current','true');row.classList.add('sel');}
      if(p.set.icon){const im=html('img');im.src=p.set.icon; im.alt='';im.width=18;im.height=18;row.append(im);}
      const label=html('span');
      label.append(html('strong',String(i+1).padStart(3,'0')+' '+p.name),html('small',p.set.title+(p.area?' · '+p.area:'')));
      row.append(label);frag.append(row);
    }
    if(match>show) frag.append(button('Показать ещё',()=>{show+=100;paintList();},'btn global-more'));
    if(!match) frag.append(html('p',pending?'Подбираю маршрут…':q?'Ничего не найдено.':'Нет оставшихся точек.','global-empty'));
    target.replaceChildren(frag);
  }
  const photoRequests = new Map(), trustedLocal=/^(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+$/i;
  async function photoURL(spec) {
    if(typeof spec === 'string') spec = {url:spec};
    if(!spec || typeof spec !== 'object') return '';
    if(typeof spec.url==='string' && trustedLocal.test(spec.url) && !spec.url.includes('..')) return spec.url;
    const {pack,group,key,namespace}=spec;
    const name=typeof pack==='string' && trustedLocal.test(pack) ? (pack.endsWith('.js')?pack:pack+group+'.js') : '';
    if(!name || name.includes('..') || !['COLLECTION_PHOTOS','CARD_PHOTOS'].includes(namespace) || typeof key!=='string') return '';
    window[namespace] ||= Object.create(null);
    if(!window[namespace][key] && !photoRequests.has(name)){
      photoRequests.set(name,new Promise(resolve=>{
        const script=document.createElement('script');script.async=true;script.src=name;
        script.onload=()=>{script.remove();resolve();};
        script.onerror=()=>{script.remove();photoRequests.delete(name);resolve();};
        document.head.append(script);
      }));
    }
    await photoRequests.get(name);
    return window[namespace][key] || '';
  }
  function paintDetail() {
    const pane = el('detail'), p = selected;pane.replaceChildren();
    if(!p) {pane.append(html('p','Выбери остановку на карте или в списке.','global-empty'));return;}
    const pos = route.indexOf(p);
    pane.append(html('span',p.set.title+(p.underwater?' · Под водой':''),'tag'),html('h2',p.name),html('p',p.area,'meta'));
    if(p.photo){
      const image=html('img',null,'global-photo');image.alt='Фото точки: '+p.name;image.decoding='async';
      image.style.cssText='max-width:100%;max-height:200px;object-fit:contain;display:none;margin:auto';
      image.addEventListener('load',()=>{image.style.display='block';});
      image.addEventListener('error',()=>image.remove());pane.append(image);
      photoURL(p.photo).then(url=>{if(url&&image.isConnected)image.src=url;else image.remove();}).catch(()=>image.remove());
    }
    if(p.hint){const hint=html('div',null,'hint');hint.append(html('strong','Где искать'),html('p',p.hint));pane.append(hint);}
    const actions=html('div',null,'global-detail-actions detail-actions');
    const prev=button('←',()=>select(route[pos-1],true));prev.disabled=pos<=0;prev.setAttribute('aria-label','Предыдущая точка');
    const next=button('Дальше →',()=>select(route[pos+1],true));next.disabled=pos<0||pos+1>=route.length;
    const mark=button('Отметить',()=>markPoint(p),'btn primary');mark.disabled=pos<0;
    actions.append(prev,next,mark);
    const link=html('a','Открыть в разделе ↗');link.className='btn';
    const u=new URL(p.set.page,location.href);u.searchParams.set(p.set.param,p.n);u.searchParams.set('menu','20261214-23');link.href=u.href;
    actions.append(link);pane.append(actions);
  }
  function paint() {paintPath();paintPins();paintDetail();paintList();paintStatus();}
  function markPoint(p) {
    const ids=read(p.slug); ids.add(p.id); saved[p.slug]=ids;
    try{
      localStorage.setItem(p.set.key,JSON.stringify([...ids]));
      if(memory[p.slug]) memory[p.slug].delete(p.id);
      noSave=false;
    } catch {
      (memory[p.slug] ||= new Map()).set(p.id,true);noSave=true;
    }
    window.dispatchEvent(new CustomEvent('atlas-progress-change',{detail:{key:p.set.key}}));
    const at=route.indexOf(p);
    route=route.filter(q=>q!==p);
    if(at===0) anchor=[p.x,p.y];
    selected=route[Math.min(Math.max(0,at),route.length-1)] || null;
    paint();
  }
  function fallback(msg) {
    const left=new Uint8Array(msg.points.length); const order=[];
    let [x,y]=msg.start, meters=0;
    for(let c=0;c<msg.points.length;c++){
      let i=-1, d=Infinity;
      for(let j=0;j<left.length;j++) if(!left[j]){
        const v=msg.points[j], k=(v[0]-x)**2+(v[1]-y)**2;
        if(k<d){i=j;d=k;}
      }
      if(i<0)break;
      left[i]=1;order.push(i);meters+=Math.sqrt(d);[x,y]=msg.points[i];
    }
    return {token:msg.token,order,meters};
  }
  function receive(r) {
    if(!busyInput || r.token!==token || busyInput.msg.token!==r.token) return;
    const {candidates,msg}=busyInput;
    if(!Array.isArray(r.order)||r.order.length!==candidates.length||new Set(r.order).size!==candidates.length||r.order.some(i=>!Number.isInteger(i)||i<0||i>=candidates.length)){
      const recover=fallback(msg); if(r!==recover) {receive(recover);return;}
    }
    anchor=msg.start; pending=false;busyInput=null;
    route=r.order.map(i=>candidates[i]).filter(p=>!found(p));
    selected=route[0]||null;paint();
  }
  function rebuild() {
    refreshSaved(); const id=++token;
    const candidates=points.filter(p=>!found(p) && (el('water').checked || !p.underwater));
    const from=start || (candidates.length?[candidates[0].x,candidates[0].y]:null);
    if(!from || !candidates.length){busyInput=null;pending=false;anchor=from;route=[];selected=null;paint();return;}
    const msg={token:id,points:candidates.map(p=>[p.x,p.y]),start:from};
    busyInput={msg,candidates};pending=true;anchor=from;route=[];selected=null;show=100;paint();
    try {
      if(!workers){
        workers=new Worker('route-worker.js?v=20261214-23');
        workers.onmessage=e=>receive(e.data||{});
        workers.onerror=()=>{workers?.terminate();workers=null;if(busyInput)receive(fallback(busyInput.msg));};
      }
      workers.postMessage(msg);
    } catch {window.setTimeout(()=>receive(fallback(msg)),0);}
  }
  const pick=el('pick'), initialPick=pick.textContent;
  function setPicking(state) {
    picking=state;
    svg.classList.toggle('global-picking',state); svg.style.cursor=state?'crosshair':'';
    pick.setAttribute('aria-pressed',String(state));
    pick.textContent=state?'Отменить выбор':start?'Изменить старт':initialPick;
    paintStatus();
  }
  pick.addEventListener('click',()=>setPicking(!picking));
  el('reset').addEventListener('click',()=>{start=null;saveStart(null);setPicking(false);rebuild();});
  const WATER_KEY='gta6-atlas-include-water-v1';
  try{el('water').checked=localStorage.getItem(WATER_KEY)!=='0';}catch{}
  el('water').addEventListener('change',()=>{
    try{localStorage.setItem(WATER_KEY,el('water').checked?'1':'0');}catch{}
    rebuild();
  });
  el('query').addEventListener('input',()=>{show=100;paintList();});
  el('plus').addEventListener('click',()=>zoom(.75));
  el('minus').addEventListener('click',()=>zoom(1/.75));
  el('overview').addEventListener('click',()=>setView(defaultView.slice()));
  window.addEventListener('keydown',e=>{if(e.key==='Escape' && picking)setPicking(false);});
  window.addEventListener('storage',e=>{if(e.key===START_KEY||e.key===null){start=loadStart();setPicking(false);rebuild();}else if(Object.values(sets).some(s=>s.key===e.key))rebuild();});
  window.addEventListener('pageshow',e=>{if(e.persisted){start=loadStart();setPicking(false);rebuild();}});
  svg.style.touchAction='none';
  svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.18:.85,fromScreen(e.clientX,e.clientY));},{passive:false});
  let drag=null,noClickUntil=0;
  svg.addEventListener('pointerdown',e=>{
    if(e.button!==0 && e.pointerType!=='touch')return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  });
  svg.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId||(!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5))return;
    if(!drag.moved){drag.moved=true;svg.setPointerCapture(e.pointerId);}
    const a=fromScreen(drag.x,drag.y), b=fromScreen(e.clientX,e.clientY);
    if(a&&b) setView([viewBox[0]+a[0]-b[0],viewBox[1]+a[1]-b[1],viewBox[2],viewBox[3]],false);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  function end(e) {
    if(!drag||e.pointerId!==drag.id)return;
    if(drag.moved){noClickUntil=performance.now()+120;tiles();paintPins();}
    drag=null;
  }
  svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);
  svg.addEventListener('click',e=>{
    if(!picking||performance.now()<noClickUntil)return;
    const at=fromScreen(e.clientX,e.clientY);if(!at)return;
    const spot=[Math.round(at[0]*10-9500),Math.round(8700-at[1]*10)];
    if(spot[0]<-10000||spot[0]>3000||spot[1]<-10000||spot[1]>11000){el('status').textContent='Выбери старт внутри карты.';return;}
    start=spot;saveStart(start);setPicking(false);rebuild();
  });
  window.addEventListener('resize',()=>{tiles();paintPins();});
  setView(defaultView.slice());
  setPicking(false);
  rebuild();
})();
