// The page may be older than the server: a tab that was open while a new version went live asks for parts (the ground, the
// swarm, ...) under names that are gone. Without a word, the button pressed would just do nothing.

// The name of the script a page begins with. It changes with every new version
export const entryOf = (html) => /<script[^>]*\ssrc="([^"]*\/assets\/main-[^"]+\.js)"/.exec(html)?.[1] ?? null;

export const NEW_VERSION = 'There is a newer version of this page, and this one can no longer load all its parts. Please reload it.';
export const NO_CONNECTION = 'A part of the page could not be loaded. Please check the connection and reload the page.';

// entry: the script this page began with; fetchPage: the page as it is on the server now, as text -> is there another version?
export async function isOutdated(entry, fetchPage) {
  if (!entry) return false;
  try { const now = entryOf(await fetchPage()); return !!now && now !== entry; } catch { return false; }
}

// Where the new version starts on foot. How the page is set up stays; the ship, trip or place it was opened with does not,
// or it would lead away again
const SETTINGS = ['quality', 'touch', 'live', 'folk-ai', 'diagnostics', 'tex', 'n'];
export function walkAddress(href) {
  const to = new URL(href); to.hash = '';
  for (const k of [...to.searchParams.keys()]) if (!SETTINGS.includes(k)) to.searchParams.delete(k);
  to.searchParams.set('walk', ''); return to.href;
}

// Tells once why a part is missing. outdated(): what isOutdated says about this page
export function watchParts({ target = window, outdated, say }) {
  let told = null;
  target.addEventListener('vite:preloadError', () => { told ??= outdated().then((old) => say(old ? NEW_VERSION : NO_CONNECTION, 30)); });
}
