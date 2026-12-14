(() => {
  const input = $('query'), hide = $('hide'), list = $('list');
  const select = html('select'); select.id = 'card-set-filter';
  select.setAttribute('aria-label','Фильтр по набору');
  select.append(new Option('Все наборы',''));
  [...new Set(p.map(x=>x.s).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru')).forEach(s=>select.add(new Option(s,s)));
  const summary=html('output');summary.setAttribute('aria-live','polite');summary.id='card-results';
  const controls=html('div');controls.className='set-filter-line';controls.append(select,summary);input.after(controls);
  const css=html('style');css.textContent='.set-filter-line{display:flex;gap:8px;align-items:center;margin-top:8px}.set-filter-line select{flex:1;min-width:0;background:#191d25;color:#e4e9f1;border:1px solid #444d5c;border-radius:9px;padding:7px 8px;font:inherit;font-size:12px}.set-filter-line output{white-space:nowrap;color:#b9c3cf;font-size:12px}.card-empty{padding:10px 12px}.card-empty p{margin:0 0 7px}.card-empty button{font:inherit;font-size:13px;border:1px solid #687890;border-radius:8px;padding:6px 10px;color:#ebf4ff;background:#232c38}';document.head.append(css);
  input.placeholder='Номер, название или район';input.setAttribute('aria-label','Поиск по номеру маршрута, названию, набору или району');
  const norm=s=>String(s||'').toLocaleLowerCase('ru').replace(/ё/g,'е').normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const records=p.map(q=>norm([q.n,q.s,q.a].join(' ')));
  drawList=function(){
    const raw=input.value.trim(), exact=/^(?:[#№]\s*)?(\d+)$/.exec(raw), tokens=norm(raw).split(/\s+/).filter(Boolean), rows=document.createDocumentFragment();let count=0;
    for(const i of atlasPersonal.orderForList(p.map((_,i)=>i))){
      const q=p[i],f=done.has(q.id);
      if(hide.checked&&f||select.value&&q.s!==select.value||(exact?i+1!==Number(exact[1]):!tokens.every(t=>records[i].includes(t))))continue;
      count++;
      const row=html('div');row.className='row'+(i===chosen?' sel':'')+(f?' done':'');
      const ck=html('input');ck.type='checkbox';ck.checked=f;ck.setAttribute('aria-label','Собрана: '+q.n);ck.onchange=()=>toggle(i);
      const t=html('button'), title=html('strong');title.append(html('b',String(i+1).padStart(3,'0')),document.createTextNode(q.n));
      t.type='button';if(i===chosen)t.setAttribute('aria-current','true');t.append(title,html('small',q.s+(q.a?' · '+q.a:'')));t.onclick=()=>set(i);row.append(ck,t);rows.append(row);
    }
    summary.textContent=count+' из '+p.length;
    if(!count){const empty=html('div');empty.className='card-empty';const clear=html('button','Сбросить фильтры');clear.type='button';clear.onclick=()=>{input.value='';hide.checked=false;select.value='';render();input.focus()};empty.append(html('p','Карточки не найдены.'),clear);rows.append(empty)}
    list.replaceChildren(rows);
  };
  select.onchange=drawList;input.oninput=drawList;drawList();
})();
