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
  const pointKey = p => p.slug+'/'+p.id;
  const byKey = new Map(points.map(p=>[pointKey(p),p]));
  const saved = Object.create(null), memory = Object.create(null);
  for(const slug of Object.keys(allowed)) saved[slug] = new Set();
  function read(slug, fallback=true) {
    let v;
    try {
      v = JSON.parse(atlasProgress.read(sets[slug].key) || '[]');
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
  let viewBox = defaultView.slice(), anchor = null, selected = null, route = [];
  let pending = false, token = 0, workers = null, busyInput = null, show = 100, noSave = false;
  let plan=null, planKey=null;
  const PLAN_PREFIX='gta6-atlas-global-route-v1:';
  const routeKey=()=>PLAN_PREFIX+(atlasProgress.scope?.() || 'guest');
  function filterSignature(){
    const water=onlyAquatic?'aquatic':includeWater?'all':'land';
    return water+':'+[...excluded].sort().join(',');
  }
  function rememberPlan(){
    if(!plan || pending || planKey===null)return;
    plan.next=selected?pointKey(selected):null;
    try{localStorage.setItem(planKey,JSON.stringify(plan));}catch{}
  }
  function loadPlan(key,signature){
    try{
      const data=JSON.parse(localStorage.getItem(key) || 'null');
      if(!data || data.filter!==signature || !Array.isArray(data.order) || data.order.length>points.length)return null;
      if(data.order.some(k=>typeof k!=='string') || new Set(data.order).size!==data.order.length)return null;
      if(data.next!==null && typeof data.next!=='string')return null;
      if(data.anchor!==null && typeof data.anchor!=='string')return null;
      return data;
    } catch {return null;}
  }
  function resumePlan(snapshot,eligible){
    const valid=new Set(eligible.map(pointKey)), inPlan=new Set(snapshot.order);
    // Keep visited stops in the saved sequence, so undoing a mark brings the stop back at its old position.
    snapshot.order=snapshot.order.filter(k=>valid.has(k));
    for(const p of eligible)if(!found(p) && !inPlan.has(pointKey(p)))snapshot.order.push(pointKey(p));
    const at=snapshot.next===null?-1:snapshot.order.indexOf(snapshot.next);
    const ordered=snapshot.order.map(k=>byKey.get(k)).filter(Boolean);
    route=ordered.filter(p=>!found(p));
    selected=(at>=0 && ordered.slice(at).find(p=>!found(p))) || route[0] || null;
    const start=(valid.has(snapshot.anchor) && byKey.get(snapshot.anchor)) || route[0];
    anchor=start && route.length?[start.x,start.y]:null;
    if(start)snapshot.anchor=pointKey(start);
    snapshot.next=selected?pointKey(selected):null;
    plan=snapshot;
    pending=false;busyInput=null;
    paint();
  }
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
  const camera=window.atlasCamera({
    read:()=>viewBox, frame:v=>setView(v,false), settle:()=>{tiles();paintPins();}
  });
  function zoom(f,about) {camera.zoom(f,about,44,4000);}
  function select(p, focus=false) {
    camera.cancel();
    selected = p;
    if(focus && p && (p.sx<viewBox[0] || p.sy<viewBox[1] || p.sx>viewBox[0]+viewBox[2] || p.sy>viewBox[1]+viewBox[3])) {
      setView([p.sx-viewBox[2]/2,p.sy-viewBox[3]/2,viewBox[2],viewBox[3]],false);
      tiles();
    }
    rememberPlan(); paintPins(); paintDetail(); paintList();
  }
  function paintPins() {
    const layer = el('pins'), origin = el('start');
    layer.replaceChildren(); origin.replaceChildren();
    const scale=svg.getScreenCTM(), px=scale && scale.a ? 1/Math.abs(scale.a) : 1;
    const size = (viewBox[2]>950 ? 10 : viewBox[2]>450 ? 14 : 19)*px;
    const frag=document.createDocumentFragment();
    const visible=window.atlasPinBudget(viewBox,px,route.length,size/px);
    function pin(p, active=false) {
      if(!visible(p.sx,p.sy,active))return;
      const n = active ? Math.max(size,22*px) : size;
      const group = graphic('g',{'data-route-index':p.index},frag);
      if(active) graphic('circle',{cx:p.sx,cy:p.sy,r:n*.62,fill:'#131b25',stroke:'#ffb55d','stroke-width':px*1.65,'pointer-events':'none'},group);
      if(icons[p.slug]) graphic('use',{href:icons[p.slug],x:p.sx-n/2,y:p.sy-n/2,width:n,height:n,'pointer-events':'none'},group);
      else graphic('circle',{cx:p.sx,cy:p.sy,r:n*.28,fill:'#f1ba6d','pointer-events':'none'},group);
      const touch=Math.max(n,16*px);
      graphic('rect',{x:p.sx-touch/2,y:p.sy-touch/2,width:touch,height:touch,fill:'transparent','pointer-events':'all',cursor:'pointer'},group);
      graphic('title',{},group).textContent=p.name+' · '+p.set.title;
    }
    for(const p of route) if(p!==selected) pin(p);
    if(selected && route.includes(selected)) pin(selected,true);
    layer.append(frag);
    if(anchor) {
      const sx=(anchor[0]+9500)/10,sy=(8700-anchor[1])/10;
      graphic('circle',{cx:sx,cy:sy,r:7*px,fill:'#152126',stroke:'#71e2ce','stroke-width':2*px,'pointer-events':'none'},origin);
      graphic('circle',{cx:sx,cy:sy,r:2.4*px,fill:'#71e2ce','pointer-events':'none'},origin);
      graphic('title',{},origin).textContent='Старт маршрута';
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
  let eligibleCount=0;
  function paintStatus() {
    let got=0;
    for(const s of Object.values(saved)) got+=s.size;
    el('pct').textContent=got+' из '+points.length;
    const progress=el('progress');
    progress.max=points.length;progress.value=got;
    const status=el('status');
    if(pending) status.textContent='Строю маршрут…';
    else if(!route.length) status.textContent=excluded.size===sectionSlugs.length
      ? 'Выбери хотя бы один раздел маршрута.'
      : !eligibleCount ? 'Нет точек с текущими фильтрами.'
      : 'Все точки с текущими настройками уже отмечены.';
    else status.textContent=route.length+' · '+fmt.format(totalMeters()/1000)+' км по прямой';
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
    if(!match) frag.append(html('p',pending?'Подбираю маршрут…':q?'Ничего не найдено.':excluded.size===sectionSlugs.length?'Открой «Разделы маршрута» и поставь галочки.':'Нет оставшихся точек.','global-empty'));
    target.replaceChildren(frag);
  }
  const photoRequests = new Map(), trustedLocal=/^(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+$/i;
  async function photoURL(spec) {
    if(typeof spec === 'string') spec = {url:spec};
    if(!spec || typeof spec !== 'object') return '';
    if(typeof spec.url==='string' && trustedLocal.test(spec.url) && !spec.url.includes('..')) return spec.url;
    const {pack,group,key}=spec;
    const name=typeof pack==='string' && trustedLocal.test(pack) ? (pack.endsWith('.js')?pack:pack+group+'.js') : '';
    // The older flamingo packs use their own namespace despite the shared metadata label.
    const namespace=/^flamingos-photos-[0-9]+\.js$/.test(name)?'FLAMINGO_PHOTOS':spec.namespace;
    if(!name || name.includes('..') || !['COLLECTION_PHOTOS','CARD_PHOTOS','FLAMINGO_PHOTOS'].includes(namespace) || typeof key!=='string') return '';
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
    const u=new URL(p.set.page,location.href);u.searchParams.set(p.set.param,p.n);u.searchParams.set('menu','20261214-40');link.href=u.href;
    actions.append(link);pane.append(actions);
  }
  function paint() {paintPath();paintPins();paintDetail();paintList();paintStatus();}
  function markPoint(p) {
    const ids=read(p.slug); ids.add(p.id); saved[p.slug]=ids;
    try{
      atlasProgress.change(p.set.key,p.id,true);
      if(memory[p.slug]) memory[p.slug].delete(p.id);
      noSave=false;
    } catch {
      (memory[p.slug] ||= new Map()).set(p.id,true);noSave=true;
    }
    window.dispatchEvent(new CustomEvent('atlas-progress-change',{detail:{key:p.set.key}}));
    const at=route.indexOf(p);
    route=route.filter(q=>q!==p);
    if(at===0) {
      anchor=[p.x,p.y];
      if(plan)plan.anchor=pointKey(p);
    }
    if(!route.length)anchor=null;
    selected=route[Math.min(Math.max(0,at),route.length-1)] || null;
    rememberPlan();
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
    const {candidates,msg,signature,startPoint}=busyInput;
    if(!Array.isArray(r.order)||r.order.length!==candidates.length||new Set(r.order).size!==candidates.length||r.order.some(i=>!Number.isInteger(i)||i<0||i>=candidates.length)){
      const recover=fallback(msg); if(r!==recover) {receive(recover);return;}
    }
    pending=false;busyInput=null;
    const ordered=r.order.map(i=>candidates[i]);
    route=ordered.filter(p=>!found(p));
    anchor=route.length?msg.start:null;
    selected=route[0]||null;
    plan={filter:signature,order:ordered.map(pointKey),anchor:pointKey(startPoint),next:null};
    rememberPlan();paint();
  }
  function rebuild(force=false) {
    const key=routeKey(), signature=filterSignature();
    if(key!==planKey){plan=null;for(const slug of Object.keys(memory)) delete memory[slug];}
    planKey=key;
    refreshSaved();
    const eligible=points.filter(p=>!excluded.has(p.slug) && (onlyAquatic ? isAquatic(p) : includeWater || !isAquatic(p)));
    eligibleCount=eligible.length;
    if(!force){
      const cached=plan?.filter===signature?plan:loadPlan(key,signature);
      if(cached){++token;resumePlan(cached,eligible);return;}
      if(pending && busyInput?.key===key && busyInput?.signature===signature)return;
    }
    const id=++token;
    plan=null;
    if(force)try{localStorage.removeItem(key);}catch{}
    const candidates=eligible.filter(p=>!found(p)), startPoint=candidates[0];
    if(!startPoint){
      plan={filter:signature,order:[],anchor:null,next:null};
      busyInput=null;pending=false;anchor=null;route=[];selected=null;
      rememberPlan();paint();return;
    }
    const from=[startPoint.x,startPoint.y], msg={token:id,points:candidates.map(p=>[p.x,p.y]),start:from};
    busyInput={msg,candidates,key,signature,startPoint};
    pending=true;anchor=from;route=[];selected=null;show=100;paint();
    try {
      if(!workers){
        workers=new Worker('route-worker.js?v=20261214-23');
        workers.onmessage=e=>receive(e.data||{});
        workers.onerror=()=>{workers?.terminate();workers=null;if(busyInput)receive(fallback(busyInput.msg));};
      }
      workers.postMessage(msg);
    } catch {window.setTimeout(()=>receive(fallback(msg)),0);}
  }
  const SECTION_KEY='gta6-atlas-excluded-sections-v1';
  const filter=el('filter'), filterOpen=el('filter-open'), filterOptions=el('filter-options');
  const sectionSlugs=[...document.querySelectorAll('#collection-drawer nav [data-collection]')]
    .map(a=>a.dataset.collection).filter(slug=>sets[slug] && allowed[slug]);
  const checkboxes=new Map();
  let excluded=new Set();
  for(const slug of sectionSlugs){
    const option=html('label',null,'global-filter-option'), check=html('input');
    const icon=html('img');icon.src=sets[slug].icon;icon.alt='';icon.width=18;icon.height=18;
    check.type='checkbox';check.name='section';check.value=slug;
    option.append(check,icon,html('span',sets[slug].title));
    filterOptions.append(option);checkboxes.set(slug,check);
  }
  function paintFilterButton(){
    filterOpen.textContent='Разделы маршрута · '+(sectionSlugs.length-excluded.size)+' из '+sectionSlugs.length;
  }
  function loadFilter(){
    try{
      const data=JSON.parse(localStorage.getItem(SECTION_KEY)||'[]');
      excluded=new Set(Array.isArray(data)?data.filter(k=>checkboxes.has(k)):[]);
    }catch{excluded=new Set();}
    paintFilterButton();
  }
  loadFilter();
  filterOpen.addEventListener('click',()=>{
    for(const [slug,check] of checkboxes)check.checked=!excluded.has(slug);
    filter.showModal();
  });
  el('filter-all').addEventListener('click',()=>{for(const check of checkboxes.values())check.checked=true;});
  el('filter-none').addEventListener('click',()=>{for(const check of checkboxes.values())check.checked=false;});
  el('filter-cancel').addEventListener('click',()=>filter.close());
  el('filter-apply').addEventListener('click',()=>{
    const next=new Set([...checkboxes].filter(([,check])=>!check.checked).map(([slug])=>slug));
    filter.close();
    if(next.size===excluded.size && [...next].every(slug=>excluded.has(slug)))return;
    excluded=next;
    try{localStorage.setItem(SECTION_KEY,JSON.stringify([...excluded]));}catch{}
    paintFilterButton();
    rebuild(true);
  });
  filter.addEventListener('click',event=>{
    if(event.target!==filter)return;
    const rect=filter.getBoundingClientRect();
    if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)filter.close();
  });
  const WATER_KEY='gta6-atlas-include-water-v1';
  const AQUATIC_ONLY_KEY='gta6-atlas-only-aquatic-v1';
  const includeToggle=el('water'), onlyToggle=el('only-water');
  const isAquatic=p=>p.underwater || p.slug==='fishing';
  let includeWater=true, onlyAquatic=false;
  function paintWaterToggles(){
    includeToggle.checked=onlyAquatic || includeWater;
    includeToggle.disabled=onlyAquatic;
    onlyToggle.checked=onlyAquatic;
  }
  function loadWaterPrefs() {
    try {
      includeWater=localStorage.getItem(WATER_KEY)!=='0';
      onlyAquatic=localStorage.getItem(AQUATIC_ONLY_KEY)==='1';
    } catch {}
    paintWaterToggles();
  }
  loadWaterPrefs();
  includeToggle.addEventListener('change',()=>{
    includeWater=includeToggle.checked;
    try{localStorage.setItem(WATER_KEY,includeWater?'1':'0');}catch{}
    rebuild(true);
  });
  onlyToggle.addEventListener('change',()=>{
    onlyAquatic=onlyToggle.checked;
    try{localStorage.setItem(AQUATIC_ONLY_KEY,onlyAquatic?'1':'0');}catch{}
    paintWaterToggles();
    rebuild(true);
  });
  el('query').addEventListener('input',()=>{show=100;paintList();});
  el('plus').addEventListener('click',()=>zoom(.75));
  el('minus').addEventListener('click',()=>zoom(1/.75));
  el('overview').addEventListener('click',()=>camera.to(defaultView.slice()));
  window.addEventListener('storage',e=>{
    if(e.key===SECTION_KEY || e.key===null) loadFilter();
    if(e.key===WATER_KEY || e.key===AQUATIC_ONLY_KEY || e.key===null) {
      loadWaterPrefs();
      rebuild();
    } else if(e.key===SECTION_KEY || Object.values(sets).some(s=>s.key===e.key)) rebuild();
  });
  window.addEventListener('pageshow',e=>{
    if(!e.persisted)return;
    loadFilter();
    loadWaterPrefs();
    rebuild();
  });
  svg.style.touchAction='none';
  svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.18:.85,fromScreen(e.clientX,e.clientY));},{passive:false});
  let drag=null,noClickUntil=0;
  el('pins').addEventListener('click',e=>{
    if(performance.now()<noClickUntil)return;
    const group=e.target.closest('[data-route-index]');
    if(group)select(points[Number(group.dataset.routeIndex)]);
  });
  svg.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'||e.button!==0)return;
    camera.cancel();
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
  window.atlasTouch({map:svg,read:()=>viewBox,frame:v=>setView(v,false),
    settle:()=>{tiles();paintPins();},cancel:()=>camera.cancel(),limits:()=>[44,4000]});

  window.addEventListener('resize',()=>{camera.cancel();tiles();paintPins();});
  setView(defaultView.slice());
  rebuild();
})();
