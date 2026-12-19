const fs=require('fs'),zlib=require('zlib');
let read=f=>fs.readFileSync(f,'utf8');
let template=read('template.html').replace('__ENGINE__',()=>read('engine.js')).replace('__APP__',()=>['i18n.js','controls.js','app.js'].map(read).join('\n'));
// The distributable can only embed the deterministic synthetic fixture.
const demo=fs.readFileSync('MaskMap-demo.gds');
const digest=require('node:crypto').createHash('sha256').update(demo).digest('hex');
if(digest!=='45413dbf4e985912b77c1258998ea194c8fe7731e30a39c918396fdcde71b88c')throw Error('Unexpected public demo. Verify the generated fixture before updating the checksum.');
template=template.replace('__LOGO__',read('logo.svg')).replace('<script id="data"', '<!--\n'+read('LICENSE')+'\n-->\n<script id="data"');
const html=template.replace('id="data"','id="data" data-file="MaskMap-demo.gds"').replace('__SAMPLE__',zlib.gzipSync(demo).toString('base64'));
fs.writeFileSync('MaskMap.html',html);
const local=process.argv[2];
fs.writeFileSync('index.html',local?template.replace('__SAMPLE__',zlib.gzipSync(fs.readFileSync(local)).toString('base64')):html);

