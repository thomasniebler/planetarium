import { makeTransitChallenge, fitTransit, scanPeriods, transitShape } from '../galaxy/transits.js';

export function setupTransits(panel) {
  const el = id => panel.querySelector('#' + id);
  const seed = el('transit-seed'), gapped = el('transit-gaps'), period = el('transit-period'), epoch = el('transit-epoch');
  const chart = el('transit-chart'), status = el('transit-status'), reveal = el('transit-answer'), folded = el('transit-fold');
  let experiment, revealed = false;
  const svg = (tag, attrs, content) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (content !== undefined) n.textContent = content;
    chart.append(n);
    return n;
  };
  function render() {
    if (!experiment) return;
    let f;
    try { f = fitTransit(experiment, period.valueAsNumber, epoch.valueAsNumber); }
    catch (e) { status.textContent = e.message; return; }
    el('period-value').textContent = f.period.toFixed(2) + ' d';
    el('epoch-value').textContent = f.epoch.toFixed(2) + ' d';
    const {samples, duration, sigma, truth} = experiment;
    const fold = folded.checked, xMax = fold ? f.period : 24;
    const phase = t => ((t - f.epoch) % f.period + f.period * 1.5) % f.period;
    const low = Math.min(0.985, ...samples.map(x => x.flux), 1 - f.depth) - 0.002;
    const high = Math.max(1.005, ...samples.map(x => x.flux));
    const x = t => 46 + t / xMax * 300, y = flux => 16 + (high - flux) / (high - low) * 142;
    chart.replaceChildren();
    for (const flux of [low, 1, high]) {
      svg('line', {x1:46,x2:346,y1:y(flux),y2:y(flux),stroke:'#435166','stroke-dasharray':'3 4'});
      svg('text', {x:42,y:y(flux)+4,'text-anchor':'end',fill:'#a8b7ca','font-size':10}, flux.toFixed(3));
    }
    for (let i=0;i<=4;i++) svg('text',{x:x(xMax*i/4),y:175,'text-anchor':'middle',fill:'#a8b7ca','font-size':10},(xMax*i/4).toFixed(1));
    svg('text',{x:196,y:191,'text-anchor':'middle',fill:'#a8b7ca','font-size':10},fold?'Phase (days; transit at centre)':'Time (days)');
    const line = Array.from({length:601},(_,i) => {
      const t=xMax*i/600, actual=fold?t-f.period/2+f.epoch:t;
      return (i?'L':'M')+x(t).toFixed(2)+','+y(1-f.depth*transitShape(actual,f.period,f.epoch,duration)).toFixed(2);
    }).join(' ');
    svg('path',{d:line,fill:'none',stroke:'#ffba68','stroke-width':1.6});
    for (const p of samples) svg('circle',{cx:x(fold?phase(p.day):p.day),cy:y(p.flux),r:1.75,fill:'#8adfff',opacity:.8});
    status.textContent = samples.length + ' measurements · noise ' + (sigma*100).toFixed(2) + '%\nEstimated dip: ' +
      (f.depth*100).toFixed(2) + '% · planet/star radius ratio ≈ ' + f.radiusRatio.toFixed(3) +
      ' · χ²/point ' + (f.chi2/samples.length).toFixed(2);
    if (revealed) {
      const fits = scanPeriods(experiment), best = fits[0], plausible = fits.filter(p => p.chi2 <= best.chi2 + 6);
      const accepted = f.chi2 <= best.chi2 + 6;
      reveal.textContent = (accepted ? 'Your model is consistent with the observations.' : 'Your model leaves significant residuals.') +
        '\nHidden period: ' + truth.period + ' days; epoch ' + truth.epoch + ' days.' +
        '\nPlausible periods (Δχ² ≤ 6 on this grid): ' + plausible.map(p => p.period + ' d').join(', ') +
        (plausible.length > 1 ? '\nGaps hide some transits. Several orbital periods fit; collect more observations.' : '\nThe sampled transits distinguish this period on the tested grid.');
    }
  }
  function generate() {
    try { experiment = makeTransitChallenge(seed.valueAsNumber, gapped.checked); }
    catch (e) { status.textContent = e.message; return; }
    revealed = false; reveal.textContent = ''; render();
  }
  panel.querySelector('form').onsubmit = e => { e.preventDefault(); generate(); };
  for (const input of [period, epoch, folded]) input.oninput = render;
  el('reveal-transit').onclick = () => { revealed = true; render(); };
  generate();
}
