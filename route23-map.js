/* Route lens. Presentation only: coordinates, itinerary and saved progress stay untouched. */
(() => {
  'use strict';
  const baseDraw = drawMap, layer = document.getElementById('paths');
  const shell = map.parentElement, button = document.createElement('button');
  let local = false, last = -1;
  button.type = 'button';
  button.className = 'gm-lens';
  button.textContent = 'Ближние отрезки';
  button.title = 'Показать только путь от предыдущей карточки до следующей';
  button.setAttribute('aria-pressed','false');
  shell.append(button);
  const css = document.createElement('style');
  css.textContent = '.gm-lens{position:absolute;z-index:2;bottom:12px;left:12px;border:1px solid #53677d;border-radius:12px;background:#17222eef;color:#f1f7ff;padding:0 12px;min-height:44px;font:600 13px/1.2 system-ui;cursor:pointer;box-shadow:0 2px 9px #0005}.gm-lens:before{content:"";display:inline-block;width:7px;height:7px;margin-right:8px;border:1.5px solid currentColor;border-radius:50%}.gm-lens[aria-pressed=true]:before{background:#75e4c1;color:#75e4c1}.gm-lens:focus-visible,#map:focus-visible{outline:3px solid #ffca6c;outline-offset:-3px}';
  document.head.append(css);
  drawMap = function () {
    if(local && last !== chosen+':'+atlasPersonal.revision) {
      last = chosen+':'+atlasPersonal.revision;
      fit([routeNeighbor(chosen,-1),chosen,routeNeighbor(chosen,1)].filter(i=>i!==undefined).map(i=>p[i]));
    }
    baseDraw();
    if(!local) return;
    layer.replaceChildren();
    for(const i of [chosen, routeNeighbor(chosen,1)]){
      if(i===undefined)continue;const prev=routeNeighbor(i,-1);if(prev===undefined)continue;
      const d = 'M'+pt(p[prev]).join(',')+'L'+pt(p[i]).join(',');
      for(const [color,width] of [['#122432',6],[i===chosen?'#f2f6ff':'#73edc4',3]]) {
        const attrs = {d,fill:'none',stroke:color,'stroke-width':width,'stroke-linecap':'round','vector-effect':'non-scaling-stroke','pointer-events':'none'};
        if(i!==chosen) attrs['stroke-dasharray']='6 5';
        svg('path',attrs,layer);
      }
    }
  };
  function mode(value, overview){
    local = value; last = -1;
    button.setAttribute('aria-pressed',String(local));
    if(overview) view();
    drawMap();
  }
  button.addEventListener('click',()=>mode(!local,local));
  document.getElementById('overview').addEventListener('click',()=>{if(local) mode(false,true)});
  map.setAttribute('tabindex','0');
  map.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight');
  map.setAttribute('aria-description','Стрелки влево и вправо выбирают предыдущую и следующую карточку.');
  map.addEventListener('keydown',e=>{
    if(e.target!==map || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const step = e.key==='ArrowRight' ? 1 : e.key==='ArrowLeft' ? -1 : 0;
    if(!step) return;
    e.preventDefault();
    const next = routeNeighbor(chosen,step);
    if(next!==undefined) set(next);
  });
})();
