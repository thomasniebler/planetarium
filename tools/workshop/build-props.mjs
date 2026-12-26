// Builds public/workshop/props.glb, the furniture and tools of the workshop behind the sky (src/workshop), and its three
// surfaces: floor, wall and canvas. All of them scans and models from https://polyhaven.com, all CC0.
//
//   npm i --prefix /somewhere @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions @gltf-transform/cli meshoptimizer sharp
//   node tools/workshop/build-props.mjs /somewhere          (needs `ktx` and `toktx` from KTX-Software 4.3+ on the path)
//
// One node per model, named after it, standing on y = 0. Triangles are thinned out to about `tris`, pictures are brought to `px` (normals to
// half of that) and stay compressed on the graphics card (KTX2: colour and roughness ETC1S, normals UASTC).
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const home = path.resolve(process.argv[2] ?? '.'), need = createRequire(path.join(home, 'x.js')), cache = path.join(home, 'cache');
const load = (n) => { const dir = path.join(home, 'node_modules', n), p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'))), e = p.exports?.['.'] ?? p.exports; return import(pathToFileURL(path.join(dir, (typeof e === 'string' ? e : e?.default?.default ?? e?.default ?? e?.import?.default ?? e?.import) ?? p.module ?? p.main)).href); };      // (their modern halves: the two kinds do not know each other's documents)
const { Document, NodeIO } = await load('@gltf-transform/core'), { ALL_EXTENSIONS } = await load('@gltf-transform/extensions');
const F = await load('@gltf-transform/functions'), { toktx, Mode } = await load('@gltf-transform/cli'), M = await load('meshoptimizer'), sharp = need('sharp');
const OUT = new URL('../../public/workshop/', import.meta.url).pathname;

// name in the page: [model, triangles, edge of its pictures, parts to leave out]
const PROPS = {
  cart: ['CoffeeCart_01', 9000, 1024], bar: ['round_wooden_table_01', 2600, 1024], stool: ['wooden_stool_01', 1800, 512], lamp: ['hanging_industrial_lamp', 2200, 512],
  board: ['standing_chalkboard_01', 2000, 512], ladder: ['wooden_ladder', 2600, 512], sign: ['WetFloorSign_01', 228, 512], bucket: ['wooden_bucket_01', 1600, 512],
  shelves: ['steel_frame_shelves_01', 2600, 512], hammer: ['cross_pein_hammer', 1000, 512], duck: ['rubber_duck_toy', 1800, 512], bulb: ['lightbulb_01', 1500, 256],
  bench: ['painted_wooden_table', 600, 1024], broom: ['wooden_broom', 3000, 512], saw: ['handsaw_wood', 1200, 512], spray: ['spray_paint_bottles', 1500, 512, /dirty/],
  crate: ['wooden_crate_01', 2600, 512], box: ['cardboard_box_01', 1800, 512], croissant: ['croissant', 900, 256], clock: ['wall_clock', 1800, 256],
};
const SURFACES = { floor: 'old_wooden_floor_02', wall: 'factory_brick', canvas: 'rough_linen', ply: 'plywood' };
const UA = { headers: { 'User-Agent': 'planetarium-build' } };
const files = async (id) => (await fetch(`https://api.polyhaven.com/files/${id}`, UA)).json();
async function get(url, to) {
  if (fs.existsSync(to)) return to; fs.mkdirSync(path.dirname(to), { recursive: true });
  const r = await fetch(url, UA); if (!r.ok) throw new Error(`${url}: ${r.status}`); fs.writeFileSync(to, Buffer.from(await r.arrayBuffer())); return to;
}

await M.MeshoptEncoder.ready; await M.MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': M.MeshoptEncoder, 'meshopt.decoder': M.MeshoptDecoder });
const all = new Document(); all.createScene('props');
for (const [name, [id, tris, px, without]] of Object.entries(PROPS)) {
  const { gltf: { '1k': { gltf } } } = await files(id), dir = path.join(cache, id), main = await get(gltf.url, path.join(dir, `${id}.gltf`));
  for (const [p, x] of Object.entries(gltf.include)) await get(x.url, path.join(dir, p));
  const doc = await io.read(main), root = doc.getRoot(), scene = root.listScenes()[0];
  if (without) for (const n of root.listNodes()) if (without.test(n.getName())) n.dispose();
  await doc.transform(F.dedup(), F.flatten(), F.join({ keepNamed: false }), F.weld());
  const count = () => root.listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0), had = count();
  if (had > tris) await doc.transform(F.simplify({ simplifier: M.MeshoptSimplifier, ratio: tris / had, error: 0.01 }));
  await doc.transform(F.prune(), F.textureCompress({ encoder: sharp, targetFormat: 'png', resize: [px, px] }), F.textureCompress({ encoder: sharp, targetFormat: 'png', slots: /^normal/, resize: [px / 2, px / 2] }));
  for (const t of root.listTextures()) {      // (compressed pictures come in blocks of 4 x 4)
    const [w, h] = t.getSize(), to = (x) => Math.max(4, Math.round(x / 4) * 4);
    if (w % 4 || h % 4) t.setImage(await sharp(t.getImage()).resize(to(w), to(h), { fit: 'fill' }).png().toBuffer());
  }
  const top = doc.createNode(name); for (const c of scene.listChildren()) { scene.removeChild(c); top.addChild(c); } scene.addChild(top);
  root.listMaterials().forEach((m, i) => m.setName(`${name}${i || ''}`));
  console.log(name, id, had, '->', count());
  F.mergeDocuments(all, doc);
}
const [scene, ...rest] = all.getRoot().listScenes(); for (const s of rest) { for (const n of s.listChildren()) scene.addChild(n); s.dispose(); }
await all.transform(F.unpartition(), F.dedup({ propertyTypes: ['Accessor', 'Texture'] }), toktx({ mode: Mode.UASTC, slots: /normal/i, level: 2, rdo: true, rdoLambda: 4, zstd: 18 }), toktx({ mode: Mode.ETC1S, slots: /^(?!normal).*/i, quality: 170 }),
  F.meshopt({ encoder: M.MeshoptEncoder, level: 'medium' }));
await io.write(path.join(OUT, 'props.glb'), all);

for (const [name, id] of Object.entries(SURFACES)) {
  const f = await files(id), large = name === 'floor' || name === 'wall';
  for (const [tail, key] of [['', 'Diffuse'], ['-n', 'nor_gl'], ['-arm', 'arm']]) {
    const px = large && !tail ? '2k' : '1k'; if (name === 'ply' && tail === '-arm') continue;
    const jpg = await get(f[key][px].jpg.url, path.join(cache, `${id}${tail}-${px}.jpg`)), png = jpg.replace('.jpg', '.png'); const edge = px === '2k' ? 2048 : 1024; await sharp(jpg).removeAlpha().resize(edge, edge, { fit: 'fill' }).png().toFile(png);
    const srgb = !tail;
    execFileSync('ktx', ['create', '--format', srgb ? 'R8G8B8_SRGB' : 'R8G8B8_UNORM', '--assign-tf', srgb ? 'srgb' : 'linear', '--assign-primaries', 'bt709', '--generate-mipmap', '--mipmap-wrap', 'wrap',
      ...(tail === '-n' ? ['--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '4', '--zstd', '18'] : ['--encode', 'basis-lz', '--clevel', '2', '--qlevel', '170']), png, path.join(OUT, `${name}${tail}.ktx2`)]);
  }
}
for (const f of fs.readdirSync(OUT)) console.log(f, Math.round(fs.statSync(path.join(OUT, f)).size / 1024), 'KB');
