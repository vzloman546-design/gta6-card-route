(() => {
 'use strict';
 const savedOrigin='gta6-atlas-player-start-v1';
 const NS='http://www.w3.org/2000/svg';
 let ctx, worker, req=0, ordered=null, origin=null, armed=false,busy=false, revision=0;
 let status,start,reset,pick,prevPoint,caption,originalCaption;
 const ranges=([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=-10000&&x<=3000&&y>=-10000&&y<=11000;
 const saved=()=>{try{const s=JSON.parse(localStorage.getItem(savedOrigin));return Array.isArray(s)&&ranges(s)?s:null}catch{return null}};
 const svgStart=()=>origin&&[(origin[0]+9500)/10,(8700-origin[1])/10];
 const chosenSet=()=>new Set(ctx?.baseOrder()||[]);
 const ready=()=>ordered!==null;
 const missing=i=>!ctx.done().has(ctx.points[i].id);
 const route=()=>{const allowed=chosenSet();return ordered.filter(i=>allowed.has(i)&&missing(i))};
 const orderForList=(defaultOrder)=>{
   if(!ready())return defaultOrder;
   const byRoute=new Set(ordered);
   return [...ordered,...defaultOrder.filter(i=>!byRoute.has(i))];
 };
 const neighbor=(defaultOrder,current,step)=>{
   if(!ready()){const i=defaultOrder.indexOf(current);return i<0?undefined:defaultOrder[i+step];}
   const allowed=new Set(defaultOrder);
   let pos=ordered.indexOf(current);
   if(pos<0){if(step<0)return;pos=-1;}
   for(let p=pos+step; p>=0&&p<ordered.length;p+=step){
     const idx=ordered[p];if(allowed.has(idx)&&missing(idx)) return idx;
   }
 };
 const length=order=>{
   let last=origin,total=0;
   for(const i of order){const q=ctx.points[i];total+=Math.hypot(q.x-last[0],q.y-last[1]);last=[q.x,q.y];}
   return (total/1000).toLocaleString('ru-RU',{maximumFractionDigits:2});
 };
 function userStatus(text){
   if(!status)return;
   status.hidden=!text;
   if(status.textContent!==text)status.textContent=text;
 }
 function sync(){
   if(!start)return;
   if(caption){
     if(ready()){
       const v='От твоего старта · '+length(route())+' км по прямой';
       if(caption.textContent!==v)caption.textContent=v;
     }else if(caption.innerHTML!==originalCaption)caption.innerHTML=originalCaption;
   }
   start.hidden=ready()||armed||busy;
   reset.hidden=!ready()&&!armed&&!busy;
   pick.hidden=!ready()||armed||busy;
   ctx.map.classList.toggle('atlas-origin-picking',armed);
   if(armed)userStatus('Нажми на карте там, где ты сейчас.');
   else if(busy)userStatus('Строю маршрут…');
   else if(ready()){
     const remaining=route();
     userStatus(remaining.length?'Осталось: '+remaining.length.toLocaleString('ru-RU'):'Неотмеченных точек в этом выборе нет.');
   }else userStatus('');
 }
 function arm(){armed=true;busy=false;++req;sync()}
 function cancel(fit=false){armed=false;busy=false;ordered=null;origin=null;++req;++revision;sync();if(fit)ctx.overview();ctx.render();}
 function calculate(at,{selectFirst=true,persist=true}={}){
   if(!ranges(at))return;
   armed=false;busy=true;sync();
   origin=at;
   if(persist)try{localStorage.setItem(savedOrigin,JSON.stringify(at))}catch{}
   const candidates=ctx.points.map((q,i)=>missing(i)?i:-1).filter(i=>i>=0);
   const payload={token:++req,start:at,points:candidates.map(i=>[ctx.points[i].x,ctx.points[i].y])};
   const fail=()=>{if(payload.token!==req)return;busy=false;ordered=null;origin=null;++revision;sync();userStatus('Маршрут не рассчитался. Попробуй указать старт ещё раз.');ctx.render();};
   const accept=message=>{
     if(message.token!==payload.token||message.token!==req)return;
     worker?.removeEventListener('message',onMessage);
     if(message.error||!Array.isArray(message.order)||message.order.length!==candidates.length){fail();return;}
     ordered=message.order.map(i=>candidates[i]);busy=false;++revision;sync();
     const first=route()[0];
     if(first!==undefined&&selectFirst){ctx.set(first,false);ctx.frame(at,first);}
     ctx.render();
   };
   const onMessage=e=>{if(e.data.token===payload.token)accept(e.data);};
   if(worker){worker.terminate();worker=null;}
   if(!candidates.length){accept({token:payload.token,order:[]});return;}
   try{
     worker=new Worker('route-worker.js?v=20261214-23');
     worker.addEventListener('message',onMessage);worker.addEventListener('error',fail,{once:true});worker.postMessage(payload);
   }catch{fail()}
 }
 function marker(parent,px){
   if(!ready()||!origin)return;
   const o=svgStart();
   const g=document.createElementNS(NS,'g');g.setAttribute('class','atlas-player-start');
   g.setAttribute('transform',`translate(${o[0]} ${o[1]}) scale(${px})`);
   g.style.pointerEvents='none';
   const circle=document.createElementNS(NS,'circle');
   circle.setAttribute('r','8');circle.setAttribute('fill','#27a993');circle.setAttribute('stroke','#fff');circle.setAttribute('stroke-width','2.1');g.append(circle);
   const center=document.createElementNS(NS,'circle');center.setAttribute('r','2.5');center.setAttribute('fill','#fff');g.append(center);
   const t=document.createElementNS(NS,'title');t.textContent='Старт маршрута';g.append(t);
   parent.append(g);
 }
 function changed(index){
   if(ready()){
     ++revision;
     const routed=new Set(ordered);
     const newlyUnmarked=index===undefined?ctx.points.some((_,i)=>missing(i)&&!routed.has(i)):(missing(index)&&!routed.has(index));
     if(newlyUnmarked){calculate(origin,{selectFirst:false,persist:false});return;}
     sync();
   }
 }
 function connect(c){
   ctx=c;
   caption=document.querySelector('.route-caption');originalCaption=caption?.innerHTML;
   const bar=document.createElement('div');bar.className='atlas-route-choice';
   const buttons=document.createElement('div');buttons.className='atlas-route-choice-buttons';
   const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);buttons.append(b);return b;};
   start=button('Маршрут от меня',()=>{const found=saved();if(found)calculate(found);else arm()});
   pick=button('Сменить старт',()=>arm());
   reset=button('Стандартный маршрут',()=>cancel(true));
   status=document.createElement('span');status.className='atlas-route-status';status.setAttribute('role','status');
   bar.append(buttons,status);ctx.map.parentElement.append(bar);
   ctx.map.addEventListener('pointerdown',e=>{prevPoint=[e.clientX,e.clientY]},true);
   ctx.map.addEventListener('click',e=>{
     if(!armed||e.button!==0)return;
     if(prevPoint&&Math.hypot(prevPoint[0]-e.clientX,prevPoint[1]-e.clientY)>5)return;
     if(ctx.dragged())return;
     const c=ctx.coords(e.clientX,e.clientY), at=[Math.round(c[0]*10-9500),Math.round(8700-c[1]*10)];
     e.preventDefault();e.stopImmediatePropagation();
     if(!ranges(at)){userStatus('Выбери старт внутри карты.');return;}
     calculate(at);
   },true);
   document.addEventListener('keydown',e=>{if(e.key==='Escape'&&armed&&!document.querySelector('dialog[open]')){armed=false;sync();}});
   sync();
 }
 window.atlasPersonal={
   get ready(){return ready()}, get revision(){return revision}, connect, changed, marker, svgStart, route, orderForList, neighbor, sync
 };
})();
