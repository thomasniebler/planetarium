// Hand-picked real objects for the Local Group scene. Coordinates are J2000 degrees; distances in light-years.
// The build script (build.mjs) overrides ra/dec of Messier objects from the catalogue file and warns when a
// hand-typed position disagrees with the photograph that belongs to it.
//
// type: en = emission nebula, pn = planetary nebula, snr = supernova remnant, dn = dark nebula,
//       oc = open cluster, x = something else.   size = angular size in arcminutes as seen from the Sun.
// Distances: Kuhn et al. 2019 (Gaia DR2: M16, M8, M20, M17, Carina), Menten et al. 2007 / Kounkel et al. 2017
// (Orion), Gaia Collaboration 2018 (Pleiades, Hyades, Praesepe), Bailer-Jones et al. 2021 (planetary nebulae),
// Trimble 1973 / Kaplan et al. 2008 (Crab), Fesen et al. 2018 (Veil), Pietrzyński et al. 2019 (LMC),
// Miller-Jones et al. 2021 (Cyg X-1), Zeidler et al. 2015 (Westerlund 2).
export const DSOS = [
  { key: 'pillars', name: 'Pillars of Creation', ra: 274.7197, dec: -13.8394, dist: 5700, size: 2.8, type: 'en', photo: 'pillars',
    note: 'Columns of gas and dust inside the Eagle Nebula (M16), about 4–5 light-years tall' },
  { key: 'm16', m: 16, name: 'Eagle Nebula (M16)', dist: 5700, size: 32, type: 'en', photo: 'eagle' },
  { key: 'm42', m: 42, name: 'Orion Nebula (M42)', dist: 1344, size: 65, type: 'en', photo: 'orion' },
  { key: 'horsehead', name: 'Horsehead Nebula', ra: 85.2542, dec: -2.4533, dist: 1375, size: 7, type: 'dn', photo: 'horsehead' },
  { key: 'm1', m: 1, name: 'Crab Nebula (M1)', dist: 6500, size: 6.4, type: 'snr', photo: 'crab',
    note: 'Remnant of the supernova seen in 1054' },
  { key: 'carina', name: 'Carina Nebula', ra: 161.265, dec: -59.684, dist: 7500, size: 120, type: 'en', photo: 'carina' },
  { key: 'm8', m: 8, name: 'Lagoon Nebula (M8)', dist: 4100, size: 90, type: 'en', photo: 'lagoon' },
  { key: 'm20', m: 20, name: 'Trifid Nebula (M20)', dist: 4100, size: 28, type: 'en', photo: 'trifid' },
  { key: 'm17', m: 17, name: 'Omega Nebula (M17)', dist: 5500, size: 11, type: 'en', photo: 'omega' },
  { key: 'helix', name: 'Helix Nebula', ra: 337.4108, dec: -20.8372, dist: 655, size: 25, type: 'pn', photo: 'helix' },
  { key: 'm57', m: 57, name: 'Ring Nebula (M57)', dist: 2570, size: 2.1, type: 'pn', photo: 'ring' },
  { key: 'm27', m: 27, name: 'Dumbbell Nebula (M27)', dist: 1270, size: 8, type: 'pn' },
  { key: 'butterfly', name: 'Butterfly Nebula (NGC 6302)', ra: 258.4323, dec: -37.1035, dist: 3400, size: 2.7, type: 'pn', photo: 'butterfly' },
  { key: 'bubble', name: 'Bubble Nebula (NGC 7635)', ra: 350.1754, dec: 61.1912, dist: 7100, size: 5, type: 'en', photo: 'bubble' },
  { key: 'catseye', name: "Cat's Eye Nebula (NGC 6543)", ra: 269.6392, dec: 66.6331, dist: 4500, size: 0.4, type: 'pn' },
  { key: 'rosette', name: 'Rosette Nebula', ra: 97.98, dec: 4.94, dist: 5000, size: 80, type: 'en' },
  { key: 'namerica', name: 'North America Nebula', ra: 314.75, dec: 44.37, dist: 2590, size: 120, type: 'en' },
  { key: 'veil', name: 'Veil Nebula (Cygnus Loop)', ra: 312.75, dec: 30.67, dist: 2400, size: 180, type: 'snr' },
  { key: 'rhooph', name: 'Rho Ophiuchi clouds', ra: 246.4, dec: -23.45, dist: 450, size: 240, type: 'dn' },
  { key: 'coalsack', name: 'Coalsack', ra: 193.0, dec: -62.7, dist: 590, size: 350, type: 'dn' },
  { key: 'vela', name: 'Vela supernova remnant', ra: 128.83, dec: -45.18, dist: 940, size: 480, type: 'snr' },
  { key: 'wd2', name: 'Westerlund 2', ra: 156.0271, dec: -57.7634, dist: 13400, size: 7, type: 'en', photo: 'westerlund2' },
  { key: 'tarantula', name: 'Tarantula Nebula (30 Doradus)', ra: 84.676, dec: -69.101, dist: 162000, size: 40, type: 'en',
    note: 'The largest star-forming region of the Local Group, inside the Large Magellanic Cloud' },
  { key: 'm45', m: 45, name: 'Pleiades (M45)', dist: 444, size: 110, type: 'oc' },
  { key: 'hyades', name: 'Hyades', ra: 66.75, dec: 15.87, dist: 153, size: 330, type: 'oc' },
  { key: 'm44', m: 44, name: 'Beehive Cluster (M44)', dist: 610, size: 95, type: 'oc' },
  { key: 'double', name: 'Double Cluster (h + χ Persei)', ra: 35.0, dec: 57.13, dist: 7600, size: 60, type: 'oc' },
  { key: 'jewelbox', name: 'Jewel Box (NGC 4755)', ra: 193.4, dec: -60.37, dist: 6400, size: 10, type: 'oc' },
  { key: 'm7', m: 7, name: 'Ptolemy Cluster (M7)', dist: 980, size: 80, type: 'oc' },
  { key: 'm11', m: 11, name: 'Wild Duck Cluster (M11)', dist: 6100, size: 14, type: 'oc' },
  { key: 'sgra', name: 'Sagittarius A* (Galactic centre)', ra: 266.41684, dec: -29.00781, dist: 26745, size: 0, type: 'x',
    note: 'Black hole of 4.3 million solar masses at the centre of the Milky Way' },
  { key: 'cygx1', name: 'Cygnus X-1 (black hole)', ra: 299.5903, dec: 35.2016, dist: 7200, size: 0, type: 'x' },
];

// Photographs. `id` is the image number at eso.org / esahubble.org; field of view (arcminutes) and orientation
// (degrees that north is turned to the left of "up") are the values those archives publish for it. The centres were
// checked against the Digitized Sky Survey with register.py: the Hubble frames agree with the archive to 4 arcseconds
// or better and keep its value; the ESO frames were off by 22 to 581 arcseconds and carry the measured centre instead.
// (The Ring Nebula frame is too small and too empty of stars for that check to be conclusive; archive value kept.)
// All are released under CC BY 4.0 (https://www.eso.org/public/copyright/, https://esahubble.org/copyright/).
const ESO = (id) => `https://cdn.eso.org/images/screen/${id}.jpg`;
const HUB = (id) => `https://cdn.esahubble.org/archives/images/screen/${id}.jpg`;
const hms = (h, m, s) => 15 * (h + m / 60 + s / 3600);
const dms = (sign, d, m, s) => sign * (d + m / 60 + s / 3600);
export const PHOTOS = [
  { key: 'pillars', url: HUB('heic1501a'), ra: hms(18, 18, 52.72), dec: dms(-1, 13, 50, 21.97), fov: [4.53, 4.72], north: 35.0,
    credit: 'NASA, ESA/Hubble and the Hubble Heritage Team', page: 'https://esahubble.org/images/heic1501a/' },
  { key: 'eagle', url: ESO('eso0926a'), ra: 274.7067, dec: -13.76526, /* archive: 197″ off */ fov: [32.08, 32.08], north: 0,
    credit: 'ESO', page: 'https://www.eso.org/public/images/eso0926a/' },
  { key: 'orion', url: ESO('eso1103a'), ra: 83.74962, dec: -5.44759, /* archive: 330″ off */ fov: [35.49, 34.10], north: 0,
    credit: 'ESO/Igor Chekalin', page: 'https://www.eso.org/public/images/eso1103a/' },
  { key: 'horsehead', url: HUB('heic1307a'), ra: hms(5, 41, 0.99), dec: dms(-1, 2, 27, 11.92), fov: [5.78, 6.04], north: 103.0,
    credit: 'NASA, ESA and the Hubble Heritage Team (AURA/STScI)', page: 'https://esahubble.org/images/heic1307a/' },
  { key: 'crab', url: HUB('heic0515a'), ra: hms(5, 34, 32.53), dec: dms(1, 22, 0, 54.87), fov: [6.41, 6.41], north: 0,
    credit: 'NASA, ESA and Allison Loll/Jeff Hester (Arizona State University)', page: 'https://esahubble.org/images/heic0515a/' },
  { key: 'carina', url: ESO('eso1250a'), ra: 161.28344, dec: -59.86688, /* archive: 22″ off */ fov: [61.82, 66.34], north: 0,
    credit: 'ESO; VPHAS+ Consortium/Cambridge Astronomical Survey Unit', page: 'https://www.eso.org/public/images/eso1250a/' },
  { key: 'lagoon', url: ESO('eso1403a'), ra: 271.02685, dec: -24.27079, /* archive: 581″ off */ fov: [58.12, 39.74], north: -0.1,
    credit: 'ESO/VPHAS+ team', page: 'https://www.eso.org/public/images/eso1403a/' },
  { key: 'trifid', url: ESO('eso0930a'), ra: 270.57802, dec: -22.94313, /* archive: 336″ off */ fov: [13.89, 22.82], north: 0.2,
    credit: 'ESO', page: 'https://www.eso.org/public/images/eso0930a/' },
  { key: 'omega', url: ESO('eso0925a'), ra: 275.20361, dec: -16.17594, /* archive: 29″ off */ fov: [8.57, 8.57], north: -179.0,
    credit: 'ESO', page: 'https://www.eso.org/public/images/eso0925a/' },
  { key: 'helix', url: ESO('eso0907a'), ra: 337.41016, dec: -20.82536, /* archive: 43″ off */ fov: [28.02, 25.94], north: 0.1,
    credit: 'ESO', page: 'https://www.eso.org/public/images/eso0907a/' },
  { key: 'ring', url: HUB('heic1310a'), ra: hms(18, 53, 35.21), dec: dms(1, 33, 1, 44.13), fov: [2.10, 2.10], north: 11.7,
    credit: "NASA, ESA and C. Robert O'Dell (Vanderbilt University)", page: 'https://esahubble.org/images/heic1310a/' },
  { key: 'butterfly', url: HUB('heic0910h'), ra: hms(17, 13, 43.76), dec: dms(-1, 37, 6, 12.51), fov: [2.35, 2.74], north: -128.4,
    credit: 'NASA, ESA and the Hubble SM4 ERO Team', page: 'https://esahubble.org/images/heic0910h/' },
  { key: 'bubble', url: HUB('heic1608a'), ra: hms(23, 20, 42.09), dec: dms(1, 61, 11, 28.39), fov: [5.19, 4.93], north: 33.6,
    credit: 'NASA, ESA and the Hubble Heritage Team', page: 'https://esahubble.org/images/heic1608a/' },
  { key: 'westerlund2', url: HUB('heic1509a'), ra: hms(10, 24, 6.50), dec: dms(-1, 57, 45, 48.42), fov: [7.44, 5.57], north: 8.8,
    credit: 'NASA, ESA, the Hubble Heritage Team (STScI/AURA), A. Nota (ESA/STScI) and the Westerlund 2 Science Team',
    page: 'https://esahubble.org/images/heic1509a/' },
  { key: 'omegacen', url: ESO('eso0844a'), ra: 201.68592, dec: -47.49371, /* archive: 57″ off */ fov: [31.88, 29.99], north: 0,
    credit: 'ESO', page: 'https://www.eso.org/public/images/eso0844a/' },
];

// Large galaxies just outside the Local Group that the Local Volume Database (a dwarf-galaxy catalogue) leaves out.
// Distances (kpc) from Karachentsev et al. 2013 (Updated Nearby Galaxy Catalog); mv = absolute V magnitude.
export const NEIGHBOURS = [
  { name: 'M81', ra: 148.888, dec: 69.065, dist: 3630, mv: -21.1 },
  { name: 'M82', ra: 148.968, dec: 69.680, dist: 3530, mv: -19.6 },
  { name: 'NGC 2403', ra: 114.214, dec: 65.603, dist: 3180, mv: -19.3 },
  { name: 'Sculptor Galaxy (NGC 253)', ra: 11.888, dec: -25.288, dist: 3700, mv: -20.9 },
  { name: 'Centaurus A (NGC 5128)', ra: 201.365, dec: -43.019, dist: 3680, mv: -21.2 },
  { name: 'NGC 4945', ra: 196.364, dec: -49.468, dist: 3470, mv: -20.3 },
  { name: 'Circinus Galaxy', ra: 213.291, dec: -65.339, dist: 4200, mv: -19.9 },
  { name: 'IC 342', ra: 56.702, dec: 68.096, dist: 3280, mv: -20.7 },
  { name: 'Maffei 1', ra: 39.148, dec: 59.655, dist: 3400, mv: -20.4 },
  { name: 'Southern Pinwheel (M83)', ra: 204.254, dec: -29.866, dist: 4900, mv: -20.9 },
];

// Common names for globular clusters and dwarf galaxies (keyed by the catalogue name).
export const ALIASES = {
  'NGC 5139': 'Omega Centauri', 'NGC 104': '47 Tucanae', 'NGC 6205': 'M13 (Hercules Cluster)', 'NGC 5272': 'M3',
  'NGC 5904': 'M5', 'NGC 6121': 'M4', 'NGC 6656': 'M22', 'NGC 7078': 'M15', 'NGC 7089': 'M2', 'NGC 6341': 'M92',
  'NGC 6752': 'NGC 6752', 'NGC 6397': 'NGC 6397', 'NGC 5024': 'M53', 'NGC 6254': 'M10', 'NGC 6218': 'M12',
  'NGC 6809': 'M55', 'NGC 6838': 'M71', 'NGC 1904': 'M79', 'NGC 6266': 'M62', 'NGC 6273': 'M19',
  'NGC 6093': 'M80', 'NGC 6626': 'M28', 'NGC 6715': 'M54', 'NGC 2419': 'NGC 2419 (Intergalactic Wanderer)',
  'Sagittarius': 'Sagittarius Dwarf', 'M 32': 'M32', 'NGC 205': 'M110 (NGC 205)', 'NGC 6822': "Barnard's Galaxy (NGC 6822)",
  'Carina': 'Carina Dwarf', 'Draco': 'Draco Dwarf', 'Fornax': 'Fornax Dwarf', 'Sculptor': 'Sculptor Dwarf',
  'Sextans': 'Sextans Dwarf', 'Ursa Minor': 'Ursa Minor Dwarf', 'Hercules': 'Hercules Dwarf', 'Phoenix': 'Phoenix Dwarf',
  'Tucana': 'Tucana Dwarf', 'Cetus': 'Cetus Dwarf', 'Antlia': 'Antlia Dwarf', 'Aquarius': 'Aquarius Dwarf',
  'Coma Berenices': 'Coma Berenices Dwarf',
};

// Stars people ask for under another name than the catalogue's proper name.
export const STAR_ALIASES = { 'Rigil Kentaurus': 'Alpha Centauri' };
