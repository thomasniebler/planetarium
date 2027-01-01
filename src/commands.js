import { destinations, indexCommands, numberedStar } from './catalogue-search.js';

export function registry(names, { go, mode, experiment, sky, distance, beacon, extra = [], later = [] }) {
  const destination = entry => ({
    ...entry, label: 'Go to ' + entry.name,
    detail: () => distance?.(entry),
    run: () => go(entry.name, entry.item, entry.planet),
  });
  const commands = [
    ...(beacon ? [{ label: 'Launch Earth light beacon', run: beacon }] : []),
    ...[['View from Earth', 'earth'], ['Fly through space', 'space'], ['Spaceship', 'ship'], ['On foot', 'walk']]
      .map(([label, id]) => ({ label, run: () => mode(id) })),
    ...[['Jupiter experiment · Earth orbits', 'orbits'], ['Stellar flybys', 'flyby'], ['Civilizations · signals', 'signals'], ['Space Detective · exoplanet transits', 'transits'], ['Research agent · Jupiter mass sweep', 'research'], ['Genesis · evolution and terraforming', 'genesis']]
      .map(([label, id]) => ({ label, run: () => experiment(id) })),
  ];
  let count, search;
  return query => {
    const catalog = sky?.();
    if (!search || count !== catalog?.items.length) {
      count = catalog?.items.length;
      const targets = new Map(Array.from(new Set(names), name => [name, { name }]));
      for (const entry of catalog ? destinations(catalog) : []) targets.set(entry.name, entry);
      search = indexCommands([...commands, ...extra, ...later, ...Array.from(targets.values(), destination)]);
    }
    const star = numberedStar(catalog, query) ?? catalog?.lookFurther?.(query);      // (names that are addresses: stars in other galaxies)
    return star ? [destination({ name: star.name, item: star })] : search(query);
  };
}

export function installCommands(names, actions) {
  const search = registry(names, actions);
  const dialog = document.querySelector('#commands');
  const input = dialog.querySelector('input');
  const list = dialog.querySelector('[role=listbox]');
  const filter = dialog.querySelector('#world-filter'), scope = dialog.querySelector('#world-scope');
  const prev = dialog.querySelector('#world-prev'), next = dialog.querySelector('#world-next');
  const note = dialog.querySelector('#world-note');
  let previous, matches, current, page = 0, cached = null, cacheKey = '';
  function close() {
    dialog.close();
    previous?.focus({ preventScroll: true });
  }
  function choose(i) {
    if (!matches[i]) return;
    close();
    matches[i].run();
  }
  function highlight(i) {
    if (!matches.length) return;
    list.children[current]?.setAttribute('aria-selected', 'false');
    current = (i + matches.length) % matches.length;
    const option = list.children[current];
    option.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }
  function render() {
    const discover = filter.value !== 'all';
    dialog.querySelector('#world-scope-label').hidden = !discover;
    note.hidden = !discover;
    let results;
    if (discover) {
      const key = filter.value + '|' + scope.value;
      if (!cached || cacheKey !== key) {
        const response = actions.discover?.(filter.value, scope.value);
        note.textContent = response?.note ?? 'Catalogue loading…';
        cached = indexCommands((response?.entries ?? []).map(entry => ({
          ...entry, label: entry.name, detail: () => [entry.description, actions.distance?.(entry)].filter(Boolean).join(' · '),
          run: () => actions.go(entry.name, entry.item, entry.planet, entry.star),
        })));
        cacheKey = key;
      }
      results = cached(input.value);
    } else results = search(input.value);
    page = Math.min(page, Math.max(0, Math.ceil(results.length / 60) - 1));
    matches = results.slice(page * 60, (page + 1) * 60);
    prev.disabled = page === 0;
    next.disabled = (page + 1) * 60 >= results.length;
    current = 0;
    input.removeAttribute('aria-activedescendant');
    list.replaceChildren(...matches.map(({ label }, i) => {
      const option = document.createElement('div');
      option.id = 'command-' + i;
      option.setAttribute('role', 'option');
      option.textContent = label;
      const detail = matches[i].detail?.();
      if (detail) {
        const line = document.createElement('small');
        line.textContent = detail;
        option.append(line);
      }
      option.onclick = () => choose(i);
      return option;
    }));
    dialog.querySelector('[role=status]').textContent = !matches.length ? 'No matches' :
      (page * 60 + 1) + '–' + (page * 60 + matches.length) + ' of ' + results.length;
    highlight(0);
  }
  function open(category = 'all') {
    if (document.querySelector('dialog[open]')) return;
    previous = document.activeElement;
    if (document.pointerLockElement) document.exitPointerLock();
    window.dispatchEvent(new Event('blur'));
    input.value = '';
    filter.value = category;
    scope.value = ['inhabited', 'cities'].includes(category) ? '100' : 'known';
    cached = null; page = 0;
    dialog.showModal();
    input.focus();
    render();
  }
  const trigger = document.querySelector('#open-commands');
  trigger.onclick = () => open();
  document.querySelector('#open-worlds').onclick = () => open('earthlike');
  function reset() { page = 0; render(); }
  filter.onchange = () => {
    if (['inhabited', 'cities'].includes(filter.value) && scope.value === 'known') scope.value = '100';
    reset();
  };
  scope.onchange = reset;
  prev.onclick = () => { page--; render(); input.focus(); };
  next.onclick = () => { page++; render(); input.focus(); };
  trigger.onkeydown = e => { if (e.key === ' ') e.stopPropagation(); };
  dialog.querySelector('button').onclick = close;
  dialog.oncancel = e => { e.preventDefault(); close(); };
  input.oninput = reset;
  window.addEventListener('keydown', e => {
    if (dialog.open) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      open();
    }
  }, true);
  dialog.onkeyup = e => e.stopPropagation();
  dialog.onkeydown = e => {
    e.stopPropagation();
    if (e.target !== input || e.isComposing) return;
    if (e.key === 'Enter') choose(current);
    else if (e.key === 'ArrowDown') highlight(current + 1);
    else if (e.key === 'ArrowUp') highlight(current - 1);
    else return;
    e.preventDefault();
  };
  return () => { cached = null; if (dialog.open) render(); };
}
