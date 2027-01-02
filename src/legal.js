// Impressum, privacy notice and sources (sources.js): a dialog, opened from the "Impressum" button, ?legal / #legal, or ?legal=sources.
// Works without the 3D part.
//
// Name, address and e-mail are not in this repository, which is public. They come from the secret IMPRINT when the page is built for
// the web (.github/workflows/deploy.yml): one line each for name, street and town, and a line with the e-mail address.
// Whoever changes what the page stores, sends or loads from elsewhere changes the notice too (tests/legal.test.mjs watches the storage).
import { sourcesHtml } from './sources.js';

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function readImprint(text) {
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean), email = lines.find((l) => /^\S+@\S+\.\S+$/.test(l)) ?? null;
  const address = lines.filter((l) => l !== email);
  return email && address.length >= 3 ? { address, email } : null;
}
const contact = (who) => who ? `<address>${who.address.map(esc).join('<br>')}<br><a href="mailto:${esc(who.email)}">${esc(who.email)}</a></address>`
  : '<address><b>[Name, Anschrift und E-Mail fehlen noch / name, address and e-mail are still missing]</b></address>';

// everything the page keeps in the browser: key, what for (German, English), how long (German, English)
export const STORED = [
  ['planetarium.minds', 'Woran sich die Bewohner der Stadtwelten bei dir erinnern', 'what the peoples of the city worlds remember about you', 'bis 90 Tage nach dem letzten Besuch', 'until 90 days after your last visit'],
  ['planetarium.pets', 'Jungtiere, die du mitgenommen hast', 'the baby animals you took along', 'bis du sie löschst', 'until you delete it'],
  ['planetarium.graphics', 'welche Grafikstufe du gewählt hast', 'which graphics level you chose', 'bis du sie löschst', 'until you delete it'],
  ['planetarium.crash', 'auf Handys und Tablets: dass du gerade am Boden einer Welt bist und was die Seite dort tut, damit sie nach einem Absturz sparsamer startet', 'on phones and tablets: that you are on the ground of a world and what the page is doing there, so that it starts more sparingly after a crash', 'bis du die Seite schließt, nach einem Absturz 7 Tage', 'until you close the page, after a crash 7 days'],
  ['planetarium.ship', 'welches Schiff du gewählt hast', 'which ship you chose', 'bis du es löschst', 'until you delete it'],
  ['planetarium.game', 'dein Spielstand: Bestwerte beim Landen, Punkte, Ausrüstung, Aufträge und was du sonst erreicht hast', 'your progress in the game: best landings, points, gear, tasks and what else you have achieved', 'bis du ihn löschst', 'until you delete it'],
  ['planetarium-ideas-seen', 'dass du die Übersicht „What can I do here?“ schon gesehen hast, damit sie nicht jedes Mal aufgeht', 'that you have seen “What can I do here?”, so that it does not open every time', 'bis du es löschst', 'until you delete it'],
  ['planetarium.live.key', 'Zugang aus einem privaten Einladungslink', 'the access from a private invitation link', 'bis du ihn löschst', 'until you delete it'],
  ['planetarium.live.everywhere', 'dass du „Andere Besucher“ eingeschaltet hast', 'that you switched on “Other visitors”', 'bis du es ausschaltest', 'until you switch it off'],
  ['planetarium.folk-ai', 'dass du eine Testfunktion eingeschaltet hast (KI-Sätze der Bewohner, zurzeit nicht in Betrieb)', 'that you switched on a test feature (AI remarks, not in operation at present)', 'bis du sie ausschaltest', 'until you switch it off'],
];
const stored = (what, long) => `<table>${STORED.map((s) => `<tr><td><code>${s[0]}</code></td><td>${s[what]}, ${s[long]}</td></tr>`).join('')}</table>`;
const WIPE = '<p><button type="button" class="wipe">Alles in diesem Browser Gespeicherte löschen / Delete everything stored in this browser</button></p>';

export const legalHtml = (who) => `
  <section id="l-impressum" lang="de"><h3>Impressum</h3>${contact(who)}
    <p>Eine private, kostenlose Seite ohne Werbung.</p></section>

  <section id="l-datenschutz" lang="de"><h3>Datenschutzerklärung</h3>
    <p>Kurz: keine Werbung, keine Besucherstatistik, keine Cookies, keine Anmeldung. Bilder, Daten und Programm kommen alle vom eigenen Server.</p>
    <h4>Verantwortlich</h4>${contact(who)}
    <h4>Aufruf der Seite</h4>
    <p>Dein Browser schickt beim Laden deine IP-Adresse, die angefragte Datei und übliche Angaben wie den Browsertyp an den Webserver. Ohne die IP-Adresse könnte er nicht antworten.
      Falls zur Fehlersuche Serverprotokolle eingeschaltet sind, stehen IP-Adressen darin nur gekürzt, und die Protokolle werden nach sieben Tagen gelöscht.
      Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; das berechtigte Interesse ist, die Seite ausliefern und sicher betreiben zu können.</p>
    <p>Der Server steht bei Uberspace (Jonas Pasche, Kaiserstr. 15, 55116 Mainz), das die Daten im Auftrag verarbeitet.</p>
    <h4>Was in deinem Browser bleibt</h4>
    <p>Manches merkt sich die Seite im Speicher deines Browsers, aber erst, wenn du die jeweilige Funktion benutzt. Das ist für diese Funktion nötig (§ 25 Abs. 2 Nr. 2 TDDDG).
      Diese Einträge bleiben auf deinem Gerät, außer wo unten unter „Andere Besucher“ etwas anderes steht.</p>
    <p>Um eine passende Grafikstufe zu wählen, liest die Seite außerdem den Namen deiner Grafikkarte. Auch der wird nicht übertragen.</p>
    ${stored(1, 3)}${WIPE}
    <h4>Andere Besucher (nur mit privatem Einladungslink)</h4>
    <p>Nur wenn du das einschaltest und zustimmst, verbindet sich die Seite mit einem Dienst auf demselben Server. Der Schlüssel aus dem Einladungslink geht dabei mit.
      Der Dienst gibt an andere, die ebenfalls zugestimmt haben, weiter, wo im Planetarium du bist, wohin du schaust, ob du gehst, fährst oder fliegst und welche Geste du machst.
      Deinen genauen Ort und deine Gesten auf einer Welt erfahren nur Besucher in deiner Nähe. Wer zu dir will, kann deinen Ort abfragen, auch wiederholt, solange er deinem Schiff zwischen den Sternen folgt.
      Es geht um deinen Ort im Planetarium, nie um deinen wirklichen Standort. Die anderen sehen einen ausgewürfelten Namen.
      Das Datum in deinem Universum erfahren Besucher in deiner Nähe nur, wenn du es ihnen anbietest. Ein Einladungslink, den du kopierst, enthält deinen Ort, dieses Datum und, in einem eigenen Universum, was du dort verändert hast.
      Der Dienst speichert davon nichts über die Verbindung hinaus. Deine IP-Adresse zählt er nur im Arbeitsspeicher und nur, solange du verbunden bist, gegen Überlastung.
      Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du widerrufst sie, indem du die Funktion ausschaltest; was vorher geschah, bleibt rechtmäßig.</p>
    <h4>Links und E-Mail</h4>
    <p>Links zu Quellen führen auf fremde Seiten. Dorthin gehen Daten erst, wenn du sie anklickst. Schreibst du eine E-Mail, werden deine Angaben nur für die Antwort verwendet (Art. 6 Abs. 1 lit. f DSGVO)
      und gelöscht, sobald sie dafür nicht mehr gebraucht werden.</p>
    <h4>Deine Rechte</h4>
    <p>Du hast nach der DSGVO das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit.
      Du kannst dich bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel an deinem Wohnort.
      Niemand ist verpflichtet, Daten anzugeben, und es gibt keine automatisierten Entscheidungen oder Profile.</p>
    <p><b>Widerspruch:</b> Gegen die Verarbeitung nach Art. 6 Abs. 1 lit. f DSGVO kannst du aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit Widerspruch einlegen (Art. 21 DSGVO).</p></section>

  <section id="l-privacy" lang="en"><h3>Legal notice and privacy, in English</h3>
    <p>A translation for convenience. A private, free page without advertising. Responsible for it and for the data:</p>${contact(who)}
    <p>In short: no advertising, no visitor statistics, no cookies, no accounts. Pictures, data and code all come from our own server.</p>
    <h4>Opening the page</h4>
    <p>Your browser sends your IP address, the file it asks for and the usual details such as the type of browser to the web server, which could not answer without the address.
      If server logs are switched on to look for a fault, they hold shortened IP addresses only and are deleted after seven days.
      Legal basis: Art. 6(1)(f) GDPR, the legitimate interest in delivering the page and running it safely.
      The server is hosted by Uberspace (Jonas Pasche, Kaiserstr. 15, 55116 Mainz, Germany), which processes the data on our behalf.</p>
    <h4>What stays in your browser</h4>
    <p>The page keeps some things in your browser's storage, only once you use the feature that needs them (§ 25(2) no. 2 TDDDG). They stay on your device, except as described under “Other visitors”.</p>
    <p>To choose a fitting graphics level, the page also reads the name of your graphics card. That is not sent anywhere either.</p>
    ${stored(2, 4)}${WIPE}
    <h4>Other visitors (only with a private invitation link)</h4>
    <p>Only if you switch this on and agree, the page connects to a service on the same server, using the key from the invitation link. It tells others who have agreed too where in the planetarium you are, which way you look,
      whether you walk, drive or fly, and which gesture you make. On a world, only visitors near you learn your exact place and your gestures. Whoever wants to join you can ask for your place, also repeatedly while they follow your ship between the stars. This is your place in the planetarium, never your real location. Others see a rolled name.
      Visitors near you learn the date in your universe only if you offer it to them. An invitation link that you copy contains your place, that date and, in a universe of your own, what you have changed there.
      The service keeps none of it beyond the connection. It counts your IP address in memory while you are connected, to prevent overload.
      Legal basis: your consent (Art. 6(1)(a) GDPR). Switch it off to withdraw it; what happened before stays lawful.</p>
    <h4>Links and e-mail</h4>
    <p>Links to sources lead to other sites, which receive data only when you click. If you write an e-mail, what you send is used to answer you (Art. 6(1)(f) GDPR) and deleted when no longer needed for that.</p>
    <h4>Your rights</h4>
    <p>Under the GDPR you have the right of access, rectification, erasure, restriction and data portability, and you can complain to a data protection authority, for example where you live.
      Nobody is obliged to provide data, and there are no automated decisions or profiles.
      <b>Objection:</b> you can object at any time, on grounds relating to your particular situation, to processing based on Art. 6(1)(f) GDPR (Art. 21 GDPR).</p></section>`;

export function wipe(storage) {
  let gone = 0; for (const key of Object.keys(storage)) if (/^planetarium[.-]/.test(key)) { storage.removeItem(key); gone++; } return gone;
}

export function createLegal(who = readImprint(import.meta.env?.VITE_IMPRINT)) {
  const dlg = document.createElement('dialog'); dlg.id = 'legal'; dlg.setAttribute('aria-labelledby', 'legal-title');
  dlg.innerHTML = `<header><h2 id="legal-title" class="sr">Impressum, Datenschutz, Quellen</h2>
    <nav aria-label="Sections">${[['impressum', 'Impressum'], ['datenschutz', 'Datenschutz'], ['privacy', 'Privacy'], ['sources', 'Quellen / Sources']].map(([id, name]) => `<a href="#l-${id}">${name}</a>`).join('')}</nav><button type="button" class="close" aria-label="Schließen / Close">×</button></header>
    <div class="body"><article tabindex="0">${legalHtml(who)}${sourcesHtml()}</article></div>`;
  document.body.appendChild(dlg);
  const close = () => dlg.close();
  dlg.querySelector('.close').addEventListener('click', close);
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) return close();
    const inside = e.target.closest('a[href^="#l-"]'); if (inside) { e.preventDefault(); return show(inside.getAttribute('href').slice(3)); }      // (the page's address stays as it is)
    if (!e.target.closest('.wipe') || !confirm('Alles löschen und die Seite neu laden?\n\nDelete everything and reload the page?')) return;
    try { wipe(localStorage); } catch { /* blocked: then nothing is stored either */ }
    location.reload();                       // what is still in memory would be written again otherwise
  });
  function show(section) { const el = dlg.querySelector(`#l-${CSS.escape(section)}`); if (!el) return; if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({ block: 'start' }); }
  dlg.addEventListener('close', () => { if (location.hash === '#legal') history.replaceState(null, '', location.pathname + location.search); });
  for (const t of ['keydown', 'keyup']) dlg.addEventListener(t, (e) => { if (e.key !== 'Tab') e.stopPropagation(); });      // no flying in here
  const open = (section) => { if (document.pointerLockElement) document.exitPointerLock(); dispatchEvent(new Event('blur')); if (!dlg.open) dlg.showModal(); if (section) show(section); };
  document.getElementById('legal-btn')?.addEventListener('click', () => open());
  const asked = new URLSearchParams(location.search).get('legal'); if (asked !== null || location.hash === '#legal') open(asked || undefined);
  addEventListener('hashchange', () => { if (location.hash === '#legal') open(); });
  return { open, close, get isOpen() { return dlg.open; } };
}
