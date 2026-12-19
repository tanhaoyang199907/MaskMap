let english=false;
const phrases={
 '光子版图索引':'Photonic layout explorer','离线运行 · 文件仅在本机解析':'Offline · Local processing only','示例版图':'Demo','内置版图':'Embedded layout','＋ 导入 GDS':'+ Open GDS','顶层':'Top cell','图层':'Layer','保存交互网页':'Save interactive HTML','内含完整 GDS，不含测试备注':'Includes the complete GDS, excludes notes','↓ 导出筛选结果 CSV':'↓ Export filtered CSV','版图总览':'Layout','着色':'Color by','自动分组':'Auto groups','标注数值':'Show values','渐变范围':'Color limits','下限':'Min','上限':'Max','自动范围':'Auto range','查编号、Cell 或参数值':'ID, cell or value','两点测距':'Measure','定位器件':'Focus','全图':'Fit all','点击选择 · 滚轮缩放 · 拖动平移 · 双击放大':'Click to select · Scroll to zoom · Drag to pan · Double-click to focus','器件清单':'Device list','坐标单位 µm':'Coordinates in µm','器件详情':'Device details','☆ 标记':'☆ Flag','★ 已标记':'★ Flagged','群折射率 n':'Group index n','其他参数':'Other parameters','测试记录':'Test notes','已测':'Tested','记录光谱文件名、偏振、异常情况…':'Spectrum filename, polarization, observations…','保存在当前浏览器，可随 CSV 导出。':'Saved locally in this browser. Included in CSV.','识别范围与读数说明':'Recognition & measurements',
 '细分参数':'Filter by parameter','所有值':'All values','全部':'All','无扫描参数':'No varying parameters','未选择':'None selected','候选或含估计值 · 请核对局部几何':'Candidate or estimate · Check local geometry','左镜齿形':'Left mirror','右镜齿形':'Right mirror','全腔':'Full cavity','齿形':'Teeth','全长':'Full length','文件':'File','编号':'ID','类别':'Type','分组':'Group','需复核':'Review','备注':'Notes','标记':'Flagged','是':'Yes',
 '拖入文件或点击右上角导入 GDS':'Drop a file or use Open GDS','正在解析…':'Parsing…','展开层级…':'Expanding cells…','识别中…':'Recognizing devices…','未匹配器件，可切换图层或手动测距':'No match. Switch layers or measure manually.','解析失败':'Parsing failed','当前没有可导出的器件':'No devices to export','网页包含完整 GDS，不含测试备注。请注意版图保密。':'The HTML contains the entire GDS without test notes. Keep it confidential.','按几何周长估算，群折射率对整张版图生效。':'Estimated from the perimeter. The group index applies to the whole layout.','无数据':'No values','下限须小于上限，暂用自动范围':'Min must be below max. Using automatic limits.','依次点击两个位置 · 再按测距退出':'Click two points · Click Measure again to exit','请选择第二点':'Select the second point','对称':'Symmetric','非对称 · Single end':'Asymmetric · Single end','上':'Top','下':'Bottom',
 '自动推荐波导层，可手动切换。按耦合形式和相近往返长度分组，标签为组内代表器件的估算 FSR。修改群折射率会更新所有分组。渐变范围外的数值使用端点颜色。':'Change the suggested layer if needed. Groups use coupling geometry and similar round-trip lengths. Labels show a representative FSR. Color limits clip values to the nearest end color.',
 'MMI 的 A、B 分别为左、右侧或下、上侧，端口从下到上或从左到右编号。Add-drop 宽度取中心截面。FP 腔长含镜间锥段，Chirp 从腔内向外计，单光栅按 +X 计。Amax 为单侧壁振幅。阵列按重复单元展开显示。连线和端面按几何邻接追踪，多端器件需复核。':'MMI sides A/B are left/right or bottom/top. Ports count upwards or rightwards. Bus widths use the center section. FP length includes inner tapers. Chirp points outward from the cavity or along +X for individual gratings. Amax is per sidewall. Verify routed ports.',
 '层级过深或实例过多':'Too many instances or nesting levels','没有找到 GDS 顶层结构':'No top cell found','GDS 记录长度异常':'Invalid GDS record length','顶层没有可显示的几何':'Empty top cell','单层图形超过 25000 个，请选择较小的顶层或图层':'Over 25,000 shapes. Select a smaller cell or layer.','展开后超过 3200 万顶点，请选择较小的 Cell':'Over 32 million vertices. Select a smaller cell.'
};
const terms={
 '非对称':'Asymmetric','对称':'Symmetric','展开分组':'Expand groups','收起分组':'Collapse groups',
 '同心环测试结构':'Concentric test','外 → 内':'Outer → inner',
 '级联 MMI':'Cascaded MMI','级数':'Stages','测试结构':'Test structure','非对称 MZI':'Asymmetric MZI','同心环数':'Concentric rings','内环半径':'Inner radii',
 '上总线宽':'Upper bus width','下总线宽':'Lower bus width','总线宽':'Bus width','环宽':'Ring width','左端':'Left facet','右端':'Right facet','中心尖宽':'Center tip width','尖端中心距':'Tip pitch','尖端间隔':'Tip gap','合束段长':'Combiner length','端面':'Facet','最小半径估计':'Estimated minimum radius','半径':'Radius','周长':'Perimeter','包角':'Wrap angle','总线方位':'Bus side','直段长':'Straight length','直段':'Straight','端口中心距':'Port pitch','BOX 侧宽':'Width at BOX','外侧宽':'Outer width','耦合长度':'Coupling length','上臂':'Upper arm ','下臂':'Lower arm ','左宽':'left width','右宽':'right width','腔波导宽':'Cavity width','光栅波导宽':'Grating guide width','波导宽':'Guide width','中心周期':'Center period','调制深度':'Modulation depth','光栅长度':'Grating length','往返长度':'Round trip','腔长':'Cavity length','周期':'Period','占空比':'Duty cycle','每排齿数':'Teeth per row','排数':'Rows','齿宽':'Tooth width','齿高':'Tooth height','齿数':'Teeth','侧间隙':'Side gap','类型':'Type','聚焦角估计':'Estimated focus angle','宽端':'Wide end','长度':'Length','宽度':'Width','范围':' range','直波导':'Waveguide','耦合':'coupler','中心距':'Center spacing','臂长差估计':'Estimated arm imbalance','臂':'Arm','估计':'estimate','左':'Left ','右':'Right ','上':'Upper ','下':'Lower ','内':'Inner ','长':'length','宽':'width',' 个图形':' shapes',' 个器件':' devices','存在缺失引用或特殊变换':'Missing references or special transforms','固定':'Fixed','距离':'Distance','点击重新测量':'Click to restart','示例':'demo'
};
const termPattern=new RegExp(Object.keys(terms).sort((a,b)=>b.length-a.length).join('|'),'g');
function tr(value){
 if(!english||typeof value!=='string')return value;
 return Object.hasOwn(phrases,value)?phrases[value]:value.replace(termPattern,t=>terms[t])
}
function setupLanguage(){
 let translate=[],walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),node;
 while(node=walker.nextNode()){
  if(node.parentElement.closest('script,style,#lang,#theme'))continue;
  let n=node,s=n.data;if(/[一-鿿]/.test(s))translate.push(()=>n.data=s.replace(s.trim(),tr(s.trim())))
 }
 for(let el of document.querySelectorAll('[title],[placeholder],[aria-label]'))for(let key of ['title','placeholder','aria-label']){
  let raw=el.getAttribute(key);if(raw)translate.push(()=>el.setAttribute(key,tr(raw)))
 }
 let dark=false;
 try{english=localStorage.getItem('wm.lang')==='en';dark=localStorage.getItem('wm.theme')==='dark'}catch{}
 function apply(){
  document.documentElement.lang=english?'en':'zh-CN';document.title='MaskMap · '+tr('光子版图索引');
  document.body.classList.toggle('dark',dark);$('lang').textContent=english?'中文':'English';
  $('theme').textContent=dark?(english?'Light':'浅色'):(english?'Dark':'深色');
  translate.forEach(fn=>fn());
  $('hint').textContent=tr(measure?'依次点击两个位置 · 再按测距退出':hint);
  $('status').textContent=tr($('status').dataset.raw||'');
  if(box)$('count').textContent=tr(ds.length+' 个器件');
  refreshFSR();filter();
  try{localStorage.setItem('wm.lang',english?'en':'zh');localStorage.setItem('wm.theme',dark?'dark':'light')}catch{}
 }
 $('lang').onclick=()=>{english=!english;apply()};$('theme').onclick=()=>{dark=!dark;apply()};apply()
}
