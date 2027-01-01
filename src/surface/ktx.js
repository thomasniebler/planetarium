// Pictures that stay compressed on the graphics card (KTX2 / Basis). At full size they take a quarter to an eighth of the memory
// of ordinary ones, which matters on phones. This file and the decoder (0.5 MB) are loaded with the first such picture:
//   const { loadKtx } = await import('./ktx.js')
import { LoadingManager } from 'three';
import { handOver } from '../common/gfx.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import code from 'three/examples/jsm/libs/basis/basis_transcoder.js?url';
import wasm from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url';

const loaders = new WeakMap();
export function ktxLoader(renderer) {
  let l = loaders.get(renderer);
  if (!l) {
    const m = new LoadingManager(); m.setURLModifier((u) => (/basis_transcoder\.js$/.test(u) ? code : /basis_transcoder\.wasm$/.test(u) ? wasm : u));
    loaders.set(renderer, l = new KTX2Loader(m).setWorkerLimit(2).detectSupport(renderer));
  }
  return l;
}
export const loadKtx = (renderer, url) => ktxLoader(renderer).loadAsync(url).then(handOver);
