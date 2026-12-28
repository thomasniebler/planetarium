import { makeTracks } from './realities.js';

// One recipe in; { progress } now and then, and at the end { tracks } or { error }.
self.onmessage = ({ data }) => {
  try {
    let told = 0;
    const tracks = makeTracks(data, (share) => { if (share - told >= 0.05) { told = share; self.postMessage({ progress: share }); } });
    self.postMessage({ tracks }, [tracks.here.buffer, tracks.there.buffer]);
  } catch (e) { self.postMessage({ error: e.message }); }
};
