// JS and GLSL must agree on IDs and initial states, even for agent trails and image stamps.
import { Particle, ParticleFlag, defaultCellForParticle, DEFAULT_AMBIENT_TEMP } from "../particles.js";

const constants = (prefix, entries) => Object.entries(entries)
  .map(([name, value]) => `const uint ${prefix}_${name} = ${value}u;`).join("\n");

export const IDS = constants("P", Particle) + "\n" + constants("FLAG", ParticleFlag);

// The switch is compiled into the handful of shaders that create cells.
export const MAKE_CELL = `
void makeCell(uint id, out uvec4 state, out uint initialTemp) {
  initialTemp = u_ambientTemp;
  state = uvec4(id, 0u, 0u, 0u);
  switch (id) {
${Object.entries(Particle).map(([name, id]) => {
    const {data, flags, initialTemp} = defaultCellForParticle(id);
    if (!data && !flags && initialTemp === DEFAULT_AMBIENT_TEMP) return "";
    const temp = initialTemp === DEFAULT_AMBIENT_TEMP ? "" : `initialTemp = ${initialTemp}u;`;
    return `    case P_${name}: state.ba = uvec2(${data}u, ${flags}u); ${temp} break;`;
  }).filter(Boolean).join("\n")}
    default: break;
  }
}
`;

// Energy is 16-bit little endian. Velocity belongs to the location, so
// exchanging particles exchanges RG while keeping BA in place.
export const THERMAL = `
uvec4 loadThermal0(uint id) { return texelFetch(u_thermal0, ivec2(int(id), 0), 0); }
uint unpackU16(uvec2 x) { return x.x | (x.y << 8u); }
uint unpackEnergy(uvec4 v) { return unpackU16(v.rg); }
uint heatCapacity(uint id) { return max(1u, loadThermal0(id).r); }
uvec4 packEnergyKeepBA(uint e, uvec2 ba) { return uvec4(e & 255u, (e >> 8u) & 255u, ba); }
uvec4 packEnergy(uint e) { return packEnergyKeepBA(e, uvec2(128u)); }

uint tempFromEnergy(uint id, uint e) {
  uvec4 th = loadThermal0(id);
  uint c = max(1u, th.r);
  if (th.a == 0u) return min(255u, e / c);
  uvec4 lt = texelFetch(u_latent, ivec2(int(id), 0), 0);
  uint lf = unpackU16(lt.rg);
  uint lv = unpackU16(lt.ba);
  if (e < c * th.g + lf) return min(th.g, e / c);
  e -= lf;
  if (e < c * th.b + lv) return min(th.b, e / c);
  return min(255u, (e - lv) / c);
}
`;

export const PHASES = `
uint energyForTemp(uint id, uint temp) {
  uvec4 th = loadThermal0(id);
  uint e = th.r * temp;
  if (th.a != 0u) {
    uvec4 lt = texelFetch(u_latent, ivec2(int(id), 0), 0);
    uvec4 ph = texelFetch(u_thermal1, ivec2(int(id), 0), 0);
    if (id == ph.g && ph.g != ph.r) e += unpackU16(lt.rg);
    else if (id == ph.b && ph.b != ph.g) e += unpackU16(lt.rg) + unpackU16(lt.ba);
  }
  return min(65535u, e);
}

uint phaseForEnergy(uint id, uint e) {
  uvec4 th = loadThermal0(id);
  if (th.a == 0u) return id;
  uvec4 lt = texelFetch(u_latent, ivec2(int(id), 0), 0);
  uvec4 ph = texelFetch(u_thermal1, ivec2(int(id), 0), 0);
  uint lf = unpackU16(lt.rg);
  // Heating must pay the latent heat before the phase changes. While
  // cooling, give the same amount back before returning to the lower phase.
  uint melt = th.r * th.g + (id == ph.r ? lf : 0u);
  uint boil = th.r * th.b + lf + (id == ph.b ? 0u : unpackU16(lt.ba));
  if (e < melt) return ph.r;
  return e < boil ? ph.g : ph.b;
}
`;
