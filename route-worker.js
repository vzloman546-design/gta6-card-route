/* Fixed-start, open Euclidean route. No external dependencies. */
self.onmessage = ({data}) => {
  const {token,points,start}=data;
  try {
    if(!Array.isArray(points)||!Array.isArray(start)||!Number.isFinite(start[0])||!Number.isFinite(start[1])) throw Error('Некорректные координаты старта');
    const n=points.length;
    const x=new Float64Array(n+1),y=new Float64Array(n+1);
    x[n]=start[0];y[n]=start[1];
    for(let i=0;i<n;i++){
      const p=points[i];
      if(!p||!Number.isFinite(p[0])||!Number.isFinite(p[1]))throw Error('Некорректные координаты точки');
      x[i]=p[0];y[i]=p[1];
    }
    const order=new Int32Array(n), used=new Uint8Array(n);
    const dist=(a,b)=>{const dx=x[a]-x[b],dy=y[a]-y[b];return Math.sqrt(dx*dx+dy*dy);};
    let cur=n;
    for(let i=0;i<n;i++){
      const cx=x[cur],cy=y[cur];
      let best=-1,best2=Infinity;
      for(let j=0;j<n;j++){
        if(used[j])continue;
        const dx=cx-x[j],dy=cy-y[j],d2=dx*dx+dy*dy;
        if(best<0||d2<best2){best=j;best2=d2;}
      }
      order[i]=cur=best;used[best]=1;
    }
    const k=16, neighbors=new Int32Array(n*k), near=new Float64Array(k), at=new Int32Array(n);
    if(n>200)for(let a=0;a<n;a++){
      near.fill(Infinity);
      const base=a*k,ax=x[a],ay=y[a];
      for(let j=0;j<n;j++){
        if(j===a)continue;
        const dx=ax-x[j],dy=ay-y[j],d2=dx*dx+dy*dy;
        if(d2>=near[k-1])continue;
        let i=k-1;
        while(i&&d2<near[i-1]){near[i]=near[i-1];neighbors[base+i]=neighbors[base+i-1];i--;}
        near[i]=d2;neighbors[base+i]=j;
      }
    }
    const legs=new Float64Array(n+1);
    for(let i=0;i<n;i++)at[order[i]]=i;
    for(let sweep=0;sweep<(n>1000?8:16);sweep++){
      let improved=false;
      legs[0]=n?dist(n,order[0]):0;
      for(let k=1;k<n;k++)legs[k]=dist(order[k-1],order[k]);
      for(let i=0;i+1<n;i++){
        const a=i?order[i-1]:n,b=order[i],left=legs[i];
        let bestGain=1e-8,jBest=-1;
        const check=j=>{
          if(j<=i||j>=n)return;
          const c=order[j];
          const da=dist(a,c);
          const old=left+legs[j+1];
          if(da>=old-bestGain)return;
          const gain=old-da-(j+1<n?dist(b,order[j+1]):0);
          if(gain>bestGain){bestGain=gain;jBest=j;}
        }
        if(n<=200||i===0)for(let j=i+1;j<n;j++)check(j);
        else {
          check(n-1);
          for(let v=0;v<k;v++){
            check(at[neighbors[a*k+v]]);
            check(at[neighbors[b*k+v]]-1);
          }
        }
        if(jBest<0)continue;
        const c=order[jBest],r=jBest+1;
        legs[i]=dist(a,c);
        if(r<n)legs[r]=dist(b,order[r]);
        for(let lo=i,hi=jBest;lo<hi;lo++,hi--){const t=order[lo];order[lo]=order[hi];order[hi]=t;}
        for(let lo=i+1,hi=jBest;lo<hi;lo++,hi--){const t=legs[lo];legs[lo]=legs[hi];legs[hi]=t;}
        for(let j=i;j<=jBest;j++)at[order[j]]=j;
        improved=true;
      }
      if(!improved)break;
    }
    let meters=0;cur=n;
    for(const i of order){meters+=dist(cur,i);cur=i;}
    self.postMessage({token,order:Array.from(order),meters});
  }catch(e){self.postMessage({token,error:e.message});}
};
