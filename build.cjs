const fs=require('fs'),zlib=require('zlib');
let read=f=>fs.readFileSync(f,'utf8');
let template=read('template.html').replace('__ENGINE__',()=>read('engine.js')).replace('__APP__',()=>['i18n.js','controls.js','app.js'].map(read).join('\n'));
let file=process.argv[2];
if(file)fs.writeFileSync('index.html',template.replace('__SAMPLE__',zlib.gzipSync(fs.readFileSync(file)).toString('base64')));
fs.writeFileSync('WaveMap.html',template.replace('__SAMPLE__','').replace('<button id="demo">','<button hidden id="demo">'));

