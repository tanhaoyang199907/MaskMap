const assert=require('node:assert/strict');
const fs=require('node:fs');
const {shape,recognize,sweepLabels}=new Function(
 fs.readFileSync('engine.js','utf8')+'\n'+fs.readFileSync('controls.js','utf8')+
 '\nreturn {shape,recognize,sweepLabels}'
)();
function rect(x,y,w,h,instance=0){
 return {...shape([[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]],'synthetic','1/0'),instance}
}
const box=rect(0,-3,120,6);
const ports=[-40,120].flatMap(x=>[-4,2.5].map(y=>rect(x,y,40,1.5)));
assert.equal(recognize([box,...ports]).find(d=>d.type==='MMI').params['类型'],'2×2');
const guide=rect(0,-.5,1200,1);
const facets=[-300,1200].flatMap((x,i)=>[-.5,0,.5].map(y=>rect(x,y-.05,300,.1,i+1)));
const wg=recognize([guide,...facets]).find(d=>d.through);
assert.equal(wg.params['端面'],'Trident');
assert.equal(wg.params['尖端间隔 nm'],400);
const circle=Array.from({length:257},(_,i)=>[10*Math.cos(i*Math.PI/128),10*Math.sin(i*Math.PI/128)]);
const ring=recognize([shape(circle,'r','1/0',.6),rect(-25,10.6,50,.5),rect(-25,-11.4,50,.7)]).find(d=>d.type==='Add-drop');
assert.equal(ring.params['上总线宽 nm'],500);
assert.equal(ring.params['下 Gap nm'],400);
let grid=[0,1,2].flatMap(row=>[0,1,2,3].map(col=>({x:col*50,y:row*200+col,params:{w:row,gap:col},focus:{u:row*200+col+10,w:20}})));
assert.equal(sweepLabels(grid,'gap').length,4);
assert.equal(sweepLabels(grid,'w').length,3);
const {parse,flatten}=new Function(fs.readFileSync('engine.js','utf8')+'\nreturn {parse,flatten}')();
const demo=fs.readFileSync('MaskMap-demo.gds');
const lib=parse(demo.buffer.slice(demo.byteOffset,demo.byteOffset+demo.byteLength));
assert.deepEqual(lib.tops,['MaskMap_Synthetic']);
const shapes=flatten(lib,lib.tops[0]).shapes;
const devices=recognize(shapes);
assert.deepEqual(Object.fromEntries(Object.entries(Object.groupBy(devices,v=>v.type)).map(([k,g])=>[k,g.length])),
 {Racetrack:13,Pulley:30,Point:26,ADC:5,MMI:5,DBR:7,CBG:7,FP:7,Waveguide:7});
for(let v of devices){
 const expected=['MMI','ADC'].includes(v.type)?2:1;
 for(let side of ['l','r'])assert.equal(v.parts.filter(o=>o[side]===(side==='l'?-2160:2160)).length,expected,v.name);
 assert(v.params['端面'],v.name);
}
const concentric=recognize([shape(circle,'r','1/0',.6),shape(circle.map(p=>p.map(x=>1.2*x)),'r','1/0',.8),rect(-22,12.7,44,.5)]);
const test=concentric.find(v=>v.type==='Concentric');
assert.deepEqual(Object.values(test.params),[2,800,600]);
const boxes=[0,50,100].map(x=>rect(x,-3,15,6));
const parts=boxes.flatMap(o=>[rect(o.l-5,0,5,.5),rect(o.r,0,5,.5),rect(o.r,1.8,5,.5)]);
const stages=recognize([...boxes,...parts,rect(20,0,25,.5),rect(70,0,25,.5)]).filter(v=>v.type==='MMI');
assert.equal(stages.length,3);
assert(stages.every(v=>v.params['级数']===3));
const mzi=recognize([rect(0,0,10,5),rect(35,0,10,5),rect(-4,2,4,.5),rect(45,2,4,.5),
 rect(10,1,25,.5),shape([[10,4],[12,4],[20,10],[28,4],[35,4]],'arm','1/0',.5)]).find(v=>v.type==='MZI');
assert.equal(mzi.params['臂长差估计 µm'],4);
const html=fs.readFileSync('MaskMap.html','utf8');
assert(html.includes('MIT License'));
const data=html.match(/<script id="data"[^>]*>([^<]+)<\/script>/)[1];
assert.deepEqual(require('node:zlib').gunzipSync(Buffer.from(data,'base64')),demo);
console.log('MaskMap geometry, sweeps, facet routing and embedded example passed');
