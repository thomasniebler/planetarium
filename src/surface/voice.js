// Asks our service for a remark by one of the Lanternfolk (server/remarks.js), written by a language model. Only after the visitor
// has agreed. No answer in time, the day's budget spent, no service: null, and the fixed sentences stand in.
export const GAP_MS = 20000;
export const CONSENT = 'Let the Lanternfolk speak with the help of AI?\n\nFor this, what you do on their worlds (tea, shots, rover rides, how often you came) goes to our server and from there to Anthropic in the USA, without your name or address. '
  + 'The remarks are written by a language model and invented. You can switch this off at any time.';
const KEY = 'planetarium.folk-ai';

export function createVoice({ url = '/live/remark', ask = (...a) => fetch(...a), storage = () => null, now = Date.now, waitMs = 3500 } = {}) {
  let on = false, last = -Infinity; try { on = storage()?.getItem(KEY) === 'yes'; } catch { /* blocked: ask again next time */ }
  return {
    get on() { return on; },
    set on(v) { on = !!v; try { if (on) storage()?.setItem(KEY, 'yes'); else storage()?.removeItem(KEY); } catch { /* until the page closes */ } },
    get ready() { return on && now() - last >= GAP_MS; },
    async remark(what) {
      if (!this.ready) return null; last = now();
      try {
        const r = await ask(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(what), signal: AbortSignal.timeout(waitMs) });
        const { text } = r.ok ? await r.json() : {}; return on && typeof text === 'string' && text.length <= 220 ? text : null;
      } catch { return null; }
    },
  };
}
