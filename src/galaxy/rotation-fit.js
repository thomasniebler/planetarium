import { MWPotential } from './mwpotential.js';
import { KMS } from './units.js';

// Eilers et al. 2019, arXiv:1810.09466, table 1 (kpc, km/s): every second bin from 5.27 to 20.27 kpc.
// Further out the paper has few stars and its systematic errors grow.
export const bins = [[5.27,226.83],[6.23,231.20],[7.22,229.61],[8.19,228.86],[9.27,226.20],[10.26,225.68],[11.25,224.02],[12.25,222.23],[13.23,220.92],[14.24,217.31],[15.22,217.07],[16.24,216.14],[17.25,216.41],[18.24,207.89],[19.22,206.45],[20.27,199.84]];
// Least squares in squared speed, fixed baryons and non-negative halo mass.
export function compare(speed, rows = bins) {
  const basis = rows.map(([r,v]) => [v,speed(r,3)**2,speed(r,4)**2]);
  let xy=0, xx=0;
  for (const [v,b,h] of basis) { xy+=(v*v-b)*h; xx+=h*h; }
  const scale=xx ? Math.max(0,xy/xx) : 0;
  function residuals(a) {
    const delta=basis.map(([v,b,h])=>v-Math.sqrt(b+a*h));
    return {delta,rms:Math.sqrt(delta.reduce((s,d)=>s+d*d,0)/delta.length)};
  }
  return {scale, baseline:residuals(0), fitted:residuals(scale)};
}

// Speeds (km/s) of the mass model with its dark matter at the model's own amount (× 1), whatever the
// "Dark matter ×" control of the simulation says: at × 0 there would be no halo left to scale.
export function reference(P) {
  const own = new MWPotential({ ...P.p, haloMult: 1 });
  return (r, parts) => own.vcirc(r, parts) / KMS;
}
