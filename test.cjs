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
console.log('WaveMap geometry and sweep tests passed');
