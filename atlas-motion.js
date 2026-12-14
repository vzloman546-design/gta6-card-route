/* Shared SVG camera. Only the viewBox changes during a zoom; markers and
   detailed tiles are laid out once when the camera settles. */
(() => {
  'use strict';
  window.atlasCamera = ({read,frame,settle}) => {
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let target=null, id=0;
    const cancel=()=>{
      if(id) cancelAnimationFrame(id);
      id=0; target=null;
    };
    function to(box) {
      cancel();
      const from=read().slice();
      if(reduced.matches || box.every((v,i)=>Math.abs(v-from[i])<0.00001)){
        frame(box);settle();return;
      }
      target=box;
      const began=performance.now();
      function tick(now) {
        const t=Math.max(0,Math.min(1,(now-began)/190)), a=1-(1-t)**3;
        frame(t===1?box:box.map((v,i)=>from[i]+(v-from[i])*a));
        if(t<1) id=requestAnimationFrame(tick);
        else{ id=0;target=null;settle(); }
      }
      id=requestAnimationFrame(tick);
    }
    function zoom(f, about, lower, upper) {
      const current=read(), [x,y,w,h]=target||current;
      const k=Math.max(lower,Math.min(upper,w*f))/w;
      if(Math.abs(k-1)<0.00001)return;
      const fx=about?(about[0]-current[0])/current[2]:0.5;
      const fy=about?(about[1]-current[1])/current[3]:0.5;
      to([x+w*fx*(1-k),y+h*fy*(1-k),w*k,h*k]);
    }
    return {zoom,to,cancel};
  };
  window.atlasPinBudget = (view, px, count, iconPx) => {
    const [x,y,w,h]=view;
    // Keep an off-screen margin for dragging; at broad scales draw at most
    // one ordinary marker per footprint, not layers of overlapping icons.
    const extraX=Math.max(w*.18,px*iconPx),extraY=Math.max(h*.18,px*iconPx);
    const step=px*Math.max(iconPx+4,15), cells=new Set();
    const dense=count>200 && w>500;
    return (a,b,active=false) => {
      if(active)return true;
      if(a<x-extraX || b<y-extraY || a>x+w+extraX || b>y+h+extraY)return false;
      if(!dense)return true;
      const slot=Math.floor(a/step)+','+Math.floor(b/step);
      if(cells.has(slot))return false;
      cells.add(slot);return true;
    };
  };
})();
