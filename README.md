# Ernest Lab

*An Ernest Studios app.*

A browser app that gives digital stills a cinematographic film look: film-stock colour, halation, lens character and grain.

Everything runs locally in your browser with WebGL2. **Your images never leave your machine.** Ernest Lab uploads nothing, has no account, no analytics and no tracking, and loads nothing from other sites (fonts are embedded). The page is hosted on GitHub Pages.

> Status: working app for JPEG, PNG, WebP, OpenEXR, DPX, Cineon, camera RAW (DNG, CR2/CR3, NEF, ARW, RAF, RW2, ORF, PEF…), MP4 / MOV / WebM video (incl. ProRes, HEVC 10-bit, HDR, log) and image sequences, on desktop and phones.

## Examples

Left: the original. Right: Ernest Lab, exported at 2000 px and scaled down for this page. Built-in looks as they ship, unless the label says otherwise.

**CG, Tungsten 500:** measured Vision3 500T grain on Super 35, physical halation around the light source.
![Tears of Steel CG city, original vs Tungsten 500](docs/examples/ex_cg_city.jpg)

**Live action + CG, Daylight 250:** the same grain on the plate and the CG robot, so they sit together.
![Tears of Steel robot, original vs Daylight 250](docs/examples/ex_robot.jpg)

**Interior, Tungsten 500:**
![Tears of Steel interior, original vs Tungsten 500](docs/examples/ex_interior.jpg)

**Night, CineStill-style:** halation from the film base (no anti-halation backing), only around lights. Here pushed (Halation 1.5, Clipped light 6): an 8-bit file clips every neon tube at white, and *Clipped light* tells Ernest Lab how much brighter they really were. At 1:1, the red halos bleed over the blue tubes:
![Hong Kong night street, original vs Night 800T pushed](docs/examples/ex_night.jpg)
![Detail at 1:1, original vs Night 800T pushed](docs/examples/ex_night_detail.jpg)

**One portrait, six looks:** original, Portrait 400, Slide 100, Soft 500, B&W Tri-X, Bleach bypass.
![Portrait in six looks](docs/examples/ex_portrait_looks.jpg)

**An AI image, six looks:** Ernest Lab was made for CG and AI images; here a generated portrait in Portrait 400, Night 800T, Slide 100, Tungsten 500 and Bleach bypass.
![AI portrait in six looks](docs/examples/ex_ai_looks.jpg)

**One frame, five films and filters:** black & white computed from spectra. Unfiltered Tri-X; a red filter turns red lips and the red dress pale and smooths the skin; green and blue filters and red-blind orthochromatic film turn the same lips nearly black.
![AI portrait: Tri-X unfiltered, red, green, blue filters, orthochromatic](docs/examples/ex_ai_bw.jpg)

**Blacks that take grain:** grain follows exposure, so a pure-black background stays clean however strong the grain. Real negatives always get a little: fog from development (*Fog*, Development) and the veil a lens spreads over the frame (*Glare*, Lens). Shown at 1.75×.
![Black background: grain only, with Fog, with Glare](docs/examples/ex_ai_blacks.jpg)

**Black & white from spectra:** the same CG frame on Tri-X, unfiltered (Tri-X sees blue strongly, so the sky goes pale) and through a red #25 filter (blue sky darkens, clouds stand out), computed from Kodak's measured sensitivity and filter curves.
![Big Buck Bunny, original vs Tri-X vs Tri-X with red filter](docs/examples/ex_bw_filters.jpg)

**Printer lights on measured stocks:** a lab grades a print by changing how much red, green and blue light goes through the negative, in printer points (12 ≈ 1 stop). The negative never changes. Here, measured Vision3 500T printed on 2383, and Portra 400 on Endura paper, each timed neutral in the centre, ±6 points per light and ±12 of Print density around it (grain off to show colour). More of a light means less of that colour in the print: + Red cools, + Blue warms, + Green turns magenta.
![Printer lights on Vision3 500T printed on 2383](docs/examples/ex_printer_lights_500t.jpg)
![Printer lights on Portra 400 printed on Endura paper](docs/examples/ex_printer_lights_portra.jpg)

<sub>Images from Wikimedia Commons: *Tears of Steel* frames 00 1c, 05 6a and 04 3e, (CC) Blender Foundation | mango.blender.org, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) ([1](https://commons.wikimedia.org/wiki/File:Tears_of_Steel_frame_00_1c.jpg), [2](https://commons.wikimedia.org/wiki/File:Tears_of_Steel_frame_05_6a.jpg), [3](https://commons.wikimedia.org/wiki/File:Tears_of_Steel_frame_04_3e.jpg)) · *Hong Kong night street 2* by Wilfredor, [CC0](https://creativecommons.org/publicdomain/zero/1.0/) ([source](https://commons.wikimedia.org/wiki/File:Hong_Kong_night_street_2.jpg)) · *Woman in a headwrap in Quebec City* by Wilfredor, CC0 ([source](https://commons.wikimedia.org/wiki/File:Woman_in_a_headwrap_in_Quebec_City.jpg)) · *Big Buck Bunny*, (c) copyright Blender Foundation | peach.blender.org, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) ([source](https://commons.wikimedia.org/wiki/File:Bbb-splash.png)). AI-generated portrait: Ernest Dios Viaplana. Modified: film looks applied, cropped, split and labelled. The example images are under their own licences, not the MIT licence of the code.</sub>

**Clipped highlights on RAW (v1.7.1):** after white balance, plain clipping cuts every channel where the first one reaches white, so the channels white balance boosts lose up to about a stop at the top. Under a saturated stage light that flattens the colour. *Rebuild* (Development → Clipped highlights) keeps each channel's full range and rebuilds what clipped; shadows and mid-tones stay the same. Neutral look, same exposure, no grain.
![Clip vs Rebuild on a night CR2 under a blue stage light](docs/examples/ex_raw_highlights.jpg)

<sub>RAW file: `RAW_CANON_5DMARK2_PREPROD.CR2` from [rawsamples.ch](https://www.rawsamples.ch) (via rawpy's test set), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/); this comparison image is shared under the same licence.</sub>

## Use it

**Online:** open **https://ernestdios.github.io/ErnestLab/** in a recent Chrome, Edge, Firefox or Safari.

**Install it as an app (optional):** in Chrome or Edge use the **Install** button in the address bar; on iPhone or Android use **Share → Add to Home Screen**. Ernest Lab then opens in its own window with its own icon and **works offline**. It updates itself when a new version is published.

**Offline download:** download **Source code (zip)** from the latest release, unzip it and open `index.html`. No build step, no install, no dependencies; fonts included.

Drop images on the window, pick a format and a film look, adjust, and export or share.

## Features

**OpenEXR:** CG renders straight from Blender, Nuke, Houdini or Maya, decoded in the browser with the three.js EXR loader (loaded only when you open an EXR): half and float, scanline and tiled, every common compression (ZIP, ZIPS, PIZ, PXR24, RLE, B44/B44A, DWAA/DWAB). The **input colour space** comes from the file (`chromaticities`, or the ACES container flag) or you pick it: Linear Rec.709 / sRGB (Blender's default, assumed when the file says nothing), ACEScg, ACES2065-1, Linear P3-D65, Linear Rec.2020; a 3×3 matrix on the GPU brings it into the working space, nothing clipped. **Multi-layer** files (Blender `ViewLayer.Combined`, Nuke layers) open on the beauty layer, with a Layer menu for the others. Alpha is ignored on purpose: EXR colour is premultiplied, already over black, so nothing is divided by alpha (the reason Resolve can blow out EXR highlights when Alpha Mode is wrong). Renders keep their real headroom: a lamp at +8 stops drives physical halation by its true brightness, no *Clipped light* guess needed. Default profile **Scene (soft shoulder)** holds about +6.5 stops over mid grey before white; NaN / Inf pixels are zeroed.

**DPX, Cineon and image sequences:** film scans and VFX plates in DPX (8 / 10 / 12 / 16-bit and float, both byte orders, filled or packed) and Cineon are read by Ernest Lab's own reader (`dpx/`) and linearised on the GPU: Cineon printing density for log scans (Kodak's black 95 / white 685, as in Nuke), linear or video from the header, or a camera log curve. Numbered frames (EXR, DPX, Cineon, PNG), added together or dropped as a folder, become one clip that plays, scrubs and exports to MP4 with per-frame grain.

**RAW:** camera RAW files are developed in the browser with [LibRaw](https://www.libraw.org) (WebAssembly, loaded only when you open a RAW): camera white balance, linear Rec.709/sRGB primaries, 16-bit, straight into the scene-linear working space. **Clipped highlights** (Development, per image): *Clip* as before, or *Blend* / *Rebuild* (LibRaw's highlight modes 2 and 5), which keep every channel's full range, up to about a stop more at the top for saturated lights, skies and skin, with shadows and mid-tones lined up to match. Base exposure is matched to the camera's own embedded preview, so a RAW opens as bright as the camera rendered it. Highlights above the old 8-bit ceiling roll off through the film curve.

**Development** (per image, before the film): format crop (film & photo: Original, 1:1, 5:4, 4:3, 3:2, 1.66, 16:9, 1.85, 2:1, 2.20, 2.39, landscape/portrait; social: 1:1, 4:5, 3:4, 9:16, 16:9, 1.91, 2:3; reframe; a hint shows which platforms will show the export without further cropping) applied before the lens, so vignette, edge softness and aberration follow the new frame; **white balance** (Temperature, Tint, same scale as the look's, brightness kept) to fix one photo's colour cast or a wrong camera setting; a **profile**: a tone curve in stops around mid grey, drawn over the photo's histogram (RAW default: *Camera-like*, matched to the contrast of the camera's own embedded JPEG; *Flat*; or your own curve, saved and moved between devices as `.json`); then shadows, midtones and highlights in stops around mid grey. All in linear light, and the tone tools on luminance so colours don't shift. Prepares each photo (pull hot highlights, open crushed shadows) before the film stock; changing the look doesn't touch it, and "Apply to all stills" copies it across a batch.

**Video:** MP4 / MOV / WebM clips (made with CG and AI video in mind) get the same look: play and scrub with live grain that changes every frame, then export H.264 MP4 at full resolution with the original sound, rendered frame by frame in the browser via WebCodecs and [Mediabunny](https://mediabunny.dev) (MPL-2.0, `video/`). **ProRes** (422 Proxy to 4444 XQ, with alpha) is decoded in the browser by Mediabunny's ProRes decoder (TurboRes, WebAssembly). **10-bit and HDR** clips (HEVC Main 10, iPhone HLG, VP9 / AV1 10-bit, ProRes) are decoded frame by frame so every bit reaches the film, and HLG / PQ become scene light from the file's tags. **Log** footage (Apple Log, Sony S-Log3, ARRI LogC3 / LogC4) is linearised with the manufacturers' published curves and gamuts, chosen in Development → Input colour. Plain 8-bit clips keep the browser's own player.

**Measured film stocks (v1.4):** 41 real films computed from manufacturers' datasheets with [spectral_film_lut](https://github.com/JanLohse/spectral_film_lut) by Jan Lohse (MIT): photo negatives printed on RA-4 paper (Portra 160 / 400 / 800 and 800 pushed, Ektar 100, Gold 200, UltraMax 400, Vericolor III, Fuji Pro 160S / 400H, Superia X-Tra 400, Reala, C200, Natura 1600, Agfa Vista 100, Aerocolor IV); motion picture negatives on the print stock of their time (Eastman Color 5248 and 5250 on 5381, 5247 II on 5383, 5293 on 5384, EXR 5248 on 5386, Vision 5277, Vision3 50D / 250D / 200T / 500T and Verita 200D on 2383, 500T on 2393 Premier, Eterna 500 and Eterna Vivid on 3513DI); slides and instant film (Velvia 50, also on Ilfochrome, Provia 100F, Kodachrome 64, Ektachrome 100D, Instax, FP-100C); and black & white (Tri-X on Polymax paper, normal and long development, Double-X 5222 on 2302). Each pair is baked to a 33³ LUT over a log shaper (`stocks/`, loaded on demand), applied to scene-linear light after the optics and grain (Contrast, Roll-off and the per-channel gammas tweak its output and are exact identities at zero). **Printer lights (v1.5):** printed stocks are split at the print's exposure, so Print density and Red / Green / Blue printer points (1 point = 0.025 log H) time the print exactly as the spectral model re-times it, crosstalk between layers included; B&W prints have one light, with the stock's own datasheet granularity as measured grain. The app reproduces the spectral model to about 1 code value on average. **Emulated printer lights (v1.6):** with no stock, the same controls work on the by-eye curve, marked *Emulated*: each light scales its layer's scene-linear exposure just before the curve by 2^(−0.14·points). 0.14 stop per point is the average over the 34 printed negatives in the library (theory with a negative gamma of 0.6: 0.139), and leaving out the dye-band crosstalk, which the emulation does, changes a measured print by under 1 code on average up to ±12 points, about 2 at Blue ±24 (4 on the worst stock), where blue printer light also reaches the green layer. How it's made: [`tools/stocks`](tools/stocks/README.md).

**Black & white:** a B&W lab computed from spectra: the film's measured spectral sensitivity (Kodak Tri-X 400 and Double-X 5222 datasheets; orthochromatic, blue-sensitive and extended red modelled from emulsion chemistry; infrared-like and digital luminance) times a measured Wratten filter (#8, #15, #21, #25, #29, #58, #47), integrated over the spectrum. Each filter's cost in stops comes out of the same sum (Tri-X within ~0.15 stop of Kodak's published factors) and is compensated so mid grey stays put; filters that block everything a film sees are greyed out. Silver grain, neutral halation, selenium and sepia toning looks.

**Looks:** eighteen presets: Neutral (the default: no look until you pick one), eight B&W looks (Tri-X, HP5 pushed, FP4, red-filter landscape, orthochromatic silent-era, infrared-like, selenium and sepia prints), Warm Muted, Cold Muted, Bleach bypass, and six film-stock looks named after the stocks that inspired them (Daylight 250, Tungsten 500, Soft 500, Portrait 400, Night 800T, Slide 100), with a look-strength slider. Save your own looks in the browser, move them between machines as `.json` (Settings JSON, **Load look…**, or drop a `.json` on the image).

**Grade** (display-referred, sRGB in): exposure, temperature, tint, S-curve contrast, highlight roll-off, black lift, white crush, per-channel gamma, saturation, shadow/highlight split toning, **colour wheels** (Shadows, Midtones, Highlights and Print, on the tint, gamma and printer-light controls), **hue curves** (hue vs hue and hue vs saturation over eight colour points, luminance kept), a **channel mixer** in scene light (with Keep brightness), and an external 3D `.cube` LUT with a mix control.

**Halation & bloom:** physical by default in the film looks: light reflected back by the film base into the bottom (red) layer, sized in millimetres on film (base thickness → halo radius ≈ 1.8 × thickness), as a fraction of light (≈10 % without an anti-halation backing, under 1 % with one), with no threshold; bloom as energy-conserving scatter. 8-bit files clip lights at white, so *Clipped light* restores a chosen number of stops there for halation and bloom. The earlier threshold model stays available (Model: By eye).

**Lens:** radial chromatic aberration; **edge softness**: the blur radius grows towards the corners with the square of the distance, like a real lens's field curvature, sized as a share of the frame; vignette (amount, size, feather); and **Glare**: the veil a real lens and camera body spread evenly over the frame, as a % of the frame's average light and in its colour (a bright day veils more than a night shot; a tungsten interior veils warm). Added before grain, so blacks carry grain. Its per-image partner is **Fog** in Development: the density every developed negative has with no light, a plain offset (the tone sliders multiply, so they can't lift true black).

**Grain:** emulsion grain with three layers (the red, green and blue colour records), each with its own amount, size and clumping. Each layer's grain follows that layer's own exposure and sits in the negative, before the film curve, so the curve shapes it. Master controls: amount, size relative to the frame (like film: the same grain on a 12 MP or a 50 MP photo, and it survives resizing for social media; Size 1 = one pixel on a 3000 px short side), colour grain (how independent the layers are), midtone bias, clumping, shadow grain, seed. A grain-stock picker sets the masters and the layers, independent of the colour look. **Measured stocks** (Vision3 50D, 250D, 500T on Super 35 / Super 16, 5219 at EI 800, Ektachrome 100D on 35mm / Super 8, Tri-X, Double-X) take amount, per-layer balance and how grain changes with tone from Kodak's datasheet RMS granularity, and hit it at any resolution on their own gauge (Amount 1 = as measured); change the **Gauge** to move an emulsion to another film format. The rest are set by eye.

**Masks** (per image): local corrections with linear and radial gradients, a brush, luminance and colour ranges, combined by add / subtract / intersect. Exposure, contrast, highlights, shadows, temperature, tint, saturation and hue, applied in scene light after Development and before the look, the lens, the grain and the film: a lamp made brighter gets more halation, and grain follows the new exposure. Shapes live in the image's own coordinates, so crops don't move them; ranges read the developed image, so the look doesn't either. The brush has an optional Edges setting, kept with each stroke: paint stops where the picture differs from what is under the middle of the brush. It reads the file's own light, so no slider moves a painted edge. Not part of the look or the `.cube`; still on video.

**Session:** Development, look and where the files are on the disk are remembered in the browser; the files are never copied. Coming back, it asks whether to go on or start clean. Going back to the files needs Chrome or Edge on a computer; elsewhere the settings return when the same files are added again. **Find files** relinks moved files. **Save session** writes one `.ernestlab` file: a plain zip with the untouched originals and `session.json`, which opens on any device.

**Workflow:** undo and redo for every change to the look and Development (Ctrl / ⌘ Z, with Shift to redo); a built-in guide (the ? next to the title, or the ? key); on/off switch on every section (Development, Exposure & balance, Film curve, Colour, Halation & bloom, Lens, Grain) to compare with and without it; what you see is what you export. Batch drag-and-drop, film strip, click to flip original/film, hold Space to peek, channel view (R, G, B, L keys or the header switch; same key again for RGB; works with the before/after split), before/after split, Fit/100%, resizable panel, double-click a value to reset it, Clear session. On phones: photo pinned on top, controls in tabs (Develop, Look, Colour, Effects, Grain, Export), ⋯ menu, tap to flip, hold to peek, pinch to zoom, tap a value to reset.

**Output:**
- Export the current still at full resolution: JPEG 95, PNG 8 / 16-bit, TIFF 16-bit, DPX 10 / 16-bit, Cineon 10-bit log, OpenEXR (half, linear, ZIP) or the same type as the source (RAW → TIFF 16). High-bit formats are read back from the GPU as floats. Every format holds the finished, display-referred picture; EXR stores it linear Rec.709 (view with a plain sRGB view), Cineon as printing density.
- Export all stills and image sequences (frames keep their names and numbers, e.g. `shot_v001.1001.dpx`) as one zip or, in Chrome / Edge, straight into a folder, with the look's `look.json`. Names that would clash get the source type added.
- **Share…** hands the finished image to your device's share menu (on phones: Instagram, WhatsApp, TikTok, Messages…), and **Copy image** puts it on the clipboard for pasting into web composers. Nothing is uploaded by Ernest Lab; each button appears only where the browser supports it.
- Export the look's colour part as a 33-point `.cube` LUT, out to Rec.709/sRGB display, for the input you choose (v1.8): **Display** (Rec.709/sRGB display values, applied after an output transform, as before) or scene light in a log encoding, applied where the output transform would be, like a print-emulation LUT, so the film curve sees the real highlights: **ACEScct** (AP1), **ARRI LogC3** (AWG3, EI 800), **ARRI LogC4** (AWG4), **Cineon** (printing density, Rec.709 primaries) or **Ernest Lab log2** (Rec.709 primaries, −9 to +7 stops around mid grey, the stocks' own shaper; for Ernest Lab for Unreal). Each grid point is decoded as Ernest Lab reads that footage, then the look runs as on an image; code values are full range. The input is in the file name, in a `# ErnestLab-input:` comment line and in the zip's `look.json` (`cubeInput`). Development is never in it: the `.cube` is the look only. Grain, halation, aberration, softness and vignette are spatial and stay in Ernest Lab.

## How it works

Single page, WebGL2:

1. **Input transform** to a scene-linear working space (linear Rec.709/sRGB primaries, unbounded). 8-bit images are linearised with the sRGB curve.
2. **Development, then scene-linear operations:** per-image white balance (Temperature, Tint), profile curve and shadows / midtones / highlights (three monotonic operators on luminance, so tones never invert), then exposure, white balance and the channel mixer, with no clipping.
3. **Optics and emulsion, in scene-linear** (comp order, before the grade): chromatic aberration, edge softness, halation and bloom from a blur pyramid (½, ¼, ⅛), vignette, then per-layer grain added in a log-like encoding (close to density), or for measured stocks as an exposure wobble in stops following the datasheet. Physical halation and bloom use their own pyramid sized in millimetres on film.
4. **Look encoding:** an extended sRGB curve that keeps values above 1.0, so bright highlights reach the film curve and highlight roll-off instead of being clipped.
5. **Film look:** per-channel gamma, S-curve, roll-off, black lift / white crush, hue curves (chroma turned and scaled in the plane of constant Rec.709 luminance), saturation, split toning, external LUT → display.

Intermediate images are RGBA16F when `EXT_color_buffer_float` is available.
The `.cube` export renders the grade shader over an identity 33³ texture and reads it back. Zips are written in-page (store-only, CRC32); PNG 16, TIFF, DPX, Cineon and OpenEXR (ZIP-compressed, via the browser's CompressionStream) are written by Ernest Lab's own encoders in `js/08-formats.js`.

## Film stock names

Preset names refer to the film stocks that inspired them. Ernest Lab is not affiliated with or endorsed by Kodak, Fujifilm, Ilford, CineStill or any other manufacturer. The presets are original approximations, not measured profiles.

## License

[MIT](LICENSE) © 2026 Ernest Dios Viaplana. Interface fonts: IBM Plex, [SIL Open Font License 1.1](licenses/IBM-Plex-OFL.txt).

The fallback JPEG encoder in `jpeg/` (used only when a phone browser can't encode a large export itself) is jpeg-js 0.4.4's encoder ([BSD-3-Clause](licenses/jpeg-js.txt)), unmodified. Video I/O in [`video/`](video/README.md) is Mediabunny 1.66 ([MPL-2.0](licenses/Mediabunny-MPL-2.0.txt)) and its ProRes decoder with TurboRes ([MPL-2.0](licenses/TurboRes-MPL-2.0.txt)), unmodified. The RAW decoder in [`raw/`](raw/README.md) is a separate, replaceable module: LibRaw 0.22.1 ([LGPL-2.1 or CDDL-1.0](licenses/LibRaw/)) with Little CMS 2.19.1 ([MIT](licenses/LittleCMS-MIT.txt)), built by [libraw-wasm](https://github.com/ybouane/LibRaw-Wasm) (ISC).

If Ernest Lab is useful to you, you can [buy me a coffee](https://buymeacoffee.com/ernestdios) ☕

## Project structure

Plain files, no build step: GitHub Pages serves them as they are, and you can edit any of them right on GitHub.

```
index.html            markup only (panel, guide, About); loads the files below in order
css/fonts.css         IBM Plex, embedded (OFL)
css/app.css           all styles: desktop first, then the phone layout (body.m)
js/00-config.js       version, support link, PWA registration, About
js/01-development.js  per-image development: formats, crop, tone sliders, the Development section
js/02-profiles.js     profile / tone-curve engine, camera-like fit, camera saturation, histograms
js/03-measured.js     GENERATED from datasheets (tools/spectral): B&W weights, grain granularity, noise statistics
js/03-stocks.js       GENERATED (tools/stocks): measured film stocks, their grain and presets; LUTs in ./stocks/
js/03-params.js       look parameters, B&W films and filters, grain stocks, presets
js/04-panel.js        DOM helpers, the control panel: sections, sliders, switches, virtual sliders
js/04-colour.js       colour wheels, hue-curve editor, channel mixer panel
js/05-gl.js           WebGL: shaders, render targets, the render pipeline, viewer and zoom, scheduling
js/06-images.js       the source image: upload, loading files, select / remove, the strip, the test still
js/07-raw.js          RAW decoding (LibRaw in ./raw/)
js/07-exr.js          OpenEXR: decoding (three.js EXRLoader in ./exr/), input colour spaces, layers
js/07-dpx.js          DPX / Cineon stills (reader in ./dpx/), scan input colour, decoder worker pool
js/05-masks.js        masks: data, shaders, brush raster
js/14-masks.js        masks: panel, handles on the picture, painting
js/16-history.js      undo and redo
js/17-session.js      the session: kept in the browser, saved to / opened from a .ernestlab file
js/08-encode.js       the file encoders (PNG 16, TIFF 16, DPX, Cineon, OpenEXR); also runs as a worker
js/08-formats.js      export formats (PNG 16, TIFF 16, DPX, Cineon, OpenEXR, same as source), names, folder / zip output
js/08-output.js       export, LUT in / out, looks and JSON, share / copy, clear session
js/09-view.js         viewer interactions, channels, before / after, resizable panel
js/10-boot.js         panel start-up, install button, guide
js/11-curve-editor.js profile UI and the curve editor
js/12-video.js        video preview and MP4 export (Mediabunny in ./video/)
js/12-vdec.js         ProRes, 10-bit, HDR and log video: decoding, Y'CbCr → R'G'B', input colour
js/12-seq.js          image sequences (EXR / DPX / Cineon / PNG) as clips: grouping, player, MP4 export, folder drop
js/13-help.js         the ? section help cards
js/14-report.js       Report a problem (pre-filled GitHub issue)
js/15-phone.js        phone layout, gestures, the ... menu; its last lines start the app
raw/  exr/  video/    third-party decoders, loaded only when needed (see their READMEs)
dpx/                  Ernest Lab's own DPX / Cineon reader (worker), loaded only when needed
sw.js                 offline support: page, scripts and styles network-first, cached for offline
tools/                regression renders and tests, version bump
tools/spectral/       how the measured numbers are made: sources, method, checks (see its README)
tools/stocks/         how the measured film stocks are baked from spectral_film_lut (see its README)
```

The scripts are classic scripts (not ES modules) sharing one global scope, so the app also runs straight from a
downloaded folder (`file://`), except for the measured film stocks, which need a web address. Load order matters: a file can use anything defined in the files before it at load
time, and anything at all inside functions that run later.

**Releasing:** `python3 tools/bump_version.py X.Y.Z` sets the version in `js/00-config.js`, the service-worker cache
in `sw.js`, and the `?v=` suffix on every stylesheet and script in `index.html` (so browsers never mix an old script
with a new page). Before merging, run `tools/regression/render.py` + `compare.py` and
`tools/regression/curve_change_test.py index.html`.
