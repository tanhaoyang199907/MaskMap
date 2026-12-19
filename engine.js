"use strict";
function parse(buffer){
 const v=new DataView(buffer), cells=new Map, refs=new Set, decoder=new TextDecoder();
 let unit=.001, cell,e, ignored=0;
 function real(i){
  let a=v.getUint8(i),x=0;
  for(let k=7;k;k--)x=(x+v.getUint8(i+k))/256;
  return (a&128?-1:1)*x*16**((a&127)-64)
 }
 for(let i=0;i<v.byteLength;){
  let n=v.getUint16(i),t=v.getUint8(i+2),j=i+4,end=i+n;
  if(n<4||end>v.byteLength)throw Error('GDS 记录长度异常');
  const str=()=>decoder.decode(new Uint8Array(buffer,j,n-4)).replace(/\0/g,'');
  if(t===4)break;
  if(t===3)unit=real(j+8)*1e6;
  if(t===6)cells.set(str(),cell=[]);
  if([8,9,10,11,12,21,45].includes(t))e={t,layer:0,dt:0,mag:1,angle:0,w:0};
  if(e){
   if(t===13)e.layer=v.getUint16(j);
   if(t===14||t===46)e.dt=v.getUint16(j);
   if(t===15)e.w=v.getInt32(j)*unit;
   if(t===18)refs.add(e.ref=str());
   if(t===19){e.cols=v.getUint16(j);e.rows=v.getUint16(j+2)}
   if(t===26){let flags=v.getUint16(j);e.flip=!!(flags&32768);if(flags&6)ignored++}
   if(t===27)e.mag=real(j);
   if(t===28)e.angle=real(j);
   if(t===16){
    e.p=[];
    if(n>24004){
     e.xy=new Float64Array((n-4)/4);
     for(let k=j;k<end;k+=4)e.xy[(k-j)/4]=v.getInt32(k)*unit
    }else for(let k=j;k<end;k+=8)e.p.push([v.getInt32(k)*unit,v.getInt32(k+4)*unit]);
   }
   if(t===17){if(e.p&&cell&&![12,21].includes(e.t))cell.push(e);e=null}
  }
  i=end
 }
 let tops=[...cells.keys()].filter(k=>!refs.has(k));
 if(!tops.length)throw Error('没有找到 GDS 顶层结构');
 return {cells,tops,unit,ignored}
}
function flatten(lib,top){
 let shapes=[],missing=0,count=0,vertices=0;
 function visit(name,x,y,a,s,f,depth){
  if(depth>100||++count>300000)throw Error('层级过深或实例过多');
  let instance=count,cell=lib.cells.get(name);if(!cell){missing++;return}
  let c=s*Math.cos(a),b=s*Math.sin(a);
  for(let e of cell){
   if((vertices+=e.xy?e.xy.length/2:e.p.length)>32000000)throw Error('展开后超过 3200 万顶点，请选择较小的 Cell');
   let p=e.p.map(([u,v])=>[x+c*u-f*b*v,y+b*u+f*c*v]);
   if(e.ref){
    let [[X,Y],U=[X,Y],V=[X,Y]]=p,m=e.cols||1,n=e.rows||1;
    let child=lib.cells.get(e.ref);
    if(m>100&&n<=4&&child?.length===1&&!child[0].ref&&Math.abs(U[1]-Y)<.001&&Math.abs(V[0]-X)<.001){
     let start=shapes.length;
     visit(e.ref,X,Y,a+f*e.angle*Math.PI/180,s*e.mag,e.flip?-f:f,depth+1);
     let o=shapes[start],dx=(U[0]-X)/m,dy=(V[1]-Y)/n;
     if(o&&Math.abs(dx)<5&&o.w<Math.abs(dx)&&o.h<5){
      let endX=dx*(m-1),endY=dy*(n-1);
      o.array={m,n,dx,dy,w:o.w,h:o.h};
      Object.assign(o,bounds([o,{l:o.l+endX,r:o.r+endX,d:o.d+endY,u:o.u+endY}]));
      continue
     }
     shapes.length=start
    }
    for(let i=0;i<m;i++)for(let j=0;j<n;j++)
     visit(e.ref,X+i*(U[0]-X)/m+j*(V[0]-X)/n,Y+i*(U[1]-Y)/m+j*(V[1]-Y)/n,a+f*e.angle*Math.PI/180,s*e.mag,e.flip?-f:f,depth+1);
   }else{
    let w=e.w<0?-e.w:e.w*s;
    let xy;
    if(e.xy){
     xy=new Float64Array(e.xy.length);
     let l=Infinity,r=-l,d=l,u=r;
     for(let i=0;i<xy.length;i+=2){
      let h=e.xy[i],k=e.xy[i+1],X=xy[i]=x+c*h-f*b*k,Y=xy[i+1]=y+b*h+f*c*k;
      l=Math.min(l,X);r=Math.max(r,X);d=Math.min(d,Y);u=Math.max(u,Y)
     }
     if(u-d<5&&r-l>3&&!e.w)p=[[l,d],[r,u]];
     else{for(let i=0;i<xy.length;i+=2)p.push([xy[i],xy[i+1]]);xy=null}
    }
    let item=shape(p,name,e.layer+'/'+e.dt,e.t===9?w:0);
    item.instance=instance;if(xy){item.xy=xy;item.p=[]}
    shapes.push(item)
   }
  }
 }
 visit(top,0,0,0,1,1,0);return {shapes,missing}
}
function shape(p,name,layer,path=0){
 let l=Infinity,r=-l,d=l,u=r;
 for(let [x,y] of p){l=Math.min(l,x);r=Math.max(r,x);d=Math.min(d,y);u=Math.max(u,y)}
 let px=path&&p.length===2&&d===u?0:path/2,py=path&&p.length===2&&l===r?0:path/2;
 l-=px;r+=px;d-=py;u+=py;
 return {p,name,layer,path,l,r,d,u,x:(l+r)/2,y:(d+u)/2,w:r-l,h:u-d}
}

const round=x=>Math.round(x*1000)/1000,nm=x=>Math.round(x*1000);
function bounds(g){
 let l=Infinity,r=-l,d=l,u=r;
 for(let o of g){l=Math.min(l,o.l);r=Math.max(r,o.r);u=Math.max(u,o.u);d=Math.min(d,o.d)}
 return {l,r,d,u,x:(l+r)/2,y:(u+d)/2,w:r-l,h:u-d}
}
// Intersections with x=q (axis 0) or y=q (axis 1).
function cut(o,q,axis){
 let hits=[],b=1-axis;
 for(let i=1;i<o.p.length;i++){
  let A=o.p[i-1],B=o.p[i];
  if((A[axis]>q)===(B[axis]>q))continue;
  let t=(q-A[axis])/(B[axis]-A[axis]),z=A[b]+t*(B[b]-A[b]);
  if(o.path){
   let h=o.path/2*Math.hypot(1,(B[b]-A[b])/(B[axis]-A[axis]));
   hits.push(z-h,z+h)
  }else hits.push(z)
 }
 return hits.sort((a,b)=>a-b)
}
function recognize(all){
 let devices=[],used=new Set,box=bounds(all), tolerance=.004;
 function add(type,group,parts,params,focus=bounds(parts),name=parts[0].name,review=false){
  parts.forEach(o=>used.add(o));
  let dev={type,group,parts,params,focus,name,review,x:round(focus.x),y:round(focus.y)};
  devices.push(dev);return dev
 }
 bragg(all,used,add);
 let instances=Object.values(Object.groupBy(all,o=>o.instance));
 sagnacs(instances,all,used,add);
 let routes=connect(all),components=routeComponents(routes);
 let chains=[...new Set(components.values())];
 eulerLoops([...instances,...chains],all,used,add);
 let curves=all.filter(o=>!used.has(o)&&o.p.length>=17&&Math.min(o.w,o.h)>3&&!/^frame_|marker/i.test(o.name));
 // A concentric wall crosses a diameter just like two buses. Exclude closed
 // walls before measuring a coupler, independent of polygon iteration order.
 let walls=new Set;
 for(let g of chains)if(g.length===2&&g.every(o=>o.p.length>=17)){
  let b=bounds(g);
  if(Math.abs(b.w-b.h)<.012&&g.every(o=>Math.abs(o.w-b.w)<.01||Math.abs(o.h-b.h)<.01))g.forEach(o=>walls.add(o))
 }
 for(let o of curves)if(Math.abs(o.w-o.h)<.012&&cut(o,o.x+.0001,0).length===4&&cut(o,o.y+.0001,1).length===4)walls.add(o);
 let circles=new Map;
 function ring(parts,straight=0){
  let b=bounds(parts),{x,y,w,h}=b,axis=w>=h?0:1;
  if(!straight&&Math.abs(w-h)>.012&&parts.length>1)return;
  let hits=parts.flatMap(o=>cut(o,(axis?y:x)+.0001,axis)).sort((a,b)=>a-b);
  if(hits.length!==4)return;
  let rw=(hits[3]-hits[2]+hits[1]-hits[0])/2;
  if(rw<.024||rw>Math.min(w,h)*.3||Math.abs(hits[1]-hits[0]-rw)>.01)return;
  let outer=Math.min(w,h)/2,R=outer-rw/2, L=straight||Math.abs(w-h);
  if(L<.012)L=0;
  let bad=0,total=0,per=0;
  for(let o of parts){
   for(let i=0;i<o.p.length;i++){
    let [a,c]=o.p[i],dx=Math.abs(a-x),dy=Math.abs(c-y);
    let r=Math.hypot(Math.max(0,dx-(axis?0:L/2)),Math.max(0,dy-(axis?L/2:0)));
    if(Math.abs(Math.abs(r-R)-(o.path?0:rw/2))>Math.max(.006,R*.0005))bad++;
    total++;
    if(i)per+=Math.hypot(a-o.p[i-1][0],c-o.p[i-1][1])
   }

  }
  let euler=bad>total*.1;
  if(euler&&!straight)return;
  let length=euler?per/2-parts.length*rw:2*Math.PI*R+2*L;
  if(!L&&!parts[0].path){
   let radii=parts.flatMap(o=>o.p.map(([a,c])=>Math.hypot(a-x,c-y))).sort((a,b)=>a-b);
   let inside=radii[radii.length>>2];
      rw=radii[3*radii.length>>2]-inside;
   // At a split diameter the seam gives a direct wall measurement without chord bias.
   if(parts.length===2)outer=(Math.abs(parts[0].y-parts[1].y)<.001?h:w)/2;
   else outer=radii[3*radii.length>>2];
   R=outer-round(rw)/2;
   length=2*Math.PI*R
  }
  let p={'环宽 nm':nm(rw),'周长 µm':round(length)};
  if(!euler)p['半径 µm']=round(R);
  else{
   // Fit the apex sagitta to a quadratic + cubic for a variable-curvature bend.
   let a=0,c=0,d=0,h1=0,h2=0;
   for(let o of parts.slice(0,2))for(let [X,Y] of o.p){
    let t=Math.abs(Y-y),s=w/2-Math.abs(X-x);
    if(t>R*.15||s>t*t/R+.01)continue;
    a+=t**4;c+=t**5;d+=t**6;h1+=s*t*t;h2+=s*t**3
   }
   let est=(a*d-c*c)/(2*(h1*d-h2*c))-rw/2;
   if(est>0&&est<2*R)p['最小半径估计 µm']=round(est)
  }
  if(L)p['直段 µm']=round(L);
  let best=Infinity,bus,bw,side,candidates=[];
  for(let o of all){
   if(parts.includes(o)||o.r<b.l-5||o.l>b.r+5||o.d>b.u+5||o.u<b.d-5||walls.has(o))continue;
   for(let ax of L?[axis]:[0,1]){
    let mid=ax?y:x,base=ax?x:y;
    if(mid<(ax?o.d:o.l)||mid>(ax?o.u:o.r))continue;
    let H=cut(o,mid+.000001,ax);
    for(let i=1;i<H.length;i+=2){
     let gap=Math.min(Math.abs(H[i-1]-base),Math.abs(H[i]-base))-outer;
     if(gap>=-.001&&gap<5&&H[i]-H[i-1]<10){
      candidates.push({gap,bus:o,bw:H[i]-H[i-1],ax,sign:Math.sign(H[i]-base)});
      if(gap>=best)continue;
      best=gap;bus=o;bw=H[i]-H[i-1];side=[ax,Math.sign(H[i]-base)]
     }
    }
   }
  }
  let type=L?'Racetrack':bus?'Point':'Ring',links=[];
  if(bus){
   let [ax,sign]=side;
   let opposite=candidates.filter(z=>z.ax===ax&&z.sign===-sign&&z.bus!==bus&&z.gap<2.5).sort((a,b)=>a.gap-b.gap)[0];
   let main=coupling(bus,ax,sign,best,bw,x,y,outer,L);
   if(opposite&&!L){
    let other=coupling(opposite.bus,ax,-sign,opposite.gap,opposite.bw,x,y,outer,L);
    type='Add-drop';links.push(opposite.bus);
    for(let [s,z] of [[sign,main],[-sign,other]]){
     let key=ax?(s>0?'右':'左'):(s>0?'上':'下');
     p[key+'总线宽 nm']=z.width;p[key+' Gap nm']=z.gap;
     if(z.range)p[key+'总线宽范围 nm']=z.range;
     p[key+'耦合']=z.angle?'Pulley':'Point';
     if(z.angle)p[key+'包角 °']=z.angle
    }
   }else{
   p['总线宽 nm']=main.width;p['Gap nm']=main.gap;
   if(!L){
    if(main.angle){type='Pulley';p['包角 °']=main.angle}
   }else{
    let span=0;
    for(let i=1;i<bus.p.length;i++){
     let A=bus.p[i-1],B=bus.p[i],base=ax?x:y;
     if(Math.abs(sign*(A[1-ax]-base)-outer-best-(bus.path?bw/2:0))<.003&&Math.abs(A[1-ax]-B[1-ax])<.001)
      span+=Math.max(0,Math.min(Math.max(A[ax],B[ax]),(ax?y:x)+L/2)-Math.max(Math.min(A[ax],B[ax]),(ax?y:x)-L/2))
    }
    if(span)p['耦合长度 µm']=round(span)
   }
   }
   links.push(bus);
   if(instances.length>1||!routes.has(bus))for(let dir of [-1,1]){
    let edge=dir<0?'l':'r',opp=dir<0?'r':'l';
    let line=all.find(o=>o!==bus&&o.w>10&&o.h<6&&Math.abs(o[opp]-bus[edge])<tolerance&&o.y>=bus.d&&o.y<=bus.u&&cut(bus,bus[edge]-dir*.0001,0).some(z=>Math.abs(o.y-z)<1.5));
    if(!line)continue;
    links.push(line);
    let Y=line.y;
    p[(dir<0?'左':'右')+'端 Y µm']=round(Y);
    let tips=all.filter(o=>dir*(o[edge]-line[edge])>0&&Math.abs(o.y-Y)<4&&o.w>5&&o.h<=6);
    links.push(...tips);
    let at=box[edge]-dir*Math.min(15,box.w*.02);
    let H=[line,...tips].flatMap(o=>cut(o,at,0)).sort((a,b)=>a-b);
    if(H.length&&H.length<=6&&H.length%2===0&&H[1]-H[0]<1){
     p['端面']=['','Single','Double','Trident'][H.length/2];
     p['Tip nm']=nm(H[1]-H[0]);if(H.length>=4)p['尖端间隔 nm']=nm(H[2]-H[1])
    }
   }
  }
  let label=type+(p['端面']&&p['端面']!=='Single'?' · '+p['端面']:'');
  let dev=add(type,label,parts.concat(links),p,b,bus?.name||parts[0].name,!bus||euler);
  if(!L){
   let key=round(x)+'/'+round(y);
   if(!circles.has(key))circles.set(key,[]);
   circles.get(key).push(dev)
  }
 }
 for(let g of instances)if(g.length>=2&&g.length<=8&&g.every(o=>!used.has(o)&&o.p.length>16)&&Math.abs(bounds(g).w-bounds(g).h)<.012)ring(g);
 for(let o of curves){
  if(used.has(o))continue;
  ring([o]);if(used.has(o))continue;
  for(let q of curves){
   if(o===q||used.has(q))continue;
   if(Math.abs(o.r-q.l)<tolerance&&Math.abs(o.y-q.y)<tolerance&&Math.abs(o.h-q.h)<tolerance||
      Math.abs(o.u-q.d)<tolerance&&Math.abs(o.x-q.x)<tolerance&&Math.abs(o.w-q.w)<tolerance)ring([o,q]);
   else if(q.d>o.u&&q.d-o.u<500&&Math.abs(o.x-q.x)<tolerance&&Math.abs(o.w-q.w)<tolerance&&Math.abs(o.h-q.h)<tolerance){
    let bars=all.filter(z=>Math.abs(z.d-o.u)<tolerance&&Math.abs(z.u-q.d)<tolerance&&(Math.abs(z.l-o.l)<tolerance||Math.abs(z.r-o.r)<tolerance));
    if(bars.length===2)ring([o,q,...bars],q.d-o.u)
   }
   else if(q.l>o.r&&q.l-o.r<500&&Math.abs(o.y-q.y)<tolerance&&Math.abs(o.h-q.h)<tolerance&&Math.abs(o.w-q.w)<tolerance){
    let bars=all.filter(z=>Math.abs(z.l-o.r)<tolerance&&Math.abs(z.r-q.l)<tolerance&&(Math.abs(z.u-o.u)<tolerance||Math.abs(z.d-o.d)<tolerance));
    if(bars.length===2)ring([o,q,...bars],q.l-o.r)
   }
   if(used.has(o))break
  }
 }
 let nested=new Set;
 for(let group of circles.values())if(group.length>1){
  group.sort((a,b)=>b.focus.w-a.focus.w);
  let [outer,...inner]=group;
  let widths=group.map(v=>v.params['环宽 nm']);
  outer.type='Concentric';outer.group='同心环测试结构';
  outer.params={'同心环数':widths.length};
  widths.forEach((width,i)=>outer.params['外 → 内 '+(i+1)+' · 环宽 nm']=width);
  outer.parts=group.flatMap(v=>v.parts.filter(o=>o.l>=v.focus.l-.002&&o.r<=v.focus.r+.002&&o.d>=v.focus.d-.002&&o.u<=v.focus.u+.002));
  outer.review=true;
  for(let v of inner)nested.add(v)
 }
 devices=devices.filter(v=>!nested.has(v));
 throughGuides(instances,all,used,add);
 // Long, isolated parallel test lines have no input or output bends.
 let bars=all.filter(o=>!used.has(o)&&!routes.has(o)&&!/^SEM|marker|frame_/i.test(o.name)&&o.w>=500&&o.h<5&&o.p.length===5&&ends(o)?.every(h=>Math.abs(h[1]-h[0]-o.h)<.001));
 for(let row of Object.values(Object.groupBy(bars,o=>round(o.x)+'/'+round(o.w))))if(row.length>=6){
  for(let o of row)add('Waveguide','直波导',[o],{'长度 µm':round(o.w),'宽度 nm':nm(o.h)}).through=true
 }
 adc(all,used,add);
 let seeds=new Set(devices.flatMap(v=>v.parts));
 for(let v of devices)extend(v,routes,used,seeds);
 classifyOther(all.filter(o=>!used.has(o)&&!o.xy&&!o.array&&!/^(SEM|frame_|corner)/i.test(o.name)),used,add,box,routes);
 let core=devices.filter(v=>v.through||!['Waveguide','Taper','Edge'].includes(v.type));
 for(let v of core)if(!v.traced)extend(v,routes,used,seeds);
 if(core.length){
  let linked=new Set(core.flatMap(v=>v.parts));
  devices=devices.filter(v=>v.through||!(v.type==='Ring'&&v.name==='nazca'&&Math.abs(v.params['半径 µm']-10)<.01&&Math.abs(v.params['环宽 nm']-900)<3)&&(!['Waveguide','Taper','Edge'].includes(v.type)||v.parts.every(o=>!linked.has(o)&&!routes.get(o)?.size&&!/coupler|array|_test|resonator|taper_bend/i.test(o.name))))
 }
 let bins=[];
 for(let v of devices){
  let len=v.params['往返长度 µm']||v.params['周长 µm'];if(!len)continue;
  let bin=bins.find(q=>q.type===v.group&&Math.abs(q.len-len)<q.len*.03);
  if(!bin){
   bin={type:v.group,len,label:v.group+' · '+Math.round(len)+' µm'};bins.push(bin)
  }
  v.family=v.group;v.group=bin.label;v.groupLength=bin.len
 }
 devices.sort((a,b)=>a.y-b.y||a.x-b.x);
 devices.forEach((v,i)=>v.id='D'+String(i+1).padStart(3,'0'));
 return devices
}


function classifyOther(objects,used,add,box,routes){
 let a=objects.filter(o=>!/(marker|fiducial|alignment|logo|label)/i.test(o.name));
 // Group regularly spaced teeth. Curved teeth use the central chord for pitch and fill.
 for(let ax of [0,1]){
  let lines=new Map;
  for(let o of a){
   if(used.has(o))continue;
   let [len,height,z]=ax?[o.h,o.w,o.x]:[o.w,o.h,o.y];
   if(height<1||len>height*.7)continue;
   let key=Math.round(z*50);
   if(!lines.has(key))lines.set(key,[]);
   lines.get(key).push(o)
  }
  for(let row of lines.values()){
   let pos=o=>ax?o.y:o.x;
   row.sort((o,q)=>pos(o)-pos(q));
   for(let i=0;i+3<row.length;i++){
    let period=pos(row[i+1])-pos(row[i]);
    if(period<.1||period>5)continue;
    let j=i+2;
    while(j<row.length&&Math.abs(pos(row[j])-pos(row[j-1])-period)<period*.04)j++;
    if(j-i<4)continue;
    let teeth=row.slice(i,j),o=teeth[0],q=teeth.at(-1),H=cut(o,(ax?o.x:o.y)+1e-6,1-ax);
    if(H.length!==2)continue;
    let pitch=(pos(q)-pos(o))/(teeth.length-1),width=H[1]-H[0];
    if(width>=pitch)continue;
    let params={'周期 nm':nm(pitch),'占空比 %':round(100*width/pitch),'齿数':teeth.length};
    if(o.p.length>9){
     let sag=(ax?o.h:o.w)-width;
     if(sag>0)params['聚焦角估计 °']=round(4*Math.atan(2*sag/(ax?o.w:o.h))*180/Math.PI)
    }
    add('Grating','Grating',teeth,params,undefined,o.name,true);i=j-1
   }
  }
 }
 let splitters=[],edges=new Map;
 function edgeOf(q,key){
  if(!q.path)return q[key];
  let ax=key==='l'||key==='r'?0:1;
  return (key==='l'||key==='d'?Math.min:Math.max)(q.p[0][ax],q.p.at(-1)[ax])
 }
 for(let q of a)if(!used.has(q))for(let key of ['l','r','u','d']){
  let tag=key+Math.round(edgeOf(q,key)*100);
  if(!edges.has(tag))edges.set(tag,[]);
  edges.get(tag).push(q)
 }
 for(let o of a){
  if(used.has(o)||o.path||o.p.length!==5||Math.min(o.w,o.h)<1.2)continue;
  let ax=o.w>=o.h?0:1, L=ax?o.h:o.w,W=ax?o.w:o.h;
  let ports=[[],[]],links=[];
  for(let side of [0,1]){
   let edge=ax?(side?'d':'u'):(side?'l':'r'),at=Math.round(100*(ax?(side?o.u:o.d):(side?o.r:o.l)));
   for(let q of [-1,0,1].flatMap(i=>edges.get(edge+(at+i))||[])){
    if(q===o||q.l>o.r+.005||q.r<o.l-.005||q.d>o.u+.005||q.u<o.d-.005)continue;
    let z=ax?(side?o.u:o.d):(side?o.r:o.l),other=edgeOf(q,edge);
    if(Math.abs(z-other)>.005)continue;
    let H=cut(q,z+(side?1:-1)*.00001,ax);
    for(let i=1;i<H.length;i+=2){
     let overlap=Math.min(H[i],ax?o.r:o.u)-Math.max(H[i-1],ax?o.l:o.d);
     if(overlap<.2*(H[i]-H[i-1])||H[i]-H[i-1]>=W*.8)continue;
     ports[side].push((H[i-1]+H[i])/2);links.push(q)
    }
   }
  }
  let [m,n]=ports.map(g=>g.length);
  if(!m||!n||Math.max(m,n)<2||Math.max(m,n)>16)continue;
  let p={'类型':m+'×'+n,'BOX 长 µm':round(L),'BOX 宽 µm':round(W)};
  ports.forEach((v,i)=>{if(v.length>1){v.sort((a,b)=>a-b);p[(i?'B':'A')+' 端口中心距 µm']=round(v[1]-v[0])}});
  for(let side of [0,1]){
   let group=links.filter(q=>(ax?q.y-o.y:q.x-o.x)*(side?1:-1)>0).sort((a,b)=>ax?a.x-b.x:a.y-b.y);
   group.forEach((q,i)=>{
    if(q.path&&q.p.length>2)return;
    let start=edgeOf(q,ax?'d':'l'),end=edgeOf(q,ax?'u':'r');
    let widths=[start+.00001,end-.00001].map(x=>cut(q,x,ax)).map(h=>nm(h[1]-h[0]));
    if(!side)widths.reverse();
    if(!widths.every(Number.isFinite))return;
    let key=(side?'B':'A')+(i+1)+' ';
    p[key+(widths[0]===widths[1]?'直段长 µm':'Taper 长 µm')]=round(end-start);
    p[key+'BOX 侧宽 nm']=widths[0];p[key+'外侧宽 nm']=widths[1]
   })
  }
  splitters.push(add('MMI','MMI · '+p['类型'],[o,...links],p,bounds([o,...links]),o.name,true))
 }
 let network=routeComponents(routes,new Set(splitters.map(v=>v.parts[0])));
 let paths=new Map(splitters.map(v=>[v,new Set(v.parts.slice(1).map(z=>network.get(z)||z))]));
 let cascade=new Map;
 // Distinct continuous paths between the same two boxes form an interferometer.
 for(let i=0;i<splitters.length;i++)for(let q of splitters.slice(i+1)){
  let o=splitters[i],arms=[...paths.get(o)].filter(z=>paths.get(q).has(z));
  if(arms.length===1){
   for(let [a,b] of [[o,q],[q,o]]){
    if(!cascade.has(a))cascade.set(a,new Set);
    cascade.get(a).add(b)
   }
  }
  if(arms.length===2){
   arms=arms.map(z=>Array.isArray(z)?z:[z]);
   let lengths=arms.map(arm=>arm.reduce((total,z)=>{
    let sum=0;
    for(let i=1;i<z.p.length;i++)sum+=Math.hypot(z.p[i][0]-z.p[i-1][0],z.p[i][1]-z.p[i-1][1]);
    if(z.path)return total+sum;
    if(z.p.length===5)return total+Math.max(z.w,z.h);
    let h=cut(z,z.l+.00001,0),k=cut(z,z.r-.00001,0);
    let matched=routes.caps.get(z);
    let caps=matched?.length===2?matched[0]+matched[1]:h.length===2&&k.length===2?h[1]-h[0]+k[1]-k[0]:NaN;
    return total+(sum-caps)/2
   },0));
   let p={'中心距 µm':round(Math.hypot(o.parts[0].x-q.parts[0].x,o.parts[0].y-q.parts[0].y))};
   if(lengths.every(Number.isFinite)){
    p['臂 A 估计 µm']=round(lengths[0]);p['臂 B 估计 µm']=round(lengths[1]);
    p['臂长差估计 µm']=round(Math.abs(lengths[0]-lengths[1]))
   }
   let kind=p['臂长差估计 µm']>.1?'非对称 MZI':'MZI';
   for(let v of [o,q]){
    v.params['测试结构']=kind;
    if(lengths.every(Number.isFinite))v.params['臂长差估计 µm']=p['臂长差估计 µm']
   }
   add('MZI',kind,[o.parts[0],q.parts[0],...arms.flat()],p,undefined,o.name,true)
  }
 }
 for(let g of new Set(routeComponents(cascade).values()))for(let v of g)if(!v.params['测试结构']){
  v.params['测试结构']='级联 MMI';v.params['级数']=g.length
 }
 for(let o of a){
  if(used.has(o)||routes.has(o)||o.name==='nazca'&&a.length>500)continue;
  let ax=o.w>=o.h?0:1,L=ax?o.h:o.w,W=ax?o.w:o.h;
  if(L<1||W<.01)continue;
  let lo=ax?o.d:o.l,hi=ax?o.u:o.r;
  let H=cut(o,lo+.00001,ax),K=cut(o,hi-.00001,ax);
  if(H.length!==2||K.length!==2)continue;
  let w1=nm(H[1]-H[0]),w2=nm(K[1]-K[0]);
  if(Math.min(w1,w2)<1||L<2*W)continue;
  if(w1!==w2&&o.p.length<=12){
   let edge=Math.abs((w1<w2?lo:hi)-(ax?(w1<w2?box.d:box.u):(w1<w2?box.l:box.r)))<.02;
   let tip=edge&&Math.min(w1,w2)<500;
   let multi=tip?a.filter(q=>!used.has(q)&&Math.abs(o.l-q.l)<.001&&Math.abs(o.r-q.r)<.001&&Math.abs(o.y-q.y)<4&&Math.abs(o.h-q.h)<.001):[o];
   let type=tip?'Edge':'Taper',p={'长度 µm':round(L),'Tip nm':Math.min(w1,w2),'宽端 nm':Math.max(w1,w2)};
   if(tip)p['端面']=['','Single','Double','Trident'][multi.length]||multi.length+' tips';
   add(type,type,multi,p,undefined,o.name,tip);continue
  }
  if(w1!==w2||Math.abs(W*1000-w1)>1||W>5)continue;
  let mate=a.find(q=>q!==o&&!used.has(q)&&Math.abs((ax?q.h:q.w)-L)<.01&&Math.abs((ax?q.y:q.x)-(ax?o.y:o.x))<.01&&Math.abs((ax?q.w:q.h)-W)>.005&&Math.abs(ax?q.x-o.x:q.y-o.y)>(W+(ax?q.w:q.h))/2&&Math.abs(ax?q.x-o.x:q.y-o.y)<(W+(ax?q.w:q.h))/2+1.5);
  if(mate){
   let w=ax?mate.w:mate.h;
   add('ADC','ADC',[o,mate],{'耦合长度 µm':round(L),'宽度 A nm':w1,'宽度 B nm':nm(w),'Gap nm':nm(Math.abs(ax?mate.x-o.x:mate.y-o.y)-(W+w)/2)},undefined,o.name,true)
  }else add('Waveguide','直波导',[o],{'长度 µm':round(L),'宽度 nm':w1})
 }
}




// For symmetric corrugations fit the unwrapped phase at upward crossings.
// z increases along +X. Reverse the left mirror for cavity-to-outside chirp.
function measureMirror(parts){
 let b=bounds(parts),baseline=Infinity;
 for(let o of parts){
  let v=o.xy;
  for(let i=0;i<v.length;i+=2)if(Math.min(Math.abs(v[i]-b.l),Math.abs(v[i]-b.r))<.0005&&v[i+1]>b.y)baseline=Math.min(baseline,v[i+1])
 }
 if(!Number.isFinite(baseline))return;
 let peaks=[],max=0,min=Infinity;
 for(let o of parts){
  let v=o.xy;
  for(let i=2;i<v.length;i+=2){
   let x=v[i],y=v[i+1],x0=v[i-2],y0=v[i-1];
   if(y>b.y){max=Math.max(max,y-b.y);min=Math.min(min,y-b.y)}
   if(Math.abs(x-b.x)>.33*b.w||Math.abs(x-x0)<1e-8||Math.min(y,y0)<b.y)continue;
   if((x>x0&&y0<=baseline&&y>baseline)||(x<x0&&y<=baseline&&y0>baseline))
    peaks.push(x0+(baseline-y0)*(x-x0)/(y-y0)-b.x)
  }
 }
 peaks.sort((a,b)=>a-b);
 if(peaks.length<8)return;
 let deltas=peaks.slice(1).map((x,i)=>x-peaks[i]).sort((a,b)=>a-b),pitch=deltas[deltas.length>>1];
 if(!(pitch>.05&&pitch<5))return;
 let N=0,X=0,Q=0,T=0,F=0,Y=0,H=0,K=0,last,order=0;
 for(let x of peaks){
  if(last!=null){
   let jump=Math.round((x-last)/pitch);
   if(!jump)continue;
   order+=jump
  }
  N++;X+=x;Q+=x*x;T+=x**3;F+=x**4;Y+=order;H+=order*x;K+=order*x*x;last=x
 }
 let a=Q-X*X/N,c=T-X*Q/N,d=F-Q*Q/N,h=H-X*Y/N,k=K-Q*Y/N;
 let slope=(h*d-k*c)/(a*d-c*c),quadratic=(k*a-h*c)/(a*d-c*c);
 if(!Number.isFinite(slope)||Math.abs(1/slope-pitch)>.1*pitch)return;
 return {...b,parts,period:round(1000/slope),chirp:round(-2000*quadratic/slope**2),amp:Math.round((max-min)*500),width:nm(2*(baseline-b.y))}
}
function bragg(all,used,add){
 let dense=all.filter(o=>o.xy);
 // Also accept densely sampled fragments below the packed-path threshold.
 for(let o of all)if(o.p.length>600&&o.h<5&&o.w>3&&!o.path){
  let turns=0,sign=0;
  for(let i=1;i<o.p.length;i++){
   let t=Math.sign(o.p[i][1]-o.p[i-1][1]);if(!t)continue;
   if(sign&&t!==sign)turns++;sign=t
  }
  if(turns>12){o.xy=Float64Array.from(o.p.flat());dense.push(o)}
 }
 for(let row of Object.values(Object.groupBy(dense,o=>Math.round(o.y*100)))){
  row.sort((a,b)=>a.l-b.l);
  let groups=[];
  for(let o of row){
   if(!groups.length||Math.abs(groups.at(-1).at(-1).r-o.l)>.003)groups.push([]);
   groups.at(-1).push(o)
  }
  let mirrors=groups.map(measureMirror).filter(Boolean);
  for(let i=0;i<mirrors.length;i++){
   let A=mirrors[i],B=mirrors[i+1];
   let inner=B?all.filter(o=>!o.xy&&Math.abs(o.y-A.y)<.005&&o.l>=A.r-.005&&o.r<=B.l+.005&&o.h<10).sort((a,b)=>a.l-b.l):[];
   let paired=B&&inner.length&&Math.abs(inner[0].l-A.r)<.01&&Math.abs(inner.at(-1).r-B.l)<.01&&inner.every((o,j)=>!j||Math.abs(o.l-inner[j-1].r)<.01);
   let p={'中心周期 nm':A.period,'Chirp nm/µm':A.chirp,'Amax nm':A.amp,'调制深度 ΔW nm':4*A.amp,'光栅波导宽 nm':A.width};
   let dev;
   if(paired){
    i++;
    let L=round(B.l-A.r),sym=Math.abs(A.w-B.w)<.01,kind=sym?'对称':'非对称 · Single end';
    p['FP 类型']=kind;p['腔长 µm']=L;p['腔波导宽 nm']=nm(Math.max(...inner.map(o=>o.h)));
    p['往返长度 µm']=round(2*L+A.w+B.w);
    if(sym)p['光栅长度 µm']=round(A.w);
    else{p['左光栅长度 µm']=round(A.w);p['右光栅长度 µm']=round(B.w)}
    p['Chirp nm/µm']=-A.chirp;
    for(let [key,value,tol] of [['中心周期 nm',B.period,.05],['Chirp nm/µm',B.chirp,.005],['Amax nm',B.amp,1],['光栅波导宽 nm',B.width,1],['调制深度 ΔW nm',4*B.amp,4]]){
     if(Math.abs(p[key]-value)>tol){p['左'+key]=p[key];p['右'+key]=value;delete p[key]}
     else p[key]=round((p[key]+value)/2)
    }
    let parts=[...A.parts,...inner,...B.parts];
    dev=add('FP','FP · '+kind,parts,p,bounds(parts),inner[0].name,true);
    dev.mirrors=[A,B]
   }else{
    p['光栅长度 µm']=round(A.w);
    let kind=Math.abs(A.chirp)<.002?'DBR':'CBG';
    dev=add(kind,kind,A.parts,p,bounds(A.parts),A.parts[0].name,true);
    dev.mirrors=[A]
   }
  }
 }
 for(let o of all)if(o.array){
  let {m,n,dx,w,h,dy}=o.array;
  let guide=all.find(g=>!g.array&&Math.abs(g.y-o.y)<.01&&g.l<o.x&&g.r>o.x&&g.h<5);
  if(!guide)continue;
  let p={'周期 nm':nm(Math.abs(dx)),'光栅长度 µm':round(m*Math.abs(dx)),'波导宽 nm':nm(guide.h),'每排齿数':m,'排数':n,'齿宽 nm':nm(w),'齿高 nm':nm(h),'占空比 %':round(100*w/Math.abs(dx))};
  if(n===2)p['侧间隙 nm']=nm((Math.abs(dy)-guide.h-h)/2);
  let dev=add('DFB','DFB',[o,guide],p,bounds([o]),guide.name,true);dev.mirrors=[bounds([o])]
 }
}


function coupling(bus,ax,sign,gap,width,x,y,R,L){
 let inner=[],outside=[],angles=[];
 for(let [a,c] of bus.p){
  let dx=a-x,dy=c-y,r=Math.hypot(dx,dy)-R;
  if(Math.abs(r-gap-(bus.path?width/2:0))<.002){
   angles.push(Math.atan2(ax?dy:dx,sign*(ax?dx:dy))*180/Math.PI);inner.push(r)
  }
  if(Math.abs(r-gap-width)<.002)outside.push(r)
 }
 let span=angles.length?Math.max(...angles)-Math.min(...angles):0;
 let arc=!L&&angles.length>=5&&span>.3&&span<180;
 let range;
 if(arc&&!bus.path&&outside.length>4){
  let median=g=>g.sort((a,b)=>a-b)[g.length>>1];
  gap=median(inner);
  if(outside.length>=inner.length*.8)width=median(outside)-gap;
  else{
   let widths=bus.p.map(([a,c])=>nm(Math.hypot(a-x,c-y)-R-gap)).filter(w=>w>5);
   if(widths.length&&Math.max(...widths)-Math.min(...widths)>5)range=Math.min(...widths)+'–'+Math.max(...widths)
  }
 }
 return {width:nm(width),gap:nm(gap),angle:arc?Math.round(span*10)/10:0,range}
}
// Four separate Euler quadrants, with one or both straights split at the coupler.
function eulerLoops(instances,all,used,add){
 for(let g of instances){
  if(g.length<6||g.length>40||g.some(o=>used.has(o)))continue;
  let arcs=g.filter(o=>o.p.length>50),bars=g.filter(o=>o.p.length===5&&o.w>o.h);
  if(arcs.length!==4||bars.length+4!==g.length)continue;
  let b=bounds(g),rw=bars[0].h;
  if(b.w<b.h||new Set(arcs.map(o=>[o.x>b.x,o.y>b.y].join())).size!==4)continue;
  let rows=[bars.filter(o=>o.y>b.y),bars.filter(o=>o.y<b.y)];
  if(rows.some(row=>!row.length||row.some(o=>Math.abs(o.y-row[0].y)>.006)))continue;
  let L=bounds(rows[0]).w;
  if(Math.abs(bounds(rows[1]).w-L)>.01||arcs.some(o=>Math.abs(o.h-(b.h+o.path)/2)>.01))continue;
  let bus,side,gap=Infinity;
  for(let o of all){
   if(g.includes(o)||o.p.length!==5||o.w<1||o.h>6||o.l>b.x+.002||o.r<b.x-.002)continue;
   let dist=o.y>b.y?o.d-b.u:b.d-o.u;
   if(dist>0&&dist<5&&dist<gap){gap=dist;bus=o;side=o.y>b.y?'上':'下'}
  }
  if(!bus&&!/euler/i.test(g[0].name))continue;
  let length=2*L;
  for(let o of arcs){
   let per=0;
   for(let j=1;j<o.p.length;j++)per+=Math.hypot(o.p[j][0]-o.p[j-1][0],o.p[j][1]-o.p[j-1][1]);
   length+=o.path?per:per/2-rw
  }
  let p={'环宽 nm':nm(rw),'直段 µm':round(L),'周长 µm':round(length)};
  if(bus)Object.assign(p,{'总线宽 nm':nm(bus.h),'Gap nm':nm(gap),'耦合长度 µm':round(Math.min(bus.r,b.x+L/2)-Math.max(bus.l,b.x-L/2)),'总线方位':side});
  add('Euler','Euler racetrack',bus?[...g,bus]:g,p,b,g[0].name,true)
 }
}
// Require a narrow terminal on both ends to distinguish full test guides from routing.
function throughGuides(instances,all,used,add){
 let term=new Map;
 for(let g of instances){
  if(g.length===3&&g.every(o=>o.p.length===5&&o.h<5&&!used.has(o))){
   let [left,body,right]=g.slice().sort((a,b)=>a.x-b.x);
   let a=ends(left),b=ends(body),c=ends(right);
   let joins=(u,v)=>u.every((y,i)=>Math.abs(y-v[i])<.003);
   if(a&&b&&c&&body.w>500&&Math.abs(body.l-left.r)<.003&&Math.abs(right.l-body.r)<.003&&
      joins(a[1],b[0])&&joins(b[0],b[1])&&joins(b[1],c[0])&&a[0][1]-a[0][0]<body.h-.02&&c[1][1]-c[1][0]<body.h-.02){
    let p={'长度 µm':round(body.w),'宽度 nm':nm(body.h),'端面':'Single','左端 Tip nm':nm(a[0][1]-a[0][0]),'右端 Tip nm':nm(c[1][1]-c[1][0]),'左端 Taper 长 µm':round(left.w),'右端 Taper 长 µm':round(right.w)};
    add('Waveguide','直波导 · Single',g,p,bounds([body])).through=true
   }
  }
  if(g.length<2||g.length>500)continue;
  let b=bounds(g);
  if(b.h>15||b.w<60||b.h<.1)continue;
  for(let dir of [-1,1]){
   let x=dir<0?b.l:b.r,H=g.flatMap(o=>cut(o,(dir>0?b.l:b.r)+dir*15,0)).sort((a,b)=>a-b);
   if(![2,4,6].includes(H.length)||H[1]-H[0]>.55)continue;
   let y=(H[0]+H.at(-1))/2;
   term.set([round(x),Math.round(y*100),-dir].join(),{g,b,H})
  }
 }
 for(let o of all){
  if(used.has(o)||o.p.length!==5||o.w<500||o.h>5||o.h<.1)continue;
  let widths=ends(o);if(!widths||widths.some(h=>Math.abs(h[1]-h[0]-o.h)>.002))continue;
  let tips=[-1,1].map(dir=>term.get([round(dir<0?o.l:o.r),Math.round(o.y*100),dir].join()));
  if(tips.some(t=>!t||t.g.includes(o)))continue;
  let {H,g}=tips[0],type=['','Single','Double','Trident'][H.length/2];
  let p={'宽度 nm':nm(o.h),'长度 µm':round(o.w),'端面':type,'Tip nm':nm(H[1]-H[0])};
  if(H.length>=4){
   p['尖端间隔 nm']=nm(H[2]-H[1]);p['尖端中心距 nm']=nm((H[3]+H[2]-H[1]-H[0])/2);
   p['中心尖宽 nm']=nm(H[3]-H[2]);
   let segments=g.filter(t=>t.w<10&&Math.abs(t.y-o.y)<.003&&t.h<=o.h+.001);
   if(segments.length)p['左端 Taper 长 µm']=round(bounds(segments).w)
  }
  let v=add('Waveguide','直波导 · '+type,[o,...tips.flatMap(t=>t.g)],p,bounds([o]),o.name);
  v.through=true
 }
}
function ends(o){
 let H=cut(o,o.l+.00001,0),K=cut(o,o.r-.00001,0);
 if(H.length!==2||K.length!==2)return;
 return [H,K]
}
function adc(all,used,add){
 let strips=all.filter(o=>!used.has(o)&&o.w>=3&&o.h<6&&(o.p.length===5||o.path)&&!/^SEM|marker|taper_coupler/i.test(o.name));
 for(let row of Object.values(Object.groupBy(strips,o=>round(o.x)+'/'+round(o.w)))){
  row.sort((a,b)=>a.y-b.y);
  for(let i=1;i<row.length;i++){
   let a=row[i-1],b=row[i];if(used.has(a)||used.has(b)||b.y-a.y>7)continue;
   let A=ends(a),B=ends(b);if(!A||!B)continue;
   let gaps=A.map((h,j)=>nm(B[j][0]-h[1])),w=A.map(h=>nm(h[1]-h[0])),v=B.map(h=>nm(h[1]-h[0]));
   if(Math.min(...gaps)<5||Math.max(...gaps)>1500||Math.max(...w,...v)>4000)continue;
   let swept=w[0]!==w[1]||v[0]!==v[1];
   if(w.every((t,j)=>Math.abs(t-v[j])<5))continue;
   let p={'耦合长度 µm':round(a.w),'Gap nm':Math.min(...gaps)};
   if(swept){
    for(let j of [0,1]){
     let k=j?'右':'左';p['上臂'+k+'宽 nm']=v[j];p['下臂'+k+'宽 nm']=w[j];
     if(gaps[0]!==gaps[1])p[k+' Gap nm']=gaps[j]
    }
   }else{p['宽度 A nm']=w[0];p['宽度 B nm']=v[0]}
   add('ADC',swept?'ADC · Taper':'ADC',[a,b],p,bounds([a,b]),a.name,true)
  }
 }
}
function sagnacs(instances,all,used,add){
 for(let g of instances){
  if(g.length<10||g.length>80)continue;
  let named=g.some(o=>/sagnac.*ring/i.test(o.name));
  if(!named&&g.filter(o=>o.p.length>50).length<8)continue;
  let bars=g.filter(o=>o.p.length===5&&o.w>o.h);
  let coupler=bars.find(o=>bars.some(q=>q!==o&&Math.abs(q.x-o.x)<.005&&Math.abs(q.w-o.w)<.005&&Math.abs(q.y-o.y)<6&&Math.abs(q.y-o.y)>o.h));
  if(!coupler)continue;
  let mate=bars.find(q=>q!==coupler&&Math.abs(q.x-coupler.x)<.005&&Math.abs(q.w-coupler.w)<.005&&Math.abs(q.y-coupler.y)<6);
  if(!named){
   // Both arms of the inner coupler must join via return bends on each side.
   let links=connect(g),walk=[coupler],visited=new Set(walk);
   for(let o of walk)if(o!==mate)for(let q of links.get(o)||[])if(!visited.has(q)&&q!==mate){visited.add(q);walk.push(q)}
   if(![...links.get(mate)||[]].every(q=>visited.has(q))||links.get(mate)?.size!==2||walk.length<8||
     !walk.some(o=>o.x<coupler.l&&o.u>mate.y&&o.d<mate.y)||!walk.some(o=>o.x>coupler.r&&o.u>mate.y&&o.d<mate.y))continue
  }
  let unique=[...new Map(g.map(o=>[[round(o.x),round(o.y),round(o.w),round(o.h)].join(),o])).values()];
  let length=0;
  for(let o of unique){
   if(o.p.length===5){length+=o.w;continue}
   let per=0;
   for(let j=1;j<o.p.length;j++)per+=Math.hypot(o.p[j][0]-o.p[j-1][0],o.p[j][1]-o.p[j-1][1]);
   length+=o.path?per:per/2-coupler.h
  }
  let p={'环宽 nm':nm(coupler.h),'内耦合长度 µm':round(coupler.w),'内 Gap nm':nm(Math.abs(mate.y-coupler.y)-(coupler.h+mate.h)/2),'周长 µm':round(length)};
  let bus=all.find(o=>!g.includes(o)&&o.p.length===5&&bars.some(q=>Math.abs(o.x-q.x)<.005&&Math.abs(o.w-q.w)<.005&&Math.abs(o.y-q.y)<5));
  if(bus){
   let q=bars.find(q=>Math.abs(bus.x-q.x)<.005&&Math.abs(bus.y-q.y)<5);
   p['总线宽 nm']=nm(bus.h);p['Gap nm']=nm(Math.abs(q.y-bus.y)-(q.h+bus.h)/2);p['耦合长度 µm']=round(bus.w)
  }
  add('Sagnac','Sagnac',bus?[...g,bus]:g,p,bounds(g),g[0].name,true)
 }
}
// Match end faces across cell boundaries, including oblique caps of segmented bends.
function routeComponents(links,skip=new Set){
 let index=new Map;
 for(let o of links.keys()){
  if(skip.has(o)||index.has(o))continue;
  let group=[o];index.set(o,group);
  for(let z of group)for(let q of links.get(z)||[])if(!skip.has(q)&&!index.has(q)){
   group.push(q);index.set(q,group)
  }
 }
 return index
}
function connect(all){
 let buckets=new Map,links=new Map;
 links.caps=new Map;
 function port(o,x,y,w){
  let X=Math.round(x*100),Y=Math.round(y*100),key=X*1e8+Y;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   let g=buckets.get(key+i*1e8+j);if(!g)continue;
   for(let t of g)if(t.o!==o&&Math.abs(t.w-w)<.012&&Math.hypot(x-t.x,y-t.y)<.007){
    if(!links.has(o))links.set(o,new Set);
    if(!links.has(t.o))links.set(t.o,new Set);
    links.get(o).add(t.o);links.get(t.o).add(o);
    for(let [part,width] of [[o,w],[t.o,t.w]]){
     if(!links.caps.has(part))links.caps.set(part,[]);
     links.caps.get(part).push(width)
    }
   }
  }
  if(!buckets.has(key))buckets.set(key,[]);
  buckets.get(key).push({o,x,y,w})
 }
 for(let o of all){
  if(o.array)continue;
  if(o.xy){for(let x of [o.l,o.r]){
   let upper=-Infinity,lower=Infinity;
   for(let i=0;i<o.xy.length;i+=2)if(Math.abs(o.xy[i]-x)<.00001){upper=Math.max(upper,o.xy[i+1]);lower=Math.min(lower,o.xy[i+1])}
   port(o,x,(upper+lower)/2,upper-lower)
  }continue}
  if(o.path){for(let p of [o.p[0],o.p.at(-1)])port(o,...p,o.path);continue}
  let p=o.p,n=p.length-1;
  for(let i=0;i<n;i++){
   let [x,y]=p[i],[u,v]=p[i+1],dx=u-x,dy=v-y,len=Math.hypot(dx,dy);
   if(len<.025||len>10)continue;
   let [a,b]=p[(i+n-1)%n],[c,d]=p[(i+2)%n];
   let before=Math.hypot(a-x,b-y),after=Math.hypot(c-u,d-v);
   if(!(len>10*Math.max(before,after))&&(Math.abs(dx*(a-x)+dy*(b-y))>.38*len*before||Math.abs(dx*(c-u)+dy*(d-v))>.38*len*after))continue;
   port(o,(x+u)/2,(y+v)/2,len)
  }
 }
 return links
}
function extend(v,links,used,seeds){
 v.traced=true;
 let seen=new Set(v.parts),q=[...seen];
 for(let o of q){
  if(q.length>450)break;
  for(let t of links.get(o)||[])if(!seen.has(t)&&!seeds.has(t)){
   seen.add(t);used.add(t);q.push(t)
  }
 }
 v.parts=q;
 let p=v.params;
 for(let dir of [-1,1]){
  let tips=q.filter(o=>o.w>20&&o.h<5&&o.p.length===5).sort((a,b)=>dir*(b.x-a.x)).filter(o=>{
   let e=ends(o);if(!e)return false;
   let [a,b]=e.map(h=>nm(h[1]-h[0]));
   let end=dir<0?o.l:o.r;
   let terminal=links.get(o)?.size===1&&q.every(t=>dir*((dir<0?t.l:t.r)-end)<.003);
   return dir*(b-a)<-20&&Math.min(a,b)<550&&(terminal||/coupler|inverse_taper/i.test(o.name)||q.some(t=>t!==o&&Math.abs((dir<0?t.r-o.l:t.l-o.r))<.005&&Math.abs(t.y-o.y)<.01&&t.w>100))
  });
  let side=dir<0?'左':'右';
  if(!tips.length&&p['端面']==='Double'){
   let pair=q.filter(o=>/double_tip/i.test(o.name)&&dir*(o.x-v.x)>0);
   if(pair.length===2){
    let xs=pair[0].p.map(t=>dir*t[0]),end=Math.min(...xs),last=end;
    for(let i=1;i<xs.length;i++)if(Math.abs(xs[i]-xs[i-1])>pair[0].w*.5)last=Math.min(xs[i],xs[i-1]);
    if(last>end)p[side+'端合束段长 µm']=round(last-end)
   }
  }
  tips.sort((a,b)=>a.y-b.y).forEach((tip,i)=>{
   let k=side+'端 '+(tips.length>1?(i+1)+' · ':''),h=ends(tip)[dir<0?0:1];
   p[k+'Taper 长 µm']=round(tip.w);
   p[k+'Y µm']=round(tip.y);
   p[k+'Tip nm']=nm(h[1]-h[0]);p['端面']??='Single'
   if(tips.length===1&&p['端面']==='Single')p['Tip nm']=p[k+'Tip nm']
  })
 }
}





