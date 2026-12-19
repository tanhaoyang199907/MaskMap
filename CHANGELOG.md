# MaskMap · Release history / 版本记录

Feature updates increment the minor version and fixes increment the patch version. 新功能增加次版本，纯修复增加补丁版本。

## 1.3.0

- WaveMap is now MaskMap. Includes a synthetic, facet-routed GDSFactory demo, a new logo and bilingual guides.
- Trace segmented racetracks and MMI test paths across flattened layouts. Report cascades, asymmetric MZIs and concentric test widths. Distinguish parallel test lines from couplers.
- Transfer polygon coordinates in a packed buffer and cache navigation previews. Collapse long group lists.
- WaveMap 更名 MaskMap，更新标志与双语说明，加入由 GDSFactory 独立生成的双端面合成示例。
- 改进平铺版图的跑道环、级联 MMI 和非对称 MZI 识别。同心环按外到内列出线宽，减少平行直波导误判为 ADC。
- 坐标批量传输，缩放和平移使用缓存预览。分组较多时可折叠。

Export notes before upgrading. Reindexing may change IDs. 升级前请导出测试记录，重新识别可能改变编号。

## 1.2.0

- Detect multi-piece Euler racetracks, partially overlapping MMI ports, and through waveguides with single or trident tips. Show both add-drop couplers first.
- Group color controls by device type, hide constant values, filter by an exact parameter value and annotate repeated sweeps. Reserve red for saved flags.
- Add English and Chinese interfaces, light and dark skins, and a black layout canvas.
- 补识别分段欧拉环、端口部分重叠的 MMI 和单尖、三尖端直波导。优先展示 Add-drop 双侧参数。
- 着色按器件类型分层，只列变化参数。支持按值细分、扫描标注和本地红色标记。
- 新增中英文切换、浅色与深色皮肤，版图画布保持黑色。

Before upgrading, export notes to CSV. Layouts with newly indexed Euler rings or through guides use a separate record namespace to prevent mismatched IDs.

升级前请先导出 CSV。新增欧拉环或贯通直波导的版图改用独立记录空间，避免重新编号导致错配。

## 1.1.0

- Added FP, chirped Bragg mirrors, DFB arrays, Sagnac and add-drop recognition. Improved ADC, MMI and bus tracing. Added FSR labels and adjustable color limits.
- 新增 FP、啁啾光栅、DFB、Sagnac 和双总线微环识别，改进 ADC、MMI 和总线追踪。支持 FSR 标签和自定义色域。

## 1.0.0

- Initial offline GDS viewer with component measurements, sweep coloring, local test notes and export.
- 首版离线 GDS 识别、器件参数查询、扫描着色、本地测试记录和导出。

The first source snapshot available in Git is 1.1.0. Version 1.0.0 is documented only.
Git 中最早可用源码为 1.1.0，1.0.0 仅保留功能记录。
