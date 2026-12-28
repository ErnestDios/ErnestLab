# Look regression check

Checks that a change to the colour pipeline keeps the built-in looks the same.

```sh
pip install playwright pillow numpy && playwright install chromium
git show release/v0.1:index.html > /tmp/ref.html            # or any earlier version
python render.py /tmp/ref.html /tmp/ref                     # reference renders
python render.py ../../index.html /tmp/new                  # current version
python compare.py /tmp/ref /tmp/new                         # per-render diff in 8-bit levels
```

Renders: 9 presets × 3 images (in-app test still, `ramp.png`, `highkey.png`) × exposure 0 and +1 EV.
SwiftShader rendering is deterministic, so identical code gives zero difference.

**v0.1 → v0.2 result:** exposure 0 matches within 1–2 levels (max) for every preset. At +1 EV the
differences are intended: v0.1 clipped scene values above 1.0 before the film curve, v0.2 carries
them into the highlight roll-off.

**Optics moved before the film curve (v0.2):** looks change on purpose. Halation now glows against
darks instead of lifting bright areas, and bright scenes sit lower because nothing lifts the roll-off
shoulder afterwards. `Neutral (no look)` still matches within 4 levels.

**Emulsion grain (v0.3):** with grain set to 0, every preset matches v0.2 exactly (0 levels). With grain on,
the green layer (most of the luminance) matches v0.2's strength on neutral grey; red and blue follow
the layer multipliers.

**v0.4:** preset names changed (renders are named differently from v0.3 references) and the in-app test
still now draws its caption with the embedded IBM Plex font (before, headless renders used a fallback font),
so compare v0.4 against v0.4 references from here on.

**Grain relative to the frame (v0.5):** grain size now scales with the frame's short side (Size 1 = one
pixel at 3000 px), and the noise hash uses 24 bits (exact in float32 on every GPU). Grain patterns differ
from v0.4.1, so per-pixel diffs are large for looks with grain; Neutral is identical, mean shift is 0.00
and 16 px block means stay within 1 level for every look. For a 12 MP (3000 px short side) photo the grain
size and strength match v0.4.1; at 1080 px wide the grain no longer fades on bigger photos.

**Split into files (v0.8.1):** index.html now loads css/ and js/ (classic scripts, in order). The regression scripts
still take index.html and work the same, over file:// or HTTP. Verified on the split: all 108 renders byte-identical
to the single-file v0.8.0 (with the test still's caption font loaded in both: the single file drew it in a fallback
font, which bloom then spread). `curve_change_test.py index.html` passes.

**Scene-referred `.cube` export (v1.8):** the Display export is unchanged: for Neutral and Tungsten 500 every one of the
35,937 entries is identical to v1.7.3's. The log exports agree with it where both apply (sampling the Display cube at
sRGB(x) and a log cube at its encoding of x, greys 0.005 to 1.0 and five colours through the gamut matrices, on Tungsten
500): log2 within 0.9 levels, Cineon 0.4, LogC3 2.9, ACEScct 4.4, LogC4 6.7 (out of 255). What is left is the
33-point grid's interpolation: the wider a log curve's range, the coarser its grid (LogC4 the coarsest). A look that clips
hard at white (Neutral) shows more at 1.0, where the clip falls inside a log cell.

**Renders over http, and a smoke test (v1.8.1):** `render.py` now serves the app itself. Opened from `file://` the browser
refuses to fetch `stocks/`, so earlier runs rendered and compared the measured looks without their stock; it now stops if a
stock isn't loaded. v1.8.0 against v1.8.1, 8 looks (4 by eye, 4 measured), 48 renders: byte-identical.
`python smoke.py` drives the app the way GitHub Pages serves it and checks the bugs that have reached a release: the
isolated page starts its decoder workers (v1.7.3), and the v1.8.1 list (picking another image during a decode, clicks during
Export all, `.cube` without its stock, size estimate, file names, memory, graphics reset, the offline page). On v1.8.0 it
fails 10 of its 12 checks.

**Render cache (v1.9):** `python cache_check.py [edits] [seed]` makes random edits and compares the cached picture with a
full redraw after each one, on screen and in the exported floats, bit for bit: 0 mismatches in 460 edits (two seeds). Run it after
any change to `render()`, to what a control feeds, or to how a source texture is uploaded (every upload must bump `srcVer`).
A new look control that acts after the grain belongs in `LOOK_ONLY`; one that isn't listed is only slower, never wrong.
v1.9.0 against v1.8.1: 48 renders byte-identical; JPEG, PNG 8 / 16, WebP, TIFF, EXR and Cineon exports of two looks hold the
same picture data.

**Undo (v1.10):** `python undo_check.py [edits] [seed]` checks steps with a real mouse and keyboard, then makes random edits,
undoes them all and redoes them all: settings and exported floats must match at every step. Undo compares the whole state at the end
of a gesture (`histSnap` in js/16-history.js), so a new slider or menu is covered by itself; new per-image state outside `it.dev`
has to be added to `histSnap`, `histItems` and `histApply`.

**Sessions (v1.11):** `python session_check.py [folder with RAW files]` reloads, reopens, saves and opens sessions with JPEG, PNG, EXR,
DPX, a sequence, a clip (and RAWs): settings and exported floats must come back exactly, the originals byte for byte, and no
file may be copied into the browser's storage. Also: refused permission, moved files, a second tab, forced zip64, cut and
tampered files, a browser without file links. The disk is the browser's private file system, with the pickers and permission
answers faked, so try the real dialogs by hand in Chrome after changing them. New per-image state outside `it.dev` belongs in
`sessRec` and `sessGive` (js/17-session.js) as well as in the undo history; new `it.dev` keys need a line in `cleanDev` unless they
are in `DEV_PARAMS`. A change that older versions can't read raises `SESS_FORMAT`.

**Masks (v2.0):** `python mask_check.py` checks the shader against the maths, a full mask against the global controls, the brush's
incremental raster against a rebuild, crops, undo names, sessions and tampered files, a graphics reset, and drawing with a real
mouse, keys and touch; for the brush's Edges, that paint fills to a noisy edge and stops, that Development doesn't move it, and that a
stroke grown while painting equals a rebuilt one. `cache_check.py` includes random masks. An image without an active mask uses the old scene shader: its
renders are byte-identical to v1.11.
