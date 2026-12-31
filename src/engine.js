import { GpuSim } from "./gpu-sim.js";
import {
  buildLatentTexels, buildPaletteTexels, buildPropTexels, buildThermal0Texels,
  buildThermal1Texels, createParticleDefs, createThermalDefs,
} from "./particles.js";

export const materials = createParticleDefs();

export function createEngine(canvas, width, height, seed = 528) {
  const thermal = createThermalDefs();
  return new GpuSim(canvas, materials, buildPaletteTexels(materials), buildPropTexels(materials),
    buildThermal0Texels(thermal), buildThermal1Texels(thermal), buildLatentTexels(thermal), {width,height,seed});
}
