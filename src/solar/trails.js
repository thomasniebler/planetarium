// Display gain affects only the projected displacement, never the numerical readout.
export function project(samples, magnify) {
  const valid = samples.filter(s => s.reference && s.perturbed);
  const max = Math.max(0, ...valid.map(s => s.separationKm));
  const span = Math.max(1, ...valid.map(s => Math.hypot(...s.reference)));
  const gain = magnify && max > 0 ? Math.max(1, Math.min(1e12, 0.18 * span / max)) : 1;
  const paths = samples.map(({ reference: a, perturbed: b }) => [
    a, a && b ? [0, 1].map(i => a[i] + gain * (b[i] - a[i])) : null,
  ]);
  const radius = Math.max(span, ...paths.flat().map(p => p ? Math.hypot(p[0], p[1]) : 0));
  return { gain, paths: paths.map(pair => pair.map(p => p && [180 + 85*p[0]/radius, 95 - 85*p[1]/radius])) };
}

export function paintTrail(svg, samples, day, magnify) {
  const { gain, paths } = project(samples, magnify);
  const nodes = ['<circle cx="180" cy="95" r="4" fill="#ffe398"/>'];
  for (const [i, color] of ['#8adfff', '#ffba68'].entries()) {
    const points = paths.slice(0, day + 1).map(pair => pair[i]).filter(Boolean);
    if (!points.length) continue;
    const [x, y] = points.at(-1);
    nodes.push(`<polyline points="${points.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="${i ? '5 4' : 'none'}"/>`);
    if (paths[day][i]) nodes.push(`<circle cx="${x}" cy="${y}" r="${i ? 5 : 2}" fill="${i ? 'none' : color}" stroke="${color}"/>`);
  }
  svg.innerHTML = nodes.join('');
  return gain;
}
