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
let worker;

function cancel() {
  if (worker) {
    worker.terminate();
    worker = null;
    result.textContent = '';
  }
}

function clear() {
  cancel();
  error.textContent = result.textContent = link.value = '';
}

function show() {
  if (dialog.open) return;
  if (document.pointerLockElement) document.exitPointerLock();
  window.dispatchEvent(new Event('blur'));
  dialog.showModal();
}

function load() {
  const shared = location.hash.startsWith('#scenario=');
  if (!shared && location.hash !== '#scenario' && !new URLSearchParams(location.search).has('experiment')) return;
  clear();
  recipe.value = day.value = '';
  try {
    recipe.value = JSON.stringify(shared ? scenarioFromLink(location.href) : example, null, 2);
  } catch (e) { error.textContent = e.message; }
  show();
}

recipe.value = JSON.stringify(example, null, 2);
open.addEventListener('click', show);
dialog.querySelector('#close-experiment').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  cancel();
  const url = new URL(location.href);
  if (/^#scenario(=|$)/.test(url.hash)) url.hash = '';
  url.searchParams.delete('experiment');
  if (url.href !== location.href) history.replaceState(history.state, '', url.href);
});
// Keep flight and walking shortcuts out of the editor. Keyup still releases held controls.
dialog.addEventListener('keydown', e => e.stopPropagation());
open.addEventListener('keydown', e => e.stopPropagation());
link.addEventListener('click', () => link.select());
dialog.addEventListener('input', clear);
dialog.querySelector('form').addEventListener('submit', event => {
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
      result.textContent = data.summary;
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
