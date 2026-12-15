# WaveMap · Photonic layout explorer

**English** · [简体中文](README.zh-CN.md) · [Release history](CHANGELOG.md)

Inspect photonic devices directly in a GDSII layout. WaveMap measures geometry, groups similar devices and highlights parameter sweeps. It runs locally in the browser without a server or external dependencies.

## Quick start

1. Download the raw [WaveMap.html](WaveMap.html) file and open it in a recent Chrome or Edge browser. No installation or manual flattening is required.
2. Drop in a GDS file. Check the suggested top cell and layer. Click a device or table row, scroll to zoom, drag to pan and double-click to focus.
3. Choose a group such as Add-drop, then filter by an exact ring width. Under **Color by**, varying core parameters appear in teal and secondary ones in gray. In All, expand a device type first. Other types dim.
4. Set optional color limits and toggle **Show values**. Repeated rows share labels. Approximately matching columns use ≈. Labels can be omitted to avoid collisions. Check individual readings in the details panel.
5. Flag devices in red and record notes. Flags, notes and test status stay in the current browser. Clear filters before exporting a full CSV backup. Back up before upgrading because reindexing may change IDs.
6. Switch languages and themes in the header. The layout canvas stays black.

**Sharing a layout** embeds the entire original GDS, including hidden layers, in the exported HTML. Share it only with authorized recipients. Notes, flags and test status are excluded.

## Measurement model

- Geometry rules cover common rings, pulley and add-drop buses, segmented Euler racetracks, Sagnac loops, MMIs, ADCs, MZI candidates, through guides, tapers, facets, FP cavities, CBGs, DFB arrays and gratings. Some detectors also use cell names. Complex routing, merged polygons, arbitrary rotations and multilayer connections can produce incomplete or incorrect matches.
- MMI sides A/B mean left/right or bottom/top. Ports count upwards or rightwards. Bus widths use the center section. Euler loop perimeter is estimated from four bend sections and the straights. Trident scans include tip width, gap and pitch.
- FSR estimates use round-trip length and a shared group index (default 2.1). Groups use a 3% length tolerance. FP length is twice the mirror separation plus both mirror lengths, assuming half-length penetration per mirror. Equal-length mirrors are grouped as symmetric even when their periods differ. Amax is per sidewall. Chirp comes from fitting sidewall phase.
- WaveMap analyzes one layer at a time. Limits are 25,000 shapes per layer, 32 million expanded vertices and 300,000 instances. Regular post arrays use a compact representation. Verify critical dimensions in your layout editor.

## Development

Use Node.js 24 or newer. Run `node build.cjs` to rebuild the standalone app and `node test.cjs` for synthetic geometry checks. Optionally run `node build.cjs path/to/design.gds` to create a private local index.html containing that design. The Git allowlist excludes layouts, screenshots and embedded designs.

Feature releases increment the minor version. Fix-only releases increment the patch version.
