// @ts-check

import { FLOW_FRAG } from "./glsl/flow.js";
import { Minifier } from "./minify.js";
import { Lighting } from "./lighting.js";
import { copyAttachments } from "./world.js";
import { DEFAULT_AMBIENT_TEMP } from "./particles.js";
import { CLEAR_FRAG, FULLSCREEN_VERT, FIELD_FRAG, MATTER_FRAG, PAINT_FRAG, RENDER_FRAG, STAMP_FRAG, WALLS_FRAG } from "./shaders.js";
import {
  createFramebufferForTextures,
  createFullscreenVao,
  createProgram,
  createRgba8Texture,
  createRgba8uiTexture,
  mustGetUniform,
} from "./webgl.js";

/** @typedef {import('./types.js').ParticleDef} ParticleDef */
/** @typedef {import('./types.js').ViewMode} ViewMode */
/** @typedef {import('./types.js').GpuSimOptions} GpuSimOptions */
/** @typedef {'off'|'edges'|'dunes'} ReliefMode */

/**
 * @param {number} n
 * @returns {number}
 */
function clampByte(n) {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

/**
 * Inserts `#define` lines immediately after `#version ...` when present.
 * @param {string} source
 * @param {Record<string, string | number | boolean>} defines
 * @returns {string}
 */
function withGlslDefines(source, defines) {
  const header = source.match(/^(#version[^\n]*\n)/)?.[1] ?? "";
  const body = header ? source.slice(header.length) : source;
  const defineLines = Object.entries(defines)
    .map(([key, value]) => `#define ${key} ${typeof value === "boolean" ? (value ? 1 : 0) : value}\n`)
    .join("");
  return header + defineLines + body;
}

export class GpuSim {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {ParticleDef[]} particleDefs
   * @param {Uint8Array} paletteTexels
   * @param {Uint8Array} propTexels
   * @param {Uint8Array} thermal0Texels
   * @param {Uint8Array} thermal1Texels
   * @param {Uint8Array} latentTexels
   * @param {GpuSimOptions} opts
   */
  constructor(canvas, particleDefs, paletteTexels, propTexels, thermal0Texels, thermal1Texels, latentTexels, opts) {
    /** @type {WebGL2RenderingContext | null} */
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.canvas = canvas;
    this.particleDefs = particleDefs;
    this.ambientTemp = DEFAULT_AMBIENT_TEMP;
    this.lit = false;
    this.daylight = 1;
    /** @type {HTMLCanvasElement|null} */
    this.backdrop = null;
    /** @type {string|null} */
    this.board = null;
    this.lighting = null;
    this.minifier = null;
    this.wallsEnabled = true;
    this.openEdgesEnabled = false;
    this.stampHueStrength = 0.25;
    this.stampDither = 0.05;
    this.stampBiasPlant = 0.2;
    this.stampBiasWater = 0.1;
    this.stampBiasStone = 0.0;
    this.tick = 0;
    this.seed = opts.seed >>> 0;
    this.viewMode = /** @type {ViewMode} */ ("material");
    /** @type {ReliefMode} */
    this.reliefMode = "off";
    this.camCenterX = 0.5;
    this.camCenterY = 0.5;
    this.camZoom = 1.0;
    this.fitX = 1;
    this.fitY = 1;
    this.golEnabled = false;
    this.golInterval = 1;
    this.caEnabled = false;
    this.caInterval = 1;
    this.caRule = 30;
    this.caPaintId = 3;
    this.caSeedX = (opts.width >> 1) | 0;
    this.caSeedY = Math.max(1, (opts.height | 0) - 2);
    this.caGen = 0;
    this.caHasSeed = true;
    // 0=down, 1=up, 2=left, 3=right
    this.caDir = 0;
    /** @type {null | {program: WebGLProgram, u: Record<string, WebGLUniformLocation>}} */
    this._gol = null;
    /** @type {Promise<void> | null} */
    this._golLoading = null;
    /** @type {null | {program: WebGLProgram, u: Record<string, WebGLUniformLocation>}} */
    this._caUpdate = null;
    /** @type {null | {program: WebGLProgram, u: Record<string, WebGLUniformLocation>}} */
    this._caApply = null;
    /** @type {Promise<void> | null} */
    this._caLoading = null;
    this._caTex = /** @type {[WebGLTexture | null, WebGLTexture | null]} */ ([null, null]);
    this._caFb = /** @type {[WebGLFramebuffer | null, WebGLFramebuffer | null]} */ ([null, null]);
    this._caFront = 0;
    this._caWidth = 0;

    this._vao = createFullscreenVao(gl);

    /** @type {WebGLProgram | null} */
    this._activeProgram = null;

    // Programs.
    this._clear = this._createClearProgram();
    this._field = this._simulationProgram(FIELD_FRAG);
    this._matter = this._simulationProgram(MATTER_FRAG);
    const flow = createProgram(gl,FULLSCREEN_VERT,FLOW_FRAG);
    this._flow = { program: flow, stride: mustGetUniform(gl,flow,"u_stride"), offset: mustGetUniform(gl,flow,"u_offset") };
    this._useProgram(flow);
    gl.uniform1i(mustGetUniform(gl,flow,"u_state"),0);
    gl.uniform1i(mustGetUniform(gl,flow,"u_energy"),1);
    gl.uniform1i(mustGetUniform(gl,flow,"u_props"),2);
    this._paint = this._createPaintProgram();
    this._stamp = null;
    this._walls = this._createWallsProgram();
    this._render = new Map();

    // Constant textures.
    this._paletteTex = createRgba8Texture(gl, { width: 256, height: 1, data: paletteTexels });
    this._propTex = createRgba8uiTexture(gl, { width: 256, height: 1, data: propTexels });
    this._thermal0Tex = createRgba8uiTexture(gl, { width: 256, height: 1, data: thermal0Texels });
    this._thermal1Tex = createRgba8uiTexture(gl, { width: 256, height: 1, data: thermal1Texels });
    this._latentTex = createRgba8uiTexture(gl, { width: 256, height: 1, data: latentTexels });

    this._imgTex = gl.createTexture();
    if (!this._imgTex) throw new Error("createTexture failed");
    gl.bindTexture(gl.TEXTURE_2D, this._imgTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this._paintCenters = new Int32Array(24 * 2);

    this._stateTex = /** @type {[WebGLTexture, WebGLTexture]} */ ([null, null]);
    this._energyTex = /** @type {[WebGLTexture, WebGLTexture]} */ ([null, null]);
    this._worldFb = /** @type {[WebGLFramebuffer, WebGLFramebuffer]} */ ([null, null]);
    this._front = 0;

    this.setWorldSize(opts.width, opts.height);

    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
  }

  /**
   * @returns {{program: WebGLProgram, u: Record<string, WebGLUniformLocation>}}
   */
  _createClearProgram() {
    const gl = this.gl;
    const program = createProgram(gl, FULLSCREEN_VERT, CLEAR_FRAG);
    const out = {
      program,
      u: {
        size: mustGetUniform(gl, program, "u_size"),
        ambientTemp: mustGetUniform(gl, program, "u_ambientTemp"),
        thermal0: mustGetUniform(gl, program, "u_thermal0"),
        thermal1: mustGetUniform(gl, program, "u_thermal1"),
        latent: mustGetUniform(gl, program, "u_latent"),
        walls: mustGetUniform(gl, program, "u_walls"),
      },
    };

    this._useProgram(program);
    gl.uniform1i(out.u.thermal0, 0);
    gl.uniform1i(out.u.thermal1, 1);
    gl.uniform1i(out.u.latent, 2);

    return out;
  }

  /** @param {string} source */
  _simulationProgram(source) {
    const gl = this.gl;
    const program = createProgram(gl, FULLSCREEN_VERT, source);
    this._useProgram(program);
    const samplers = ["state", "energy", "props", "thermal0", "thermal1", "latent"];
    samplers.forEach((name, unit) => gl.uniform1i(mustGetUniform(gl, program, "u_" + name), unit));
    const names = ["size", "tick", "seed", "ambientTemp", "walls"];
    if (source === FIELD_FRAG) names.push("openEdges");
    else names.push("dir", "parity", "passSalt");
    const u = Object.fromEntries(names.map(name => [name, mustGetUniform(gl, program, "u_" + name)]));
    return { program, u };
  }

  /**
   * @param {string} frag
   * @returns {{program: WebGLProgram, u: Record<string, WebGLUniformLocation>}}
   */
  _createGolProgram(frag) {
    const gl = this.gl;
    const program = createProgram(gl, FULLSCREEN_VERT, frag);
    const out = {
      program,
      u: {
        state: mustGetUniform(gl, program, "u_state"),
        energy: mustGetUniform(gl, program, "u_energy"),
        thermal0: mustGetUniform(gl, program, "u_thermal0"),
        thermal1: mustGetUniform(gl, program, "u_thermal1"),
        latent: mustGetUniform(gl, program, "u_latent"),
        walls: mustGetUniform(gl, program, "u_walls"),
        size: mustGetUniform(gl, program, "u_size"),
        seed: mustGetUniform(gl, program, "u_seed"),
        tick: mustGetUniform(gl, program, "u_tick"),
      },
    };

    this._useProgram(program);
    gl.uniform1i(out.u.state, 0);
    gl.uniform1i(out.u.energy, 1);
    gl.uniform1i(out.u.thermal0, 2);
    gl.uniform1i(out.u.thermal1, 3);
    gl.uniform1i(out.u.latent, 4);

    return out;
  }

  /**
   * Lazy-loads + compiles the GoL shader program, and toggles whether it runs per tick.
   * @param {boolean} enabled
   * @returns {Promise<void>}
   */
  async setGolEnabled(enabled) {
    if (!enabled) {
      this.golEnabled = false;
      return;
    }
    if (this._gol) {
      this.golEnabled = true;
      return;
    }

    if (!this._golLoading) {
      this._golLoading = (async () => {
        try {
          const mod = await import("./shaders-gol.js");
          this._gol = this._createGolProgram(mod.GOL_FRAG);
        } finally {
          // Allow retry on failure.
          this._golLoading = null;
        }
      })();
    }

    await this._golLoading;
    if (!this._gol) throw new Error("GoL program failed to initialize");
    this.golEnabled = true;
  }

  /**
   * @param {string} frag
   * @returns {{program: WebGLProgram, u: Record<string, WebGLUniformLocation>}}
   */
  _createCaUpdateProgram(frag) {
    const gl = this.gl;
    const program = createProgram(gl, FULLSCREEN_VERT, frag);
    const out = {
      program,
      u: {
        ca: mustGetUniform(gl, program, "u_ca"),
        width: mustGetUniform(gl, program, "u_width"),
        rule: mustGetUniform(gl, program, "u_rule"),
      },
    };

    this._useProgram(program);
    gl.uniform1i(out.u.ca, 0);

    return out;
  }

  /**
   * @param {string} frag
   * @returns {{program: WebGLProgram, u: Record<string, WebGLUniformLocation>}}
   */
  _createCaApplyProgram(frag) {
    const gl = this.gl;
    const program = createProgram(gl, FULLSCREEN_VERT, frag);
    const out = {
      program,
      u: {
        state: mustGetUniform(gl, program, "u_state"),
        energy: mustGetUniform(gl, program, "u_energy"),
        ca: mustGetUniform(gl, program, "u_ca"),
        thermal0: mustGetUniform(gl, program, "u_thermal0"),
        thermal1: mustGetUniform(gl, program, "u_thermal1"),
        latent: mustGetUniform(gl, program, "u_latent"),
        size: mustGetUniform(gl, program, "u_size"),
        ambientTemp: mustGetUniform(gl, program, "u_ambientTemp"),
        paintId: mustGetUniform(gl, program, "u_paintId"),
        emitAxis: mustGetUniform(gl, program, "u_emitAxis"),
        emitPos: mustGetUniform(gl, program, "u_emitPos"),
      },
    };

    this._useProgram(program);
    gl.uniform1i(out.u.state, 0);
    gl.uniform1i(out.u.energy, 1);
    gl.uniform1i(out.u.ca, 2);
    gl.uniform1i(out.u.thermal0, 3);
    gl.uniform1i(out.u.thermal1, 4);
    gl.uniform1i(out.u.latent, 5);

    return out;
  }

  _ensureCaBuffers() {
    const gl = this.gl;
    const w = this.width | 0;
    const h = this.height | 0;
    const len = Math.max(w, h) | 0;
    if (len <= 0) return;
    if (this._caTex[0] && this._caWidth === len) return;

    for (let i = 0; i < 2; i++) {
      if (this._caTex[i]) gl.deleteTexture(this._caTex[i]);
      if (this._caFb[i]) gl.deleteFramebuffer(this._caFb[i]);
      this._caTex[i] = null;
      this._caFb[i] = null;
    }

    const init = new Uint8Array(len * 4);
    const minX = w >= 3 ? 1 : 0;
    const maxX = w >= 3 ? w - 2 : w - 1;
    const minY = h >= 2 ? 1 : 0;
    const maxY = h >= 3 ? h - 2 : h - 1;

    this.caSeedX = Math.max(minX, Math.min(maxX, this.caSeedX | 0));
    if (!this.caHasSeed) {
      this.caHasSeed = true;
      this.caSeedY = maxY;
    } else {
      this.caSeedY = Math.max(minY, Math.min(maxY, this.caSeedY | 0));
    }
    this.caGen = 0;

    const activeLen = Math.max(0, this._caActiveLen() | 0);
    const seedIdx = Math.max(0, Math.min(Math.max(0, activeLen - 1), this._caSeedIndex() | 0));
    init[seedIdx * 4 + 0] = 1;

    for (let i = 0; i < 2; i++) {
      const tex = createRgba8uiTexture(gl, { width: len, height: 1, data: init });
      const fb = createFramebufferForTextures(gl, [tex]);
      this._caTex[i] = tex;
      this._caFb[i] = fb;
    }

    this._caFront = 0;
    this._caWidth = len;
  }

  /**
   * @returns {number}
   */
  _caActiveLen() {
    const dir = this.caDir | 0;
    return dir === 2 || dir === 3 ? (this.height | 0) : (this.width | 0);
  }

  /**
   * 0=row (emitY), 1=column (emitX)
   * @returns {0|1}
   */
  _caEmitAxis() {
    const dir = this.caDir | 0;
    return dir === 2 || dir === 3 ? 1 : 0;
  }

  /**
   * Index into the 1D CA line for the current direction mode.
   * @returns {number}
   */
  _caSeedIndex() {
    const dir = this.caDir | 0;
    return dir === 2 || dir === 3 ? (this.caSeedY | 0) : (this.caSeedX | 0);
  }

  /**
   * Updates CA direction and restarts from the current seed.
   * @param {number} dir 0=down,1=up,2=left,3=right
   */
  setCaDir(dir) {
    this.caDir = dir & 3;
    this.setCaSeed(this.caSeedX, this.caSeedY);
  }

  /**
   * Resets the Wolfram CA seed + generation origin. The CA's 1D state is seeded
   * as a single 1-bit at `x`, and generation 0 will be applied at `y`.
   *
   * @param {number} x
   * @param {number} y
   */
  setCaSeed(x, y) {
    const w = this.width | 0;
    const h = this.height | 0;
    if (w <= 0 || h <= 0) return;
    const minX = w >= 3 ? 1 : 0;
    const maxX = w >= 3 ? w - 2 : w - 1;
    const minY = h >= 2 ? 1 : 0;
    const maxY = h >= 3 ? h - 2 : h - 1;
    const sx = Math.max(minX, Math.min(maxX, x | 0));
    const sy = Math.max(minY, Math.min(maxY, y | 0));
    this.caSeedX = sx;
    this.caSeedY = sy;
    this.caGen = 0;
    this.caHasSeed = true;

    const len = Math.max(w, h) | 0;
    if (!this._caTex[0] || this._caWidth !== len) return;

    const gl = this.gl;
    const init = new Uint8Array(len * 4);
    const activeLen = Math.max(0, this._caActiveLen() | 0);
    const seedIdx = Math.max(0, Math.min(Math.max(0, activeLen - 1), this._caSeedIndex() | 0));
    init[seedIdx * 4 + 0] = 1;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (let i = 0; i < 2; i++) {
      const tex = this._caTex[i];
      if (!tex) continue;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, len, 1, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, init);
    }
    this._caFront = 0;
  }

  /**
   * Lazy-loads + compiles the Wolfram CA programs, and toggles whether it runs.
   * @param {boolean} enabled
   * @returns {Promise<void>}
   */
  async setCaEnabled(enabled) {
    if (!enabled) {
      this.caEnabled = false;
      return;
    }
    if (this._caUpdate && this._caApply && this._caTex[0]) {
      this.caEnabled = true;
      this.setCaSeed(this.caSeedX, this.caSeedY);
      return;
    }

    if (!this._caLoading) {
      this._caLoading = (async () => {
        try {
          const mod = await import("./shaders-wolfram.js");
          this._caUpdate = this._createCaUpdateProgram(mod.WOLFRAM_UPDATE_FRAG);
          this._caApply = this._createCaApplyProgram(mod.WOLFRAM_APPLY_FRAG);
          this._ensureCaBuffers();
        } finally {
          // Allow retry on failure.
          this._caLoading = null;
        }
      })();
    }

    await this._caLoading;
    if (!this._caUpdate || !this._caApply || !this._caTex[0]) throw new Error("Wolfram CA failed to initialize");
    this.caEnabled = true;
    this.setCaSeed(this.caSeedX, this.caSeedY);
  }

  /**
   * @returns {{program: WebGLProgram, u: Record<string, WebGLUniformLocation>}}
   */
  _createPaintProgram() {
    const gl = this.gl;
    const program = createProgram(gl, FULLSCREEN_VERT, PAINT_FRAG);
    const out = {
      program,
      u: {
        state: mustGetUniform(gl, program, "u_state"),
        energy: mustGetUniform(gl, program, "u_energy"),
        size: mustGetUniform(gl, program, "u_size"),
        centers: mustGetUniform(gl, program, "u_centers[0]"),
        count: mustGetUniform(gl, program, "u_count"),
        radius: mustGetUniform(gl, program, "u_radius"),
        shape: mustGetUniform(gl, program, "u_shape"),
        filter: mustGetUniform(gl, program, "u_filter"),
        force: mustGetUniform(gl, program, "u_force"),
        paintState: mustGetUniform(gl, program, "u_paintState"),
        paintTemp: mustGetUniform(gl, program, "u_paintTemp"),
        addMode: mustGetUniform(gl, program, "u_addMode"),
        seed: mustGetUniform(gl, program, "u_seed"),
        tick: mustGetUniform(gl, program, "u_tick"),
        thermal0: mustGetUniform(gl, program, "u_thermal0"),
        thermal1: mustGetUniform(gl, program, "u_thermal1"),
        latent: mustGetUniform(gl, program, "u_latent"),
        walls: mustGetUniform(gl, program, "u_walls"),
      },
    };

    this._useProgram(program);
    gl.uniform1i(out.u.state, 0);
    gl.uniform1i(out.u.energy, 1);
    gl.uniform1i(out.u.thermal0, 2);
    gl.uniform1i(out.u.thermal1, 3);
    gl.uniform1i(out.u.latent, 4);

    return out;
  }

  /**
   * @returns {{program: WebGLProgram, u: Record<string, WebGLUniformLocation>}}
   */
  _createStampProgram() {
    const gl = this.gl;
    const program = createProgram(gl, FULLSCREEN_VERT, STAMP_FRAG);
    const out = {
      program,
      u: {
        state: mustGetUniform(gl, program, "u_state"),
        energy: mustGetUniform(gl, program, "u_energy"),
        image: mustGetUniform(gl, program, "u_image"),
        palette: mustGetUniform(gl, program, "u_palette"),
        size: mustGetUniform(gl, program, "u_size"),
        imgSize: mustGetUniform(gl, program, "u_imgSize"),
        origin: mustGetUniform(gl, program, "u_origin"),
        ambientTemp: mustGetUniform(gl, program, "u_ambientTemp"),
        edgeStone: mustGetUniform(gl, program, "u_edgeStone"),
        addMode: mustGetUniform(gl, program, "u_addMode"),
        thermal0: mustGetUniform(gl, program, "u_thermal0"),
        thermal1: mustGetUniform(gl, program, "u_thermal1"),
        latent: mustGetUniform(gl, program, "u_latent"),
        walls: mustGetUniform(gl, program, "u_walls"),
        allowAgents: mustGetUniform(gl, program, "u_allowAgents"),
        allowCircuits: mustGetUniform(gl, program, "u_allowCircuits"),
        hueStrength: mustGetUniform(gl, program, "u_hueStrength"),
        dither: mustGetUniform(gl, program, "u_dither"),
        biasPlant: mustGetUniform(gl, program, "u_biasPlant"),
        biasWater: mustGetUniform(gl, program, "u_biasWater"),
        biasStone: mustGetUniform(gl, program, "u_biasStone"),
      },
    };

    this._useProgram(program);
    gl.uniform1i(out.u.state, 0);
    gl.uniform1i(out.u.energy, 1);
    gl.uniform1i(out.u.image, 2);
    gl.uniform1i(out.u.palette, 3);
    gl.uniform1i(out.u.thermal0, 4);
    gl.uniform1i(out.u.thermal1, 5);
    gl.uniform1i(out.u.latent, 6);

    return out;
  }

  /**
   * @returns {{program: WebGLProgram, u: Record<string, WebGLUniformLocation>}}
   */
  _createWallsProgram() {
    const gl = this.gl;
    const program = createProgram(gl, FULLSCREEN_VERT, WALLS_FRAG);
    const out = {
      program,
      u: {
        state: mustGetUniform(gl, program, "u_state"),
        energy: mustGetUniform(gl, program, "u_energy"),
        size: mustGetUniform(gl, program, "u_size"),
        ambientTemp: mustGetUniform(gl, program, "u_ambientTemp"),
        thermal0: mustGetUniform(gl, program, "u_thermal0"),
        thermal1: mustGetUniform(gl, program, "u_thermal1"),
        latent: mustGetUniform(gl, program, "u_latent"),
        walls: mustGetUniform(gl, program, "u_walls"),
      },
    };

    this._useProgram(program);
    gl.uniform1i(out.u.state, 0);
    gl.uniform1i(out.u.energy, 1);
    gl.uniform1i(out.u.thermal0, 2);
    gl.uniform1i(out.u.thermal1, 3);
    gl.uniform1i(out.u.latent, 4);

    return out;
  }

  /** @param {number} viewMode @param {number} reliefMode */
  _createRenderProgram(viewMode, reliefMode) {
    const gl = this.gl;
    const defs = { VIEW_MODE: viewMode, RELIEF_MODE: reliefMode };
    const frag = viewMode === 0 && reliefMode === 0 ? RENDER_FRAG : withGlslDefines(RENDER_FRAG, defs);
    const program = createProgram(gl, FULLSCREEN_VERT, frag);
    const getUniform = (name) => gl.getUniformLocation(program, name);
    const out = {
      program,
      u: {
        state: getUniform("u_state"),
        energy: getUniform("u_energy"),
        palette: getUniform("u_palette"),
        thermal0: getUniform("u_thermal0"),
        latent: getUniform("u_latent"),
        size: getUniform("u_size"),
        ambientTemp: getUniform("u_ambientTemp"),
        camCenter: getUniform("u_camCenter"),
        camZoom: getUniform("u_camZoom"),
        sky: getUniform("u_sky"),
        light: getUniform("u_light"),
        scenic: getUniform("u_scenic"),
        waterline: getUniform("u_waterline"),
        day: getUniform("u_day"),
        time: getUniform("u_time"),
      },
    };

    this._useProgram(program);
    if (out.u.state) gl.uniform1i(out.u.state, 0);
    if (out.u.palette) gl.uniform1i(out.u.palette, 1);
    if (out.u.energy) gl.uniform1i(out.u.energy, 2);
    if (out.u.thermal0) gl.uniform1i(out.u.thermal0, 3);
    if (out.u.latent) gl.uniform1i(out.u.latent, 4);

    if (out.u.light) gl.uniform1i(out.u.light, 5);
    if (out.u.sky) gl.uniform1i(out.u.sky, 6);
    return out;
  }

  _renderProgram() {
    const mode = this.viewMode === "material" ? (this.lit ? 4 : 0)
      : this.viewMode === "temperature" ? 1 : this.viewMode === "wind" ? 2 : 3;
    const relief = this.viewMode === "material" ? (this.reliefMode === "dunes" ? 2 : this.reliefMode === "edges" ? 1 : 0) : 0;
    const key = mode * 3 + relief;
    if (!this._render.has(key)) this._render.set(key,this._createRenderProgram(mode,relief));
    return this._render.get(key);
  }

  /**
   * @param {number} width
   * @param {number} height
   */
  setWorldSize(width, height) {
    const gl = this.gl;
    if (this.minifier) this.minifier.release(gl);
    const prevW = this.width | 0;
    const prevH = this.height | 0;
    this.width = width | 0;
    this.height = height | 0;
    if (this.width > 0 && this.height > 0) {
      if (prevW > 0 && prevH > 0) {
        const ux = prevW <= 1 ? 0.5 : (this.caSeedX | 0) / (prevW - 1);
        const uy = prevH <= 1 ? 0.5 : (this.caSeedY | 0) / (prevH - 1);
        this.caSeedX = Math.round(ux * Math.max(0, this.width - 1)) | 0;
        this.caSeedY = Math.round(uy * Math.max(0, this.height - 1)) | 0;
      } else {
        this.caSeedX = (this.width >> 1) | 0;
        this.caSeedY = (this.height - 2) | 0;
      }

      // Clamp away from boundary walls / open top row.
      const minX = this.width >= 3 ? 1 : 0;
      const maxX = this.width >= 3 ? this.width - 2 : this.width - 1;
      const minY = this.height >= 2 ? 1 : 0;
      const maxY = this.height >= 3 ? this.height - 2 : this.height - 1;
      this.caSeedX = Math.max(minX, Math.min(maxX, this.caSeedX | 0));
      this.caSeedY = Math.max(minY, Math.min(maxY, this.caSeedY | 0));
      this.caHasSeed = true;
      this.caGen = 0;
    }

    for (let i = 0; i < 2; i++) {
      if (this._stateTex[i]) gl.deleteTexture(this._stateTex[i]);
      if (this._energyTex[i]) gl.deleteTexture(this._energyTex[i]);
      if (this._worldFb[i]) gl.deleteFramebuffer(this._worldFb[i]);

      const stateTex = createRgba8uiTexture(gl, { width: this.width, height: this.height });
      const energyTex = createRgba8uiTexture(gl, { width: this.width, height: this.height });
      const fb = createFramebufferForTextures(gl, [stateTex, energyTex]);

      this._stateTex[i] = stateTex;
      this._energyTex[i] = energyTex;
      this._worldFb[i] = fb;
    }
    this._front = 0;
    this.tick = 0;
    this.clear();
    if (this._caTex[0]) this._ensureCaBuffers();
  }

  /**
   * Clears world to air + boundary stone.
   */
  clear() {
    this.pristine = true;
    const gl = this.gl;
    this.tick = 0;
    this.caGen = 0;

    // Avoid feedback loops by ensuring state textures aren't bound for sampling.
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);

    const { program, u } = this._clear;
    this._useProgram(program);
    gl.uniform2i(u.size, this.width, this.height);
    gl.uniform1ui(u.ambientTemp, this.ambientTemp >>> 0);
    gl.uniform1i(u.walls, this.wallsEnabled ? 1 : 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal0Tex);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal1Tex);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this._latentTex);

    // Clear both ping-pong buffers so pick/paint work consistently right away.
    this._draw(this._worldFb[0], this.width, this.height);
    this._draw(this._worldFb[1], this.width, this.height);
    this._front = 0;
    this.tick = 0;

    if (this._caTex[0]) this.setCaSeed(this.caSeedX, this.caSeedY);
  }

  /**
   * @param {boolean} enabled
   */
  setWallsEnabled(enabled) {
    const next = !!enabled;
    if (this.wallsEnabled === next) return;
    this.wallsEnabled = next;

    // Apply twice to update both ping-pong buffers.
    this._applyWallsPass();
    this._applyWallsPass();
  }

  /**
   * @param {boolean} enabled
   */
  setOpenEdgesEnabled(enabled) {
    this.openEdgesEnabled = !!enabled;
  }

  _applyWallsPass() {
    const gl = this.gl;
    const { program, u } = this._walls;

    this._useProgram(program);
    gl.uniform2i(u.size, this.width, this.height);
    gl.uniform1ui(u.ambientTemp, this.ambientTemp >>> 0);
    gl.uniform1i(u.walls, this.wallsEnabled ? 1 : 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._srcTex());

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._srcEnergyTex());

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal0Tex);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal1Tex);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this._latentTex);

    this._draw(this._dstFb(), this.width, this.height);
    this._swap();
  }

  /**
   * @param {ViewMode} mode
   */
  setViewMode(mode) {
    this.viewMode = mode;
  }

  /**
   * @param {ReliefMode} mode
   */
  setReliefMode(mode) {
    this.reliefMode = mode;
  }

  /**
   * @returns {WebGLTexture}
   */
  _srcTex() {
    return this._stateTex[this._front];
  }

  /**
   * @returns {WebGLTexture}
   */
  _srcEnergyTex() {
    return this._energyTex[this._front];
  }

  /**
   * @returns {WebGLFramebuffer}
   */
  _dstFb() {
    return this._worldFb[1 - this._front];
  }

  _swap() {
    this._front = 1 - this._front;
  }

  /**
   * @param {number[] | Int32Array} centersXY
   * @param {number} n
   * @param {number} radius
   * @returns {{x: number, y: number, w: number, h: number} | null}
   */
  _paintBounds(centersXY, n, radius) {
    if (n <= 0 || this.width <= 0 || this.height <= 0) return null;

    let minX = this.width;
    let minY = this.height;
    let maxX = -1;
    let maxY = -1;
    for (let i = 0; i < n; i++) {
      const x = centersXY[i * 2 + 0] | 0;
      const y = centersXY[i * 2 + 1] | 0;
      if (x - radius < minX) minX = x - radius;
      if (y - radius < minY) minY = y - radius;
      if (x + radius > maxX) maxX = x + radius;
      if (y + radius > maxY) maxY = y + radius;
    }

    minX = Math.max(0, minX | 0);
    minY = Math.max(0, minY | 0);
    maxX = Math.min((this.width - 1) | 0, maxX | 0);
    maxY = Math.min((this.height - 1) | 0, maxY | 0);
    if (maxX < minX || maxY < minY) return null;
    return {
      x: minX,
      y: minY,
      w: (maxX - minX + 1) | 0,
      h: (maxY - minY + 1) | 0,
    };
  }

  /**
   * @param {number} attachment
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @returns {Uint8Array}
   */
  _readAttachmentRegion(attachment, x, y, w, h) {
    const gl = this.gl;
    const ww = w | 0;
    const hh = h | 0;
    if (ww <= 0 || hh <= 0) return new Uint8Array(0);
    const out = new Uint8Array(ww * hh * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._worldFb[this._front]);
    gl.readBuffer(attachment);
    gl.readPixels(x | 0, y | 0, ww, hh, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, out);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return out;
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {Uint8Array} state
   * @param {Uint8Array} energy
   */
  _restoreRegion(x, y, w, h, state, energy) {
    this.pristine = false;
    const gl = this.gl;
    const front = this._front;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._stateTex[front]);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x | 0, y | 0, w | 0, h | 0, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, state);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._energyTex[front]);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x | 0, y | 0, w | 0, h | 0, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, energy);
  }

  /**
   * @param {Uint8Array} before
   * @param {Uint8Array} after
   * @returns {number}
   */
  _countStateChanges(before, after) {
    const len = Math.min(before.length, after.length);
    let changed = 0;
    for (let i = 0; i < len; i += 4) {
      if (
        before[i + 0] !== after[i + 0] ||
        before[i + 1] !== after[i + 1] ||
        before[i + 2] !== after[i + 2] ||
        before[i + 3] !== after[i + 3]
      ) {
        changed++;
      }
    }
    return changed;
  }

  /**
   * @param {WebGLFramebuffer | null} fb
   * @param {number} w
   * @param {number} h
   */
  _draw(fb, w, h) {
    const gl = this.gl;
    gl.bindVertexArray(this._vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * @param {WebGLProgram} program
   */
  _useProgram(program) {
    if (this._activeProgram === program) return;
    this.gl.useProgram(program);
    this._activeProgram = program;
  }

  _beginKernel(kernel) {
    const gl = this.gl;
    const { program, u } = kernel;
    this._useProgram(program);
    gl.uniform2i(u.size, this.width, this.height);
    gl.uniform1ui(u.tick, this.tick >>> 0);
    gl.uniform1ui(u.seed, this.seed);
    gl.uniform1ui(u.ambientTemp, this.ambientTemp);
    gl.uniform1i(u.walls, this.wallsEnabled ? 1 : 0);
    if (u.openEdges) gl.uniform1i(u.openEdges, this.openEdgesEnabled ? 1 : 0);
  }

  _advance() {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._srcTex());
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._srcEnergyTex());
    this._draw(this._dstFb(), this.width, this.height);
    this._swap();
  }

  _pair(dx, dy, parity, salt) {
    const gl = this.gl;
    const {u} = this._matter;
    gl.uniform2i(u.dir, dx, dy);
    gl.uniform1i(u.parity, parity);
    gl.uniform1ui(u.passSalt, salt);
    this._advance();
  }

  _caUpdatePass() {
    const ca = this._caUpdate;
    if (!ca) return;
    const src = this._caTex[this._caFront];
    const dst = this._caFb[1 - this._caFront];
    if (!src || !dst) return;

    const gl = this.gl;
    const { program, u } = ca;

    this._useProgram(program);
    const activeLen = Math.max(0, this._caActiveLen() | 0);
    gl.uniform1i(u.width, activeLen);
    gl.uniform1ui(u.rule, (this.caRule & 255) >>> 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src);

    this._draw(dst, this._caWidth | 0, 1);
    this._caFront = 1 - this._caFront;
  }

  /**
   * @param {0|1} emitAxis 0=row (emitY), 1=column (emitX)
   * @param {number} emitPos
   */
  _caApplyPass(emitAxis, emitPos) {
    const ca = this._caApply;
    if (!ca) return;
    const caTex = this._caTex[this._caFront];
    if (!caTex) return;

    const gl = this.gl;
    const { program, u } = ca;
    if (emitAxis === 0) {
      if (emitPos < 0 || emitPos >= this.height) return;
    } else {
      if (emitPos < 0 || emitPos >= this.width) return;
    }

    this._useProgram(program);
    gl.uniform2i(u.size, this.width, this.height);
    gl.uniform1ui(u.ambientTemp, this.ambientTemp >>> 0);
    gl.uniform1ui(u.paintId, (this.caPaintId & 255) >>> 0);
    gl.uniform1i(u.emitAxis, emitAxis);
    gl.uniform1i(u.emitPos, emitPos | 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._srcTex());

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._srcEnergyTex());

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, caTex);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal0Tex);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal1Tex);

    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this._latentTex);

    this._draw(this._dstFb(), this.width, this.height);
    this._swap();
  }

  _golPass() {
    const gol = this._gol;
    if (!gol) return;
    const gl = this.gl;
    const { program, u } = gol;

    this._useProgram(program);
    gl.uniform1i(u.walls, this.wallsEnabled ? 1 : 0);
    gl.uniform2i(u.size, this.width, this.height);
    gl.uniform1ui(u.seed, this.seed >>> 0);
    gl.uniform1ui(u.tick, this.tick >>> 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._srcTex());

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._srcEnergyTex());

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal0Tex);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal1Tex);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this._latentTex);

    this._draw(this._dstFb(), this.width, this.height);
    this._swap();
  }

  /**
   * Runs one simulation tick (multiple disjoint-pair passes).
   */
  step() {
    // A freshly cleared world is known to be at rest without a readback.
    if (this.pristine && !this.caEnabled && !this.golEnabled) {
      this.tick++;
      return;
    }
    this.pristine = false;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this._propTex);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal0Tex);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal1Tex);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this._latentTex);
    this._beginKernel(this._field);
    this._advance();

    // Alternating parity covers both diagonal slopes in two sweeps.
    // Mix one local sweep with one longer-range leveling sweep.
    const p = this.tick & 1;
    const q = (this.tick >> 1) & 1;
    this._beginKernel(this._matter);
    this._pair(0, -1, p, 10 + p);
    this._pair(p ? -1 : 1, -1, q, 20);
    this._pair(p ? 1 : -1, -1, 1-q, 21);
    this._pair(1, 0, p, 30);
    const stride = 3 + ((this.tick * 7) % 10);
    this._useProgram(this._flow.program);
    gl.uniform1i(this._flow.stride,stride);
    gl.uniform1i(this._flow.offset,(this.tick * 13 + (this.tick >> 2)) % (2*stride));
    this._advance();

    if (this.golEnabled && this._gol) {
      const interval = Math.max(1, this.golInterval | 0);
      if (((this.tick >>> 0) % interval) === 0) this._golPass();
    }

    if (this.caEnabled && this._caUpdate && this._caApply && this._caTex[0]) {
      const interval = Math.max(1, this.caInterval | 0);
      if (((this.tick >>> 0) % interval) === 0) {
        const dir = this.caDir | 0;
        const axis = this._caEmitAxis();
        let emitPos;
        if (dir === 0) emitPos = (this.caSeedY | 0) - (this.caGen | 0); // down
        else if (dir === 1) emitPos = (this.caSeedY | 0) + (this.caGen | 0); // up
        else if (dir === 2) emitPos = (this.caSeedX | 0) - (this.caGen | 0); // left
        else emitPos = (this.caSeedX | 0) + (this.caGen | 0); // right

        const minPos = 1;
        const maxPos = axis === 0 ? (this.height - 1) | 0 : Math.max(0, (this.width - 2) | 0);
        if (emitPos < minPos || emitPos > maxPos) {
          this.setCaSeed(this.caSeedX, this.caSeedY);
          emitPos = axis === 0 ? (this.caSeedY | 0) : (this.caSeedX | 0);
        }

        this._caApplyPass(axis, emitPos);
        this._caUpdatePass();
        this.caGen = (this.caGen + 1) | 0;
      }
    }

    this.tick++;
  }

  /**
   * Paints a filled circle into the sim grid via a GPU pass.
   * @param {number} x
   * @param {number} y
   * @param {{id: number, initialTemp: number, data: number, flags: number}} cell
   * @param {number} radius
   * @param {{addMode?: boolean, maxChanges?: number, shape?:number, filter?:number, force?:number[]} | undefined} [opts]
   * @returns {{applied: boolean, changedCells: number}}
   */
  paintCircle(x, y, cell, radius, opts) {
    return this.paintCircles([x, y], cell, radius, opts);
  }

  /**
   * Paints multiple filled circles (same radius + cell) in fewer GPU passes.
   * @param {number[] | Int32Array} centersXY Flat [x0,y0,x1,y1,...]
   * @param {{id: number, initialTemp: number, data: number, flags: number}} cell
   * @param {number} radius
   * @param {{addMode?: boolean, maxChanges?: number, shape?:number, filter?:number, force?:number[]} | undefined} [opts]
   * @returns {{applied: boolean, changedCells: number}}
   */
  paintCircles(centersXY, cell, radius, opts) {
    const gl = this.gl;
    const { program, u } = this._paint;
    const addMode = opts?.addMode ?? false;
    const maxChanges = Number.isFinite(opts?.maxChanges) ? Math.max(0, opts.maxChanges | 0) : null;
    const maxPts = 24;
    const n = Math.min(maxPts, ((centersXY.length / 2) | 0));
    if (n <= 0) return { applied: true, changedCells: 0 };

    const bounds = this._paintBounds(centersXY,n,radius);
    if (!bounds) return { applied: true, changedCells: 0 };
    const {x,y,w,h} = bounds;
    const prevState = maxChanges === null ? null : this.readRegion(x,y,w,h);

    for (let i = 0; i < n * 2; i++) this._paintCenters[i] = centersXY[i] | 0;

    this._useProgram(program);
    gl.uniform2i(u.size, this.width, this.height);
    gl.uniform1i(u.count, n);
    gl.uniform2iv(u.centers, this._paintCenters, 0, n * 2);
    gl.uniform1i(u.radius, radius | 0);
    gl.uniform1i(u.shape, opts?.shape ?? 0);
    gl.uniform1i(u.filter, opts?.filter ?? -1);
    if (opts?.force) gl.uniform4iv(u.force, opts.force);
    else gl.uniform4i(u.force,0,0,0,0);
    gl.uniform3ui(u.paintState, cell.id >>> 0, clampByte(cell.data) >>> 0, clampByte(cell.flags) >>> 0);
    gl.uniform1ui(u.paintTemp, clampByte(cell.initialTemp) >>> 0);
    gl.uniform1i(u.addMode, addMode ? 1 : 0);
    gl.uniform1i(u.walls, this.wallsEnabled ? 1 : 0);
    gl.uniform1ui(u.seed, this.seed >>> 0);
    gl.uniform1ui(u.tick, this.tick >>> 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._srcTex());

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._srcEnergyTex());

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal0Tex);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal1Tex);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this._latentTex);

    // The unused ping-pong target doubles as a scratch pad. Commit only
    // the edited rectangle, leaving the rest of the front buffer untouched.
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x,y,w,h);
    this._draw(this._dstFb(),this.width,this.height);
    gl.disable(gl.SCISSOR_TEST);
    let changedCells = 0;
    if (prevState && maxChanges !== null) {
      const next = new Uint8Array(w*h*4);
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      gl.readPixels(x,y,w,h,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,next);
      changedCells = this._countStateChanges(prevState,next);
      if (changedCells > maxChanges) return { applied: false, changedCells };
    }
    this.pristine = false;
    copyAttachments(gl,this._dstFb(),this._srcTex(),this._srcEnergyTex(),x,y,w,h);
    return { applied: true, changedCells };
  }

  /**
   * Stamps an image into the sim by mapping pixel colors to particle IDs on the GPU.
   * `originX/originY` is the bottom-left world coordinate where the image's bottom-left will be placed.
   *
   * @param {CanvasImageSource} image
   * @param {number} imgWidth
   * @param {number} imgHeight
   * @param {number} originX
   * @param {number} originY
   * @param {{edgeStone?: boolean, addMode?: boolean, allowAgents?: boolean, allowCircuits?: boolean} | undefined} [opts]
   */
  stampImage(image, imgWidth, imgHeight, originX, originY, opts) {
    const gl = this.gl;
    const edgeStone = opts?.edgeStone ?? true;
    const addMode = opts?.addMode ?? false;
    const allowAgents = opts?.allowAgents ?? false;
    const allowCircuits = opts?.allowCircuits ?? false;

    this.pristine = false;

    // Upload image to a regular RGBA8 texture (flipped so y=0 is bottom row).
    gl.bindTexture(gl.TEXTURE_2D, this._imgTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    const { program, u } = this._stamp ??= this._createStampProgram();
    this._useProgram(program);
    gl.uniform2i(u.size, this.width, this.height);
    gl.uniform2i(u.imgSize, imgWidth, imgHeight);
    gl.uniform2i(u.origin, originX | 0, originY | 0);
    gl.uniform1ui(u.ambientTemp, this.ambientTemp >>> 0);
    gl.uniform1i(u.edgeStone, edgeStone ? 1 : 0);
    gl.uniform1i(u.addMode, addMode ? 1 : 0);
    gl.uniform1i(u.walls, this.wallsEnabled ? 1 : 0);
    gl.uniform1i(u.allowAgents, allowAgents ? 1 : 0);
    gl.uniform1i(u.allowCircuits, allowCircuits ? 1 : 0);
    gl.uniform1f(u.hueStrength, this.stampHueStrength);
    gl.uniform1f(u.dither, this.stampDither);
    gl.uniform1f(u.biasPlant, this.stampBiasPlant);
    gl.uniform1f(u.biasWater, this.stampBiasWater);
    gl.uniform1f(u.biasStone, this.stampBiasStone);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._srcTex());

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._srcEnergyTex());

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this._imgTex);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this._paletteTex);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal0Tex);

    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal1Tex);

    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this._latentTex);

    this._draw(this._dstFb(), this.width, this.height);
    this._swap();
  }

  /**
   * Synchronous read for picking or checking an objective. Use Probe for live inspection.
   * @param {number} x
   * @param {number} y
   * @returns {import("./types.js").CellState}
   */
  readCell(x, y) {
    const state = this.readRegion(x, y, 1, 1);
    return { id: state[0], pressure: state[1], data: state[2], flags: state[3] };
  }

  /**
   * Reads a region of cells back to CPU (slow).
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @returns {Uint8Array}
   */
  readRegion(x, y, w, h) {
    const ww = w | 0;
    const hh = h | 0;
    if (ww <= 0 || hh <= 0) return new Uint8Array(0);
    return this._readAttachmentRegion(this.gl.COLOR_ATTACHMENT0, x, y, ww, hh);
  }

  render() {
    const gl = this.gl;
    if (this.viewMode === "material" && this.lit) {
      if (!this.lighting) this.lighting = new Lighting(this);
      this.lighting.prepare();
    }
    const r = this._renderProgram();
    const { program, u } = r;
    this._useProgram(program);
    if (u.size) gl.uniform2i(u.size, this.width, this.height);
    if (u.ambientTemp) gl.uniform1ui(u.ambientTemp, this.ambientTemp >>> 0);
    const zoomX=this.camZoom*this.fitX;
    const zoomY=this.camZoom*this.fitY;
    const minify=this.width>this.canvas.width*zoomX+0.001 || this.height>this.canvas.height*zoomY+0.001;
    if (u.camCenter) gl.uniform2f(u.camCenter, minify?0.5:this.camCenterX, minify?0.5:this.camCenterY);
    if (u.camZoom) gl.uniform2f(u.camZoom, minify?1:zoomX, minify?1:zoomY);
    if (u.time) gl.uniform1f(u.time, this.tick % 65536);
    if (u.day) gl.uniform1f(u.day, this.daylight);
    if (u.scenic) gl.uniform1i(u.scenic, this.backdrop ? 1 : 0);
    if (u.waterline) gl.uniform1f(u.waterline,this.backdrop?.waterline ?? 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._srcTex());

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._paletteTex);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this._srcEnergyTex());

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this._thermal0Tex);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this._latentTex);

    if (minify) {
      this.minifier ??= new Minifier(gl);
      this.minifier.draw(this,1/zoomX,1/zoomY);
    } else {
      this._draw(null, this.canvas.width, this.canvas.height);
    }
  }
}
