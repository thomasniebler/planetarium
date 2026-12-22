// Pick a single integrator for the frame, even when the camera changes hands.
export function orbitOwner(ownsSolar, paused, earth, craft) {
  if (craft.local === 'sun') return 'cruise';
  if (paused || earth || craft.on) return 'stopped';
  return ownsSolar ? 'solar' : 'galaxy';
}

export function cameraPause(params) {
  let automatic = false;
  return {
    release() {
      if (params.paused) return false;
      automatic = params.paused = true;
      return true;
    },
    manual() { automatic = false; },
    resume() {
      if (automatic) params.paused = false;
      automatic = false;
    },
  };
}

// The cruise drive runs in real time everywhere; only the physical drives and the warp have a time-lapse.
export const flightYears = (seconds, craft) => seconds * (craft.local || craft.drive === 'cruise' ? 1 / 31557600 : 10 ** craft.lapseExp);

export function novaYears(seconds, craft, nova, playbackExp) {
  if (craft.on && (craft.local || craft.drive !== 'cruise')) return flightYears(seconds, craft);
  const catchUp = nova.t > 0 && nova.seen < 0 ? Math.max(-nova.seen / 2, 0.15) : 0;
  return seconds * Math.max(10 ** playbackExp, catchUp);
}
