(() => {
  const panel = document.querySelector('.control-area');
  const controls = panel?.querySelector('.controls');
  const searchTools = panel?.querySelector('.set-filter-line');
  const progressTools = document.getElementById('atlas-progress-tools');
  const lens = document.querySelector('.gm-lens');
  if (!controls || !searchTools || !progressTools || !lens) return;
  const dialog = html('dialog');
  dialog.id = 'atlas-tools';
  dialog.setAttribute('aria-labelledby','atlas-tools-title');
  const heading = html('h2','Инструменты');
  heading.id = 'atlas-tools-title';
  const close = btn('Закрыть',()=>dialog.close());
  close.classList.add('atlas-close');
  const filterLabel = html('label','Фильтр по набору');
  filterLabel.htmlFor='card-set-filter';
  const status = html('p');
  status.className='atlas-status';
  status.setAttribute('aria-live','polite');
  const trigger = btn('Инструменты',()=>{
    copy.textContent='Ссылка на карточку';
    dialog.showModal();
  });
  trigger.id='atlas-tools-open';
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-controls',dialog.id);
  const copy = btn('Ссылка на карточку',async()=>{
    const u=new URL(location.href);
    u.search='';u.searchParams.set('card',chosen+1);
    try{await navigator.clipboard.writeText(u.href);copy.textContent='Ссылка скопирована';}
    catch{window.prompt('Скопируй ссылку на карточку:',u.href);}
  });
  progressTools.querySelectorAll('button').forEach(button=>button.classList.add('btn'));
  progressTools.firstElementChild?.addEventListener('click',()=>dialog.close());
  lens.classList.add('btn');
  lens.addEventListener('click',()=>dialog.close());
  const actions=html('div');
  actions.className='atlas-actions';
  actions.append(lens,copy);
  const hints=html('p','Номер тоже можно ввести в поиск: например, #14.');
  hints.className='atlas-hint';
  dialog.append(heading,close,hints,filterLabel,searchTools,progressTools,actions,status);
  const live=document.querySelector('body > div[role="status"]');
  if(live)new MutationObserver(()=>{status.textContent=live.textContent;}).observe(live,{subtree:true,characterData:true,childList:true});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}});
  document.body.append(dialog);
  controls.append(trigger);
  const query=document.getElementById('query');
  query.placeholder='Поиск по названию, набору или району';
  query.setAttribute('aria-label','Поиск по карточкам');
  query.title='Можно ввести номер, например #14';
})();
