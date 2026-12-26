// What is played, and whose it is. Every file lies in public/music (nothing is fetched from elsewhere), its licence is also in
// public/music/LICENSE.txt. Only what may be used commercially: public domain, CC0, CC BY, CC BY-SA.
const DECEMBER = { licence: 'CC BY-SA 3.0 US', source: 'https://archive.org/details/Selections_from_the_December_2006_Concert-12520' };
const NOVEMBER = { licence: 'CC BY-SA 3.0 US', source: 'https://archive.org/details/Selections_from_the_November_2006_Concert-12521' };
const SPOHR = { by: 'Montserrat Alavedra (soprano), William McColl, Joseph Levine', licence: 'CC BY-SA 2.0' };
const ONE = { by: 'METVSE Project', licence: 'CC BY 3.0', source: 'https://archive.org/details/metvseproject' };
const TWO = { by: 'METVSE Project', licence: 'CC BY 3.0', source: 'https://archive.org/details/metvse2' };

export const SPACE = [
  { file: 'vivaldi-larghetto.mp3', title: 'Vivaldi: Motet for soprano, larghetto', by: 'Cristina Piccardi (soprano), Advent Chamber Orchestra', ...DECEMBER },
  { file: 'spohr-wiegenlied.mp3', title: 'Spohr: Wiegenlied', ...SPOHR, source: 'https://commons.wikimedia.org/wiki/File:Louis_Spohr_-_Wiegenlied.ogg' },
  { file: 'mozart-laudate-dominum.mp3', title: 'Mozart: Laudate Dominum', by: 'Cristina Piccardi (soprano), Advent Chamber Orchestra and Choir', ...DECEMBER },
  { file: 'spohr-sei-still.mp3', title: 'Spohr: Sei still, mein Herz', ...SPOHR, source: 'https://commons.wikimedia.org/wiki/File:Louis_Spohr_-_Sei_Still_Mein_Herz.ogg' },
  { file: 'handel-how-beautiful.mp3', title: 'Handel: How beautiful are the feet', by: 'Cristina Piccardi (soprano), Advent Chamber Orchestra', ...DECEMBER },
];
// The rover's radio. The stations are invented, the recordings are not.
export const STATIONS = [
  { id: 'thrash', name: 'Radio Roadkill', tracks: [
    { file: 'metvse-evil.mp3', title: 'Evil Inside', ...TWO },
    { file: 'metvse-apokalupsis.mp3', title: 'Apokalupsis', ...ONE },
    { file: 'metvse-euphobia.mp3', title: 'Crushing the Euphobia', ...TWO },
    { file: 'metvse-doomsday.mp3', title: 'Doomsday 666', ...ONE },
    { file: 'metvse-soldier.mp3', title: 'Haunted Soldier', ...TWO },
    { file: 'metvse-nightmare.mp3', title: 'Chased by Nightmare', ...ONE },
  ] },
  { id: 'classic', name: 'Baroque FM, for careful drivers', tracks: [
    { file: 'handel-queen-of-sheba.mp3', title: 'Handel: Arrival of the Queen of Sheba', by: 'Advent Chamber Orchestra', ...NOVEMBER },
    { file: 'bach-brandenburg-3.mp3', title: 'Bach: Brandenburg Concerto No. 3, allegro', by: 'Advent Chamber Orchestra', ...DECEMBER },
  ] },
  { id: 'vacuum', name: 'Radio Vacuum', says: 'the authentic sound of space, uncut and without commercials', tracks: [] },
];
export const MUSIC = [...SPACE, ...STATIONS.flatMap((s) => s.tracks)];
// 'CC BY-SA 3.0 US' → its text
export const licenceUrl = (l) => { const [, kind, version, land] = l.match(/^CC (BY(?:-SA)?) ([\d.]+)(?: (\w+))?$/) ?? []; return kind ? `https://creativecommons.org/licenses/${kind.toLowerCase()}/${version}/${land ? `${land.toLowerCase()}/` : ''}` : 'https://creativecommons.org/publicdomain/'; };
