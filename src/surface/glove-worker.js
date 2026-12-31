import { gloveSkins } from './glove-skin.js';
onmessage = (e) => { const s = gloveSkins(e.data.low); postMessage(s, Object.values(s).flatMap((k) => Object.values(k).map((a) => a.buffer))); };
