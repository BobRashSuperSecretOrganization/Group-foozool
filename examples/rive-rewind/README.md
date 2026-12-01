# Rewind

An interactive music recap with fictional listening data and original 12-second synthesized previews. Pick a track, press **Play preview**, or change chapters. **Explore the code** displays the source that ships with this demo.

## Run locally

From this demo directory, run `npm ci`, then `npm run dev` and open the local URL it prints.

## What to edit

| File | What it controls |
| --- | --- |
| `src/data.js` | Listening totals, genres, tracks, and notes for the synth |
| `src/player.js` | Sets the walk pose and background color from the audio playback position |
| `src/chapters.js` | Changes the recap and uses Motion to animate ordinary HTML |
| `examples/record/build-record.mjs` | Regenerates the earlier spinning-record example |
| `examples/record/scene.rml` | A separate Rive animation written entirely as text |
| `examples/walk/build-walk.mjs` | Generates the character, scrolling walkway and two-step timeline |
| `src/audio.js` | Generates the audio previews locally using the Web Audio API |

Press **Play preview** or click the walking scene. The synth plays at 120 BPM. On each half-second kick, the next heel plants, the knees compress, and the pose holds briefly. The dance floor lighting cuts between four saturated colors. The pavement scrolls under the planted foot. The browser samples the Web Audio clock to choose the Rive pose, so pausing freezes the scene and switching tracks starts it from the first beat. Reduced motion keeps the scene still.

The artwork and walk cycle are in `public/art/walk.riv`. Edit `examples/walk/build-walk.mjs` and run `npm run generate:walk` to regenerate the file locally. The generator uses Node's standard library. Run `npm run build` to refresh the production preview.

## Author a scene with code

The spinning record in `examples/record` shows geometry, paint, a three-second rotation timeline, and a state machine that starts the timeline. With the [official CLI](https://rive.app/docs/cli/overview) installed:

```sh
rive examples/record --verify
rive examples/record
```

The second command opens the CLI's live preview, which updates when you edit the RML. Authoring and local preview work offline once the CLI is installed. To publish a new runtime file, sign in and run `rive examples/record --publish` while online. This RML scene illustrates the official CLI workflow separately from the JavaScript generator used by the browser demo.

## Serve on an offline network

Run `npm run build` on your development machine, then copy **the entire dist directory** to a static web server. The server needs no Node installation, Rive account, or internet access. Serve the directory over HTTP(S) and serve `.wasm` as `application/wasm`. For a localhost-only check, run this from the project directory:

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

The production build includes Motion, the Rive JS player, both WebAssembly variants, and the .riv asset. System fonts and on-device synthesis keep typography and audio local. The page restricts network connections to its own origin.

[Rive pricing and export branding](https://rive.app/pricing)
