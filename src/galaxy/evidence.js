// survey: which surveys' galaxies are in view ('Sloan survey', 'Sloan and 6dF surveys'), or false
// Classify individual properties. A catalogue entry can mix observations and model choices.
export function evidence(item, survey = false, uncharted = false) {
  const rows = [];
  if (item?.kind === 'glob') rows.push(['Simulated', 'Member depths sampled from the cluster model']);
  if (item?.type === 'Open star cluster') rows.push(['Inferred', 'Member depths estimated from parallax and cluster size']);
  if (item?.kind === 'star' && item.island) rows.push(['Fictional', 'The star itself']);
  else if (item?.island) rows.push(...(item.invented ? [['Fictional', item.island.beyond ? 'This galaxy and its place' : 'This galaxy (the cluster is real)']] : [['Measured', 'Place, from the redshift'], ['Fictional', 'Shape, stars and planets']]));
  if (item?.assumed) rows.push(['Measured', 'Direction, brightness, colour'], ['Assumed', 'Distance']);
  const system = item?.system;
  if (system?.invented) rows.push(['Fictional', 'Generated planetary system']);
  else if (system && !system.real) {
    rows.push(['Simulated', system.transit ? 'Edge-on model from transits, assumed orbital phase' : 'Assumed orbit orientation and phase']);
    if (system.planets.some(p => p[2] == null)) rows.push(['Unknown', 'Some orbital periods are missing']);
  }
  if (survey || item?.kind === 'web') {
    rows.push(['Measured', `${typeof survey === 'string' ? survey : 'Sloan survey'} redshifts`], ['Unknown', 'Galaxy counts outside survey coverage']);
  }
  if (uncharted && !item?.island?.beyond) rows.push(['Fictional', 'Violet and turquoise galaxies beyond the surveys']);
  return rows;
}
