// Where everything comes from that was not made for this page: data, pictures, scans, recordings, programs. Shown in the dialog
// of src/legal.js. Whoever adds a file to public/ or a package adds a line here; tests/sources.test.mjs finds what is missing.
//   files: which files of public/ it is in ('*' stands for anything but '/', '**' for anything) · by: who has to be named
//   licence: one or more names from LICENCES · changed: what was done to it · more: the file with the details, part by part
import { PILOT } from './galaxy/antisolar.js';
import { MUSIC, licenceUrl } from './music/tracks.js';

const cc = (path) => `https://creativecommons.org/${path}/`;
export const LICENCES = {
  'CC0 1.0': cc('publicdomain/zero/1.0'), 'CC BY 4.0': cc('licenses/by/4.0'), 'CC BY 3.0 AT': cc('licenses/by/3.0/at'),
  'CC BY-SA 4.0': cc('licenses/by-sa/4.0'), 'CC BY-NC 3.0 IGO': cc('licenses/by-nc/3.0/igo'), 'CC BY-NC-SA 4.0': cc('licenses/by-nc-sa/4.0'),
  'ODbL 1.0': 'https://opendatacommons.org/licenses/odbl/1-0/', 'Apache 2.0': 'https://www.apache.org/licenses/LICENSE-2.0',
  'public domain': null, MIT: '#l-mit', ISC: '#l-isc', 'BSD 3-Clause': '#l-bsd',
  'Copernicus Sentinel terms': 'https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice',
  'no standard licence stated': null, 'our own work': null,
};

const OSM = '© OpenStreetMap contributors, Overture Maps Foundation', EARTH = 'earth/LICENSE.txt', WB = 'earth/wuerzburg/', GG = 'earth/glockner/';
const COVER = '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium';
const photo = (key, name, by, page) => ({ files: [`sky/photos/${key}.jpg`], name, by, licence: ['CC BY 4.0'], url: page, changed: 'scaled down' });
const eso = (key, name, by, id) => photo(key, name, by, `https://www.eso.org/public/images/${id}/`), hubble = (key, name, by, id) => photo(key, name, by, `https://esahubble.org/images/${id}/`);

export const SOURCES = [
  { title: 'Music', items: MUSIC.map((t) => ({ files: [`music/${t.file}`], name: t.title, by: t.by, licence: [t.licence], url: t.source, changed: 'silence cut, loudness evened out, encoded again', more: 'music/LICENSE.txt' })) },
  { title: 'Stars, galaxies and planets of other stars', items: [
    { files: ['sky/stars.bin', 'sky/sky.json'], name: 'HYG star database 4.1', by: 'David Nash (from the Hipparcos, Yale Bright Star and Gliese catalogues)', licence: ['CC BY-SA 4.0'], url: 'https://www.astronexus.com/projects/hyg', changed: 'selected, other units; our two files are under the same licence' },
    { files: ['sky/sky.json'], name: 'Figures of the constellations: d3-celestial', by: '© 2015 Olaf Frohn', licence: ['BSD 3-Clause'], url: 'https://github.com/ofrohn/d3-celestial', changed: 'selected, other format' },
    { files: ['sky/sky.json'], name: 'Star clusters and nearby galaxies: Local Volume Database', by: 'Andrew B. Pace, 2025', licence: ['CC0 1.0'], url: 'https://github.com/apace7/local_volume_database' },
    { files: ['sky/gaia.bin', 'sky/gaia.json'], name: 'Faint nearby stars and star clusters: Gaia Data Release 3', by: 'ESA/Gaia/DPAC, via NASA/IPAC IRSA', licence: ['CC BY-NC 3.0 IGO'], url: 'https://www.cosmos.esa.int/gaia', changed: 'selected; depth inside distant clusters estimated' },
    { files: ['sky/exo.json'], name: 'Known planets of other stars: NASA Exoplanet Archive', by: 'Operated by Caltech/IPAC under contract with NASA', licence: ['no standard licence stated'], url: 'https://exoplanetarchive.ipac.caltech.edu/' },
    { files: ['sky/cosmos.bin', 'sky/cosmos.json'], name: 'Distant galaxies and quasars: Sloan Digital Sky Survey, Data Release 17', by: 'SDSS Collaboration', licence: ['public domain'], url: 'https://www.sdss.org/', changed: 'distances worked out from the redshifts' },
    { files: ['sky/south.bin', 'sky/south-ids.bin', 'sky/south.json'], name: 'Distant galaxies of the southern sky: 6dF Galaxy Survey, final redshift release', by: 'Jones et al. 2009, MNRAS 399, 683, and 2004, MNRAS 355, 747; table: NASA HEASARC; some redshifts from the 2dF Galaxy Redshift Survey', licence: ['no standard licence stated'], url: 'https://heasarc.gsfc.nasa.gov/W3Browse/all/sixdfgs.html', changed: 'selected (south of −25°, good redshifts, galaxies only), distances worked out from the redshifts' },
    { files: ['sky/cmb.jpg'], name: 'Cosmic microwave background, nine-year map', by: 'NASA / WMAP Science Team, via LAMBDA', licence: ['public domain'], url: 'https://lambda.gsfc.nasa.gov/', changed: 'coloured, other projection' },
    { files: ['sky/milkyway.jpg'], name: 'Milky Way band: Deep Star Maps 2020', by: 'NASA/Goddard Space Flight Center Scientific Visualization Studio; Gaia DR2: ESA/Gaia/DPAC', licence: ['no standard licence stated'], url: 'https://svs.gsfc.nasa.gov/4851', changed: 'scaled down, brightness' },
  ] },
  { title: 'Photographs of nebulae and clusters', items: [
    hubble('pillars', 'Pillars of Creation', 'NASA, ESA/Hubble and the Hubble Heritage Team', 'heic1501a'), eso('eagle', 'Eagle Nebula', 'ESO', 'eso0926a'), eso('orion', 'Orion Nebula', 'ESO/Igor Chekalin', 'eso1103a'),
    hubble('horsehead', 'Horsehead Nebula', 'NASA, ESA and the Hubble Heritage Team (AURA/STScI)', 'heic1307a'), hubble('crab', 'Crab Nebula', 'NASA, ESA and Allison Loll/Jeff Hester (Arizona State University)', 'heic0515a'),
    eso('carina', 'Carina Nebula', 'ESO; VPHAS+ Consortium/Cambridge Astronomical Survey Unit', 'eso1250a'), eso('lagoon', 'Lagoon Nebula', 'ESO/VPHAS+ team', 'eso1403a'), eso('trifid', 'Trifid Nebula', 'ESO', 'eso0930a'),
    eso('omega', 'Omega Nebula', 'ESO', 'eso0925a'), eso('helix', 'Helix Nebula', 'ESO', 'eso0907a'), hubble('ring', 'Ring Nebula', "NASA, ESA and C. Robert O'Dell (Vanderbilt University)", 'heic1310a'),
    hubble('butterfly', 'Butterfly Nebula', 'NASA, ESA and the Hubble SM4 ERO Team', 'heic0910h'), hubble('bubble', 'Bubble Nebula', 'NASA, ESA and the Hubble Heritage Team', 'heic1608a'),
    hubble('westerlund2', 'Westerlund 2', 'NASA, ESA, the Hubble Heritage Team (STScI/AURA), A. Nota (ESA/STScI) and the Westerlund 2 Science Team', 'heic1509a'), eso('omegacen', 'Omega Centauri', 'ESO', 'eso0844a'),
  ] },
  { title: 'Pictures of galaxies', items: [
    { files: ['sky/galaxies/*.jpg', 'sky/galaxies.json'], credit: 'DSS2 colour (Caltech, STScI, ESO), via CDS hips2fits', name: 'Digitized Sky Survey 2, in colour (46 galaxies)', by: 'Caltech, STScI, ESO; colour version and access: CDS, Strasbourg (hips2fits)', licence: ['CC BY-NC-SA 4.0'], url: 'https://alasky.cds.unistra.fr/DSS/DSSColor/', changed: 'cut out, stars in front removed; our versions are under the same licence' },
    { files: ['sky/galaxies/*.jpg', 'sky/galaxies.json'], credit: 'Pan-STARRS1 DR1 (PS1 Science Consortium, STScI), via CDS hips2fits', name: 'Pan-STARRS1, Data Release 1 (37 galaxies)', by: 'PS1 Science Consortium, STScI; access: CDS, Strasbourg (hips2fits)', licence: ['no standard licence stated'], url: 'https://outerspace.stsci.edu/display/PANSTARRS/', changed: 'cut out, stars in front removed' },
    { files: ['sky/galaxies/*.jpg', 'sky/galaxies.json'], credit: 'DESI Legacy Imaging Surveys DR10, via CDS hips2fits', name: 'DESI Legacy Imaging Surveys, Data Release 10 (one galaxy)', by: 'Legacy Surveys / D. Lang (Perimeter Institute); access: CDS, Strasbourg (hips2fits)', licence: ['CC BY 4.0'], url: 'https://www.legacysurvey.org/', changed: 'cut out, stars in front removed' },
  ] },
  { title: 'Planets, moons and dwarf planets', items: [
    { files: ['worlds/moon*', 'worlds/mercury*', 'worlds/mars-n*', 'worlds/phobos*', 'worlds/ceres*', 'worlds/io*', 'worlds/europa*', 'worlds/ganymede*', 'worlds/callisto*', 'worlds/enceladus*', 'worlds/rhea*', 'worlds/triton*', 'worlds/pluto*', 'worlds/charon*', 'worlds/heights.json', 'worlds/preview.webp'],
      name: 'Maps of the solid worlds', by: 'NASA, JPL, GSFC, JHU APL, SwRI, LPI, Carnegie Institution, University of Arizona, Space Science Institute, UCLA, MPS, DLR, IDA, NRL; mosaics: USGS Astrogeology', licence: ['public domain'], url: 'https://astrogeology.usgs.gov/', changed: 'gaps filled, partly coloured by hand', more: 'worlds/LICENSE.txt' },
    { files: ['worlds/jupiter*', 'worlds/saturn*', 'worlds/uranus*', 'worlds/neptune*', 'worlds/giants.webp'], name: 'The giant planets: Hubble OPAL programme', by: 'NASA, ESA, STScI, A. Simon', licence: ['public domain'], url: 'https://archive.stsci.edu/hlsp/opal', changed: 'laid out as maps, contrast raised, gaps filled', more: 'worlds/LICENSE.txt' },
    { files: ['mars/height.bin', 'mars/colour.jpg'], name: 'Mars: heights by MOLA, colours by the Viking orbiters', by: 'NASA, GSFC, JPL, USGS Astrogeology', licence: ['public domain'], url: 'https://astrogeology.usgs.gov/', changed: 'scaled down', more: 'mars/LICENSE.txt' },
  ] },
  { title: 'The Earth', items: [
    { files: ['earth/colour.jpg', 'earth/colour-8k.avif', 'earth/cover.bin', `${WB}cover.bin`, `${WB}wide/cover.bin`, `${GG}cover.bin`], name: 'Land from space, and what grows where', by: COVER, licence: ['CC BY 4.0'], url: 'https://esa-worldcover.org/', changed: 'resampled, tones and classes merged', more: EARTH },
    { files: ['earth/colour.jpg', 'earth/colour-8k.avif'], name: 'Seas and polar regions: Blue Marble Next Generation', by: 'NASA Earth Observatory', licence: ['public domain'], url: 'https://visibleearth.nasa.gov/collection/1484/blue-marble', changed: 'relief of the sea floor made fainter' },
    { files: ['earth/clouds.avif'], name: 'Clouds of 20 March 2026: GMGSI', by: 'NOAA (GOES, Meteosat, Himawari)', licence: ['public domain'], url: 'https://registry.opendata.aws/noaa-gmgsi/', changed: 'ground taken out, clouds near the poles made up' },
    { files: ['earth/lights.avif'], name: 'Lights at night: Light Every Night (VIIRS)', by: 'World Bank, University of Michigan, NOAA', licence: ['CC BY 4.0'], url: 'https://registry.opendata.aws/wb-light-every-night/', changed: 'resampled, moonlit snow and fires taken out' },
    { files: ['earth/height.bin', 'earth/slopes*.avif', `${WB}height-*.bin`, `${WB}wide/height.bin`, `${GG}height-*.bin`], name: 'Heights: Terrain Tiles (Mapzen, Tilezen Joerd)', by: 'ETOPO1 (NOAA), GMTED2010 (USGS), SRTM (NASA); Europe: EU-DEM, produced using Copernicus data and information funded by the European Union', licence: ['public domain', 'no standard licence stated'], url: 'https://registry.opendata.aws/terrain-tiles/', changed: 'resampled, river levelled', more: EARTH },
    { files: [`${GG}height-*.bin`], name: 'Heights in Austria: Digitales Geländemodell (DGM) Österreich', by: '© offene Daten Österreichs', licence: ['CC BY 3.0 AT'], url: 'https://www.data.gv.at/', changed: 'resampled' },
    { files: ['earth/height.bin'], packages: ['world-atlas'], name: 'Coastlines: Natural Earth', by: 'Natural Earth', licence: ['public domain'], url: 'https://www.naturalearthdata.com/' },
    { files: [`${WB}photo-*.jpg`, `${WB}wide/photo.jpg`, `${GG}photo-*.jpg`], name: 'The ground round Würzburg and the Grossglockner from above', by: 'Contains modified Copernicus Sentinel data 2023 and 2025', licence: ['Copernicus Sentinel terms'], url: 'https://registry.opendata.aws/sentinel-2-l2a-cogs/', changed: 'cut out, colours' },
    { files: [`${WB}shapes/*`, `${WB}gardens/*`, `${WB}buildings.bin`, `${WB}wide/*_*.bin`], name: 'Houses round Würzburg: 3D-Gebäudemodell LoD2', by: 'Bayerische Vermessungsverwaltung – www.geodaten.bayern.de', licence: ['CC BY 4.0'], url: 'https://www.geodaten.bayern.de/', changed: 'simplified, other coordinates; gardens made up from the outlines', more: EARTH },
    { files: [`${WB}gardens/*`, `${WB}buildings.bin`, `${WB}ways.bin`, `${WB}grades.bin`, `${WB}land.bin`, `${WB}plants.bin`, `${WB}place.json`, `${WB}wide/*`, `${GG}roads.bin`, `${GG}place.json`], name: 'Streets, railways, rivers, land use, trees, further buildings', by: `${OSM}; parts of the buildings: Microsoft ML Buildings`, licence: ['ODbL 1.0'], url: 'https://www.openstreetmap.org/copyright', changed: 'selected, simplified; our files are derived databases under the same licence', more: EARTH },
    { files: ['earth/people/*'], name: 'People: MakeHuman, with its community packs', by: 'Data Collection AB, Joel Palmius, Jonas Hauquier, Margaret Toigo, culturalibre and others', licence: ['CC0 1.0'], url: 'http://www.makehumancommunity.org', changed: 'dressed, simplified, recoloured', more: EARTH },
  ] },
  { title: 'Materials and models', items: [
    { files: ['surface/*.avif', 'surface/walls/*'], name: 'Ground, stone, walls, hides and cloth', by: 'Poly Haven', licence: ['CC0 1.0'], url: 'https://polyhaven.com', changed: 'joined, scaled down; fur and scales are computed', more: 'surface/LICENSE.txt' },
    { files: ['surface/foliage.webp'], name: 'Leaves: EZ-Tree 1.1.0', by: '© 2024 Daniel Greenheck', licence: ['MIT'], url: 'https://github.com/dgreenheck/ez-tree', changed: 'joined into one picture', more: 'surface/LICENSE.txt' },
    { files: ['workshop/*'], name: 'Furniture, tools and materials of the workshop', by: 'Poly Haven', licence: ['CC0 1.0'], url: 'https://polyhaven.com', more: 'workshop/LICENSE.txt' },
    { files: ['bench/lamp.glb', 'bench/*.webp'], name: 'Street lamp, paving and rock at the end of time', by: 'Poly Haven (lamp: Josh Dean)', licence: ['CC0 1.0'], url: 'https://polyhaven.com', more: 'bench/LICENSE.txt' },
    { files: ['cat/table.webp'], name: 'The cat’s table: wood_table_worn', by: 'Poly Haven', licence: ['CC0 1.0'], url: 'https://polyhaven.com/a/wood_table_worn' },
    { files: ['bench/bench.glb', 'cat/cat.bin', 'cat/coat.webp', 'ships/*', 'ideas/*'], name: 'The bench, the cat, the ships, and the small pictures under Ideas', by: 'made for this page (the pictures show the page itself)', licence: ['our own work'] },
    { files: ['scenario.html'], name: 'Forwarding page for old recipe links', by: 'made for this page', licence: ['our own work'] },
  ] },
  { title: 'Numbers in the program', items: [
    { name: 'Orbits of planets, dwarf planets and Starman’s car', by: 'NASA/JPL Solar System Dynamics, Horizons', url: 'https://ssd.jpl.nasa.gov/' },
    { name: 'Life of the Sun: MIST stellar models', by: 'Dotter et al. 2026, Dotter 2016, Choi et al. 2016, computed with MESA', url: 'https://mist.science/' },
    { name: 'Meteor showers: Meteor Shower Calendar 2026', by: 'International Meteor Organization', url: 'https://www.imo.net/' },
    { name: 'Satellite swarm: scenarios and clustering algorithms', by: 'T. Niebler, Clusteralgorithmen für Multisatellitensysteme, Würzburg 2011' },
    { name: 'The Moon’s path and eclipses', by: 'Jean Meeus, Astronomical Algorithms, 2nd edition' },
    { name: 'Measured rotation curve of the Milky Way', by: 'Eilers et al. 2019, ApJ 871, 120', url: 'https://arxiv.org/abs/1810.09466' },
    { name: 'Radio search at the antisolar point, pilot results', by: PILOT.source, url: PILOT.url },
    { name: 'Width of the band from which the Earth crosses the Sun', by: 'Heller & Pudritz 2016, Astrobiology 16, 259', url: 'https://arxiv.org/abs/1603.00776' },
    { name: 'Stars round the black hole', by: 'Gillessen et al. 2017, ApJ 837, 30', url: 'https://doi.org/10.3847/1538-4357/aa5c41' },
    { name: 'Colliding planets', by: 'Leinhardt & Stewart 2012, ApJ 745, 79', url: 'https://doi.org/10.1088/0004-637X/745/1/79' },
    { name: 'Terraforming Mars: how much carbon dioxide there is', by: 'Jakosky & Edwards 2018, Nature Astronomy 2, 634', url: 'https://doi.org/10.1038/s41550-018-0529-6' },
    { name: 'Phobos becomes a ring', by: 'Black & Mittal 2015, Nature Geoscience 8, 913', url: 'https://doi.org/10.1038/ngeo2583' },
    { name: 'The Milky Way and Andromeda', by: 'van der Marel et al. 2012; Sawala et al. 2025', url: 'https://www.nature.com/articles/s41550-025-02563-1' },
    { name: 'Inside the Sun', by: 'Turck-Chièze et al. 1988; Mitalas & Sills 1992' },
    { name: 'The end of the stars', by: 'Adams & Laughlin 1997', url: 'https://arxiv.org/abs/astro-ph/9701131' },
  ] },
  { title: 'Programs', items: [
    { name: 'The code of this page', by: '© 2026 Thomas Niebler', licence: ['MIT'], url: 'https://github.com/thomasniebler/planetarium' },
    { packages: ['three'], name: 'three.js', by: '© 2010–2026 three.js authors', licence: ['MIT'], url: 'https://threejs.org/' },
    { name: 'lil-gui', by: '© George Michael Brower', licence: ['MIT'], url: 'https://lil-gui.georgealways.com' },
    { packages: ['satellite.js'], name: 'satellite.js', by: '© 2013 Shashwat Kandadai, UCSC Jack Baskin School of Engineering', licence: ['MIT'], url: 'https://github.com/shashwatak/satellite-js' },
    { packages: ['topojson-client', 'world-atlas'], name: 'TopoJSON Client and World Atlas', by: '© 2012–2019 Michael Bostock', licence: ['ISC'], url: 'https://github.com/topojson' },
    { name: 'Basis Universal transcoder', by: '© Binomial LLC', licence: ['Apache 2.0'], url: 'https://github.com/BinomialLLC/basis_universal' },
    { name: 'meshoptimizer', by: '© 2016–2026 Arseny Kapoulkine', licence: ['MIT'], url: 'https://github.com/zeux/meshoptimizer' },
    { name: 'KTX-Parse and zstddec', by: '© Don McCurdy; Zstandard: © Meta Platforms, Inc. and affiliates', licence: ['MIT', 'BSD 3-Clause'], url: 'https://github.com/donmccurdy/KTX-Parse' },
  ] },
];

const TEXTS = [
  ['mit', 'MIT License', `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`],
  ['isc', 'ISC License', `Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.`],
  ['bsd', 'BSD 3-Clause License', `Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`],
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const link = (url, text) => `<a href="${esc(url)}"${url.startsWith('#') ? '' : ' target="_blank" rel="noopener"'}>${esc(text)}</a>`;
export const licenceLink = (l) => { const url = l in LICENCES ? LICENCES[l] : licenceUrl(l); return url ? link(url, l) : esc(l); };
const line = (s) => `<li><b>${s.url ? link(s.url, s.name) : esc(s.name)}</b><br>${esc(s.by)}${s.licence ? ` · ${s.licence.map(licenceLink).join(' / ')}` : ''}${s.changed ? ` · changed: ${esc(s.changed)}` : ''}${s.more ? ` · ${link(`./${s.more}`, 'details')}` : ''}</li>`;

export const sourcesHtml = () => `
  <section id="l-sources"><h3>Quellen und Lizenzen / Sources and licences</h3>
    <p lang="de">Alles, was nicht für diese Seite gemacht wurde: Daten, Bilder, Musik, Modelle und Programme, mit Urhebern und Lizenzen. Danke an alle, die das frei zugänglich machen.</p>
    <p>Everything that was not made for this page, with its authors and licences. Thanks to all who make this freely available. None of them endorses this page.</p>
    ${SOURCES.map(({ title, items }) => `<h4>${esc(title)}</h4><ul>${items.map(line).join('')}</ul>`).join('')}
    <h4>Licence texts</h4>
    ${TEXTS.map(([id, name, text]) => `<details id="l-${id}"><summary>${name}</summary>${text.split('\n\n').map((p) => `<p>${esc(p)}</p>`).join('')}</details>`).join('')}</section>`;
