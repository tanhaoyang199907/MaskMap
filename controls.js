let scope='',subKey='',subValue='',labelMode=false;
function clearFilters(){
 scope=subKey=subValue=metric='';
 $('low').value=$('high').value='';
 $('picker').open=false;
}
function scoped(v){return !scope||scope===v.type}
function mark(v){return !!records[v.id]?.flag}
function valuesFor(rows,k){
 return [...new Set(rows.map(v=>v.params[k]).filter(x=>x!=null))].sort((a,b)=>typeof a==='number'?a-b:String(a).localeCompare(String(b)))
}
function swept(rows,numeric=true){
 let keys=[...new Set(rows.flatMap(v=>Object.keys(v.params)))];
 return keys.filter(k=>{
  let values=valuesFor(rows,k);
  if(values.length<2||numeric&&typeof values[0]!=='number')return false;
  let noise=k.includes('Chirp')?.004:k.includes('周期')?.03:k.includes('周长')?.01:0;
  return !noise||values.at(-1)-values[0]>noise
 }).sort((a,b)=>Number(isSecondary(a))-Number(isSecondary(b)))
}
function subgroup(rows){
 let keys=swept(rows,false);
 if(!keys.includes(subKey))subKey=subValue='';
 options($('subKey'),[['',tr('细分参数')],...keys.map(k=>[k,tr(k)])]);
 $('subKey').value=subKey;
 let values=subKey?valuesFor(rows,subKey):[];
 if(!values.some(v=>String(v)===subValue))subValue='';
 options($('subValue'),[['',tr('所有值')],...values.map(v=>[v,tr(v)])]);
 $('subValue').value=subValue;$('subValue').disabled=!subKey;
 return subValue===''?rows:rows.filter(v=>String(v.params[subKey])===subValue)
}
function updatePicker(rows){
 let root=$('options');root.replaceChildren();
 let byType=Object.groupBy(rows,v=>v.type);
 if(metric&&!swept(byType[scope]||[]).includes(metric))metric=scope='';
 function choice(parent,key,type){
  let btn=document.createElement('button');btn.textContent=tr(key||'自动分组');btn.dataset.key=key;
  btn.className=(isSecondary(key)?'minor':'major')+(key===metric&&type===scope?' active':'');
  btn.onclick=()=>{metric=key;scope=type;$('picker').open=false;$('low').value=$('high').value='';filter()};
  parent.append(btn)
 }
 choice(root,'','');
 for(let [type,g] of Object.entries(byType)){
  let parent=root,keys=swept(g);
  if(!group){
   parent=document.createElement('details');let header=document.createElement('summary');header.textContent=tr(type)+' · '+keys.length;
   parent.append(header);parent.open=scope===type;root.append(parent)
  }
  if(!keys.length){let s=document.createElement('small');s.textContent=tr('无扫描参数');parent.append(s)}
  for(let k of keys)choice(parent,k,type)
 }
 $('pickLabel').textContent=metric?(!group?tr(scope)+' · ':'')+tr(metric):tr('自动分组')
}
function setupFilters(){
 document.addEventListener('click',e=>{if(!$('picker').contains(e.target))$('picker').open=false});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')$('picker').open=false});
 $('subKey').onchange=()=>{subKey=$('subKey').value;subValue='';filter()};
 $('subValue').onchange=()=>{subValue=$('subValue').value;filter()};
 $('labels').onclick=()=>{labelMode=!labelMode;$('labels').classList.toggle('active',labelMode);draw()};
 $('flag').onclick=()=>{
  if(!current)return;
  records[current.id]={...records[current.id],flag:!mark(current)};
  $('notes').oninput();render()
 }
}
// Split diagonal arrays at large jumps in Y, then compare their X-aligned scans.
function sweepLabels(items,key){
 let sorted=items.slice().sort((a,b)=>a.y-b.y),gaps=sorted.slice(1).map((v,i)=>v.y-sorted[i].y).sort((a,b)=>a-b);
 let step=gaps[gaps.length>>1]||0,rows=[];
 for(let v of sorted){
  if(!rows.length||v.y-rows.at(-1).at(-1).y>Math.max(.01,step*2.2))rows.push([]);
  rows.at(-1).push(v)
 }
 for(let r of rows)r.sort((a,b)=>a.x-b.x);
 if(rows.length===1&&new Set(sorted.map(v=>v.x)).size<3)return sorted;
 function compress(row){
  let groups=[];
  for(let v of row){
   if(!groups.length||groups.at(-1)[0].params[key]!==v.params[key])groups.push([]);
   groups.at(-1).push(v)
  }
  return groups.map(block=>{
   let a=block[0],z=block.at(-1);
   return {...a,x:(a.x+z.x)/2,focus:{...a.focus,u:(a.focus.u+z.focus.u)/2}}
  })
 }
 let span=r=>{let vs=r.map(v=>v.params[key]);return Math.max(...vs)-Math.min(...vs)};
 let scale=span(items);
 if(rows.length>1&&rows.every(r=>span(r)<=.01*scale)){
  return compress(rows.map(r=>({...r.at(-1),row:true,approx:span(r)>0})))
 }
 let first=rows.at(-1);
 if(first.length>=3&&rows.length>1&&rows.every(r=>r.length===first.length&&r.every((v,i)=>Math.abs(v.x-first[i].x)<Math.max(1,v.focus.w*.25)&&Math.abs(v.params[key]-first[i].params[key])<=.07*scale))){
  return compress(first.map((v,i)=>({...v,approx:rows.some(r=>r[i].params[key]!==v.params[key])})))
 }
 // One representative of each repeated horizontal profile (including alternating rows).
 let seen=new Set,out=[];
 for(let row of rows.reverse()){
  let fingerprint=row.map(v=>[v.x,v.params[key]].join(':')).join('|');
  if(row.length>=3&&seen.has(fingerprint))continue;
  seen.add(fingerprint);out.push(...compress(row))
 }
 return out
}
function drawLabels(ctx,w,h,X,Y){
 if(!labelMode||!metric)return;
 let items=visible.filter(v=>scoped(v)&&Number.isFinite(v.params[metric])&&X(v.x)>0&&X(v.x)<w&&Y(v.y)>0&&Y(v.y)<h);
 let boxes=[];ctx.save();ctx.font='600 12px Segoe UI';ctx.textBaseline='middle';
 for(let g of Object.values(Object.groupBy(items,v=>v.group))){
  for(let v of sweepLabels(g,metric)){
   let s=(v.approx?'≈':'')+v.params[metric],width=ctx.measureText(s).width+10;
   let x=Math.max(2,Math.min(w-width-3,v.row===true?X(v.focus.r)+12:X(v.x)-width/2)),y=Math.max(12,Math.min(h-12,Y(v.focus.u)-12));
   if(boxes.some(b=>Math.abs(b.y-y)<19&&b.x<x+width+2&&x<b.x+b.w+2))continue;
   boxes.push({x,y,w:width});ctx.fillStyle='#06101af2';ctx.fillRect(x,y-9,width,18);
   ctx.fillStyle=color(v);ctx.fillRect(x,y+7,width,2);ctx.fillStyle='white';ctx.fillText(s,x+5,y)
  }
 }
 ctx.restore()
}
