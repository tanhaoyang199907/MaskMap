<p align="center"><img src="logo.svg" width="82" alt="MaskMap microring"></p>
<h1 align="center">MaskMap</h1>
<p align="center"><b>From a GDS file to a photonic test map, offline.</b></p>
<p align="center">English · <a href="README.zh-CN.md">简体中文</a> · <a href="CHANGELOG.md">Release notes</a> · <a href="LICENSE">MIT</a></p>

**Which ring did we just measure?** Open the layout, follow the bus from the facet and click the ring. Read the gap and waveguide widths, flag the device and save the spectrum filename next to it.

[Download MaskMap.html](https://github.com/tanhaoyang199907/MaskMap/releases/latest/download/MaskMap.html) · [Get the synthetic GDS](https://github.com/tanhaoyang199907/MaskMap/releases/latest/download/MaskMap-demo.gds)

![MaskMap showing a routed synthetic die and a selected pulley resonator](demo.png)

## Try a sweep in one minute

1. Open the downloaded HTML in a recent Chrome or Edge. It starts with a synthetic chip. No installation, server, cloud upload or manual flattening required.
2. Select a **Pulley** group. Choose **Color by → Gap nm** and **Show values**. Follow the gradient along the row. Double-click a device to zoom, drag to pan, and use **Fit all** to return.
3. Choose a ring width under **Filter by parameter**. Adjust the group index to update the estimated FSR. Use **Other parameters** for coordinates and facet data.
4. Drag in your GDSII file and check the suggested top cell and layer. Flag devices in red, write test notes and export the filtered CSV. Clear filters first to back up all rows.

**Keep designs private.** Analysis runs in the browser. Notes and flags are local to the browser. Export them before upgrading because IDs may change. **Save interactive HTML** includes the entire original GDS, even hidden layers. It excludes test notes. Only share that file with authorized recipients.

## What it measures

| Click | Look for |
| --- | --- |
| Point, pulley, racetrack, Euler, add-drop or Sagnac | Ring width, bus widths, gaps, wrap angle or coupling length where measurable |
| Concentric test structure | Wall widths ordered from the outermost ring inward |
| MMI, MZI or ADC | Box dimensions, port pitch and tapers, cascaded stages, estimated arm imbalance or coupling geometry |
| Straight guide, taper or coupler | Width, length, tip geometry or grating pitch and duty cycle |
| DBR, CBG, DFB or FP | Period, chirp, modulation amplitude, mirror lengths and cavity length where available |

MaskMap uses geometry and some cell-name hints. It follows matched endpoints across cells. One connecting route between MMIs suggests a cascade, two independent routes suggest an interferometer. MMI ports count from bottom to top or left to right. Concentric groups are treated as test structures.

FSR uses a common group index (default 2.1) and the round-trip length. Length groups use a 3% tolerance. For FP cavities the estimated round trip is twice the clear cavity length plus both mirror lengths, assuming half-mirror penetration. Equal lengths indicate a symmetric pair. Amax is the amplitude of one sidewall. Chirp is estimated from the fitted phase. Very small chirps may appear uniform.

**Check critical dimensions in a layout editor.** Candidates can be wrong, especially with merged shapes, unusual rotations, multilayer paths or shared buses. The viewer processes one layer at a time, up to 25,000 shapes per layer, 32 million expanded vertices and 300,000 instances. During navigation a cached preview is replaced by the detailed drawing after motion stops.

## Inside the example

The example has 107 devices. Five staggered banks of resonators span different FSR ranges. Each channel has input and output tapers at opposite facets. Four-port ADC and MMI measurements, Bragg guides, FP cavities and straight references occupy separate rows. The [generator](demo.py) uses a fixed random seed and the generic GDSFactory PDK. It reads no design files. The example is for learning and software testing, with no foundry or optical validation.

## Build and test

Use Node.js 24 or newer. Run `node build.cjs` and `node test.cjs`. The distributable checks the synthetic GDS checksum before embedding it. An optional local GDS argument only changes the ignored `index.html`. To regenerate the example, install `gdsfactory==9.51.0` in a separate Python 3.12 environment and run `python demo.py`. The script checks physical connectivity in the exported GDS with KLayout. Verify any changed fixture before updating the checksum.

The maintainer defined the requirements and photonic test cases and supplied testing feedback. The implementation was generated with OpenAI Codex. Please use synthetic examples when reporting issues.
