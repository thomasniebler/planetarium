// Resolve scene objects lazily. Search is installed before those objects exist.
export function createModeExits(resolve) {
  function leaveWorkshop() {
    const { backstage } = resolve();
    if (backstage.inside) backstage.leave();
  }
  function comeOut() {
    leaveWorkshop();
    const { photon, glass, realities, silence, antisolar } = resolve();
    photon.end();
    glass.stop();
    realities?.close();
    silence?.close();
    antisolar?.close();
  }
  const outFirst = (run) => (...args) => {
    comeOut();
    return run(...args);
  };
  function leavingFirst(adapter) {
    const always = ['aim', 'revenge', 'goHome', 'findLife', 'mountains', 'fling'], given = ['goTo', 'ship', 'travel', 'visit', 'byHand', 'lowFlight', 'expedition', 'oops', 'terraform', 'pizza', 'sunLife', 'billiards', 'phobos', 'collision', 'parallel', 'history', 'encounter', 'follow', 'standAt', 'eclipse', 'race', 'bench', 'aquarium', 'cat', 'glass', 'slowLight', 'photon', 'rollUp', 'empire', 'spaceport', 'ideas'];
    for (const key of [...always, ...given]) {
      const run = adapter[key];
      adapter[key] = (...args) => {
        if (args[0] !== undefined || always.includes(key)) {
          if (args[0] === false || key === 'glass' || key === 'photon') leaveWorkshop();
          else comeOut();
        }
        return run(...args);
      };
    }
    return adapter;
  }
  return { comeOut, outFirst, leavingFirst };
}
