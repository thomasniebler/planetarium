// The manual: a dialog with everything the page can do, opened from the "Manual" button, the ? key, or ?manual / #manual.
// Plain HTML in one place, so it is easy to keep in step with the page (keys are listed as the page handles them).
const SECTIONS = [
  ['start', 'Getting started', `
    <p><b>Ideas</b> (the yellow button at the top; on foot and on board, a phone has it behind Menu) shows things to try, each one tap away. It opens by itself on your first visit. Whatever was going on ends, and the Solar system is put back as it stands today.</p>
    <p>Use <b>Search</b> (Ctrl or Cmd + K) to find a destination, view or experiment. Try Saturn, Proxima Centauri b, Kepler-22b or #12345 (internal star index). Distances are from your camera when you search. Exoplanets follow modelled orbits. If the orbit is unknown you will visit the host star. Tap a result or use ↑ and ↓ then Enter. Escape returns to the previous control. Choosing a destination leaves the current flight.</p>
    <p>Open <b>Worlds</b> to browse Earth-like candidates, planets in the habitable zone, or fictional inhabited and city worlds. Results are ordered by distance to their host, with pages and a name filter. Switch scope to include generated nearby planets or all HYG stars. Earth is the only confirmed inhabited world in the list.</p>
    <p>In the ship, <b>V</b> toggles the external ship view, <b>Y</b> switches between the laser and Galaxy pulse, and <b>Space</b> fires. You can also use the controls at the bottom of the view. Aim at a galaxy from outside it: it disperses and gradually reappears over 12 seconds. This is a fictional visual effect; the gravity model continues unchanged. Use <b>Beacon</b> (U, or More → Beacon on touch devices) while flying or search for Launch Earth light beacon. The cyan sphere expands at light speed in a local inertial model. With the relativistic drives the beacon uses coordinate time; cruise, warp and free camera use the separate playback speed. Clear the beacon with the same button.</p>
    <p>In the settings, under <i>Stars and sky</i>, <i>Data sources &amp; assumptions</i> can be switched on and off for details about model choices. Try the Pleiades or TRAPPIST-1.</p>
    <p>This is one page that goes from the ground under your feet to the edge of the observable universe, without a cut.
    There are four ways to look at it – the buttons at the top left:</p>
    <ul>
      <li><b>Fly through space</b> – a free camera. Drag to turn, scroll to zoom from the moons out to the cosmic web, click any name to fly there.</li>
      <li><b>View from Earth</b> – the sky as you would see it from a place on Earth, today (E).</li>
      <li><b>Spaceship</b> – take the controls where the camera is (F).</li>
      <li><b>On foot</b> – start in Würzburg, in the vineyards above the town, next to your ship, with a crate to deliver to Mars. A ship that comes down within 60 km lands there too. Hills, river, woods, buildings, streets, tracks and bridges there are real, the people, cars and trains on them and the rooms behind the windows are made up: walk up to someone and press E. There are only a few cars, and they are yours to knock out of the way: ram them with the rover, or run into them. They dent, tumble and push each other; the drivers get out unhurt (invented, like the weight the rover has in a crash). Elsewhere you meet animals that live in the region. The real roads go on to Karlstadt, Lohr, Marktheidenfeld and Wertheim, 25 to 43 km through measured country with its villages: take the rover, and follow the arrows in the corner (search for “Lohr” to begin at the other end). The mountains round the Grossglockner are real, too, with their road (N on foot, or search for “mountains”). The rest of the Earth has its real continents and mountains, with made-up detail.</li>
    </ul>
    <p>Three quick things to try: press <b>On foot</b> and walk to the crate; search for <i>Nearest life</i>;
    or select a star and press <b>B</b>.</p>
    <p>Does it stutter? Search for <b>Frame rate</b>: it shows how smoothly the page runs on your device, and <b>Copy</b> makes a text of it to send. <b>Graphics</b>, in the panel or by search, has two levels: High for a graphics card of its own, Standard for phones and laptops. The page picks one by itself; changing it loads the page anew.</p>
    <p><b>Settings</b> at the top right shows what can be set where you are: on foot little more than sound and map, on board the drive, far out the galaxies. What starts something is under <b>Ideas</b> and <b>Search</b>. The line at the bottom, or on the ground the panel at the bottom left, has the most useful keys; this manual has them all. After a picture under <b>Ideas</b>, and on your first expedition, a small card says what to do next. Its × closes it.</p>`],
  ['touch', 'On a phone or tablet', `
    <p>Buttons appear as soon as you touch the screen, and only those that do something where you are. <b>More</b> has the rest. On a small screen, <b>Menu</b> has the viewpoints, search, this manual and the settings. Tap the round map for another scale.</p>
    <table>
      <tr><td>In space</td><td>drag to turn, two fingers to zoom and move, tap a name to fly there</td></tr>
      <tr><td>Spaceship</td><td>drag to steer, hold <b>Faster</b> or <b>Slower</b>; tap a name to turn towards it, <b>Fly there</b> does the rest; <b>Land</b> goes down to the nearest body</td></tr>
      <tr><td>On foot</td><td>left thumb: walk, run with the stick pushed all the way; right thumb: look around. Next to a thing, a blue button says what you can do with it</td></tr>
      <tr><td>Rover</td><td>the stick is throttle and wheel, <b>Boost</b> and <b>Brake</b> on the right. Brake with the stick held forwards makes it slide; in the air it frees the stick for flips and rolls</td></tr>
      <tr><td>Laser</td><td>hold the button and drag to aim (on foot); it fires where the middle of the picture points</td></tr>
      <tr><td>View from Earth</td><td>drag to look around, two fingers to zoom</td></tr>
    </table>`],
  ['pad', 'With a game controller', `
    <p>Connect an Xbox controller, or another one with the same layout, by cable or Bluetooth, and press any of its buttons: a browser does not tell the page about it before that. The line at the bottom, or on the ground the panel at the bottom left, then names its buttons, and only those that do something where you are. Mouse and keyboard go on working beside it. <b>Menu</b> opens and closes this list, <b>B</b> closes windows.</p>
    <table>
      <tr><td>Spaceship</td><td>left stick: steer (up is up); <b>RT</b> / <b>LT</b>: faster / slower, as hard as you pull; <b>LB</b> / <b>RB</b>: roll; press the left stick and hold it: boost; <b>A</b> fire, <b>B</b> stop, <b>X</b> land, <b>Y</b> fly there; <b>View</b>: leave the ship. D-pad: ↑ ship view, ↓ next ship, ← other weapon, → race (between the stars: next drive)</td></tr>
      <tr><td>Low flight</td><td>the same, and the right stick looks around. <b>Y</b> holds the height</td></tr>
      <tr><td>Landing by hand</td><td><b>X</b> on the way down takes over. <b>A</b> or <b>RT</b>: engine; left stick: lean; right stick: turn the view; <b>Y</b>: back to the autopilot</td></tr>
      <tr><td>On foot</td><td>left stick: walk, run at the rim; right stick: look; <b>A</b> jump, <b>X</b> use or talk, <b>B</b> drop, <b>Y</b> take off, <b>RT</b> laser, <b>LT</b> dive, <b>LB</b> scan, <b>RB</b> flirt or flash, <b>View</b> conquer or roll up the town. D-pad: ↑ rover, ↓ ship, ← drink, → mountains. Press the right stick: map scale</td></tr>
      <tr><td>Rover</td><td><b>RT</b> / <b>LT</b>: throttle and reverse; left stick: steer, flips and rolls in the air with <b>A</b>; <b>RB</b> booster, <b>A</b> brake, <b>X</b> get out, <b>B</b> laser, <b>LB</b> scan, <b>View</b> view. D-pad: ↑ lights, ↓ ship, ← radio, → upright</td></tr>
      <tr><td>In space</td><td>sticks: turn; <b>RT</b> / <b>LT</b>: closer, further away; <b>A</b> spaceship, <b>B</b> pause, <b>X</b> stand there, <b>Y</b> fly there, <b>View</b> view from Earth. D-pad ← / →: time</td></tr>
    </table>
    <p>Choosing a name, the search and the settings still need the mouse. Sound starts only after a click or a key: browsers do not count a controller.</p>`],
  ['expedition', 'Expedition into the unknown (a game)', `
    <p>Everything on this page can be explored freely, for as long as you like. If you want goals and some risk, open <b>Ideas → Expedition into the unknown</b> and press <b>Set out</b>. Then fly and land as always. What is different:</p>
    <table>
      <tr><td>Air</td><td>about five minutes on foot. Heat, cold, pressure and weight use it up faster, running too, the rover saves some. Next to the ship it is refilled. If it runs out, you wake up at the ship, and your bag stays out there</td></tr>
      <tr><td>X, or Scan</td><td>sends a pulse over the ground. What it finds gets a shaft of light and a mark on the map</td></tr>
      <tr><td>E</td><td>picks up samples, reads ruins (stay close for eight seconds) and takes notes on animals and city people</td></tr>
      <tr><td>Fuel</td><td>every lift-off and every way costs some; the white line in the gauge is what the way home takes. Calling the ship to you costs a little. If you run dry, you are towed, and the towing service keeps your finds</td></tr>
      <tr><td>Home</td><td>only what you bring to the Earth counts. Land by hand (<b>G</b>): like a feather it is worth ten per cent more, after a crash half of it is broken</td></tr>
    </table>
    <p>On the way home the autopilot makes for the vineyards above <b>Würzburg</b>, by day. There your finds are on show next to the landing spot, the twelve best of them, each with a plate (E). Steer, and you land wherever you like. The finds count there too.</p>
    <p>Points buy a bigger tank, bag and scanner in the expedition office (tap the gauge). Three assignments are always open, and finds are worth more on hard and distant worlds, less on worlds you have been to.
    Temperature, pressure, gravity and distances are those of the page's worlds. The finds, the ruins and all the numbers of the game are invented. Your progress is kept in this browser only. Starting something else puts a trip aside, and you can go on with it later.</p>`],
  ['empire', 'Conquering planets (a game)', `
    <p>Every world but the Earth can be yours. Nobody gets hurt, unless you insist. <b>Ideas → Conquer a planet</b> shows what you own and takes you to the Moon to practise.</p>
    <table>
      <tr><td>U, or Conquer</td><td>plants your flag. Stay inside the ring until it has turned gold; ten seconds outside and it was a hike</td></tr>
      <tr><td>E</td><td>where somebody lives, up to five of them come to object, and the ring stops filling. Talk to each of them twice. Shooting one makes a martyr and sets you back</td></tr>
      <tr><td>U on your own world</td><td>a decree. The first one is always the statue</td></tr>
      <tr><td>L, or Flirt</td><td>next to somebody of a city world to whom you have said hello (<b>E</b>): you try it the way Zeus did, in disguise. <b>L</b> again asks. A no is a no</td></tr>
      <tr><td>Demigods</td><td>step out of a flash of lightning, grown up, like Athena. Each has a gift: thunder against whatever hunts you, charm for objectors, winged boots, or the golden touch. Up to three travel with you; <b>E</b> on a world of your own lets one of them rule it, and takes them back</td></tr>
    </table>
    <p>Your worlds wear a crown, seen from space. They pay tribute every hour. If you shoot your subjects they leave the empire at the third, unless a demigod rules there. On worlds that hunt you, being caught ends the conquest.
    All of this is invented, and kept in this browser only. In truth nobody can own a world: the Outer Space Treaty of 1967 says so.</p>`],
  ['space', 'Flying through space', `
    <table>
      <tr><td>drag</td><td>turn around the thing in focus</td></tr>
      <tr><td>right-drag</td><td>move sideways</td></tr>
      <tr><td>wheel</td><td>zoom – near the planets, out past the stars to the galaxies and the cosmic web</td></tr>
      <tr><td>click a name</td><td>fly there (also: <b>Search</b>)</td></tr>
      <tr><td>click a dot</td><td>what it is, how far, and what about it is measured or invented. <b>Fly there</b>, or <b>Land there</b>: the ship goes all the way down to a planet</td></tr>
      <tr><td>Space</td><td>run / pause time</td></tr>
      <tr><td>, &nbsp;.</td><td>time slower / faster</td></tr>
      <tr><td>R</td><td>planets back to today</td></tr>
      <tr><td>E</td><td>view from Earth</td></tr>
      <tr><td>L</td><td>the sky as seen from the selected star</td></tr>
      <tr><td>B</td><td>blow up the selected star (supernova)</td></tr>
      <tr><td>F</td><td>take the spaceship</td></tr>
      <tr><td>J</td><td>take the spaceship and fly to the selected thing by itself</td></tr>
      <tr><td>M</td><td>sound and music on / off (<i>View</i> has the music alone)</td></tr>
    </table>
    <p>Close to the Sun (within 2,000 AU) you are in the Solar system: real gravity between the Sun, the planets, their moons
    and the dwarf planets, with the asteroid and Kuiper belts. Further out the real sky takes over: 119,000 stars from the
    catalogue plus Gaia's stars within 50 parsecs, nebulae, star clusters, the Milky Way, and the galaxies of the Local Group
    and beyond. One clock runs everything: days per second near the planets, millions of years per second among the galaxies.</p>`],
  ['ship', 'The spaceship', `
    <p>Press <b>F</b> (or the <b>Spaceship</b> button). One drive takes you from an orbit to the edge of the system, on to the stars and to the black hole
    in the centre of the Milky Way, without a stop in between. <b>Click a name</b> – a moon, a star, a galaxy – and the nose turns towards it;
    then hold <b>W</b>, or press <b>J</b> and the ship flies there by itself. From Earth to Proxima Centauri takes about 40 seconds, to Sagittarius A* about a minute.</p>
    <p>The <i>cruise drive</i> is <b>not physics</b>: every second it can cover as much as lies between you and the nearest thing (on course: the place you
    left or your target). So it speeds up on the way out and slows down on the way in. What there is around a star comes out of the dark as you get
    closer: first the comet cloud, then the outer belt, the orbits and planets, and near a planet its moons.</p>
    <h4>The universes next door (invented)</h4>
    <p>Among the planets, <b>K</b> opens the <i>lateral drive</i>. Slide along the axis (or A / D) to a Solar system in which Jupiter has had another mass for a year:
    purple shows where things would be, and the text what became of its moons. <b>Jump</b> (Enter) takes you there, near Jupiter you see the most. Leave the ship and let time run
    to watch the orbits change. <b>Back home</b> (K) puts you and the planets back exactly where you left. Jupiter’s mass is invented, everything after that is computed.</p>
    <h4>Other histories of the Earth (invented)</h4>
    <p><b>H</b> (or <i>Histories</i> in the lateral drive’s panel) opens a tree of what else could have become of the Earth: dinosaurs with a space programme, purple seas, a winter without end.
    Tap a branch to see it side by side with the Earth you are at, and <b>Jump</b> (Enter) to go there. From there you can cross over to any other branch, or go <b>Back home</b>. The slider (or A / D) and ▶ run through
    five billion years; the thicker a branch, the more advanced life is. Up to the fork a branch is our own past. When what happens is decided by the dice of the <i>Genesis</i> experiment, the looks and the jokes are ours.
    Only the Earth changes: the planets stay where they are today, the continents too, and there is no ground to land on.</p>
    <h4>Among the stars</h4>
    <table>
      <tr><td>W / S, wheel</td><td>faster / slower</td></tr>
      <tr><td>A / D, arrows, drag</td><td>steer: A / D or ← / → to the sides, ↑ / ↓ nose up and down</td></tr>
      <tr><td>Q / E</td><td>roll</td></tr>
      <tr><td>click a name</td><td>turn the nose towards it</td></tr>
      <tr><td>click a dot</td><td>any star, nebula or galaxy, any asteroid or comet of the belts: fly there, or land there (also in galaxies of the Sloan and 6dF surveys, where stars and planets are invented)</td></tr>
      <tr><td>G</td><td>next drive: cruise → sublight (up to 0.9999 c, real relativity) → engine with constant thrust → warp (fiction, labelled so)</td></tr>
      <tr><td>, &nbsp;.</td><td>time-lapse slower / faster (not for the cruise drive, which runs in real time)</td></tr>
      <tr><td>R</td><td>relativistic view on / off (aberration and Doppler colours)</td></tr>
      <tr><td>Space</td><td>fire the laser: the brightest star within a degree of the nose goes supernova</td></tr>
      <tr><td>X</td><td>full stop</td></tr>
      <tr><td>Esc</td><td>leave the ship</td></tr>
    </table>
    <h4>Inside a star system</h4>
    <p>Within 2,000 AU of any star it is always the cruise drive, and the star's planets are drawn at their true sizes. If you come in on
    another drive, the cruise drive slows you down.</p>
    <table>
      <tr><td>W / S, wheel</td><td>throttle (Shift: ×8 boost)</td></tr>
      <tr><td>A / D, arrows, drag</td><td>steer: A / D or ← / → to the sides, ↑ / ↓ nose up and down</td></tr>
      <tr><td>Q / E</td><td>roll</td></tr>
      <tr><td>click a name</td><td>turn towards that planet or moon</td></tr>
      <tr><td>L</td><td>land on the nearest body</td></tr>
      <tr><td>close to the ground</td><td>see <a href="#m-low">Low flight</a></td></tr>
      <tr><td>Space</td><td>fire the laser at whatever is ahead</td></tr>
      <tr><td>X</td><td>stop</td></tr>
      <tr><td>R</td><td>everything back to today (Solar system only)</td></tr>
      <tr><td>Esc</td><td>leave the ship</td></tr>
    </table>
    <h4>Gravity here</h4>
    <p>The gauge shows the gravity acting on you right now, added up from everything around: planets, moons, stars, the black hole and the galaxies as
    wholes. The white mark is Earth's surface; the scale runs in powers of ten, from the calm between the galaxies to the edge of a black hole. The arrow
    points where it pulls. In orbit or falling you would not feel it; standing or hovering you do. Near Sagittarius A* it follows
    general relativity: what an engine must push to hover, without limit towards the horizon. Its two metres from head to feet hardly matter there – the hole is so large that its tides are gentle.</p>`],
  ['low', 'Low flight', `
    <p>Steer the ship close above a planet or moon (below about 1,400 m) and it flies like an aeroplane: it leans into curves, rights itself, and is as fast at 20 metres as at 2,000. It looks ahead and pulls up before hills, roofs and woods by itself. Climb above 4,000 m and you are on your way into space again.</p>
    <table>
      <tr><td>arrows, A / D, drag</td><td>steer: up is up</td></tr>
      <tr><td>W / S, wheel</td><td>throttle (Shift: twice as fast). Without speed it hovers and turns on the spot</td></tr>
      <tr><td>G</td><td>hold the height above the ground, over hill and dale; up and down then change that height</td></tr>
      <tr><td>Q / E</td><td>a roll to the left or right</td></tr>
      <tr><td>L</td><td>land</td></tr>
      <tr><td>N</td><td>a race: nine gates down the Main through Würzburg, or fourteen through a canyon on Mars. Five seconds for every gate you miss. One of the two has a speed camera</td></tr>
      <tr><td>O</td><td>change the ship, in flight or beside it: Kestrel (has seen things), Halcyon (has seen them politely) or the old rocket</td></tr>
    </table>
    <p>Dust, spray and wind come with the height: below about 40 metres you leave a trail. On worlds without air there is no wind to hear, only the ship.</p>
    <p>On a phone the left thumb has the stick, and the right one looks around.</p>
    <p>Real: the ground of every world as far as it is measured, and that a curve gets wider with speed. Invented: the drive, all three ships, the gates, and pilots who take nine g without spilling their tea.</p>`],
  ['lander', 'Landing by hand', `
    <p>The ship lands by itself. If you would rather do it yourself, press <b>G</b> (<b>Land by hand</b>) on the way down, as soon as the landing site is announced. From about 130 metres on you have the ship, seen from outside.</p>
    <table>
      <tr><td>Space</td><td>engine: hold to brake</td></tr>
      <tr><td>W A S D or arrow keys</td><td>lean the ship; the engine then also pushes it sideways</td></tr>
      <tr><td>Q / E</td><td>turn the view</td></tr>
      <tr><td>G or Esc</td><td>back to the autopilot</td></tr>
    </table>
    <p>The mark on the ground is green when you are slow enough. Below 2.4 m/s it is a good landing, above 5 m/s a crash (the insurance sends another ship). Points are for speed, for how close to the middle of the blue ring you come down, and for fuel left over.
    Your best on every world is kept in this browser only.</p>
    <p>Real: the gravity of each world, and drag where there is air. Invented: the ship, its fuel, the gusts, and thrusters that press it down on worlds where falling would take minutes.</p>`],
  ['walk', 'On foot', `
    <p>Touch down on a planet, moon or dwarf planet (or press L) and you get out. Gravity, temperature and air pressure are those
    of that body, and the Sun, the planets and the moons hang in the sky at their real size and phase.</p>
    <table>
      <tr><td>click the view</td><td>look with the mouse (Esc frees the mouse); arrow keys look around too</td></tr>
      <tr><td>W A S D</td><td>walk; Shift runs</td></tr>
      <tr><td>Space</td><td>jump – as high as the gravity allows (on Phobos that takes minutes)</td></tr>
      <tr><td>C, Space</td><td>in water: dive, come up (or look steeply down and swim; not in low quality or VR). Colours fade with depth, red first</td></tr>
      <tr><td>F or click</td><td>fire the laser pistol – at anything, including the sky</td></tr>
      <tr><td>E</td><td>pick up, or talk</td></tr>
      <tr><td>G</td><td>drop what you carry</td></tr>
      <tr><td>H</td><td>have a drink</td></tr>
      <tr><td>P</td><td>you know</td></tr>
      <tr><td>T</td><td>take off (stand next to the ship)</td></tr>
      <tr><td>V</td><td>call the rover to you</td></tr>
      <tr><td>B</td><td>call the ship to you, from anywhere on the planet (you can walk or drive all the way round)</td></tr>
      <tr><td>N</td><td>to the foot of the highest mountain near by (on Earth: the measured Grossglockner; elsewhere mountains and their names are invented). There is a book on every summit</td></tr>
      <tr><td>U</td><td>in Würzburg: roll the town up into a tube round you, and lay it flat again. See below</td></tr>
      <tr><td>K</td><td>the map in the corner: another scale (or tap the map). See below</td></tr>
    </table>
    <h4>Würzburg in a tube</h4>
    <p>U rolls up 4.6 by 6 km of the town while you stand in it. The fortress ends up overhead, about 1.4 km away, and the Main flows once round. The map is the measured one; that it rolls up is invented. You can walk or drive all the way round. Where edge A meets edge B, the hills do not quite fit, and there is a cliff with a glue strip in front of it. The laser goes straight, so it hits the roofs on the other side. When you take off, the town snaps flat.</p>
    <h4>The map</h4>
    <p>Every world has one, in the corner. The way you look is up, N is north. It is read off the same ground you walk on, so hills, craters, lakes, lava and canals are where it says; round Würzburg it has the
    real streets, railways and houses, on city worlds the boulevards, parks and towers. Marked are the ship (orange, at the rim with its distance when it is further away), the rover (blue), summits, landmarks, towns, things to pick up,
    peaceful beings and other visitors (green). Not marked: whoever might want to eat you, and the speed camera on Mars, since devices that warn of those are not allowed at the wheel in Germany (§ 23 StVO).
    Over a gas giant there is only your platform. That is accurate. <i>Map</i> in the settings hides it.</p>
    <h4>Light at 30 km/h</h4>
    <p><i>Ideas → Slow light down</i> puts you in front of Würzburg's cathedral, where light now keeps to the limit of 30 km/h. Hold Shift and W: the houses bend, colours slide towards blue ahead and red behind,
    and your watch falls behind the town hall clock. L sends out a flash and you watch it crawl over the walls. There is a speed camera too. It flashes behind you, and then its light has to catch you.</p>
    <p>Real: the formulas of special relativity for the bent view, the colours, the clocks and the chase. Invented: the limit, your legs, the office. Guessed: how walls and leaves look in infrared and ultraviolet. The tint is stronger and the glare
    weaker than computed, walls do not stop the flash, and people and cars are drawn where they are, not where their light set out.</p>
    <h4>The rover</h4>
    <p>It waits next to the ship on every world with solid ground. Walk up to it and press E. How fast it gets depends on the real air
    (about 60 km/h on Venus, over 300 on the Moon), how far it jumps on the real gravity. It also floats. Ground-only stability assistance holds the direction you steer; sharp turns reduce speed automatically.
    On Mars, mind the limit: 100 km/h, as outside any German town. The speed camera and the office behind it are invented; the fines, and the time an objection takes to Earth and back, are real.</p>
    <table>
      <tr><td>W A S D or arrow keys</td><td>drive, brake and reverse, steer</td></tr>
      <tr><td>Shift</td><td>booster</td></tr>
      <tr><td>Space</td><td>all-wheel brake; held in the air, with W A S D: flips and rolls</td></tr>
      <tr><td>S in the air</td><td>dive back to the ground</td></tr>
      <tr><td>C</td><td>view: behind, cockpit, wheel</td></tr>
      <tr><td>L / R</td><td>lights / back on its wheels</td></tr>
      <tr><td>Q</td><td>the radio's next station (with the sound on, M). Get out and it goes on playing, but not where there is no air</td></tr>
      <tr><td>E</td><td>get out</td></tr>
    </table>
    <h4>The bucket list</h4>
    <ol><li>Bring the crate from Earth to Mars (pick it up with E, drop it on Mars with G).</li>
      <li>Take a dump on Jupiter. Gas giants have no ground, so you land on a floating platform above the clouds – mind the gap.</li>
      <li>Have a drink on Pluto (and read what happens to water at that pressure).</li></ol>`],
  ['eclipse', 'Chasing the Moon’s shadow', `
    <p>Search for <i>Solar eclipse</i> . The camera goes along with the shadow
    over the Earth. <i>Stand in its way</i> puts you on the ground 75 seconds before it arrives: a dark wall comes over the horizon, the last
    sunlight sparkles at the Moon's edge, and then there is a black Sun with its corona, and sunset colours all the way round.
    <i>Telescope</i> looks closer, <i>20× faster</i> shortens the wait. Or take the rover and flee the way the shadow runs:
    whoever drives along keeps it longer. It is faster than you. By a lot.</p>
    <table>
      <tr><td>Worked out</td><td>Sun, Moon and Earth, and from them the full shadow, the half shadow, and how much of the Sun is covered. Compared with NASA's
      published predictions for seven eclipses between 1973 and 2028: the time of the greatest eclipse is right to 13 seconds, how long it lasts to 1.5 seconds,
      the middle of the path to about 20 km (46 km close to its end, where the shadow only grazes the Earth)</td></tr>
      <tr><td>Chosen</td><td>how the eye gets used to the dark, how far away the edge of the shadow can be seen, how strong the colours are</td></tr>
      <tr><td>Invented</td><td>the shape of the corona, the clear weather, the stars behind it, the landscape; the coloured line and the glowing ring on the globe are only marks</td></tr>
    </table>
    <p>In real life: never look at the Sun without eclipse glasses, except while it is covered completely.</p>`],
  ['stars', 'Other stars, their planets, and life', `
    <p><b>Every star has planets.</b> About 6,000 stars have planets that astronomers have found; those are shown as they are
    measured. Every other star gets an invented system, made from its brightness and colour and always the same for the same star.</p>
    <ul>
      <li>Select a star to see its planets and their orbits (zoom in).</li>
      <li>Fly the ship within 2,000 AU of any star to fly among its planets and land on them.</li>
      <li>Landing is one flight: from orbit through the clouds to the ground, and back up with T. Near the ground the ship rights itself and
        sets down; steer or throttle back if you would rather land elsewhere.</li>
      <li>Surfaces are made from what is known – size, mass, temperature: gas giants, lava worlds, deserts, ice, oceans and
        Earth-like worlds, with plants coloured by their star's light. What you see from above is what you land on: ice on the
        cap, an island in the sea, desert or green land. Details smaller than the globe shows are made up, and so is the weather.</li>
      <li><b>Life:</b> about one star in five has a world with animals: herds of grazers, runners, armoured crawlers, long-legged giants, colossi, small hoppers, gliders in
        the wind, drifting bells on gas giants. No two worlds have the same ones. They are invented, but built and moved by real rules: strong gravity makes them stout, weak gravity
        tall, and it decides how fast they walk and run. Come slowly and they get used to you; press E near one for its field notes and its opinion of you.</li>
      <li><b>Some bite:</b> on about seven worlds in ten something hunts, and you are slower than it. The stalker creeps up while you look away,
        the spider waits, the serpent comes out of the grass, and the colossi do not like to be crowded. In the ship, next to it and in the rover you are safe; a shot helps too.
        Whoever is caught wakes up at the ship.</li>
      <li><b>Souvenirs:</b> E next to a baby kidnaps it, G puts it down again. It follows you, comes along to other worlds and is still there next time (kept in this browser). Its mother has views on this.</li>
      <li><b>City worlds:</b> a few habitable worlds are planet-wide cities, each with a people of its own (all invented): the robed <i>Order of the Slow Lantern</i> (TRAPPIST-1 e),
        the Murrak, clerks on four legs (Kepler-442 b), the Myco, who are one mushroom (TOI-715 b), the eight-armed Ool (Wolf 1069 b), the small Pip, who find things (Kepler-296 e),
        and the Ikkar, hunters with spears (GJ 1061 d): say hello with E before they lose patience.
        They all remember you: tea and a slow rover make them come over, a laser makes them keep away, and they say so on your next visit. This is kept
        in your browser only and fades within 90 days; <i>Forget me</i> in the menu deletes it at once.</li>
      <li><b>Finding them:</b> <i>Search → Fly to the nearest life</i> takes the camera to the nearest star with life; press F when
        you arrive and fly down. From Earth the nearest is Toliman (α Centauri B), 4.3 light-years away.</li>
    </ul>`],
  ['god', 'The laser, and being God', `
    <p>The laser hits everything: creatures, sages, buildings, rocks, trees, moons, planets and stars – the Sun included.
    A destroyed body is gone from the simulation; its moons fly on with their own speed and real gravity decides where they go.
    A star you shoot goes supernova, and its light needs time to reach anyone else.</p>
    <p>Choose <i>Experiments</i> in the toolbar to compare two Solar systems. Change Jupiter’s mass multiplier, choose a day and press <i>Compare</i>. Drag the day slider to replay. Magnification changes the drawing only. The share link opens the recipe in this same view. Under <i>Flybys</i>, run or cancel a batch and save its results. Under <i>Civilizations</i>, move through the years and reveal the source events to compare what happened with what Earth heard. <i>Watch it among the stars</i> draws that invented history on the real stars, with a clock of its own: a glow is a settlement, a line a probe, a sphere a signal on its way. Switch to <i>What Earth has received</i> to see only what has arrived here; ← → turn the years, Space plays, Escape puts everything back. Under <i>Space Detective</i>, infer a planet by fitting transit dips, then reveal aliases. <i>Watch them meet</i> under <i>Civilizations</i> shows two families of probes comparing their memories at Ross 248: an invented story on real stars, with two rules for making one memory out of two. Under <i>Research agent</i>, run a bounded mass sweep for Jupiter, validate the null control and download the fine-step report. Close the dialog to return to your flight. <i>Show the band and its stars</i> is measured, not invented: the stars from which the Earth can be seen crossing the Sun. Move through the year or pick a star to see when the point opposite the Sun passes it; the turquoise part is where a radio telescope has listened, and found nothing.</p>
    <h4>Life of the Sun</h4>
    <p><i>Experiments → Life of the Sun</i> lets the Sun grow old, right here in the scene: drag the timeline, press ▶ or tap one of the stages. It gets brighter, the seas evaporate in about a billion years, in seven it is a red giant that swallows Mercury. The green ring is the habitable zone.
    The Sun follows a published stellar model (MIST). The orbits are an approximation without tides; “probably gone” marks planets for which those would decide. What the scorched Earth looks like is made up. × brings back today, and so do boarding the ship and landing.</p>
    <h4>The bench at the end of time</h4>
    <p>Search for <i>bench</i>, or pick it under <i>Ideas</i>. You sit down, and every nine seconds ten times as many years go by, until the last star goes out in a hundred trillion years. Drag to look round, slide through time, <b>Space</b> holds it, <b>V</b> stands up, <b>Esc</b> goes home, where everything has waited.
    Beside you hangs a light switch (tap it, or press <b>L</b>). It works. It works best after the last star.</p>
    <p>Real: the stars, from the catalogue, with their place, brightness and colour. Estimated from that: their mass, and how long they last. Their age today is drawn by lot, for hardly any is known. The Sun follows the model named above. Whether Andromeda really hits the Milky Way is open; here it does.
    Invented: stars that are not born yet, the last one among them, the looks of the merged galaxy, the pavement, the bus stop and the switch. The stars stay where they are today; really all of them would wander off within a few million years.</p>
    <h4>The aquarium for agents (invented)</h4>
    <p>Search for <i>aquarium</i>, or pick it under <i>Ideas</i>. Two dozen strangers live in a glass tank among small worlds that yield light, ice or ore. They need all three, and there is too little of everything. Nobody has given them a goal, nobody keeps score. They swap, rob, promise, gossip and lie, and make up their own words. The question is whether any order comes of it.
    Drag to look round, tap somebody to follow them, tap the glass to be a nuisance. <b>Space</b> holds time, <b>F</b> is faster, <b>N</b> new water, <b>K</b> knocks, <b>Esc</b> goes home.</p>
    <p><i>Order?</i> draws seven numbers over time. <i>Compare</i> runs 24 aquariums: the same first inhabitants talking, unable to talk, and doing whatever dice say. <i>Save the protocol</i> writes every move of a run into a file; the same water number always gives the same run, unless somebody knocks.
    The inhabitants follow a few fixed rules we wrote; no language model lives in there. They get a list of allowed moves and nothing else: no way to the page, its code or the network. The maintenance shaft leads nowhere. It only takes notes.</p>
    <h4>Behind the scenery (invented)</h4>
    <p>Search for <i>tear</i>, or pick <i>Look behind the sky</i> under <i>Ideas</i>. At the edge of what can be seen the sky turns out to be a painted canvas with a tear in it. Hold <b>W</b> and fly through: behind it is the workshop where the planets are made, and the crew is on its coffee break.
    <b>W A S D</b> walk, the mouse looks round, <b>Space</b> jumps, <b>E</b> talks, pulls and pokes. <b>1</b> to <b>5</b> set the gravity lever, from “up is down” to Jupiter. Walk out through the tear, or press <b>Esc</b>.</p>
    <p>The lever works on everything, also on the real planets: the table behind it shows the Solar system as it is computed right now, and when you leave, the lever stays where you put it. The slider <i>Gravity</i> on the right puts it back, and so does any of the <i>Ideas</i>.
    Nothing else in there is real, apart from the maps on the half-finished planets and the colour of the coffee, which is the measured average colour of the galaxies.</p>
    <h4>Terraforming Mars (invented)</h4>
    <p>Fly to Mars, look at it or stand on it, and press <i>Terraform Mars</i>. Within a thousand invented years the air gets thicker, the sky blue, the sea fills the lowlands and something starts to grow. Slide through the years, or run them while you stand there.
    The heights are measured (MOLA), so the water collects where it really would. The rest is a story: all the ice we know of would only give a sea at −4.6 km, and the carbon dioxide within reach about 20 millibars.</p>
    <p>More ways to break things. <i>Settings → Solar system → Physics</i>: the Sun’s gravity,
    the gravitational constant, any body's mass. <i>Settings → Galaxies</i>, when you are far out: gravity and masses of the galaxies. <b>Search</b>: Sun gravity “over 9000”, a second Sun flying through,
    throw Andromeda at the Milky Way, rewind to the Big Bang, fly the ship to the black hole from wherever you are.</p>
    <p><b>Oops</b> (below the Sun's facts) deletes the Sun. The planets fly on in straight lines and in the dark; press again to put it back, though the planets
    will not be where you left them. In reality light and gravity would both take 8 minutes to tell the Earth; here gravity acts at once.</p>
    <p><b>Planet billiards</b> (button below the facts): drag a planet and let go. The drag is its new speed, the line shows where it will go and what it hits. Slow planets
    merge, fast ones shatter, and moons come along with their planet. You are then in a universe of your own; <i>Put the planets back</i> or R ends it.
    Computed: how much is left after a hit (a scaling law for colliding planets by Leinhardt and Stewart, 2012, taking every hit as head-on), masses and momentum, and the way of the pieces under real gravity.
    Invented: the number of pieces and their directions, the look of the explosion, a little help with aiming, and that planets touch at the size they are drawn at. At true size you would never hit anything.</p>
    <p><b>Let the cat in</b> (button below the facts, or <i>Ideas</i>): a cat as large as the planet needs her to be looks at you and pushes it off the table. <i>No!</i> makes her think about it. <i>Stroke her</i> gives the planets a break. <i>Shoo</i> sends her away, R puts everything back.
    Computed: the fall. In space “down” is the Sun; the paw takes nine tenths of a planet's speed, and gravity does the rest. Invented: the cat, the table and the light on them.</p>
    <p><b>Pluto’s revenge</b> (<i>Search</i>): Pluto returns with the mass of Jupiter and flies at the Earth. Its flight is invented; what its mass does to everyone on the way is real gravity.</p>
    <p><b>Starman:</b> Elon Musk's Tesla Roadster is out there on its real orbit (JPL Horizons), launched on 6 February 2018. Pick <i>Starman</i> as the focus, or fly there with the ship.
    It is true to size, so it takes some getting close.</p>
    <p><b>The universe in a glass</b> (<b>Ideas</b>, or search for <i>wine</i>): one zoom from the old bridge in Würzburg into a glass of Silvaner, past bubbles, yeast and molecules into an atom, out among the galaxies and back to the same glass. Wheel or pinch: faster, slower, backwards; drag: look around; space: hold; Esc: get out. Sizes are true, the glass and the shortcut from a quark to the cosmos are invented.</p>
    <p><b>Pizza express</b> (<b>P</b> on board, or search for <i>pizza</i>): take a Margherita to somebody hovering at the black hole, in 30 minutes or it is free. From anywhere the ship first
    flies to the pizzeria. Then W to go (Shift: hurry), and brake at the door. The pizza and the customers are invented; the three clocks are not. They follow from the way you fly and the Schwarzschild metric,
    and one second of watching is a minute at the pizzeria. The next customers live deeper and deeper.</p>
    <p>There is also a china teapot in an elliptical orbit between the Earth and Mars. We were careful to make it too small to be seen, so you will not find it in any list. You can only believe in it, or search for it by name.</p>
    <p><b>R</b> (or <i>Back to today</i>) brings the Solar system back; <i>Undo the supernova</i> brings the star back.</p>`],
  ['phobos', 'Phobos becomes a ring', `
    <p>Search for <b>Phobos</b> (<i>torn into a ring around Mars</i>). The tides bring this moon a little closer to Mars every year. Here you see where that ends.</p>
    <p><b>Computed:</b> Phobos as a heap of boulders that attract each other, touch, rub and stick together, and the pull of Mars, which is stronger on the near side than on the far side. When and how it breaks follows from that. Every piece then keeps its own orbit until they have closed a ring.</p>
    <p><b>A guess:</b> how firmly the boulders stick. <b>Made up:</b> how the ring flattens and spreads over the next fifty million years, its bands and its colour. <b>×</b> or <b>R</b> puts Phobos back.</p>`],
  ['collision', 'Two galaxies collide', `
    <p>Search for <i>Collision</i> (or the second picture under <b>Ideas</b>): Andromeda and the Milky Way fall towards each other, pass, tear out long arms, fall back and become one.
    Nothing of that is scripted. Tens of thousands of particles of dark matter, stars and gas pull on one another, and that brakes the galaxies by itself. Turn and zoom as you like: from then on the camera is yours.</p>
    <table>
      <tr><td>Who is who</td><td>orange came from the Milky Way, blue from Andromeda</td></tr>
      <tr><td>Show dark matter</td><td>most of the mass, violet</td></tr>
      <tr><td>Delete dark matter</td><td>the stars keep their speed, and nothing holds them any more</td></tr>
      <tr><td>Head-on, Far too fast</td><td>two invented ways to begin: without the sideways part of the speed, or at 500 km/s</td></tr>
      <tr><td>×</td><td>back to today</td></tr>
    </table>
    <p>The start is measured, the masses are estimates, and whether the two will meet at all is about a coin toss. Colours, new stars, gas and dust are painted by a rule of thumb. <i>What is behind this</i> in the panel has the details.</p>`],
  ['panels', 'The panels', `
    <table>
      <tr><td>always</td><td>graphics, sound, music, and names or, on the ground, the map</td></tr>
      <tr><td>Time</td><td>speed, backwards, pause; the clock of a supernova or of the Earth’s light beacon while there is one</td></tr>
      <tr><td>Solar system</td><td>body size (magnified by default; 1 is true scale), orbits, trails, physics, diagnostics, meteor showers, satellite swarm</td></tr>
      <tr><td>Stars and sky</td><td>brightness, constellation figures, photographs, belts, light travel time</td></tr>
      <tr><td>View from Earth</td><td>in that view: what to look at, horizon, place and time on Earth</td></tr>
      <tr><td>Spaceship</td><td>on board: what to steer towards, drive, thrust, time-lapse, relativistic view</td></tr>
      <tr><td>Galaxies</td><td>far out: galaxy surveys (the measured southern galaxies can be switched off, a slider shows them only up to a redshift; uncharted galaxies, invented where the surveys have none), back towards the Big Bang, the parts of the Milky Way, gravity and masses</td></tr>
    </table>
    <p>The bottom-left shows facts about whatever is selected: distance, size, temperature, its planets, how old its light is.</p>`],
  ['real', 'What is real, what is made up', `
    <table>
      <tr><td>Measured</td><td>positions, distances, brightness and colours of the stars; orbits of the planets, moons and dwarf planets; known exoplanets' orbits and sizes; galaxy positions and speeds; photographs</td></tr>
      <tr><td>Simulated</td><td>gravity in the Solar system (from today's positions), the Milky Way's stars, galaxy collisions, relativistic optics, gravity and pressure on surfaces, light travel time</td></tr>
      <tr><td>Assumed</td><td>the masses of most stars, for their gravity; how known exoplanet orbits are tilted and where the planets are on them today (mostly not measured); star sizes from brightness and colour</td></tr>
      <tr><td>Invented</td><td>planets of stars without known ones, all moons and nearly all belts of other stars (measured: the outer belts of eleven stars, among them Fomalhaut, Vega, β Pictoris, ε Eridani, τ Ceti and HR 8799), every exoplanet's surface, life, cities, the Order; the ground on Solar-system bodies (the sky above it is real)</td></tr>
      <tr><td>Fiction</td><td>the cruise drive, the warp drive, the laser, the rover and the thrusters that press it to the ground on light worlds, the Sun exploding when shot</td></tr>
    </table>
    <p>The page says so where it matters: the facts panel and arrival messages mark invented planets, and the HUD labels the fictional drives.</p>`],
  ['links', 'Links that start somewhere', `
    <table>
      <tr><td><code>?walk</code></td><td>start on foot in Würzburg; <code>?walk=28,86.9</code> anywhere else on the Earth (degrees north, east)</td></tr>
      <tr><td><code>?tube</code></td><td>Würzburg, rolled up into a tube round you</td></tr>
      <tr><td><code>?alps</code></td><td>start below the Grossglockner</td></tr>
      <tr><td><code>?eclipse=Spain</code></td><td>along with the Moon's shadow; also <code>Luxor</code>, or a date like <code>2045-08-12</code></td></tr>
      <tr><td><code>?focus=Saturn</code></td><td>start looking at something (any name the search knows)</td></tr>
      <tr><td><code>?lg</code></td><td>start out among the galaxies</td></tr>
      <tr><td><code>?ship</code></td><td>start in the spaceship</td></tr>
      <tr><td><code>?earth&amp;look=Orion</code></td><td>the view from Earth, turned to Orion</td></tr>
      <tr><td><code>?from=Sirius</code></td><td>the sky as seen from Sirius</td></tr>
      <tr><td><code>?trip=Proxima Centauri</code></td><td>the whole flight from the planets to a star, planet or galaxy</td></tr>
      <tr><td><code>?hole</code></td><td>at the black hole in the centre of the Milky Way</td></tr>
      <tr><td><code>?web</code></td><td>out at the cosmic web</td></tr>
      <tr><td><code>?quality=low|high</code></td><td>force the quality (low is chosen by itself on slow machines)</td></tr>
      <tr><td><code>?ideas</code></td><td>with <i>Ideas</i> open, also on a later visit</td></tr>
      <tr><td><code>?manual</code></td><td>open this manual</td></tr>
      <tr><td><code>?legal</code></td><td>open the Impressum and the privacy notice; <code>?legal=sources</code> where all data, pictures, music and programs come from</td></tr>
    </table>
    <p>More options are listed in the <a href="https://github.com/thomasniebler/planetarium#readme" target="_blank" rel="noopener">README</a>.</p>`],
  ['api', 'For programmers and agents', `
    <p>The page can be driven from the browser console (or by an AI agent) through <code>window.planetarium</code>.
    Everything going in and out is plain JSON, so later the same calls can carry other players.</p>
    <pre>planetarium.where()            // where you are, what is nearby, missions
planetarium.goTo('Vega')       // camera to anything by name
await planetarium.travel('Proxima Centauri') // the ship flies there, from anywhere
planetarium.visit('Sloan Great Wall')        // … and down to a planet: any star, nebula, cluster or galaxy
planetarium.pick(400, 300)     // what is the dot at that place of the window?
planetarium.gravity()          // { ms2, g, sources, tidalMs2 } where you are
planetarium.ship(true)         // board the ship
await planetarium.land('Mars') // aim, fly, land
planetarium.walkTo('ship')     // on foot: walk to something nearby
planetarium.act('ram')         // in the rover, around Würzburg: full throttle at the nearest car
await planetarium.rollUp(true) // Würzburg becomes a tube round you; false: flat again
planetarium.act('use')         // or 'shoot', 'takeoff', 'board', 'getout', 'callrover', 'callship', 'lift'
planetarium.drive({ throttle: 1, steer: 0.3, seconds: 3 }) // in the rover; or { x, z }: it drives there
planetarium.standAt(28, 86.9)  // on foot anywhere on the Earth (degrees north, east); or 'Lohr', 'Marktheidenfeld', 'Wertheim'
planetarium.eclipse('Luxor')   // along with the Moon's shadow; then 'stand', 'glass', 'space', false; or a date
planetarium.findLife()         // to the nearest star with life
planetarium.mountains()        // on foot below the highest mountain near by
planetarium.glass(true)        // into the glass of wine; then 'hold', 'go' or false
planetarium.ideas()            // what one can do here; planetarium.ideas('pizza') starts one of them
planetarium.on('land', e => console.log(e))</pre>`],
];

export function createManual() {
  const dlg = document.createElement('dialog');
  dlg.id = 'manual';
  dlg.setAttribute('aria-labelledby', 'manual-title');
  dlg.innerHTML = `<header><h2 id="manual-title">Manual</h2><button type="button" class="close" aria-label="Close the manual">×</button></header>
    <div class="body"><nav aria-label="Manual sections">${SECTIONS.map(([id, title]) => `<a href="#m-${id}">${title}</a>`).join('')}</nav>
    <article>${SECTIONS.map(([id, title, html]) => `<section id="m-${id}"><h3>${title}</h3>${html}</section>`).join('')}</article></div>`;
  document.body.appendChild(dlg);
  let opener = null;
  const close = () => { dlg.close(); };
  dlg.querySelector('.close').addEventListener('click', close);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); }); // a click on the backdrop
  dlg.addEventListener('close', () => { opener?.focus?.(); if (location.hash === '#manual') history.replaceState(null, '', location.pathname + location.search); });
  // links inside: scroll within the dialog instead of changing the page's address
  dlg.querySelector('nav').addEventListener('click', (e) => {
    const a = e.target.closest('a'); if (!a) return;
    e.preventDefault(); dlg.querySelector(a.getAttribute('href'))?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  // keys typed in the manual stay in the manual (no flying, no shooting)
  for (const t of ['keydown', 'keyup']) dlg.addEventListener(t, (e) => { if (e.key !== 'Tab') e.stopPropagation(); });
  const api = {
    open(section) {
      if (document.pointerLockElement) document.exitPointerLock();
      opener = document.activeElement;
      // the keys held now would be released inside the manual, where their keyup never reaches the game:
      // let the ship and the astronaut forget them, as when the window loses focus
      dispatchEvent(new Event('blur'));
      if (!dlg.open) dlg.showModal();
      if (section) dlg.querySelector(`#m-${section}`)?.scrollIntoView({ block: 'start' });
    },
    close, get isOpen() { return dlg.open; },
  };
  addEventListener('keydown', (e) => {
    if (e.key !== '?' || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    e.preventDefault(); e.stopImmediatePropagation(); api.open();
  }, true);
  document.getElementById('manual-btn')?.addEventListener('click', () => api.open(document.body.classList.contains('touch') ? 'touch' : undefined));
  const q = new URLSearchParams(location.search);
  if (q.has('manual') || location.hash === '#manual') api.open(q.get('manual') || undefined);
  return api;
}
