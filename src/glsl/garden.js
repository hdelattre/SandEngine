// Growth and weather use the same four neighbors as the pressure field.
// Only a growing tip can produce a new tip. Stems, leaves and flowers left
// behind have a zero growth budget and never start another generation.
export const GARDEN = `
void gardenUpdate(ivec2 c, inout uint id, inout uint data, inout uint meta, uint e) {
  if (id == P_SEED) {
    ivec2 bottom = c-ivec2(0,1);
    if (!inBounds(bottom)) return;
    uint soil = loadState(bottom).r;
    if (soil!=P_DIRT && soil!=P_SAND && soil!=P_MOSS && soil!=P_MUD) return;
    uint temp = tempFromEnergy(id,e);
    if (temp<109u || temp>178u) return;
    bool wet = soil==P_MUD;
    for (int i=0; i<4 && !wet; ++i) {
      ivec2 q = c+DIRS[i];
      if (!inBounds(q)) continue;
      uint neighbor = loadState(q).r;
      wet = neighbor==P_WATER || neighbor==P_MUD;
    }
    if (wet) {
      uint gene = randByte(uvec2(c),412u);
      id = P_STEM;
      data = 9u+(gene>>4u);
      meta = gene & 7u;
    }
  } else if (id == P_STEM && data>0u && (u_tick & 3u)==0u) {
    ivec2 above = c+ivec2(0,1);
    if (data==1u || !inBounds(above)) {
      id = P_BLOOM;
      data = 2u+(meta&1u);
      meta |= 8u; // pollen at the center
    } else if (loadState(above).r==P_EMPTY) {
      data = 0u;
    }
  } else if (id == P_BLOOM) {
    data = 0u;
  } else if (id == P_FIREFLY) {
    uint r = randByte(uvec2(c),405u);
    if (meta==0u) data = r;
    data = (data+1u)&255u;
    ivec2 next = c+botDir8Vec(meta&7u);
    if (meta==0u || r<8u || !inBounds(next) || loadState(next).r!=P_EMPTY) {
      meta = 128u | (randByte(uvec2(c),407u)&7u);
    }
  }
}

void growInto(ivec2 source, ivec2 d, uvec4 parent, inout uvec4 s, inout uint e) {
  if (parent.r==P_CLOUD) {
    if (d.y!=-1 || randByte(uvec2(source),411u)>=2u) return;
    uint t = tempFromEnergy(P_CLOUD,unpackEnergy(loadEnergy(source)));
    s.r = t<125u ? P_SNOW : P_WATER;
    s.ba = uvec2(0u);
    e = energyForTemp(s.r, t);
    return;
  }
  if (parent.r==P_STEM && parent.b>1u && (u_tick&3u)==0u) {
    if (d.y==1) {
      s.rba = uvec3(P_STEM,parent.b-1u,parent.a);
    } else if (d.x!=0 && parent.b>3u && (parent.b%3u)==1u &&
               (d.x>0)==((parent.b&1u)!=0u)) {
      s.rba = uvec3(P_MOSS,0u,0u);
    } else return;
  } else if (parent.r==P_BLOOM && parent.b>0u) {
    s.rba = uvec3(P_BLOOM,parent.b-1u,parent.a&7u);
  } else return;
  e = energyForTemp(s.r,u_ambientTemp);
}
`;
