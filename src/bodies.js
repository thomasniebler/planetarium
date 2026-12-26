// Body catalogue. Physics units: AU, days, solar masses (ecliptic J2000, z = north).

export const AU_KM = 149597870.7;
export const MSUN_KG = 1.98847e30;
export const G0 = 2.959122082855911e-4; // AU^3 / (Msun day^2)

// Planet elements at J2000: [a (AU), e, I (deg), L (deg), long. of perihelion (deg), long. of asc. node (deg)]
// tilt = obliquity (deg), poleLon = ecliptic longitude the pole leans towards (deg, mostly cosmetic)
// rotH = sidereal rotation period (hours). Moons are placed on circular orbits and rotate once per orbit.
export const BODIES = [
  { name: 'Sun', tex: 'sun', mass: 1, radiusKm: 695700, rotH: 609.1, tilt: 7.25, poleLon: 76, color: '#ffd27a' },

  { name: 'Mercury', tex: 'mercury', seed: 1.3, mass: 1.6601e-7, radiusKm: 2439.7, rotH: 1407.6, tilt: 0.03,
    el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    color: '#b5aca3', bump: 0.035 },

  { name: 'Venus', tex: 'venus', seed: 2.7, mass: 2.4478e-6, radiusKm: 6051.8, rotH: 5832.5, tilt: 177.36, poleLon: 30,
    el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    color: '#e8cf9a', atmo: { color: [1.0, 0.82, 0.5], strength: 0.9, dense: 0.12, height: 0.0035, haze: [1, 0.86, 0.6, 0.5], forward: 0.7 } },

  { name: 'Earth', tex: 'earth', seed: 4.1, mass: 3.0035e-6, radiusKm: 6371, rotH: 23.934, tilt: 23.44, poleLon: 90,
    el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
    color: '#6fa8ff', bump: 0.02, clouds: true, atmo: { color: [0.35, 0.6, 1.0], strength: 1.0, dense: 0.21, height: 0.0026, haze: [1, 1, 1, 0.022], ozone: 1 } },
  { name: 'Moon', parent: 'Earth', tex: 'moon', seed: 5.9, massKg: 7.342e22, radiusKm: 1737.4, aKm: 384400,
    plane: 'ecliptic', incl: 5.14, phase: 0.8, color: '#c9c9c9', bump: 0.035 },

  { name: 'Mars', tex: 'mars', seed: 7.7, mass: 3.2271e-7, radiusKm: 3389.5, rotH: 24.623, tilt: 25.19, poleLon: 150,
    el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    color: '#e07a4a', bump: 0.025, snowM: 12000, atmo: { color: [0.95, 0.6, 0.4], strength: 0.35, dense: 0.03, height: 0.0042, haze: [1, 0.72, 0.48, 0.13], forward: 0.65 } },
  { name: 'Phobos', parent: 'Mars', tex: 'darkrock', seed: 8.3, massKg: 1.066e16, radiusKm: 11.3, aKm: 9376,
    phase: 1.0, color: '#9c8f84', bump: 0.05, shape: [1, 0.82, 0.72] },
  { name: 'Deimos', parent: 'Mars', tex: 'darkrock', seed: 9.1, massKg: 1.48e15, radiusKm: 6.2, aKm: 23463,
    phase: 4.0, color: '#a89d92', bump: 0.04, shape: [1, 0.8, 0.7] },

  { name: 'Jupiter', tex: 'jupiter', seed: 11.5, mass: 9.5458e-4, radiusKm: 69911, rotH: 9.925, tilt: 3.13, poleLon: 200,
    el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    color: '#e0b98a', oblate: 0.935, atmo: { color: [0.55, 0.75, 1.0], dense: 0.03, height: 0.0012, haze: [1, 0.9, 0.75, 0.02], forward: 0.6 } },
  { name: 'Io', parent: 'Jupiter', tex: 'io', seed: 12.2, massKg: 8.93e22, radiusKm: 1821.6, aKm: 421700,
    phase: 0.3, color: '#e8d560', bump: 0.012 },
  { name: 'Europa', parent: 'Jupiter', tex: 'europa', seed: 13.8, massKg: 4.8e22, radiusKm: 1560.8, aKm: 671100,
    phase: 2.1, color: '#d9cfbb', bump: 0.006 },
  { name: 'Ganymede', parent: 'Jupiter', tex: 'ganymede', seed: 14.4, massKg: 1.482e23, radiusKm: 2634.1, aKm: 1070400,
    phase: 3.9, color: '#a79c90', bump: 0.02 },
  { name: 'Callisto', parent: 'Jupiter', tex: 'callisto', seed: 15.6, massKg: 1.076e23, radiusKm: 2410.3, aKm: 1882700,
    phase: 5.2, color: '#8a7a6c', bump: 0.025 },

  { name: 'Saturn', tex: 'saturn', seed: 17.9, mass: 2.8581e-4, radiusKm: 58232, rotH: 10.656, tilt: 26.73, poleLon: 80,
    el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    color: '#e6cf9c', oblate: 0.9, ring: { inner: 1.28, outer: 2.35, style: 0 }, atmo: { color: [0.7, 0.8, 1.0], dense: 0.03, height: 0.0022, haze: [1, 0.88, 0.6, 0.05], forward: 0.6 } },
  { name: 'Enceladus', parent: 'Saturn', tex: 'icy', seed: 18.5, massKg: 1.08e20, radiusKm: 252.1, aKm: 238040,
    phase: 1.7, color: '#eef4fa', bump: 0.012 },
  { name: 'Rhea', parent: 'Saturn', tex: 'grayrock', tint: [0.72, 0.71, 0.69], seed: 19.3, massKg: 2.307e21,
    radiusKm: 763.8, aKm: 527108, phase: 4.4, color: '#c8c6c1', bump: 0.03 },
  { name: 'Titan', parent: 'Saturn', tex: 'titan', seed: 20.9, massKg: 1.3452e23, radiusKm: 2574.7, aKm: 1221870,
    phase: 0.2, color: '#e3a045', atmo: { color: [1.0, 0.55, 0.16], strength: 0.9, dense: 0.45, height: 0.016, haze: [1, 0.58, 0.2, 0.9], forward: 0.55 } },

  { name: 'Uranus', tex: 'uranus', seed: 22.1, mass: 4.3662e-5, radiusKm: 25362, rotH: 17.24, tilt: 97.77, poleLon: 260,
    el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    color: '#9fe3e6', oblate: 0.977, ring: { inner: 1.95, outer: 2.03, style: 1 },
    atmo: { color: [0.6, 0.95, 1.0], strength: 0.45, dense: 0.1, height: 0.003, haze: [0.8, 0.97, 1, 0.05] } },
  { name: 'Titania', parent: 'Uranus', tex: 'grayrock', tint: [0.6, 0.57, 0.54], seed: 23.7, massKg: 3.4e21,
    radiusKm: 788.9, aKm: 435910, phase: 2.6, color: '#b3aaa0', bump: 0.03 },
  { name: 'Oberon', parent: 'Uranus', tex: 'grayrock', tint: [0.52, 0.47, 0.45], seed: 24.9, massKg: 3.08e21,
    radiusKm: 761.4, aKm: 583520, phase: 5.5, color: '#a3968f', bump: 0.035 },

  { name: 'Neptune', tex: 'neptune', seed: 26.3, mass: 5.1514e-5, radiusKm: 24622, rotH: 16.11, tilt: 28.32, poleLon: 320,
    el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    color: '#5b82f0', oblate: 0.983, atmo: { color: [0.35, 0.5, 1.0], strength: 0.6, dense: 0.12, height: 0.003, haze: [0.8, 0.9, 1, 0.04] } },
  { name: 'Triton', parent: 'Neptune', tex: 'triton', seed: 27.5, massKg: 2.14e22, radiusKm: 1353.4, aKm: 354760,
    retrograde: true, phase: 3.3, color: '#d6c4bd', bump: 0.012 },

  // Dwarf planets. Orbits: JPL Small-Body Database (osculating elements, J2000 ecliptic, propagated to J2000).
  { name: 'Ceres', tex: 'ceres', seed: 30.1, massKg: 9.384e20, radiusKm: 482.1, rotH: 9.074, tilt: 2, poleLon: 290, dwarf: true,
    el: [2.765553, 0.079692, 10.58803, 158.7456, 153.5428, 80.2486], color: '#8d8a86', bump: 0.03, shape: [1, 1, 0.925] },
  { name: 'Pluto', tex: 'pluto', seed: 31.7, massKg: 1.303e22, radiusKm: 1188.3, rotH: 153.29, tilt: 112.82, poleLon: 137.35, dwarf: true,
    el: [39.588629, 0.251838, 17.14771, 238.7719, 224.0014, 110.2924], color: '#d9b99b', bump: 0.02,
    atmo: { color: [0.45, 0.62, 1.0], strength: 0.18, dense: 0.012, height: 0.02, haze: [0.6, 0.75, 1, 0.012], forward: 0.6 } },
  // Charon orbits in Pluto's equator; both always show each other the same face
  { name: 'Charon', parent: 'Pluto', tex: 'charon', seed: 32.3, massKg: 1.586e21, radiusKm: 606, aKm: 19591,
    phase: 2.0, color: '#a9a39d', bump: 0.025 },
  { name: 'Haumea', tex: 'haumea', seed: 33.9, massKg: 4.006e21, radiusKm: 1161, rotH: 3.915, tilt: 30, poleLon: 280, dwarf: true,
    el: [43.06029, 0.194443, 28.20847, 192.0077, 2.4766, 121.7861], color: '#eeeeee', bump: 0.015, shape: [1, 0.44, 0.73] },
  { name: 'Makemake', tex: 'makemake', seed: 34.5, massKg: 3.1e21, radiusKm: 715, rotH: 22.83, tilt: 20, poleLon: 60, dwarf: true,
    el: [45.570933, 0.158889, 29.02786, 155.3903, 16.3871, 79.2948], color: '#c98f6b', bump: 0.015 },
  { name: 'Eris', tex: 'eris', seed: 35.2, massKg: 1.6466e22, radiusKm: 1163, rotH: 378.9, tilt: 45, poleLon: 200, dwarf: true,
    el: [67.933947, 0.438239, 43.92583, 21.5781, 186.7997, 36.0048], color: '#f2f2f0', bump: 0.01 },

  // Not part of the real Solar system: a passing star that sleeps until it is called (see Sim.summon).
  { name: 'Second Sun', tex: 'sun', mass: 1, radiusKm: 695700, rotH: 609.1, tilt: 0, color: '#ffb36b', guest: true },
  // Any one of the dots of the belts (solar/belts.js), once somebody wants to go there: it sleeps until then, and is a different
  // one each time. It weighs nothing for the others (mass 0), so that they go where they would without it.
  { name: 'Small body', tex: 'grayrock', mass: 0, massKg: 1e15, radiusKm: 10, rotH: 9, tilt: 0, color: '#9c948a', guest: true, rock: true },
];

// Whether nobody has blown up or reweighed anything in a system (sim: physics.js, or the planets of another star). Guests come and
// go, and the seat for a small body is empty most of the time: neither is a change.
export const untouched = (sim) => sim.defs.every((d, i) => d.guest || d.rock || (!!sim.alive[i] && (sim.massMult?.[i] ?? 1) === 1));
