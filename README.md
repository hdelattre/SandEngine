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
- **Tideworks** is a working pump station. Open the world menu at the top left. Watch the intake fill, follow the red signal, then press **T** to see the boiler and condenser. Try cutting a wire and undoing the cut.
- **Caverns** generates terrain from a seed. Try [seed 4207](http://127.0.0.1:8000/?world=caverns&seed=4207). Change the seed in Worlds for a different valley.
- **Blueprints** includes six working designs. Place the glass capsule, select the thermometer tool, and heat the powder. Turn on the pressure view to see the wave.
- **Circuit Showcase** and **Circuit Counter** demonstrate logic and timing. **Circuit Forge** and **Steam Elevator** are challenges with a cell budget. Click the question mark beside the objective for hints.

Use **View** to switch between material, temperature, wind and pressure. Turning off lighting gives a simpler palette view. Settings includes optional procedural sound, Game of Life and a Wolfram automaton emitter. Sound starts off and is synthesized from samples of visible particle activity.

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
| [GPU checks](http://127.0.0.1:8000/tests/) | Shader compilation, conservation, devices, logic gates, challenges, blueprint transforms, file round trips, replay and offline sound |
| [UI checks](http://127.0.0.1:8000/tests/ui.html) | Responsive layouts, search, shortcuts, world switching, rewind, image import and invalid files |
| [Throughput](http://127.0.0.1:8000/tests/bench.html) | Simulation, classic rendering, lighting and Cinder Falls. Add `?width=1024` to select a grid width |

The benchmark measures warmed batches with a completion read at the end. Rendering uses a fixed 1280 × 720 output. It reports median elapsed milliseconds per tick, including command submission. Browser refresh rate, UI and rewind are outside that measurement. Use the in-app FPS and SPS counters for interactive performance.

## Engine map

- `src/gpu-sim.js` runs two alternating sets of integer textures. A normal active tick uses one field pass, four disjoint neighbor-pair passes and one longer-range fluid pass. Paint commits only the affected rectangle.
- `src/particles.js`, `src/cells.js` and `src/glsl/common.js` define materials, packing and shared thermal rules. Authored levels use exact cells. Only imported images go through color matching.
- `src/glsl/` contains the simulation, pressure stencil, transport, surface shading and lighting shaders. `src/lighting.js` spreads emitted light at a quarter of each grid dimension.
- `src/world.js` and `src/codec.js` manage GPU history and files. `src/probe.js` samples cells using asynchronous WebGL readback.
- `src/main.js`, `src/viewport.js`, `src/tools.js` and `src/playback.js` handle the editor, camera, input and fixed-step timing.
