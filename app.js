'use strict';
const $=id=>document.getElementById(id), map=$('map'),zoom=$('zoom');
const clean=document.documentElement.cloneNode(true);
clean.querySelector('#data').textContent='';
let sourceFile;
const workerCode=$('engine').textContent+`
let lib,flat;
onmessage=({data:{buffer,top,layer}})=>{
 try{
  if(buffer){
   lib=parse(buffer);postMessage({tops:lib.tops});return
  }
  if(top){
   flat=flatten(lib,top);flat.root=top;
   let counts=new Map;
   for(let o of flat.shapes)counts.set(o.layer,(counts.get(o.layer)||0)+1);
   if(!counts.size)throw Error('顶层没有可显示的几何');
   let score=new Map;
   for(let o of flat.shapes){
    if(/^(marker|SEM|corner|frame_)/i.test(o.name))continue;
    let n=o.xy||o.array?50:o.p.length>20?4:Math.max(o.w,o.h)>10?1:0;
    score.set(o.layer,(score.get(o.layer)||0)+n)
   }
   postMessage({layers:[...counts].sort((a,b)=>(score.get(b[0])||0)-(score.get(a[0])||0)||b[1]-a[1])});return
  }
  let all=flat.shapes.filter(o=>o.layer===layer);
  if(all.length>25000)throw Error('单层图形超过 25000 个，请选择较小的顶层或图层');
  let ds=recognize(all);
  // Transfer one numeric buffer instead of cloning millions of JS arrays.
  let buf=new Float64Array(all.reduce((n,o)=>n+2*o.p.length,0)),at=0;
  let original=all.map(o=>o.p);
  try{
   for(let o of all){
    let start=at;
    for(let [x,y] of o.p){buf[at++]=x;buf[at++]=y}
    o.coords=buf.subarray(start,at);o.p=null
   }
   postMessage({all,ds,box:bounds(all),warning:flat.missing+lib.ignored,layer,root:flat.root},[buf.buffer])
  }finally{all.forEach((o,i)=>{o.p=original[i];delete o.coords})}
 }catch(e){postMessage({error:e.message})}
}`;
const workerURL=URL.createObjectURL(new Blob([workerCode],{type:'text/javascript'}));
let worker,all=[],ds=[],box,visible=[],current,group='',metric='',palette=new Map,number=0,storageKey='',records={},lo,hi;
const colors=['#68b6ff','#3ce2bd','#ffca62','#df9afb','#60deff','#ac98ff','#d7ec75','#9ce9bd','#e9cdaa','#97aeff'];
const fmt=x=>+x.toFixed(3);
function status(message,error=false){$('status').dataset.raw=message;$('status').textContent=tr(message);$('status').className=error?'error':''}
function options(el,items){el.replaceChildren(...items.map(([v,t])=>new Option(t,v)))}
function reset(){
 $('groups').classList.remove('expanded');$('expand').hidden=true;
 $('range').hidden=true;$('low').value=$('high').value='';$('legend').replaceChildren();$('share').disabled=true;
 all=[];ds=[];visible=[];current=null;box=null;records={};group='';clearFilters();$('groups').replaceChildren();$('search').value='';$('count').textContent='';points=[];filter()
}
function decodeEmbedded(base64){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(base64);
 let bytes=new Uint8Array(Math.ceil(base64.length*3/4)),n=0;
 for(let i=0;i<base64.length;i+=65536){
  let str=atob(base64.slice(i,i+65536));
  for(let j=0;j<str.length;j++)bytes[n++]=str.charCodeAt(j)
 }
 return bytes.subarray(0,n)
}
async function load(file){
 let run=++number;
 sourceFile=file;$('share').disabled=true;
 worker?.terminate();worker=new Worker(workerURL);
 reset();$('top').replaceChildren();$('layer').replaceChildren();
 $('source').textContent=file?file.name:($('data').dataset.file||tr('内置版图'));
 status('正在解析…');
 worker.onerror=e=>status(e.message||'解析失败',true);
 worker.onmessage=({data:d})=>{
  if(d.error)return status(d.error,true);
  if(d.tops){options($('top'),d.tops.map(t=>[t,t]));if(!file&&d.tops.includes($('data').dataset.top))$('top').value=$('data').dataset.top;return $('top').onchange()}
  if(d.layers){options($('layer'),d.layers.map(([k,n])=>[k,k+'  ·  '+n]));if(!file&&d.layers.some(([k])=>k===$('data').dataset.layer))$('layer').value=$('data').dataset.layer;return $('layer').onchange()}
  if(d.root!==$('top').value||d.layer!==$('layer').value)return;
  $('share').disabled=false;
  ({all,ds,box}=d);
  storageKey=['WaveMap',fingerprint,$('top').value,$('layer').value].join('|');
  if(!(ds.length===152&&ds.every(v=>/^[DPEUL]\d+_/.test(v.name))))storageKey+='|geometry-v2';
  if(ds.some(v=>v.type==='Euler'||v.through))storageKey+='|expanded-v3';
  if(ds.some(v=>v.params['同心环数']||v.params['测试结构']||v.through&&!v.params['端面']))storageKey+='|topology-v4';
  try{records=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{}
  let groups=[...new Set(ds.map(v=>v.group))];palette=new Map(groups.map((g,i)=>[g,colors[i]||'hsl('+(36+i*137.5%265)+' 80% 70%)']));
  for(let g of ['',...groups]){
   let btn=document.createElement('button');btn.dataset.group=g;
   if(g)btn.append(dot(palette.get(g)));
   let label=document.createElement('span');btn.append(label,'  '+ds.filter(v=>!g||v.group===g).length);
   btn.device=ds.find(v=>v.group===g);btn.label=label;
   btn.onclick=()=>{group=g;clearFilters();filter()};$('groups').append(btn)
  }
  if(!file&&+$('data').dataset.ng>0)$('ng').value=$('data').dataset.ng;
  refreshFSR();
  $('count').textContent=tr(ds.length+' 个器件');
  status((ds.length?all.length+' 个图形 · '+fmt(box.w/1000)+' × '+fmt(box.h/1000)+' mm':'未匹配器件，可切换图层或手动测距')+(d.warning?' · 存在缺失引用或特殊变换':''),!!d.warning);
  current=ds.find(v=>v.id===(!file&&$('data').dataset.selected))||(!file&&ds.find(v=>v.type==='Pulley'))||ds[Math.floor(ds.length/2)]||ds[0];fit(box);filter()
 };
 let fingerprint;
 try{
  let buffer=file?await file.arrayBuffer():await new Response(new Blob([decodeEmbedded($('data').textContent)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))).join('-');
  if(run===number)worker.postMessage({buffer},[buffer])
 }catch(e){status(e.message,true)}
}
$('top').onchange=()=>{reset();$('layer').replaceChildren();status('展开层级…');worker.postMessage({top:$('top').value})};
$('layer').onchange=()=>{reset();status('识别中…');worker.postMessage({layer:$('layer').value})};
$('file').onchange=e=>{if(e.target.files[0])load(e.target.files[0]);e.target.value=''};
$('demo').onclick=()=>load();
window.ondragover=e=>e.preventDefault();window.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files[0])load(e.dataTransfer.files[0])};
function dot(c){let s=document.createElement('i');s.className='dot';s.style.background=c;return s}
function color(v){
 if(mark(v))return '#ff0000';
 if(!metric)return palette.get(v.group);
 if(!scoped(v))return '#405366';
 let x=v.params[metric];if(x==null)return '#667785';
 let t=hi===lo?1.5:Math.max(0,Math.min(3,3*(x-lo)/(hi-lo))),i=Math.min(2,Math.floor(t)),p=[[153,128,255],[85,186,255],[65,226,174],[255,225,106]];
 return 'rgb('+p[i].map((k,j)=>Math.round(k+(p[i+1][j]-k)*(t-i))).join(',')+')'
}
function filter(){
 let q=$('search').value.trim().toLowerCase();
 let subset=subgroup(ds.filter(v=>!group||v.group===group));
 updatePicker(subset);
 visible=subset.filter(v=>[v.name,v.id,v.type,...Object.values(v.params)].some(x=>String(x).toLowerCase().includes(q)));
 if(!visible.includes(current)){current=visible[0];mirrorIndex=0;$('other').open=false}
 for(let btn of $('groups').children)btn.classList.toggle('active',group===btn.dataset.group);
 $('labels').disabled=!metric;
 let values=visible.filter(scoped).map(v=>v.params[metric]).filter(Number.isFinite);
 lo=Math.min(...values);hi=Math.max(...values);
 $('range').hidden=!metric;$('low').placeholder=values.length?lo:'下限';$('high').placeholder=values.length?hi:'上限';
 let l=$('low').value===''?lo:+$('low').value,h=$('high').value===''?hi:+$('high').value;
 $('rangeNote').textContent='';
 if(l<h){lo=l;hi=h}
 else if(values.length&&($('low').value||$('high').value))$('rangeNote').textContent='下限须小于上限，暂用自动范围';
 $('legend').replaceChildren();
 if(metric)$('legend').append(...(values.length?(lo===hi?[tr('固定')+' '+lo]:[lo+'',document.createElement('i'),hi+'']):[tr('无数据')]));
 $('rangeNote').textContent=tr($('rangeNote').textContent);
 render()
}
$('auto').onclick=()=>{$('low').value=$('high').value='';filter()};
$('low').oninput=$('high').oninput=$('search').oninput=filter;
function cell(row,text,tag='td'){let c=document.createElement(tag);c.textContent=text;row.append(c);return c}
function isSecondary(k){return /^(端面|左端|右端|尖端间隔|周长|往返长度|内环半径)/.test(k)}
function render(){
 $('total').textContent=visible.length+' / '+ds.length;
 $('list').replaceChildren();$('head').replaceChildren();
 let row=document.createElement('tr');$('head').append(row);
  let keys=[...new Set([metric,'环宽 nm','总线宽 nm','Gap nm','半径 µm',...visible.flatMap(v=>Object.keys(v.params))])].filter(k=>k&&(k===metric||!isSecondary(k)&&visible.some(v=>k in v.params)));
 let freq=new Map(keys.map(k=>[k,k===metric?Infinity:visible.reduce((n,v)=>n+Number(k in v.params),0)]));
 keys=keys.sort((a,b)=>freq.get(b)-freq.get(a)).slice(0,5);
 for(let k of ['编号','Cell',...keys,'已测'])cell(row,tr(k),'th');
 for(let v of visible){
  let r=document.createElement('tr');v.row=r;r.onclick=()=>select(v);
  cell(r,v.id).prepend(dot(color(v)));cell(r,v.name);
  for(let k of keys)cell(r,tr(v.params[k]??'—'));
  cell(r,records[v.id]?.done?'✓':'');$('list').append(r)
 }
 select(current)
}
function select(v){
 if(current!==v){$('other').open=false;mirrorIndex=0}
 current?.row?.classList.remove('sel');current=v;
 $('flag').disabled=!v;$('flag').classList.toggle('active',!!v&&mark(v));$('flag').textContent=tr(v&&mark(v)?'★ 已标记':'☆ 标记');
 $('info').hidden=!v;$('kind').textContent=v?v.type:tr('未选择');
 $('seq').textContent=(visible.indexOf(v)+1)+' / '+visible.length;
 for(let k of ['prev','next','focus'])$(k).disabled=!v;
 if(v){
  v.row.className='sel';let sc=$('list').parentElement.parentElement;
  sc.scrollTop=v.row.offsetTop-$('head').offsetTop-sc.clientHeight/2;
  $('name').textContent=v.name;$('coord').textContent=v.id+'   /   X '+v.x+'   Y '+v.y+' µm';
  $('notice').textContent=v.review?tr('候选或含估计值 · 请核对局部几何'):'';
  $('fields').replaceChildren();$('extra').replaceChildren();$('views').replaceChildren();
  if(v.mirrors){
   if(mirrorIndex>=v.mirrors.length)mirrorIndex=0;
   for(let [i,label] of (v.mirrors.length===2?['左镜齿形','右镜齿形','全腔']:['齿形','全长']).entries()){
    let btn=document.createElement('button');btn.textContent=tr(label);let idx=i===v.mirrors.length?-1:i;
    btn.classList.toggle('active',mirrorIndex===idx);btn.onclick=()=>{mirrorIndex=idx;select(v)};$('views').append(btn)
   }
  }
  for(let k of new Set(['环宽 nm','半径 µm','上 Gap nm','上总线宽 nm','下 Gap nm','下总线宽 nm','总线宽 nm','Gap nm',...Object.keys(v.params)])){
   if(!(k in v.params))continue;
   let d=document.createElement('div'),b=document.createElement('b'),s=document.createElement('small');
   if(k==='FSR GHz')continue;
   let secondary=isSecondary(k)||k==='Tip nm'&&v.params['周长 µm'];
   b.textContent=tr(v.params[k]);s.textContent=tr(k);d.append(s,b);$(secondary?'extra':'fields').append(d)
  }
  $('notes').value=records[v.id]?.note||'';$('done').checked=!!records[v.id]?.done;
  updateEstimate();
  if(Math.abs(v.x-camera.x)*camera.s>map.clientWidth/2||Math.abs(v.y-camera.y)*camera.s>map.clientHeight/2){camera.x=v.x;camera.y=v.y}
 }
 draw()
}
function lengthOf(v){return v.params['往返长度 µm']||v.params['周长 µm']}
function groupLabel(v){
 if(!v)return tr('全部');
 if(!v.groupLength)return tr(v.group);
 let ng=+$('ng').value;
 return tr(v.family)+' · '+(ng>0?'≈'+(299792.458/ng/v.groupLength).toFixed(1)+' GHz':'FSR —')
}
const expand=document.createElement('button');
expand.id='expand';expand.hidden=true;expand.setAttribute('aria-controls','groups');$('count').after(expand);
function groupToggle(){
 let g=$('groups'),open=g.classList.contains('expanded');
 expand.hidden=!open&&g.scrollHeight<=g.clientHeight;
 expand.textContent=tr(open?'收起分组':'展开分组');
 expand.setAttribute('aria-expanded',String(open))
}
expand.onclick=()=>{
 let g=$('groups');g.classList.toggle('expanded');groupToggle();
 let chosen=g.querySelector('.active');if(chosen)g.scrollTop=chosen.offsetTop-g.firstElementChild.offsetTop
};
new ResizeObserver(groupToggle).observe($('groups'));
function refreshFSR(){
 let ng=+$('ng').value;
 for(let v of ds)if(lengthOf(v))v.params['FSR GHz']=ng>0?fmt(299792.458/ng/lengthOf(v)):null;
 for(let b of $('groups').children)b.label.textContent=groupLabel(b.device)
 groupToggle();
}
function updateEstimate(){
 let len=lengthOf(current),ng=+$('ng').value;
 $('estimate').hidden=!len;$('fsr').textContent=len&&ng>0?'≈ '+(299792.458/ng/len).toFixed(1)+' GHz':'';
 $('formula').textContent=current.type==='FP'?'估算往返长度 2 × 腔长 + 左镜长 + 右镜长 = '+len+' µm。每面镜按半长穿透。':'按几何周长估算，群折射率对整张版图生效。'
 if(english)$('formula').textContent=current.type==='FP'?'Round trip = 2 × cavity + both mirror lengths = '+len+' µm. Half-length penetration per mirror.':tr($('formula').textContent)
}
$('ng').oninput=()=>{refreshFSR();filter()};
$('notes').oninput=$('done').onchange=()=>{
 records[current.id]={...records[current.id],note:$('notes').value,done:$('done').checked};
 current.row.lastChild.textContent=$('done').checked?'✓':'';
 try{localStorage.setItem(storageKey,JSON.stringify(records))}catch{$('save').textContent='无法保存到浏览器，请导出 CSV。'}
};
function step(n){if(visible.length)select(visible[(visible.indexOf(current)+n+visible.length)%visible.length])}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
window.onkeydown=e=>{if(!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)}};
$('csv').onclick=()=>{
 if(!visible.length)return status('当前没有可导出的器件',true);
 let keys=[...new Set(visible.flatMap(v=>Object.keys(v.params)))];
 let rows=[['文件','顶层','图层','编号','Cell','类别','分组','X µm','Y µm',...keys,'需复核','已测','标记','备注'].map(tr),...visible.map(v=>[$('source').textContent,$('top').value,$('layer').value,v.id,v.name,v.type,groupLabel(v),v.x,v.y,...keys.map(k=>tr(v.params[k])),v.review?tr('是'):'',records[v.id]?.done?tr('是'):'',mark(v)?tr('是'):'',records[v.id]?.note])];
 let csv=rows.map(row=>row.map(x=>'"'+(typeof x==='string'&&/^\s*[=+@-]/.test(x)?"'":'')+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv'}));a.download=$('top').value+'-devices.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
};


let camera={x:0,y:0,s:1},points=[],measure=false,drag,frame,mirrorIndex=0;
function view(c,b,pad=.92){return {x:b.x,y:b.y,s:pad*Math.min(c.clientWidth/Math.max(.001,b.w),c.clientHeight/Math.max(.001,b.h))}}
function fit(b){if(b){camera=view(map,b,b===box?.94:.65);draw()}}
$('fit').onclick=()=>fit(box);$('focus').onclick=()=>fit(current?.focus);
let cachedView,settle,previewFrame;
const preview=document.createElement('canvas');
function navigate(){
 if(!cachedView||all.length<1500)return draw();
 clearTimeout(settle);settle=setTimeout(draw,100);
 if(previewFrame)return;
 previewFrame=requestAnimationFrame(()=>{
  previewFrame=0;
  if(!cachedView)return;
  let s=camera.s/cachedView.s,d=devicePixelRatio,ctx=map.getContext('2d');
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,map.width,map.height);
  ctx.drawImage(preview,map.width*(1-s)/2+(cachedView.x-camera.x)*camera.s*d,
   map.height*(1-s)/2+(camera.y-cachedView.y)*camera.s*d,map.width*s,map.height*s)
 })
}
function draw(){
 clearTimeout(settle);cancelAnimationFrame(previewFrame);previewFrame=0;cachedView=null;
 cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
  paint(map,camera,false);
  if(all.length>=1500&&map.width&&map.height){
   preview.width=map.width;preview.height=map.height;
   preview.getContext('2d').drawImage(map,0,0);cachedView={...camera}
  }
  if(current){
   let m=current.mirrors?.[mirrorIndex];
   let b=m?{x:m.x,y:m.y,w:Math.min(m.w,10*(m.period||current.params['周期 nm']||500)/1000),h:m.h}:current.focus;
   paint(zoom,view(zoom,b,.77),true)
  }
 })
}
function path(o,s){
 let a=o.coords,coarse=s<.4&&a.length>300,key=coarse?'overview':'path2d';
 if(o[key])return o[key];
 let p=new Path2D();
 for(let i=0;i<a.length;i+=2){
  // Preserve endpoints and long edges (including split-ring seams).
  if(coarse&&i%16&&i+2<a.length&&Math.abs(a[i-2]-a[i+2])+Math.abs(a[i-1]-a[i+3])<3)continue;
  p.lineTo(a[i],a[i+1])
 }
 return o[key]=p
}
function paint(c,{x,y,s},detail){
 let w=c.clientWidth,h=c.clientHeight,d=devicePixelRatio,ctx=c.getContext('2d');
 c.width=w*d;c.height=h*d;ctx.scale(d,d);
 if(!box||!s)return;
 let X=a=>w/2+(a-x)*s,Y=a=>h/2-(a-y)*s;
 let step=10**Math.floor(Math.log10((detail?75:130)/s));if(step*s<(detail?16:45))step*=5;
 ctx.strokeStyle='#213b4f';ctx.lineWidth=.7;ctx.beginPath();
 if(!detail){
  for(let i=X(0)%(step*s);i<w;i+=step*s){ctx.moveTo(i,0);ctx.lineTo(i,h)}
  for(let i=Y(0)%(step*s);i<h;i+=step*s){ctx.moveTo(0,i);ctx.lineTo(w,i)}
  ctx.stroke()
 }
 ctx.save();ctx.translate(X(0),Y(0));ctx.scale(s,-s);
 function plot(parts,col,size){
  ctx.strokeStyle=ctx.fillStyle=col;
  for(let o of parts){
   if(X(o.r)<0||X(o.l)>w||Y(o.u)>h||Y(o.d)<0)continue;
   if(o.xy||o.array){
    if(s<2){
     ctx.fillRect(o.l,o.y-Math.max(o.h,size/s)/2,o.w,Math.max(o.h,size/s));continue
    }
    if(o.array){
     let {dx,dy,m,n,w:pw,h:ph}=o.array;
     let x0=dx>0?o.l:o.r-pw,y0=dy>0?o.d:o.u-ph;
     for(let i=0;i<m;i++){
      let a=x0+dx*i;if(X(a+pw)<0||X(a)>w)continue;
      for(let j=0;j<n;j++)ctx.fillRect(a,y0+dy*j,pw,ph)
     }
    }else{
     if(!o.path2d){
      let p=new Path2D();for(let j=0;j<o.xy.length;j+=2)p.lineTo(o.xy[j]-o.x,o.xy[j+1]-o.y);
      o.path2d=p
     }
     ctx.save();ctx.translate(o.x,o.y);ctx.fill(o.path2d,'evenodd');ctx.restore()
    }
    continue
   }
   let p=path(o,s);
   if(!o.path&&(s>=.4||o.coords.length<300)){
    ctx.fill(p,'evenodd');
    if(s>=4)continue
   }
   ctx.lineWidth=Math.max(o.path,size/s);ctx.stroke(p)
  }
 }
 if(!detail){
  plot(all,'#2d495b',.65);
  for(let v of visible)if(v!==current)plot(v.parts,color(v),.85)
 }
 if(current)plot(current.parts,detail||mark(current)?color(current):'#ffffff',detail?1:1.55);
 if(!detail)for(let v of visible)if(mark(v))plot(v.parts,'#ff0000',2);
 ctx.restore();
 if(!detail)drawLabels(ctx,w,h,X,Y);
 if(current&&!detail){
  let b=current.focus;ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.strokeRect(X(b.l)-4,Y(b.u)-4,b.w*s+8,b.h*s+8)
 }
 ctx.fillStyle='#0b2134db';ctx.fillRect(6,h-33,step*s+24,29);
 ctx.fillStyle='#c8dfef';ctx.font='11px Segoe UI';ctx.fillText(fmt(step)+' µm',15,h-18);ctx.fillRect(15,h-12,step*s,1.5);
 if(measure&&!detail){
  ctx.beginPath();ctx.strokeStyle='#ffdc78';ctx.lineWidth=2;
  for(let p of points){ctx.lineTo(X(p.x),Y(p.y));ctx.fillRect(X(p.x)-3,Y(p.y)-3,6,6)}
  ctx.stroke()
 }
}
function world(e){
 let r=map.getBoundingClientRect();return {x:camera.x+(e.clientX-r.left-r.width/2)/camera.s,y:camera.y-(e.clientY-r.top-r.height/2)/camera.s}
}
map.onwheel=e=>{
 e.preventDefault();let p=world(e);camera.s=Math.max(.0001,Math.min(50000,camera.s*Math.exp(-e.deltaY*.0018)));
 let q=world(e);camera.x+=p.x-q.x;camera.y+=p.y-q.y;navigate()
};
map.onpointerdown=e=>{map.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,...{cx:camera.x,cy:camera.y}}};
map.onpointermove=e=>{
 let p=world(e);$('position').textContent=fmt(p.x)+' , '+fmt(p.y)+' µm';
 if(drag){
  let dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>3)drag.moved=true;
  if(drag.moved){camera.x=drag.cx-dx/camera.s;camera.y=drag.cy+dy/camera.s;navigate()}
 }
};
map.onpointercancel=()=>drag=null;
map.onpointerup=e=>{
 let moved=drag?.moved;drag=null;if(moved)return;
 let p=world(e);
 if(measure){
  if(points.length===2)points=[];points.push(p);
  $('hint').textContent=tr(points.length===2?'距离 '+fmt(Math.hypot(points[0].x-p.x,points[0].y-p.y))+' µm · 点击重新测量':'请选择第二点');draw();return
 }
 let best=10/camera.s,pick;
 for(let v of visible){
  let b=v.focus;
  if(p.x>b.l&&p.x<b.r&&p.y>b.d&&p.y<b.u&&v.type!=='MZI'){pick=v;break}
  for(let o of v.parts){
   if(p.x<o.l-best||p.x>o.r+best||p.y<o.d-best||p.y>o.u+best)continue;
   let coords=o.xy||o.coords;
   for(let i=2;i<coords.length;i+=2){
    let a=coords[i-2],b=coords[i-1],dx=coords[i]-a,dy=coords[i+1]-b;
    let t=Math.max(0,Math.min(1,((p.x-a)*dx+(p.y-b)*dy)/(dx*dx+dy*dy||1)));
    let distance=Math.hypot(a+dx*t-p.x,b+dy*t-p.y)-o.path/2;
    if(distance<best){best=distance;pick=v}
   }
  }
 }
 if(pick)select(pick)
};
map.ondblclick=()=>{if(!measure)fit(current?.focus)};
let hint=$('hint').textContent;
$('ruler').onclick=()=>{points=[];measure=!measure;$('ruler').classList.toggle('active',measure);$('hint').textContent=tr(measure?'依次点击两个位置 · 再按测距退出':hint);draw()};
new ResizeObserver(draw).observe(map);
$('share').onclick=async()=>{
 if(!box)return;
 let doc=clean.cloneNode(true),data=doc.querySelector('#data'),name=$('source').textContent;
 Object.assign(data.dataset,{file:name,top:$('top').value,layer:$('layer').value,selected:current?.id||'',ng:$('ng').value});
 doc.querySelector('#demo').hidden=false;doc.querySelector('#demo').textContent='内置版图';
 try{
  if(sourceFile){
   let bytes=new Uint8Array(await new Response(sourceFile.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()),chunks=[];
   for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
   data.textContent=chunks.join('')
  }else data.textContent=$('data').textContent;
  let a=document.createElement('a');a.download=name+'-MaskMap.html';
  a.href=URL.createObjectURL(new Blob(['<!doctype html>',doc.outerHTML],{type:'text/html;charset=utf-8'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  status('网页包含完整 GDS，不含测试备注。请注意版图保密。')
 }catch(e){status(e.message,true)}
};
setupFilters();setupLanguage();
if($('data').textContent)load();
else{reset();status('拖入文件或点击右上角导入 GDS');$('share').disabled=true}



