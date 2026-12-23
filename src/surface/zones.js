// Climate zones: which ground, how much grass and which trees go with a place on a living world. On the Earth from what
// grows there (satellite, public/earth/cover.bin) and the colour of NASA's picture, on made-up worlds from latitude,
// temperature and the map's own colour. The borders between the zones are rules of thumb of our own, not a climate map.
export const COVER_KINDS = ['', 'trees', 'shrubs', 'grass', 'fields', 'town', 'bare', 'snow', 'marsh', 'mangroves', 'moss'];

const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], light = (v) => Math.max(1e-4, v) ** 2.2;

// kind: of the ground; lat, lon: degrees (lon -180..180 on the Earth); cover: one of COVER_KINDS, null if unknown;
// colour: of the map there (sRGB); real: the Earth; tempK: of the whole world. Returns a name in ZONES, or null: as ever
export function zoneOf({ kind, lat, lon = 0, cover = null, colour: map = null, real = false, tempK = 288 }) {
  const colour = map?.map(light), a = Math.abs(lat), warm = colour ? colour[0] / colour[1] : 0.9;     // red against green: 0.4 rain forest, 0.9 fields, 1.5 straw
  if (kind === 'desert') return colour && lum(colour) > (real ? 0.42 : 0.45) ? 'erg' : null;
  if (kind !== 'terran') return null;
  if (real) {
    if (cover === 'moss' || (a > 60 && cover !== 'trees' && warm < 1.25)) return 'tundra';
    // (the Gulf Stream: in Europe the firs begin further north)
    if (cover === 'trees' && a > (lat > 0 && lon > -12 && lon < 30 ? 58 : 51)) return 'taiga';
    if (warm > 1.25) return a < 24 ? 'savanna' : 'steppe';
    return a < 24 && (cover === 'trees' || cover === 'mangroves' || (!cover && warm < 0.6)) ? 'jungle' : null;
  }
  const b = a + Math.max(-20, Math.min(20, (288 - tempK) * 0.8));      // a colder world has its zones nearer to the equator
  if (b > 68) return 'tundra';
  if (b > 54) return 'taiga';
  if (warm > 1.05 && b < 45) return b < 24 ? 'savanna' : 'steppe';
  return b < 16 ? 'jungle' : null;
}

// ground: what differs from DETAIL in terrain.js. maskK: factor on the kind's own mask for the second scan; patch: how readily the second scan (b) lies in patches of its own, 0..1;
// tint: how far the ground takes the scan's true hue instead of the map's, for the two scans.
// grass: [share of the tufts, height]; trees: { much: how many, kinds: [shape, share] on the Earth }
export const ZONES = {
  jungle: { ground: { a: 'leaves', b: 'turf', size: [2.3, 2.0, 2.7], w: [0.75, 0.6, 0.45], deep: [0.05, 0.04], hue: 0.5, patch: 0.2, tint: [0.4, 0.1] },
    grass: [0.25, 1.1], trees: { much: 1.3, kinds: [['ash', 0.4], ['oak', 0.3], ['palm', 0.3], ['bush', 0.8]] } },
  savanna: { ground: { a: 'straw', b: 'clay', size: [2.0, 4.0, 2.7], w: [0.85, 0.6, 0.5], deep: [0.03, 0.04], hue: 0.6, patch: 0.6, tint: [0.6, 0.35] },
    grass: [0.5, 1.25], trees: { much: 0.2, kinds: [['ash', 0.35], ['bush', 0.65]] } },
  steppe: { ground: { a: 'straw', b: 'stones', size: [2.0, 4.0, 2.7], w: [0.85, 0.6, 0.5], deep: [0.03, 0.05], hue: 0.6, patch: 0.45, tint: [0.6, 0.35] },
    grass: [0.6, 0.75], trees: { much: 0.06, kinds: [['bush', 0.8], ['oak', 0.2]] } },
  taiga: { ground: { a: 'needles', b: 'lichen', size: [2.0, 3.0, 2.7], w: [0.85, 0.5, 0.45], deep: [0.035, 0.05], hue: 0.6, patch: 0.6, tint: [0.7, 0.5] },
    grass: [0.22, 0.8], trees: { much: 1.1, kinds: [['conifer', 0.42], ['conifer', 0.4], ['birch', 0.18], ['bush', 0.2]] } },
  tundra: { ground: { a: 'turf', b: 'lichen', size: [2.0, 3.0, 2.7], w: [0.8, 0.5, 0.45], deep: [0.04, 0.06], hue: 0.6, patch: 1, tint: [0.35, 0.6] },
    grass: [0.45, 0.45], trees: { much: 0.05, kinds: [['bush', 1]] } },
  // seas of pale sand, with pans of cracked clay in the hollows instead of stones
  erg: { ground: { a: 'sand', b: 'clay', size: [2.5, 4.0, 1.8], w: [0.7, 0.5, 0.5], deep: [0.015, 0.03], maskK: 0, patch: 0.12, tint: [0.4, 0.4] }, stones: 0.1 },
};

// mean hue of the scans, relative to their brightness (build-ground.py prints it)
export const HUES = { leaves: [1.44, 0.9, 0.31], clay: [1.16, 0.97, 0.71], straw: [1.29, 0.92, 0.61], needles: [1.38, 0.89, 0.54], lichen: [1.08, 1.03, 0.65], turf: [1.18, 1.01, 0.47], stones: [1.49, 0.86, 0.38], sand: [1.54, 0.84, 0.38] };
