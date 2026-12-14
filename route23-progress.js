(() => {
  'use strict';
  const area = document.querySelector('.control-area');
  if (!area || document.getElementById('atlas-progress-tools')) return;
  const make = (tag, label) => {const e=document.createElement(tag); if(label)e.textContent=label;return e};
  const button = (label, action) => {const b=make('button',label);b.type='button';b.addEventListener('click',action);return b};
  const group=make('div');group.id='atlas-progress-tools';
  group.style.cssText='display:flex;align-items:center;gap:.45rem;flex-wrap:wrap';
  const backup=make('details'), summary=make('summary','Резервная копия');
  summary.style.cssText='cursor:pointer;font-size:.82rem;padding:.45rem 0';
  backup.append(summary);
  const input=make('input');input.type='file';input.accept='.json,application/json';input.hidden=true;
  const status=make('div');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  status.style.cssText='position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:3000;background:#172324;color:#fff;padding:.65rem 1rem;border:1px solid #728782;border-radius:12px;box-shadow:0 6px 25px #0008;font:500 14px/1.35 system-ui;max-width:min(90vw,450px);width:max-content;pointer-events:none;opacity:0';
  document.body.append(status);
  let timer;
  function notify(s){clearTimeout(timer);status.textContent=s;status.style.opacity='1';timer=setTimeout(()=>{status.style.opacity='0';status.textContent=''},4400)}
  const known=new Set(p.map(card=>card.id)), format='gta6-card-route-progress';
  function goNext(){
    if(atlasPersonal.ready){const i=routeNeighbor(chosen,1)??activeRoute()[0];if(i!==undefined){set(i);return;}}
    for(let offset=1;offset<=p.length;offset++){const i=(chosen+offset)%p.length;if(!done.has(p[i].id)){set(i);return}}
    notify('Все карточки уже собраны!');
  }
  function exportFile(){
    const now=new Date(), json={format,version:1,exportedAt:now.toISOString(),collected:p.filter(q=>done.has(q.id)).map(q=>q.id)};
    const a=make('a'), url=URL.createObjectURL(new Blob([JSON.stringify(json,null,2)],{type:'application/json'}));
    a.href=url;a.download='gta6-progress-'+now.toISOString().slice(0,10)+'.json';document.body.append(a);
    a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    notify('Копия подготовлена к скачиванию.');
  }
  async function importFile(){
    const file=input.files[0];input.value='';if(!file)return;
    try{
      if(file.size>128*1024)throw Error();
      const j=JSON.parse(await file.text());
      if(!j||j.format!==format||j.version!==1||!Array.isArray(j.collected)||j.collected.length>known.size||!j.collected.every(id=>known.has(id)))throw Error();
      const added=[...new Set(j.collected)].filter(id=>!done.has(id));
      if(!added.length){notify('Новых отметок нет. Ваш прогресс не изменился.');return}
      added.forEach(id=>done.add(id));save();render();
      notify('Добавлено отметок: '+added.length+'. Прежние сохранены.');
    }catch{notify('Не удалось загрузить копию. Выберите JSON, сохранённый этой картой.')}
  }
  input.addEventListener('change',importFile);
  backup.append(button('Скачать JSON',exportFile),button('Добавить из JSON',()=>input.click()),input);
  group.append(button('Следующая несобранная',goNext),backup);area.append(group);
})();
