/* A route uses the exact same local image as its menu entry. SVG reuses one
   asset per map instead of inserting a separately requested image per point. */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  function add(tag, attrs, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
    parent.append(node);
    return node;
  }
  window.atlasMapMarkerLayer = (map, pins, viewBox, pointCount) => {
    let symbol = document.getElementById('atlas-marker-symbol');
    if (!symbol) {
      const defs = add('defs', {}, map);
      symbol = add('symbol', {id:'atlas-marker-symbol',viewBox:'0 0 32 32',preserveAspectRatio:'xMidYMid meet'}, defs);
      add('image', {x:0,y:0,width:32,height:32,href:map.dataset.markerIcon,preserveAspectRatio:'xMidYMid meet'}, symbol);
    }
    const selected = add('g', {class:'atlas-map-selection'}, pins);
    const rect = map.getBoundingClientRect();
    const ctm = map.getScreenCTM();
    const zoom = ctm ? Math.hypot(ctm.a,ctm.b) : 0;
    const px = zoom>0 ? 1/zoom : viewBox[2]/Math.max(rect.width,100);
    const overview = viewBox[2]>900;
    const compact = pointCount>200;
    const iconPx = overview ? (compact ? (rect.width<550?10:12) : 15) : (rect.width<550?16:19);
    const pin=(group,x,y,{current,found,number,name,select}) => {
      const edge = px*(current?25:iconPx);
      const touch = px*(current?31:Math.max(iconPx+4,16));
      group.classList.add('atlas-map-marker');
      group.setAttribute('data-point',number);
      group.setAttribute('data-found',found?'true':'false');
      if(current){
        selected.append(group);
        group.setAttribute('data-current','true');
        add('circle',{cx:x,cy:y,r:edge*.57,fill:'#161d2a','fill-opacity':.88,stroke:'#ffb55d','stroke-width':px*1.7,'pointer-events':'none'},group);
      }
      add('use',{href:'#atlas-marker-symbol',x:x-edge/2,y:y-edge/2,width:edge,height:edge,opacity:(found && !current) ? 0.4 : 1,'pointer-events':'none'},group);
      const hit = add('rect',{x:x-touch/2,y:y-touch/2,width:touch,height:touch,fill:'transparent','pointer-events':'all',cursor:'pointer'},group);
      add('title',{},group).textContent='#'+number+' '+name;
      hit.addEventListener('click',select);
      if(current) add('text',{x:x+px*16,y:y-px*13,fill:'#fff',stroke:'#182233','stroke-width':px*3,'paint-order':'stroke','font-size':px*15,'font-weight':700,'pointer-events':'none'},group).textContent=number;
    };
    pin.visible=window.atlasPinBudget(viewBox,px,pointCount,iconPx);
    return pin;
  };
})();
