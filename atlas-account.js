(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const trigger=$('cloud-trigger'), dialog=$('cloud-dialog'), status=$('cloud-status'), login=$('cloud-login');
 const imports=$('cloud-import-area'), store=window.atlasProgress;
 if(!trigger||!window.supabase?.createClient||!store)return;
 const url='https://tkjvzaoufhtdbbjlrrgr.supabase.co';
 const publishableKey='sb_publishable_W2Z2pPLip5oge26ECGmdRw_oUyA-Lgo';
 const db=window.supabase.createClient(url,publishableKey,{auth:{flowType:'pkce',storageKey:'gta6-atlas-public-google-v1',detectSessionInUrl:true}});
 const table='atlas_live_progress';
 let uid=null,running=false,again=false,waitUntil=0,loaded=false,inMemory=false;
 let changedScope=0;
 const preCallback=new URL(location.href);
 const oauthError=preCallback.searchParams.has('error')||new URLSearchParams(preCallback.hash.slice(1)).has('error');
 function note(text){status.hidden=!text;status.textContent=text;}
 function open(){
   if(!dialog.open)dialog.showModal();
 }
 trigger.addEventListener('click',open);
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
 function dismissed(){
   try{return localStorage.getItem('gta6-atlas-import-offered-v1:'+uid)==='1';}catch{return false;}
 }
 function dismissImport(){
   try{localStorage.setItem('gta6-atlas-import-offered-v1:'+uid,'1');}catch{}
 }
 function paintImport(offer=false){
   const count=uid?store.guest().length:0;
   imports.hidden=!count || !loaded;
   $('cloud-import-copy').textContent=count?'В этом браузере есть локальные отметки ('+count+'). Можно добавить их к аккаунту, не удаляя прежние.':'';
   $('cloud-later').hidden=!(count && offer && !dismissed());
   if(count && loaded && offer && !dismissed())open();
 }
 $('cloud-later').onclick=()=>{dismissImport();paintImport();dialog.close();};
 $('cloud-import').onclick=()=>{
   if(!uid || !loaded)return;
   const n=store.importGuest(uid);dismissImport();paintImport();
   note(n?'Отметки добавлены на карте. Сохраняю их в аккаунте…':'Все локальные отметки уже есть в аккаунте.');
 };
 function disconnectedNote(){
   const n=uid?store.pending(uid).length:0;
   note(inMemory?'Браузер не смог записать часть данных на диск. Не закрывай вкладку до синхронизации.':n?'Нет связи с облаком. '+n+' изм. ожидают синхронизации.':'Не удалось обновить облачный прогресс. Попробую ещё раз.');
 }
 async function sync() {
   if(running||!uid||!navigator.onLine||Date.now()<waitUntil)return;
   const subject=uid, scope=changedScope;
   running=true;again=false;
   try{
     const out=store.pending(subject).slice(0,100);
     if(out.length){
       note('Сохраняю отметки…');
       const data=out.map(({collection,point_id,found})=>({user_id:subject,collection,point_id,found}));
       const r=await db.from(table).upsert(data,{onConflict:'user_id,collection,point_id'});
       if(r.error)throw r.error;
       out.forEach(store.ack);
       if(store.pending(subject).length)again=true;
       else inMemory=false;
     }
     if(uid!==subject||scope!==changedScope)return;
     // Keep requests small, including when a player has all 2,819 locations.
     const rows=[];
     for(let off=0;off<3000;off+=500){
       const r=await db.from(table).select('collection,point_id,found').eq('user_id',subject)
         .order('collection').order('point_id').range(off,off+499);
       if(r.error)throw r.error;
       if(uid!==subject||scope!==changedScope)return;
       rows.push(...r.data);
       if(r.data.length<500)break;
     }
     const first=!loaded;
     store.apply(subject,rows);
     loaded=true;paintImport(first);
     note(store.pending(subject).length?'Сохраняю отметки…':'Прогресс синхронизирован');
   }catch{
     waitUntil=Date.now()+10000;
     if(uid===subject)disconnectedNote();
   }finally{
     running=false;
     if(again)queueMicrotask(sync);
   }
 }
 function requestSync(){if(!uid)return;again=true;if(!navigator.onLine)disconnectedNote();else queueMicrotask(sync);}
 store.subscribe(volatile=>{inMemory ||= volatile;requestSync();});
 function session(s){
   const next=s?.user?.id||null;
   if(next===uid)return;
   uid=next;changedScope++;loaded=false;waitUntil=0;inMemory=false;
   store.activate(next);
   trigger.querySelector('span').textContent=next?'Аккаунт':'Войти';
   login.textContent=next?'Выйти из аккаунта':'Войти через Google';
   $('cloud-copy').textContent=next?'Новые отметки сохраняются в аккаунте и появляются на других устройствах.':'Войди через Google, чтобы те же отметки были на компьютере и телефоне. Без входа карта сохраняет их в этом браузере.';
   paintImport();
   note(next?'Подключаю облачный прогресс…':'');
   requestSync();
 }
 login.onclick=async()=>{
   login.disabled=true;
   try{
     if(uid){
       const result=await db.auth.signOut({scope:'local'});
       if(result.error)throw result.error;
       session(null);
     }else{
       const callback=new URL('./',location.href);
       const result=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:callback.href}});
       if(result.error)throw result.error;
     }
   }catch{note('Не удалось выполнить вход или выход. Попробуй ещё раз.');}
   finally{login.disabled=false;}
 };
 let authObserved=false;
 db.auth.onAuthStateChange((_event,s)=>{authObserved=true;setTimeout(()=>session(s),0);});
 db.auth.getSession().then(({data,error})=>{
   if(error||oauthError){note('Google-вход не завершён. Обычная карта работает без входа.');if(oauthError)open();}
   else if(!authObserved)session(data.session);
 });
 addEventListener('online',()=>{waitUntil=0;requestSync();});
 addEventListener('offline',()=>{if(uid)disconnectedNote();});
 addEventListener('focus',requestSync);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')requestSync();});
 setInterval(()=>{if(document.visibilityState==='visible')requestSync();},30000);
})();
