/* Direct-manipulation pan and pinch. Mouse and keyboard stay on their existing paths. */
(() => {
 'use strict';
 window.atlasTouch = ({map,read,frame,settle,cancel,limits}) => {
   map.style.touchAction='none';
   const touches=new Map(), sample=map.createSVGPoint();
   let pose=null, frameId=0, moved=false, suppressUntil=0;
   function geometry(){
     const it=touches.values(), a=it.next().value,b=it.next().value;
     return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))]:[a[0],a[1],0];
   }
   function project(inverse,x,y){
     sample.x=x; sample.y=y;
     const at=sample.matrixTransform(inverse);
     return [at.x,at.y];
   }
   function rebase(){
     const ctm=map.getScreenCTM();
     if(!ctm){pose=null;return;}
     const [screenX,screenY,distance]=geometry();
     const inverse=ctm.inverse(), base=read().slice(), [min,max]=limits(base);
     pose={screenX,screenY,distance,base,min,max,inverse,anchor:project(inverse,screenX,screenY)};
   }
   function flush(){
     if(frameId)cancelAnimationFrame(frameId);
     frameId=0;
     if(!pose||!moved||!touches.size)return;
     const [x,y,d]=geometry(), {base,distance,anchor,inverse,min,max}=pose;
     const k=distance?Math.max(min,Math.min(max,base[2]*distance/d))/base[2]:1;
     const at=project(inverse,x,y);
     frame([anchor[0]-(at[0]-base[0])*k,anchor[1]-(at[1]-base[1])*k,base[2]*k,base[3]*k]);
   }
   function claim(){
     for(const id of touches.keys()){
       try{if(!map.hasPointerCapture(id))map.setPointerCapture(id);}catch{}
     }
   }
   map.addEventListener('pointerdown',e=>{
     if(e.pointerType!=='touch'||touches.size>=2)return;
     if(touches.size)flush();
     else{cancel();moved=false;suppressUntil=0;}
     touches.set(e.pointerId,[e.clientX,e.clientY]);rebase();
     if(touches.size>1){moved=true;claim();}
   });
   map.addEventListener('pointermove',e=>{
     if(!touches.has(e.pointerId))return;
     touches.set(e.pointerId,[e.clientX,e.clientY]);
     if(!pose){rebase();return;}
     if(!moved){
       if(Math.hypot(e.clientX-pose.screenX,e.clientY-pose.screenY)<5)return;
       moved=true;claim();
     }
     if(!frameId)frameId=requestAnimationFrame(flush);
   });
   function end(e){
     if(!touches.has(e.pointerId))return;
     if(frameId)flush();
     touches.delete(e.pointerId);
     if(touches.size){rebase();return;}
     pose=null;
     if(moved){suppressUntil=performance.now()+400;settle();}
   }
   map.addEventListener('pointerup',end);
   map.addEventListener('pointercancel',end);
   // Lost capture of a marker on transfer to the SVG is not an ended touch.
   map.addEventListener('lostpointercapture',e=>{if(e.target===map)end(e);});
   map.addEventListener('click',e=>{
     if(performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}
   },true);
 };
})();
