# SandEngine

A falling-sand playground by Hunter Delattre. Dig a channel between two lakes, build a pressure switch, or turn a pile of sand into glass. Everything runs locally in the browser using HTML, CSS, JavaScript and WebGL2.

[Play the published build](https://hdelattre.github.io/SandEngine/)

![Cinder Falls running in SandEngine](assets/preview.png)

## Run this checkout

From the project folder, start a static server.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [SandEngine](http://127.0.0.1:8000/) in a WebGL2 browser with hardware acceleration. Any static HTTP server works. There is no install, build step, package manager, or backend.

## Try these first

- **Cinder Falls** starts running immediately. Right-drag through the stone between the water and lava. Pause, rewind, change the channel, and try again. The sky and distant mountains are scenery. The foreground is editable.
- [**Lantern Bay**](http://127.0.0.1:8000/?world=lantern-bay) runs a fireworks show from six dispensers on the bridge. Click to launch your own or draw walls to shape a burst. The lanterns use colored crystals.
- [**Aurora Ridge**](http://127.0.0.1:8000/?world=aurora-ridge) has a snowbound cabin, an observatory and a steam vent. Salt the snow, open the glass dam or tunnel from the lake to the lava.
- [**Bloom Hollow**](http://127.0.0.1:8000/?world=bloom-hollow) grows wildflowers in a suspended nursery. Water the dry seeds beneath the mushrooms, then lower daylight to see the fireflies.
- **Tideworks** is a working pump station. Open the world menu at the top left. Watch the intake fill, follow the red signal, then press **T** to see the boiler and condenser. Try cutting a wire and undoing the cut.
- **Caverns** generates terrain from a seed. Try [seed 4207](http://127.0.0.1:8000/?world=caverns&seed=4207). Change the seed in Worlds for a different valley.
- **Blueprints** includes six working designs. Place the glass capsule, select the thermometer tool, and heat the powder. Turn on the pressure view to see the wave.
- **Circuit Showcase** and **Circuit Counter** demonstrate logic and timing. The six challenges in Worlds each have a cell budget. Click the question mark beside the objective for hints.

### Reactions to try

| Challenge | Experiment |
| --- | --- |
| [First Bloom](http://127.0.0.1:8000/?world=first-bloom) | Water seeds on dirt, sand or moss. Mud starts them growing immediately. |
| [Icebreaker](http://127.0.0.1:8000/?world=icebreaker) | Thaw snow or ice with salt. Boil the brine in an open pan to recover salt. |
| [Fireline](http://127.0.0.1:8000/?world=fireline) | Light a fuse with power, a spark or fire. Each link takes five ticks to burn. |
| [Waxworks](http://127.0.0.1:8000/?world=waxworks) | Melt wax and cool it into a new shape. Liquid wax can catch fire. |
| [Circuit Forge](http://127.0.0.1:8000/?world=circuit-forge) | Use repeaters to send power to a lamp and melt ice. |
| [Steam Elevator](http://127.0.0.1:8000/?world=steam-elevator) | Route steam into a cold chamber and collect the water. |

Select **Cloud** in Gases to paint a rain or snow cloud. Heat or cool the cloud to switch its precipitation. **Dispenser** in Machines emits your choice of particle every 1–64 ticks. Press **Q** to aim it. **Firework** and **Starburst** in Energy share a color control. Fireworks rise before bursting, while starbursts open immediately.

Use the controls at the top right of the canvas while the simulation runs.

- **Automata** (G) opens Game of Life and the Wolfram emitter. Try a glider, blinker or pulsar in an [empty sandbox](http://127.0.0.1:8000/?world=blank). Click a pattern, then click the canvas to place it and enable Life. The crystal cells glow with lighting on. Life applies to every occupied cell except the fixed boundary walls. Choose a Wolfram rule or enter 0–255, then use **Place emitter** to choose its starting point. Both automata have independent tick intervals.
- **Speaker** opens a mixer for water, fire and lava, sand and steam, and pressure. Sound starts off. Press **M** to mute or unmute. The effects are synthesized locally from activity in the visible part of the world.
- **View** switches between material, temperature, wind and pressure. Turning off lighting gives a simpler palette view.

## Controls

| Action | Input |
| --- | --- |
| Draw or erase | Drag or right-drag |
| Pick under cursor | Alt / Option + click |
| Pan | Middle drag, hand tool, arrow keys or two fingers |
| Zoom | Wheel or pinch. Click the percentage to recenter and fit |
| Play, pause, single step | Space, period |
| Undo or redo | Ctrl / Cmd + Z, Ctrl / Cmd + Shift + Z |
| Brush size | `[` and `]` or Shift + wheel |
| Find a material | `/` |
| Edit favorites | Shift-click a material |
| Copy a rectangle | X, then drag |
| Import an image | Paste, drop, or open Blueprints |
| Rotate a stamp or component | Q |
| Brush, add mode, clear | D, A, C |
| Automata panel | G |
| Mute or unmute | M |
| Cycle views | T |
| Hide controls or toggle fullscreen | H, F |
| Save world | Ctrl / Cmd + S |
| Exit a tool or open help | Esc, ? |

The brush menu includes single placement and a filter for replacing just one material. Add mode fills empty cells and supports a few direct interactions such as adding sparks to wire. The inspector shows the cell's temperature, thermal energy, pressure, velocity and component data in simulation units.

### Building circuits

Circuit wire transmits a signal up to 15 cells. Place a repeater facing downstream to extend the run. Sensors read the cell behind them and output to the front. An inverter powers its output when its input is off. A toggle changes state on the rising edge of a pulse. Choose the clock period before painting.

A powered lamp heats nearby water and ice. Heaters and coolers work on their orthogonal neighbors. A pump moves gas or liquid from its intake into free space on the other side. Fans push air. Springs, vents and drains have adjustable intervals. A drain can be set to accept just one fluid.

## Worlds and history

**Save** writes a local `.sand` file. Open it through Worlds or drop it onto the canvas. It loads paused. Save before switching worlds or changing grid size. Copy and **Keep** stores up to eight blueprints in the current tab, subject to a memory limit. Save the world to keep a design beyond that session.

Each file contains a versioned header, two lossless four-byte-per-cell planes and, if active, the Wolfram emitter row. The planes use run-length encoding when it saves space. State holds the material, pressure, data and flags. The other plane holds 16-bit energy and two velocity components. Temperature and phase come from the material's thermal properties. These are stylized cellular rules with a damped pressure field.

Undo and periodic rewind snapshots share a GPU pool sized for about 96 MiB of cell data. Rewind records every 30 simulation ticks between edits. Pick an earlier snapshot and choose **Resume here** to branch. Larger grids have a shorter history and very large ones can disable it. The timeline stays in the current session.

### Startup options

- [Empty sandbox at 1280 × 720](http://127.0.0.1:8000/?res=1280x720)
- [Cinder Falls paused](http://127.0.0.1:8000/?world=falls&paused)
- [Tideworks](http://127.0.0.1:8000/?world=tideworks)
- [Original poster](http://127.0.0.1:8000/?world=poster)
- `?world=circuit-lab`, `?world=circuit-counter`, `?world=circuit-forge`, `?world=steam-elevator`
- `?img=assets/poster.jpg` maps an image into materials. Remote image URLs must allow cross-origin requests.

## Test and measure

Open these pages with the same static server. They create separate test worlds.

| Page | Coverage |
| --- | --- |
| [GPU checks](http://127.0.0.1:8000/tests/) | Shader compilation, conservation, devices, logic gates, challenges, blueprint transforms, file round trips, replay, Life patterns, zoomed-out rendering and offline sound |
| [UI checks](http://127.0.0.1:8000/tests/ui.html) | Responsive layouts, search, shortcuts, world switching, rewind, image import and invalid files |
| [Throughput](http://127.0.0.1:8000/tests/bench.html) | Simulation, classic rendering, lighting and Cinder Falls. Add `?width=1024` to select a grid width |

The benchmark measures warmed batches with a completion read at the end. Rendering uses a fixed 1280 × 720 output. Try [a 3840 × 2160 grid](http://127.0.0.1:8000/tests/bench.html?width=3840) to exercise the zoomed-out rendering path. It reports median elapsed milliseconds per tick, including command submission. Browser refresh rate, UI and rewind are outside that measurement. Use the in-app FPS and SPS counters for interactive performance.

## Engine map

- `src/gpu-sim.js` runs two alternating sets of integer textures. A normal active tick uses one field pass, four disjoint neighbor-pair passes and one longer-range fluid pass. Paint commits only the affected rectangle.
- `src/particles.js`, `src/cells.js` and `src/glsl/common.js` define materials, packing and shared thermal rules. Authored levels use exact cells. Only imported images go through color matching.
- `src/glsl/` contains the simulation, pressure stencil, transport, surface shading and lighting shaders. `src/lighting.js` spreads emitted light at a quarter of each grid dimension.
- `src/minify.js` filters rendered colors when multiple cells occupy a screen pixel. Its reusable RGBA8 target costs four bytes per cell while allocated. At native scale and closer, cells render directly to the display.
- `src/world.js` and `src/codec.js` manage GPU history and files. `src/probe.js` samples cells using asynchronous WebGL readback.
- `src/main.js`, `src/viewport.js`, `src/tools.js` and `src/playback.js` handle the editor, camera, input and fixed-step timing.
