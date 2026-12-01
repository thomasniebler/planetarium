// Scenarios, ground stations and test periods from the diploma thesis
// T. Niebler, "Clusteralgorithmen für Multisatellitensysteme", Uni Würzburg, Lehrstuhl für Robotik und Telematik, 2011.
//   Scenario 1: 13 real satellites on 3 similar orbits (TLEs from Appendix A.1)
//   Scenario 2: 7 real satellites from one launch (17 April 2007, Appendix A.2)
//   Scenario 3: 50 random, nearly identical orbits right after deployment (QB50-like, Table 4.1)
//   Scenario 4: the same 50 satellites spread out like a "string of pearls" (Table 4.2)
import { rng } from '../galaxy/units.js';

// TLEs as printed in Appendix A (whitespace-separated fields; rebuilt into fixed-width lines below)
const TLE_1 = `
UWE-I|1 28892U 05043C 11025.15965966 .00000138 00000-0 38156-4 0 8399|2 28892 097.9832 266.0393 0016709 312.1614 047.8170 14.59976977279480
NCUBE2|1 28897U 05043H 11025.16070514 .00000142 00000-0 38758-4 0 3557|2 28897 097.9852 266.7952 0016732 312.8581 047.1209 14.60191117271677
CUBESAT X-IV|1 28895U 05043F 11025.17703811 .00000186 00000-0 48141-4 0 7840|2 28895 097.9867 266.9231 0017197 312.1900 047.7833 14.59998582279370
COMPASS I|1 32787U 08021E 11024.76201212 .00000563 00000-0 77283-4 0 8913|2 32787 097.8666 091.1589 0014772 285.6347 074.3256 14.82119723148312
SEEDS2|1 32791U 08021J 11025.08908587 .00000643 00000-0 87841-4 0 8812|2 32791 097.8669 091.4593 0015022 282.8823 077.0680 14.81865303148317
AAUSAT II|1 32788U 08021F 11025.75508789 .00000714 00000-0 95942-4 0 8812|2 32788 097.8648 092.3154 0014272 282.0140 077.9516 14.82282667148474
DELFIC 3|1 32789U 08021G 11025.80025399 .00000242 00000-0 36726-4 0 8989|2 32789 097.8751 093.1232 0014431 280.0971 079.8621 14.82557911148489
CAN-X 2|1 32790U 08021H 11025.21548402 .00000371 00000-0 53616-4 0 8879|2 32790 097.8651 091.5990 0014498 284.6732 075.2892 14.81782976148346
CAN-X 6|1 32784U 08021B 11025.84078733 .00000041 00000-0 12001-4 0 9010|2 32784 097.8684 091.8172 0014834 276.8512 083.0938 14.81330860148410
OCEANSAT 2|1 35931U 09051A 11025.34637221 .00006032 00000-0 15388-2 0 9249|2 35931 098.2789 124.0434 0002182 150.7139 209.3873 14.50883851 70915
SWISSCUBE|1 35932U 09051B 11025.30211946 .00005241 00000-0 12986-2 0 7956|2 35932 098.3302 126.3937 0006128 216.7544 143.2336 14.52323671 70975
BEESAT|1 35933U 09051C 11025.25313138 .00007828 00000-0 19109-2 0 8595|2 35933 098.3267 126.5531 0005697 236.3456 123.6591 14.52875572 71000
UWE-2|1 35934U 09051D 11025.31145966 .00003314 00000-0 81574-3 0 6719|2 35934 098.3228 126.4547 0005668 240.1865 119.8219 14.52878777 71014`;

const TLE_2 = `
CP-4|1 31132U 07012Q 11025.04034972 .00000235 00000-0 61783-4 0 998|2 31132 097.9109 064.1389 0084584 244.7998 114.4378 14.55415361200386
AeroCube 2|1 31133U 07012R 11025.04618409 .00000157 00000-0 44866-4 0 606|2 31133 097.9122 064.1439 0084700 244.9044 114.3329 14.55403368200381
CSTB-1|1 31122U 07012F 11025.00963068 .00000556 00000-0 13192-3 0 1267|2 31122 097.9160 064.4553 0084439 245.0299 114.2105 14.55523201200519
MAST|1 31126U 07012K 11025.14343586 .00000077 00000-0 28059-4 0 685|2 31126 097.9097 060.3480 0093523 255.8206 103.2608 14.53666880200309
CP-3|1 31129U 07012N 11025.54440186 .00000077 00000-0 28602-4 0 7812|2 31129 097.9133 057.9106 0101210 263.7751 095.1899 14.52367422200137
CAPE 1|1 31130U 07012P 11024.58140183 .00000060 00000-0 24670-4 0 884|2 31130 097.9149 056.8111 0101621 267.3410 091.6124 14.52282445199790
Libertad-1|1 31128U 07012M 11025.08061661 -.00000047 00000-0 00000+0 0 1322|2 31128 097.9129 057.2335 0101598 265.7233 093.2370 14.52256999200076`;

function checksum(line) {
  let s = 0;
  for (const c of line) { if (c >= '0' && c <= '9') s += +c; else if (c === '-') s += 1; }
  return s % 10;
}

// Rebuild the column-exact TLE lines from whitespace-separated fields.
function rebuild(l1, l2) {
  const a = l1.trim().split(/\s+/), b = l2.trim().split(/\s+/);
  const [, num, intl, epoch, ndot, nddot, bstar, eph] = a;
  const elnum = a[8].slice(0, -1);
  let line1 = `1 ${num.padStart(6)} ${intl.padEnd(8)} ${epoch.padStart(14)} ${ndot.padStart(10)} ${nddot.padStart(8)} ${bstar.padStart(8)} ${eph} ${elnum.padStart(4)}`;
  line1 += checksum(line1);
  // mean motion (11 characters) and revolution number may be glued together in the printed version
  const rest = b.slice(7).join('');
  const mm = rest.slice(0, 11), rev = rest.slice(11, -1);
  let line2 = `2 ${b[1].padStart(5)} ${b[2].padStart(8)} ${b[3].padStart(8)} ${b[4]} ${b[5].padStart(8)} ${b[6].padStart(8)} ${mm.padStart(11)}${rev.padStart(5)}`;
  line2 += checksum(line2);
  return [line1, line2];
}

const parseTLEs = (txt) => txt.trim().split('\n').map((row) => {
  const [name, l1, l2] = row.split('|');
  const [line1, line2] = rebuild(l1, l2);
  return { name, tle: [line1, line2] };
});

// Ground stations (Tables 4.3–4.5): 3 in Europe, 4 in the USA, 5 in East Asia (12 in total).
export const GROUND_STATIONS = [
  { name: 'Würzburg', lat: 49.7878, lon: 9.9361, group: 0 },
  { name: 'Berlin', lat: 52.5167, lon: 13.4, group: 0 },
  { name: 'Kiruna', lat: 67.85, lon: 20.2167, group: 0 },
  { name: 'New York', lat: 40.7143, lon: -74.006, group: 1 },
  { name: 'San Francisco', lat: 37.7749, lon: -122.4194, group: 1 },
  { name: 'Austin', lat: 30.2672, lon: -97.7431, group: 1 },
  { name: 'Washington, D.C.', lat: 38.8951, lon: -77.0364, group: 1 },
  { name: 'Beijing', lat: 39.9829, lon: 116.3883, group: 2 },
  { name: 'Tokyo', lat: 35.685, lon: 139.7514, group: 2 },
  { name: 'Seoul', lat: 37.5985, lon: 126.9783, group: 2 },
  { name: 'Shanghai', lat: 31.1094, lon: 121.3681, group: 2 },
  { name: 'Taiwan', lat: 23.2092, lon: 120.1872, group: 2 },
];
export const GROUPS = ['Europe', 'USA', 'East Asia'];
export const GROUP_SIZE = GROUPS.map((_, g) => GROUND_STATIONS.filter((s) => s.group === g).length);

// Start of all simulations: the TLE epochs are 24/25 January 2011.
export const START = Date.UTC(2011, 0, 25, 0, 0, 0);

// Test periods (section 4.3): 180 snapshots each
export const PERIODS = {
  short: { label: '1 day, every 8 min', stepMin: 8, steps: 180 },
  long: { label: '2 months, every 8 h', stepMin: 480, steps: 180 },
};

// Random scenarios 3 and 4 (Tables 4.1 and 4.2). random_int(1000 m) and random_double(d) are uniform on [0, k].
function randomOrbits(spread, seed) {
  const r = rng(seed);
  return Array.from({ length: 50 }, (_, i) => ({
    name: `QB-${String(i + 1).padStart(2, '0')}`,
    kepler: {
      a: 6778.14 + Math.floor(r() * 1001) / 1000, // km
      e: 0.002 * r(),
      i: 98.5 + 1.5 * r(),
      argp: 5,
      raan: 0,
      M: 5 + (spread ? 5 * i : 0) + (4 * r() - 2),
    },
  }));
}

export function makeScenario(id, seed = 2011) {
  switch (id) {
    case 1: return { id, label: '1 – Similar orbits (13 real satellites)', sats: parseTLEs(TLE_1) };
    case 2: return { id, label: '2 – Nearly identical orbits (7 real satellites)', sats: parseTLEs(TLE_2) };
    case 3: return { id, label: '3 – 50 satellites right after deployment', sats: randomOrbits(false, seed) };
    default: return { id: 4, label: '4 – 50 satellites strung out along the orbit', sats: randomOrbits(true, seed) };
  }
}
