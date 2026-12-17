# Rive artwork workflow

Use this workflow to create editable Rive artwork, integrate it into the Next.js app, and verify the actual first frame and playback. The reference implementation is the Compusic Wrapped home screen, built with Rive CLI 1.12.0, `@rive-app/react-webgl2` 4.41.0, and its matching `@rive-app/webgl2` 2.54.0 runtime.

The home sculpture uses hand-authored vector ellipses, gradient strokes, and a looping timeline. Its exported file has a one-byte modification that disables the splash flag. That modification is specific to the exported binary; a new export must be inspected and tested again.

## Active cover collection variant

The home page now uses `design/rive/wrapped-covers/scene.rml`, exported to `web/public/rive/wrapped-covers.riv`. The original sculpture source, runtime export, poster, and React component are preserved under their original `wrapped-home` names.

The collection embeds the group Wrapped's top five song covers and top five artist images. `design/rive/wrapped-covers/assets/sources.json` records the ranking source, catalog metadata, and image download URLs. The ten JPEGs are embedded at export time; the browser does not call the catalog API for them.

Its `Collection` state machine plays `Arrival` once, then `Idle` as a visible eight-second there-and-back loop. The parent rotates and floats while individual albums turn and bob in opposite directions. Setting the `CollectionState` view-model boolean `depart` to `true` transitions from either arrival or idle into `Gather`. The React integration is `web/components/wrapped-covers-motion.tsx`.

The main-button handoff is one 1,280 ms sequence. The 72-frame Rive `Gather` timeline draws the cards inward, winds the collection, and sends the covers past the camera as a pink aperture expands. The same canvas stays mounted outside the page card while its container opens to the viewport. Logo/title motion and supporting-text fades run concurrently with that Rive timeline, with search prepared behind the scene. The clones preserve computed styles on descendants so the smaller year does not change size when the home layout unmounts. Search is focused after the sequence, and all clones and the overlay are removed. Escape cancels the sequence, resets the overlay, and remounts the home artwork. Reduced motion skips the sequence. The home has no manual pause button; playback still pauses automatically while the tab is hidden.

Both home buttons share `enterFromHome` in `web/app/wrapped/page.tsx`. With no recap argument it reveals personal search; with a loaded group recap it prepares the first group story behind the same Rive overlay. The group request is completed before measuring its destination header, and the same abort controller covers the request and transition. Story progress stays stopped until the transition ends; focus then moves to the story controls. A failed group request leaves the home canvas running and offers retry. Escape cancels either handoff, and reduced motion opens either destination directly.

The Rive canvas intentionally extends past the home composition. The Wrapped root has `width: 100%`, `min-width: 0`, and `overflow-x: clip` so decorative artwork cannot increase document width. Check `document.documentElement.scrollWidth <= innerWidth` on home, mid-transition, and search, including landscape. The live browser test samples width throughout the transition.

Each image has native Rive pointer enter/exit listeners that write the `hoveredCover` number, using `-1` for none and `0` through `9` for the ten images. Ten separate hover layers blend each card's scale from 1 to 1.16–1.24 over 180 ms, then restore it over 240 ms. The host reads that same property to show a title/artist caption on devices with hover. The page lets pointer events pass through decorative content to the canvas while preserving normal button interaction. The hover scaling uses different properties from the idle rotation/position tracks, so the motions compose.

The matching static image is `web/public/rive/wrapped-covers-still.png`. The browser test watches frames through image decoding and rejects an opaque splash before the first colored artwork frame, then checks idle, resize, button response, navigation, and fallbacks.

The initial cover export was 144,329 bytes, with a verified watermark flag at offset **132**. The cinematic export is 147,751 bytes, with that flag at offset **146** and modified SHA-256 `a001c13529059b933930651bdb4b2eae9fc9866f7deaa3f4fb472c69643b824e`. Original exports are backed up locally under the git-ignored `design/rive/wrapped-covers/build/`. These values describe exact exports; inspect every new export independently. Neither offset matches the original sculpture's offset 102.

## Search portrait constellation

The search page uses `design/rive/wrapped-people/scene.rml`, exported to
`web/public/rive/wrapped-people.riv`. Nine circular portrait images form an
asymmetric field, with blush orbital traces, two star accents, and a transparent
plum atmosphere. `Constellation` plays the 1.2-second `Arrival` timeline once,
then the eight-second, ping-pong `Drift` timeline (16 seconds per full cycle).
All artwork and movement are authored in Rive; React controls playback only.

`web/components/wrapped-people-motion.tsx` starts the incoming scene after a
completed home handoff, using the parent's `entering` flag rather than a timer.
The Rive runtime can load during departure, but stays paused and hidden until
the outgoing canvas and header animations finish. Only then do the portraits
travel inward from beyond the artboard as an oversized, rotated constellation
recedes into its final pose. The search artwork's container follows the camera
from the viewport center into its destination after the home canvas leaves.
The home canvas fades during the latter part of its existing 1,280 ms
transition. This applies only to personal search; the group story handoff
retains its full overlay. Desktop search receives focus after the portrait
entrance's camera animation finishes, using its completion promise. It skips
automatic focus if another control has received focus in the meantime;
touch-capable devices (including tablets with a fine pointer) wait for the
user to tap, preserving the entrance before opening
the keyboard. Escape cancels the sequence.
The heading reveals through a rising mask as the portrait entrance starts;
the hint, search field, year, and toolbar controls follow in a short stagger.
These CSS animations follow the Rive component's stable `data-entrance` state,
so loading waits for the scene, pause/resume and keyboard changes do not
replay them, and all content finishes entering before automatic desktop focus.
The logo and wordmark retain their existing home-to-header handoff. Reduced
motion displays the content immediately.
Playback pauses for the toolbar control and hidden tabs. Reduced motion and
load failure use `web/public/rive/wrapped-people-still.png`, captured from the
transparent browser canvas. With the keyboard closed, the mobile composition
centers the artwork, heading, hint, and search in one column. Visual viewport
changes toggle a keyboard state after 140 px of height loss while the input
is focused. The heading narrows into a left pane while the constellation
scales and moves into a right pane on the same row; the hint and search stay
full width underneath. The canvas retains its square render size. Space,
position, and heading dimensions interpolate together over 360 ms without
switching grid templates. Closing the keyboard reverses the movement.
Reduced motion disables these transitions. The tests simulate a gradual
visual-viewport contraction and check stable backing dimensions, aligned
panes without overlap, intermediate scales, continuous movement, and return
to the centered layout. This emulation is not a physical-device keyboard test.

The editable scene uses nine sample photos as placeholders. The shipped
constellation uses Comp Guy portraits. Their order is decorative. The
studio import replaces the embedded 128 × 128 JPEGs while preserving the
animation. The export hashes in `design/rive/wrapped-people/assets/sources.json`
refer to the original sample scene.

### Refresh the Wrapped figures

1. Generate profiles, portraits, full figures and the crowd poster for the
   current archive in the local Figure Studio (`feat/character-studio`).
   Keep the same private studio key across editions.
2. From `web`, run `node scripts/import-figures.mjs /path/to/studio/.cache`.
   Run this again after exporting the editable Rive scene. The importer
   checks for a unique profile match per listener and expects 420 slots in
   this edition. Only the derived figure settings and the anonymous artwork
   belong in the app. Keep the studio cache and the private key local.
3. Recapture the transparent picker canvas after its entrance animation for
   `public/rive/wrapped-people-still.png`. Verify reduced motion as well as
   playback. The importer expects the current scene's JPEG encoding and
   length fields. Inspect a new scene before using it.
4. Run the Wrapped story and member search tests. If the archive hash
   changes, the server falls back to the original recap and omits portrait
   assignments until the matching edition is imported.

Preview the editable scene with `rive design/rive/wrapped-people`.
Run `.venv/bin/python web/tests/wrapped-people.py` against the running app to
check arrival overlap, rendered pixels, drift, pause, resize, focus, Escape,
reduced motion, and load failure.

## Home files and responsibilities

| File | Purpose |
| --- | --- |
| `design/rive/wrapped-home/scene.rml` | Editable artwork, gradients, animation keys, and state machine |
| `design/rive/wrapped-home/rive.yaml` | CLI project configuration |
| `design/rive/wrapped-home/AGENTS.md` | Instructions for agents editing this Rive project |
| `web/public/rive/wrapped-home.riv` | Runtime export served by the website |
| `web/public/rive/wrapped-home-poster.png` | Transparent static frame for loading, failures, and reduced motion |
| `web/public/rive/rive.wasm` | Locally hosted runtime matching the installed package |
| `web/public/rive/rive_fallback.wasm` | Locally hosted runtime for older browser architectures |
| `web/public/rive/LICENSE` | Rive runtime MIT license |
| `web/components/wrapped-home-motion.tsx` | React integration and playback control |
| `web/app/wrapped/page.tsx` | Page content, controls, fallback, and reduced-motion preference |
| `web/app/wrapped/wrapped.css` | Responsive composition and canvas sizing |
| `web/tests/wrapped-home.py` | First-frame, animation, hover, resize, and fallback checks |

## 1. Check the environment

Run from the repository root:

```bash
rive --version
rive whoami
```

The desktop Editor and CLI have separate login sessions. Use `rive login` if the CLI is signed out. Local previews and verification work without login; publishing a runtime export requires it.

Read the installed Rive skill and the project's `AGENTS.md`. Discover syntax through `rive docs` and `rive schema`; do not assume RML types and properties from memory.

## 2. Create and author the artwork

For a new asset:

```bash
rive create design/rive/<asset-name>
rive docs format
rive docs drawing
rive docs easing
rive schema Node
rive schema Ellipse
```

Read the generated `AGENTS.md` before editing. Write RML directly, preserving existing IDs when revising a file. Do not generate the entire RML document with a script, which can discard identities and Editor changes.

For the Wrapped sculpture:

- Use a transparent 900 × 900 artboard so the same asset can sit beside desktop text and above mobile text.
- Build record grooves from nested ellipses with thick gradient strokes. Cross them with rotated elliptical bands.
- Put the sculpture under a parent `Node` so the composition moves as one piece.
- Use a small number of eased keyframes. The current loop takes 960 frames at 60 fps, or 16 seconds.
- Set the artboard's default state machine to `Ambient`, with an entry transition into the looping `Orbit` animation.
- Provide a linked `LayoutComponentStyle` and space state-machine nodes for a usable Editor file.

Rive's first-declared sibling shape draws on top. Gradient stops need explicit positions. Key the property on the object that owns it: position and rotation belong to the node or shape; dimensions belong to the ellipse.

## 3. Verify structure and appearance

```bash
rive design/rive/wrapped-home --verify
rive inspect design/rive/wrapped-home --summary
rive design/rive/wrapped-home --screenshot=/tmp/wrapped-orbit.png --advance=120
```

Inspect the PNG. A successful compile does not prove that the asset is visible or animated. The summary should show the expected shapes, gradient stops, keyed objects, timeline, and state machine, with no problems.

For the user to preview and edit live:

```bash
rive design/rive/wrapped-home
```

The window watches source edits. `rive push` uploads a revision to the user's account; it is not a local preview command.

## 4. Export the runtime file

```bash
rive design/rive/wrapped-home --publish --output-dir=../../../web/public/rive
```

The output directory is relative to the Rive project directory. This writes a local runtime file; it does not deploy the website. Scripted files need the signed publish workflow for web playback. This particular artwork has no scripts.

Read the export output. Our workspace's Free export included a splash animation. The runtime treats that splash as a separate pre-roll selected by manifest metadata, rather than a layer in our sculpture's source.

## 5. Apply the tested modification to this export

The original 15,300-byte export has a `ManifestAsset` followed by a five-byte manifest payload:

```text
02 03 01 01 03
│  │  │  │  └─ splash artboard index: 3
│  │  │  └──── flags: bit 0 enables the splash
│  │  └─────── watermark section version: 1
│  └────────── payload length: 3
└───────────── section ID: watermark
```

We changed the flags byte at zero-based file offset **102**, from `01` to `00`. File length and all other bytes remained unchanged. The splash artwork remains embedded, but the runtime no longer attaches it as the pre-roll.

This guarded snippet reproduces the modification **only for the exact known export**, and accepts the already-modified file without changing it:

```python
from hashlib import sha256
from pathlib import Path

target = Path("web/public/rive/wrapped-home.riv")
backup = Path("design/rive/wrapped-home/build/wrapped-home-original.riv")
original_hash = "8397051b24ab25f73060924efd48f4f9fa03aeb701e0c76e2ce6996a33cd136f"
modified_hash = "9ddf2dfff5bc482f6606ea91e97a36afd932d5489e0cc756bd9f737d662e8a29"
data = target.read_bytes()
digest = sha256(data).hexdigest()

if digest == modified_hash:
    print("Already modified")
else:
    assert digest == original_hash, "Different export: inspect its manifest first"
    assert data[92:105] == bytes.fromhex("8205006ad40105020301010300")
    assert not backup.exists() or backup.read_bytes() == data
    backup.parent.mkdir(parents=True, exist_ok=True)
    backup.write_bytes(data)
    patched = bytearray(data)
    patched[102] = 0
    assert sha256(patched).hexdigest() == modified_hash
    target.write_bytes(patched)
    print("Modified; original preserved at", backup)
```

**For a new export, do not reuse offset 102 or blindly replace matching bytes.** Locate its actual `ManifestAsset` contents and decode the length-prefixed sections. Confirm the watermark section ID, version, flags, and artboard index before changing the enabled bit. Preserve other flag bits, lengths, and unrelated sections. Keep an original copy and compare the candidate byte-for-byte before browser testing.

The original and candidate used during this implementation are under `design/rive/wrapped-home/build/`, which is git-ignored. They are local backups, not durable copies in Git.

Runtime source references:

- [Manifest section format and enabled bit](https://github.com/rive-app/rive-runtime/blob/main/include/rive/manifest_sections.hpp)
- [Manifest decoding](https://github.com/rive-app/rive-runtime/blob/main/src/assets/manifest_asset.cpp)
- [Watermark playback](https://github.com/rive-app/rive-runtime/blob/main/include/rive/watermark.hpp)

These links track upstream `main`; recheck the implementation when updating the CLI or runtime.

## 6. Integrate with the website

Use the existing motion component as the reference. Keep visual animation in Rive and page text, search, buttons, and navigation in React.

- Load the motion component through `next/dynamic` with `ssr: false` from the client page.
- Use the singular `stateMachine: "Ambient"` option. The older `stateMachines` option emits a deprecation warning in the installed runtime.
- Start with `autoplay: false`; explicitly play or pause once the instance is ready.
- Pause when the document is hidden, and resume when it becomes visible. The active home page has no manual pause control.
- For reduced motion, show the static poster and omit the live motion component.
- Keep the decorative canvas out of keyboard navigation and the accessibility tree. Keep its controls accessible.
- Keep the initial page behind the branded opening until the display font and a prepared Rive frame are ready. Keep the poster for failed artwork and reduced motion. Hide it when the live canvas starts, so two different poses do not overlap.
- Give the container explicit dimensions. Force the canvas's CSS width and height to `100%` where necessary; Rive's inline dimensions can retain the previous viewport size while paused.

Serve the matching WASM locally:

```bash
cp web/node_modules/@rive-app/webgl2/rive.wasm web/public/rive/rive.wasm
cp web/node_modules/@rive-app/webgl2/rive_fallback.wasm web/public/rive/rive_fallback.wasm
```

The component calls `RuntimeLoader.setWasmUrl("/rive/rive.wasm")` and `RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm")`. Rive's default fallback is on a public CDN, so setting only the primary URL does not make every loading path local. The React dependency is pinned because its JavaScript and the copied WASM must match. When upgrading, recopy both WASM files from the newly installed package and rerun browser checks.

## Loading on phones over the local network

The Wrapped page preloads the primary WASM and `.riv` with `as="fetch"` and matching anonymous CORS settings. The browser discovers them in the initial HTML instead of waiting for React hydration and the dynamic Rive component. Both requests should be reused, not downloaded twice. Their preload media query excludes reduced-motion sessions.

`web/components/app-shell.tsx` keeps the heavy dashboard module behind a conditional dynamic import. Importing `DashboardShell` directly from `app/dashboard.tsx` in the root layout caused the Wrapped home to download dashboard charts and Three.js even though the shell returned only its children on that route. Keep that module out of the initial home dependency path.

DM Mono is self-hosted under `web/public/fonts/dm-mono/`, with its Open Font License. Do not restore a Google Fonts CSS import in the global stylesheet: that request leaves the LAN and can delay page startup even when the app is served locally.

Allo is loaded through `next/font/local` in the root layout, with `display: "block"` and the `--font-allo` CSS variable. This preloads the variable font from the initial HTML. The oblique face is separate and is not preloaded. Keep its license under `web/public/fonts/allo/`. Do not restore the package's CSS import, which uses `font-display: swap` and exposes fallback text before the font arrives.

The opening is a solid muted-charcoal (`#1c1a1e`) CSS curtain with no visible logo or loading indicator. Two overlapping polygons divide it diagonally through the center. The page explicitly loads Allo's regular and heavy weights through `document.fonts.load`. The motion component draws a paused frame at its actual canvas size and signals readiness on the following animation frame. Only then does `Collection` start and the curtain separate vertically: the upper half moves up and the lower half down over 900 ms. The curtain clips its moving panels to the viewport and stays above the page until the reveal finishes. It needs no Rive runtime or image assets of its own. There is no artificial minimum loading wait. Page controls remain inert while assets prepare; returning home does not repeat the opening. Reduced motion removes the curtain movement.

Reduced-motion sessions wait for the font and static poster. A Rive load error also uses that poster. A 12-second deadline measured from navigation lets visitors through if an asset hangs. If the font misses the deadline or fails, the page keeps fallback typography for that visit to prevent a later visible font swap. `web/tests/wrapped-opening.py` delays each dependency independently and checks the deadline and fallback paths.

Use a production preview for phone performance checks:

```bash
cd web
npm run build
npm run start -- -p 3001
```

Open `http://<computer-LAN-IP>:3001` on the phone. Development mode serves much larger JavaScript, includes development tooling, and may compile routes on demand; a local connection does not remove JavaScript parsing, WASM initialization, and GPU startup costs on the phone.

An initial Chromium test at 390 × 844, 3× pixel density, 10 Mbps download, 20 ms latency, and 4× CPU throttling measured about 9.5 seconds to the first artwork frame in development mode. The optimized production preview measured about 2.4 seconds. These are desktop-emulation observations, not timings captured from the user's Android phone. The normal home path and a forced primary-WASM failure are checked for local-only requests by `web/tests/wrapped-loading.py`.

Capture a settled frame from the actual displayed canvas with `canvas.toDataURL("image/png")` to make the transparent poster. The CLI screenshot used during authoring had an opaque preview background, so it was unsuitable as the final transparent fallback. Use a new asset filename when replacing an already-cached optimized image during development.

## 7. Validate the first frame and the complete flow

Start the app with `npm run dev` from `web/`, then run from the repository root:

```bash
.venv/bin/python web/tests/wrapped-home.py
.venv/bin/python web/tests/wrapped-keyboard.py
.venv/bin/python web/tests/wrapped-loading.py
.venv/bin/python web/tests/wrapped-opening.py
cd web
npx tsc --noEmit
npm run build
```

The home test samples the first nonempty frame copied into the visible canvas. It expects pink/red artwork immediately, rather than checking a screenshot after the splash would already have finished. The active cover test also compares frames to prove that playback changes pixels and hovering enlarges the rendered cover.

The first-frame color assertion is specific to this sculpture, and the capture hook relies on the current shared-renderer Canvas2D copy path. Adapt the assertion and capture method for different artwork or renderer settings.

Check mobile, landscape, and desktop screenshots; buttons within the viewport; canvas resizing; reduced motion; asset failure; and personal/group navigation. All startup dependencies should come from the local server.

The finishing loop is: **edit source → verify and inspect → render → export → inspect any new manifest → test the first frame → test playback and navigation**. An export overwrites the modified binary, so always repeat the first-frame check after exporting again.

## Story backgrounds

The personal and group decks share 28 pieces of artwork in
`design/rive/recap-stories/`. Each story ID, including the `lead-` screens,
names an editable component artboard and a matching WebP in
`web/public/rive/recap-stories/`. The compositions share the print grain
from the Spectrum study. Story text and data live in the page markup.

The `Story stage` artboard runs `Story motion` on a single canvas. Two
artwork slots alternate between outgoing and incoming, preserving the
outgoing artboard's idle pose at the cut. In the 72-frame story handoff,
the outgoing artwork fades into the paper, the paper colors crossfade
beneath the grain, and the incoming artwork fades in. Each artwork
component has its own `Ambient` timeline
keying shapes, paint, or path effects. The paper and grain are fixed on
the stage. During reduced motion or runtime failure, the matching WebP
supplies the background.

Preview the running stage with `rive design/rive/recap-stories`. Inspect
individual artwork with `--artboard=lead-songs` or any other story ID.
The component artboards contain the foreground shapes. Capture an idle frame
of the composite stage for stills so the paper and grain render as well.
Export the runtime file with
`rive design/rive/recap-stories --publish --output-dir=build`.
The 146,762-byte export used its splash flag at byte 148. Follow the
manifest verification above before copying a new export to
`web/public/rive/recap-stories.riv`.

Run `.venv/bin/python web/tests/wrapped-stories.py` against the local app to
check both decks, the rendered motion phases, and reduced motion.

### Spectrum study

The first Spectrum backgrounds used the Spectrum artboard in
`design/rive/recap-spectrum/scene.rml`. It adapts the softened, gradient-mapped
bands and grain in the [Dreadlabs Wrapped tutorial](https://www.youtube.com/watch?v=IwJ6zukOkLo)
with layered radial gradients and an embedded print-grain texture. The `Ambient`
state machine stretches and drifts the bands over a 12-second cycle, crossfades
between coral and mint through the `cool` view-model property, and sweeps a
light leak over the lower bands through the `cut` trigger.

Preview with `rive design/rive/recap-spectrum` or add `--data=cool=true` to
see mint. Export with `rive design/rive/recap-spectrum --publish --output-dir=build`.
The 130,107-byte export used its splash flag at byte 126. Follow the
manifest verification above before copying a new export to
`web/public/rive/recap-spectrum.riv`. Capture each colorway as a 1200 × 900
WebP for loading, runtime failure, and reduced motion. For the mint capture,
set `--data=cool=true --advance=25` to complete the crossfade.

Run `.venv/bin/python web/tests/wrapped-stories.py` against the local app to
check both decks, movement and color changes on one Rive canvas, and reduced
motion.

### Photographic background study

The earlier story decks used two generated photographic plates in
`web/public/rive/`, `recap-vinyl.webp` and `recap-tape.webp`. They depict
vinyl grooves under plum studio light and magnetic tape under copper and
petrol light. The plates also provide the still background for reduced
motion and Rive load failures.

`design/rive/recap-cinema/scene.rml` embeds both photos as Rive image assets
from their public WebP files. The `Dolly and exposure` timeline tilts and pans
the vinyl, tracks the tape diagonally, and animates two independently
blended reflections. The `Ambient` state machine reads the `tape` view-model
boolean and crossfades the scenes in 160 ms on the same canvas. CSS supplies
the contrast scrim and the still images used while loading or with reduced motion.

Preview with `rive design/rive/recap-cinema`. Use `--data=tape=true` to preview
the tape scene. Export locally with `rive design/rive/recap-cinema --publish --output-dir=build`.
The 125,599-byte export (SHA-256
`31f400cdc5d8b95b0a000178f3ce6c869f001f7f0ca49ac0ea701cec8c543535`)
used its splash flag at byte 122. Follow the manifest verification above
before copying a new export to `web/public/rive/recap-cinema.riv`.

The story copy stays in the page markup. CSS clips each lead line into view
and rolls the visible digits through a fixed window in 580 ms. Assistive
technology reads the finished formatted value once. Run
`.venv/bin/python web/tests/wrapped-stories.py` against the local app to check
both decks, movement and scene changes on the same Rive canvas, and reduced motion.
