import { setupGenesis } from './genesis-panel.js';
import { setupTransits } from './transit-panel.js';
import { setupResearch } from './research-panel.js';
import { research } from './research-client.js';
import { paintTrail } from './trails.js';
import { setupFlybys, setupSignals } from './lab-panels.js';
import { scenarioFromLink, scenarioLink } from './scenario.js';

const dialog = document.querySelector('#experiment');
const recipe = dialog.querySelector('#recipe');
const day = dialog.querySelector('#stop-day');
const link = dialog.querySelector('#experiment-link');
const error = dialog.querySelector('[role=alert]');
const result = dialog.querySelector('output');
const open = document.querySelector('#open-experiment');
const example = { version: 1, epochDays: 0, days: 30, commands: [
  { day: 0, body: 'Jupiter', op: 'mass', factor: 1.01 },
] };
const trails = dialog.querySelector('#trails'), slider = dialog.querySelector('#orbit-day');
const amplify = dialog.querySelector('#amplify');
const switches = dialog.querySelectorAll('.lab-switch button[aria-controls]');
const cancelBatch = setupFlybys(dialog.querySelector('#flyby-lab'));
const signals = setupSignals(dialog.querySelector('#signals-lab'));
setupTransits(dialog.querySelector('#transits-lab'));
const cancelResearch = setupResearch(dialog.querySelector('#research-lab'));
const genesis = setupGenesis(dialog.querySelector('#genesis-lab'));
window.planetariumResearch = research; // usable even when WebGL is unavailable
let worker, samples;

function leave() {
  cancel();
  cancelBatch();
  cancelResearch();
  signals.leave();
}

function select(button) {
  leave();
  for (const b of switches) {
    b.setAttribute('aria-pressed', String(b === button));
    document.getElementById(b.getAttribute('aria-controls')).hidden = b !== button;
  }
  if (dialog.open && !dialog.querySelector('#signals-lab').hidden) signals.enter();
  if (dialog.open && !dialog.querySelector('#genesis-lab').hidden) genesis.enter();
}
for (const b of switches) b.onclick = () => select(b);

function draw() {
  if (!samples) return;
  slider.setAttribute('aria-valuetext', 'Day ' + slider.value);
  const point = samples[slider.valueAsNumber];
  const gain = paintTrail(trails.querySelector('svg'), samples, point.day, amplify.checked);
  trails.querySelector('#gain').textContent = '×' + Number(gain.toPrecision(3)).toLocaleString('en');
  const km = value => value == null ? 'unavailable' : value.toPrecision(6) + ' km';
  const warning = point.stepSensitivityKm > 0 && point.stepSensitivityKm >= point.separationKm
    ? '\nUnresolved at this step size.' : '';
  result.textContent = 'Day ' + point.day + ' · Earth separation: ' + km(point.separationKm) +
    '\nStep sensitivity: ' + km(point.stepSensitivityKm) + warning +
    '\nCollisions in modified system: ' + point.collisions;
}
slider.oninput = amplify.onchange = draw;


function cancel() {
  if (worker) {
    worker.terminate();
    worker = null;
    result.textContent = '';
  }
}

function clear() {
  cancel();
  samples = null;
  trails.hidden = true;
  error.textContent = result.textContent = link.value = '';
}

function show() {
  if (dialog.open) return;
  if (document.pointerLockElement) document.exitPointerLock();
  window.dispatchEvent(new Event('blur'));
  dialog.showModal();
  if (!dialog.querySelector('#signals-lab').hidden) signals.enter();
  if (!dialog.querySelector('#genesis-lab').hidden) genesis.enter();
}

export function openExperiment(id) {
  select(dialog.querySelector(`.lab-switch [aria-controls="${id}-lab"]`));
  show();
}

function load() {
  if (['#flybys', '#signals', '#transits', '#research', '#genesis'].includes(location.hash)) {
    const id = { '#flybys': 'flyby', '#signals': 'signals', '#transits': 'transits', '#research': 'research', '#genesis': 'genesis' }[location.hash];
    select(dialog.querySelector(`.lab-switch [aria-controls="${id}-lab"]`));
    show();
    return;
  }
  const shared = location.hash.startsWith('#scenario=');
  if (!shared && location.hash !== '#scenario' && !new URLSearchParams(location.search).has('experiment')) return;
  clear();
  select(switches[0]);
  recipe.value = day.value = '';
  try {
    recipe.value = JSON.stringify(shared ? scenarioFromLink(location.href) : example, null, 2);
  } catch (e) { error.textContent = e.message; }
  dialog.querySelector('#recipe-editor').open = shared;
  show();
}

recipe.value = JSON.stringify(example, null, 2);
open.addEventListener('click', show);
// this one plays in the scene itself (sun-panel.js), which the dialog would cover
dialog.querySelector('#open-sun-life').onclick = () => {
  if (!window.planetarium) { error.textContent = 'The Life of the Sun needs the 3D view, which has not started.'; return; }
  dialog.close(); window.planetarium.sunLife(true);
};
dialog.querySelector('#close-experiment').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  leave();
  const url = new URL(location.href);
  if (/^#(scenario(=|$)|flybys$|signals$|transits$|research$|genesis$)/.test(url.hash)) url.hash = '';
  url.searchParams.delete('experiment');
  if (url.href !== location.href) history.replaceState(history.state, '', url.href);
});
// Keep flight and walking shortcuts out of the editor. Keyup still releases held controls.
dialog.addEventListener('keydown', e => e.stopPropagation());
open.addEventListener('keydown', e => e.stopPropagation());
link.addEventListener('click', () => link.select());
const form = dialog.querySelector('#orbits-lab form');
form.addEventListener('invalid', () => { dialog.querySelector('#recipe-editor').open = true; }, true);
form.addEventListener('input', clear);
for (const id of ['reset-recipe', 'null-recipe']) {
  dialog.querySelector('#' + id).onclick = () => {
    day.value = '';
    amplify.checked = true;
    recipe.value = JSON.stringify(id === 'reset-recipe' ? example : { ...example, commands: [] }, null, 2);
    form.requestSubmit();
  };
}
form.addEventListener('submit', event => {
  event.preventDefault();
  clear();
  try {
    const input = JSON.parse(recipe.value);
    const stop = day.value === '' ? input.days : day.valueAsNumber;
    const job = new Worker(new URL('./experiment-worker.js', import.meta.url), { type: 'module' });
    worker = job;
    result.textContent = 'Comparing…';
    job.onmessage = ({ data }) => {
      if (worker !== job) return;
      cancel();
      if (data.error) { error.textContent = data.error; return; }
      samples = data.samples;
      slider.max = samples.length - 1;
      slider.value = slider.max;
      trails.hidden = false;
      draw();
      try { link.value = scenarioLink(input, location.href); }
      catch (e) { error.textContent = e.message; }
    };
    job.onerror = () => {
      if (worker !== job) return;
      cancel();
      error.textContent = 'Could not run the experiment. Please try again.';
    };
    job.postMessage({ input, stop });
  } catch (e) { cancel(); error.textContent = e.message; }
});
addEventListener('hashchange', load);
load();
