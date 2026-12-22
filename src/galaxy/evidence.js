// Classify individual properties. A catalogue entry can mix observations and model choices.
export function evidence(item, survey = false) {
  const rows = [];
  if (item?.kind === 'glob') rows.push(['Simulated', 'Member depths sampled from the cluster model']);
  if (item?.type === 'Open star cluster') rows.push(['Inferred', 'Member depths estimated from parallax and cluster size']);
  const system = item?.system;
  if (system?.invented) rows.push(['Fictional', 'Generated planetary system']);
  else if (system && !system.real) {
    rows.push(['Simulated', system.transit ? 'Edge-on model from transits, assumed orbital phase' : 'Assumed orbit orientation and phase']);
    if (system.planets.some(p => p[2] == null)) rows.push(['Unknown', 'Some orbital periods are missing']);
  }
  if (survey || item?.kind === 'web') {
    rows.push(['Measured', 'Sloan survey redshifts'], ['Unknown', 'Galaxy counts outside survey coverage']);
  }
  return rows;
}
