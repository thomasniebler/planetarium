import { destinations, indexCommands, numberedStar } from './catalogue-search.js';

export function registry(names, { go, mode, experiment, sky, distance }) {
  const destination = entry => ({
    ...entry, label: 'Go to ' + entry.name,
    detail: () => distance?.(entry),
    run: () => go(entry.name, entry.item, entry.planet),
  });
  const commands = [
    ...[['View from Earth', 'earth'], ['Fly through space', 'space'], ['Spaceship', 'ship'], ['On foot', 'walk']]
      .map(([label, id]) => ({ label, run: () => mode(id) })),
    ...[['Jupiter experiment · Earth orbits', 'orbits'], ['Stellar flybys', 'flyby'], ['Civilizations · signals', 'signals']]
      .map(([label, id]) => ({ label, run: () => experiment(id) })),
  ];
  let count, search;
  return query => {
    const catalog = sky?.();
    if (!search || count !== catalog?.items.length) {
      count = catalog?.items.length;
      const targets = new Map(Array.from(new Set(names), name => [name, { name }]));
      for (const entry of catalog ? destinations(catalog) : []) targets.set(entry.name, entry);
      search = indexCommands([...commands, ...Array.from(targets.values(), destination)]);
    }
    const star = numberedStar(catalog, query);
    return star ? [destination({ name: star.name, item: star })] : search(query);
  };
}

export function installCommands(names, actions) {
  const search = registry(names, actions);
  const dialog = document.querySelector('#commands');
  const input = dialog.querySelector('input');
  const list = dialog.querySelector('[role=listbox]');
  let previous, matches, current;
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
    const results = search(input.value);
    matches = results.slice(0, 60);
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
      results.length > matches.length ? 'Showing 60 of ' + results.length + ' · refine your search' : '';
    highlight(0);
  }
  function open() {
    if (document.querySelector('dialog[open]')) return;
    previous = document.activeElement;
    if (document.pointerLockElement) document.exitPointerLock();
    window.dispatchEvent(new Event('blur'));
    input.value = '';
    dialog.showModal();
    input.focus();
    render();
  }
  const trigger = document.querySelector('#open-commands');
  trigger.onclick = open;
  trigger.onkeydown = e => { if (e.key === ' ') e.stopPropagation(); };
  dialog.querySelector('button').onclick = close;
  dialog.oncancel = e => { e.preventDefault(); close(); };
  input.oninput = render;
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
  return () => { if (dialog.open) render(); };
}
