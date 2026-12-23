// The pizza run on the page: the panel with the three clocks, the customer's beacon, the pizza on the ship and what happens
// when it arrives. What the clocks say is worked out in pizza.js. The page gives a host:
//   ship, camera, renderer; hole() → its place in the scene, rs: its radius there; radii(): distance from it, in r_s
//   why() → null, or why there is no pizza to be had here; atPizzeria(): put the ship there; travel(): fly there by itself
//   aboard() → on board the ship, wherever that is
//   ready() → on board, between the stars, with the cruise drive; relativistic() → show the view of somebody moving fast
//   axis: the axis of the disc; crowded(): do not draw the beacon now; say(text, s), changed(), emit(type, data)
import * as THREE from 'three';
import { CUSTOMERS, CRUISE, HURRY, LAPSE, PICKUP, PROMISE_MIN, UNIT_S, createRun, limitAt, mmss, pizzaC, reckon, seenAt } from './pizza.js';
import { aberrateView } from './skymath.js';

const AT_PIZZERIA = 33;      // so close to the hole (r_s) the pizza is handed over
const BITS = 700;

function glowTexture() {     // a point of light with the cross a lens makes of it
  const c = document.createElement('canvas'), N = 256; c.width = c.height = N; const x = c.getContext('2d');
  const spot = (r, stops) => { const g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, r); stops.forEach(([at, a]) => g.addColorStop(at, `rgba(255,255,255,${a})`)); x.fillStyle = g; x.fillRect(0, 0, N, N); };
  x.globalCompositeOperation = 'lighter';
  spot(N / 2, [[0, 0.5], [0.12, 0.22], [0.4, 0.05], [1, 0]]); spot(N / 16, [[0, 1], [0.5, 0.9], [1, 0]]);
  for (const a of [0, Math.PI / 2]) { x.save(); x.translate(N / 2, N / 2); x.rotate(a); x.scale(1, 0.022); x.translate(-N / 2, -N / 2); spot(N / 2, [[0, 0.9], [0.4, 0.3], [1, 0]]); x.restore(); }
  return new THREE.CanvasTexture(c);
}
function pizzaTexture() {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const blob = (a, r, size, colour, blur = 0) => { x.filter = blur ? `blur(${blur}px)` : 'none'; x.fillStyle = colour; x.beginPath(); for (let i = 0; i <= 14; i++) { const t = i / 14 * 2 * Math.PI, q = size * (0.82 + 0.3 * R()); x.lineTo(N / 2 + Math.cos(a) * r + Math.cos(t) * q, N / 2 + Math.sin(a) * r + Math.sin(t) * q); } x.fill(); };
  const g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2); [[0, '#b3240c'], [0.8, '#bb2a0e'], [0.84, '#8f3a12'], [0.87, '#d99a4c'], [0.95, '#c98338'], [1, '#7c4517']].forEach(([a, k]) => g.addColorStop(a, k)); x.fillStyle = g; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 90; i++) blob(R() * 7, N * (0.435 + 0.05 * R()), 3 + 9 * R(), `rgba(48,22,8,${0.15 + 0.4 * R()})`, 2);        // burnt places on the crust
  for (let i = 0; i < 300; i++) blob(R() * 7, N * 0.41 * Math.sqrt(R()), 3 + 8 * R(), `rgba(${R() < 0.5 ? '236,92,30' : '110,14,6'},0.25)`, 1);
  for (let i = 0; i < 26; i++) { const a = R() * 7, r = N * 0.37 * Math.sqrt(R()), z = 16 + 22 * R(); blob(a, r, z * 1.12, '#e9a94c', 3); blob(a, r, z, '#fbeecb', 1.5); if (R() < 0.6) blob(a + 0.03, r, z * 0.28, 'rgba(176,96,34,0.7)', 1.5); }
  x.filter = 'none';
  for (let i = 0; i < 11; i++) { x.save(); const a = i * 2.4, r = N * (0.07 + 0.028 * i); x.translate(N / 2 + Math.cos(a) * r, N / 2 + Math.sin(a) * r); x.rotate(R() * 7); x.fillStyle = '#1f7a26'; x.beginPath(); x.ellipse(0, 0, 25, 12, 0, 0, 7); x.fill(); x.strokeStyle = '#7fd06a'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(-22, 0); x.lineTo(22, 0); x.stroke(); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// What is strapped to the hull: a lit sign like on a delivery car, and the pizza under a glass dome. In the lander's own metres.
function createCargo() {
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d');
  const back = x.createLinearGradient(0, 0, 0, 160); back.addColorStop(0, '#fff6dc'); back.addColorStop(1, '#ffd98a'); x.fillStyle = back; x.fillRect(0, 0, 512, 160);
  x.fillStyle = '#0b8f3c'; x.fillRect(0, 0, 512, 16); x.fillStyle = '#d3161f'; x.fillRect(0, 144, 512, 16);
  x.fillStyle = '#d3161f'; x.font = 'italic 800 112px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PIZZA', 256, 84);
  const face = new THREE.CanvasTexture(c); face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 4;
  const side = new THREE.MeshBasicMaterial({ color: 0xffc766 }), lit = new THREE.MeshBasicMaterial({ map: face });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.8, 0.3), [side, side, side, side, lit, side]);
  sign.rotation.x = Math.PI / 2; sign.position.set(0, 2.6, 2.05); g.add(sign);                            // its face towards the stern, where the camera is
  const pizza = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.94, 0.09, 48).rotateX(Math.PI / 2), [new THREE.MeshPhongMaterial({ color: 0xc98338 }), new THREE.MeshPhongMaterial({ map: pizzaTexture(), shininess: 45, specular: 0x55442a }), new THREE.MeshPhongMaterial({ color: 0x8f5a24 })]);
  pizza.position.set(0, 5.3, 1.66);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 0.08, 40).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0xb8bcc2, shininess: 90, specular: 0xffffff })); plate.position.set(0, 5.3, 1.56);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.1, 32, 12, 0, 2 * Math.PI, 0, Math.PI / 2).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.16, shininess: 160, specular: 0xffffff, depthWrite: false })); dome.position.set(0, 5.3, 1.6);
  g.add(plate, pizza, dome); g.userData.turn = pizza;
  return g;
}

export function createPizza({ root, host }) {
  root.innerHTML = `<div class="pz-head"><b>Pizza express</b> <span></span></div><p class="pz-text" role="status"></p>
    <div class="pz-clocks">${[['far', 'Pizzeria', 'far from the hole'], ['courier', 'You', 'this ship'], ['theirs', 'Customer', '']].map(([id, name, what]) => `<div class="pz-${id}"><i>${name}</i><b>0:00</b><small>${what}</small><u><s></s></u></div>`).join('')}</div>
    <p class="pz-note">Invented: pizza and customers. Computed: the clocks, from the way you fly (Schwarzschild metric). A second here is a minute at the pizzeria.</p>
    <div class="pz-buttons"><button type="button" class="go"></button><button type="button" class="stop"></button></div>`;
  const $ = (q) => root.querySelector(q), text = $('.pz-text'), clocks = $('.pz-clocks'), go = $('.go'), stop = $('.stop'), head = $('.pz-head span'), note = $('.pz-note');
  const rows = Object.fromEntries(['far', 'courier', 'theirs'].map((k) => [k, { time: $(`.pz-${k} b`), what: $(`.pz-${k} small`), bar: $(`.pz-${k} s`), row: $(`.pz-${k}`) }]));
  root.hidden = true;
  const label = document.createElement('div'); label.className = 'label pizza-customer'; label.style.display = 'none'; document.getElementById('labels').append(label);

  let phase = null, turn = 0, run = null, bill = null, tick = 0, viewBeta = 0, cargo = null, sky = null, burst = -1, last = null, boarded = false;      // phase: null | 'ordered' | 'flying' | 'done'
  const customer = () => CUSTOMERS[turn % CUSTOMERS.length], v = new THREE.Vector3(), fwd = new THREE.Vector3(), inv = new THREE.Quaternion();
  const here = () => v.copy(host.ship.pos).sub(host.hole()).divideScalar(host.rs).toArray();
  const place = (out) => out.fromArray(run.at).multiplyScalar(host.rs).add(host.hole());
  const aim = () => { if (phase === 'flying') host.ship.aimAt(place); };
  label.addEventListener('pointerdown', (e) => { e.stopPropagation(); aim(); });

  // ---- what is drawn: its own small scene around the camera, in r_s, laid over the hole
  function makeSky() {
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.001, 1000), map = glowTexture();
    const sprite = (color) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(s); return s; };
    const beacon = sprite(0xff3fb4), core = sprite(0xffffff), flash = sprite(0xffffff);
    const geo = new THREE.BufferGeometry(), dir = new Float32Array(3 * BITS), col = new Float32Array(3 * BITS), kind = new Float32Array(BITS), k = new THREE.Color();
    const colours = [0xff2a12, 0xff5a1c, 0xffe9b0, 0xffc23d, 0x2fd455, 0xff3fb4, 0x45c8ff];                 // tomato, cheese, basil – and what is left of the box
    for (let i = 0; i < BITS; i++) {
      const z = 2 * Math.random() - 1, a = 2 * Math.PI * Math.random(), q = Math.sqrt(1 - z * z), speed = 0.15 + 0.85 * Math.random() ** 0.6;
      dir.set([q * Math.cos(a) * speed, z * speed, q * Math.sin(a) * speed], 3 * i); k.setHex(colours[Math.floor(Math.random() * colours.length)]); col.set([k.r, k.g, k.b], 3 * i); kind[i] = Math.random();
    }
    geo.setAttribute('position', new THREE.BufferAttribute(dir, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
    const bits = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, size: { value: 1 }, power: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 color; attribute float kind; uniform float t, size, power; varying vec3 c; varying float a;
        void main(){ float way = 1.0 - exp(-1.6 * t); vec4 p = modelViewMatrix * vec4(position * way * (0.5 + 1.3 * power), 1.0);
          float glow = exp(-t * (0.5 + kind)); c = mix(color, vec3(1.0, 0.95, 0.85), exp(-5.0 * t)) * (1.0 + 2.0 * exp(-3.0 * t)); a = glow * (0.75 + 0.25 * sin(40.0 * kind + 9.0 * t)) * smoothstep(0.02, 0.1, -p.z);
          gl_PointSize = min(size * (0.012 + 0.03 * kind * kind) / max(-p.z, 0.05), 0.11 * size); gl_Position = projectionMatrix * p; }`,
      fragmentShader: 'varying vec3 c; varying float a; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * a * (exp(-5.0 * r * r) + 0.6 * smoothstep(0.35, 0.0, r)) * smoothstep(1.0, 0.7, r), 1.0); }' }));
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, power: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 p; uniform float t, power; void main(){ float r = length(p), at = 0.92 * (1.0 - exp(-1.3 * t)), d = (r - at) / 0.05;
        vec3 c = mix(vec3(0.25, 0.6, 1.0), vec3(1.0, 0.35, 0.12), smoothstep(-1.2, 1.2, d)); gl_FragColor = vec4(c * exp(-d * d) * exp(-1.1 * t) * 1.8 * power, 1.0); }` }));
    bits.frustumCulled = false; scene.add(bits, ring);
    return { scene, cam, beacon, core, flash, bits, ring, at: new THREE.Vector3() };
  }
  function draw(dt) {
    const flying = phase === 'flying' && !host.crowded(); if (burst >= 0) { burst += dt; if (burst > 7) burst = -1; }
    if (!flying && burst < 0) { label.style.display = 'none'; return; }
    sky ??= makeSky();
    const { camera, renderer } = host, s = sky;
    s.cam.fov = camera.fov; s.cam.aspect = camera.aspect; s.cam.updateProjectionMatrix();
    s.beacon.visible = s.core.visible = flying; s.bits.visible = s.ring.visible = s.flash.visible = burst >= 0;
    if (flying) {
      const p = here(), d = run.distance(p); inv.copy(camera.quaternion).invert();
      v.fromArray(seenAt(p, run.at)).applyQuaternion(inv); aberrateView(v, viewBeta);
      // it blinks once a minute by the customer's own clock, so one sees it going slow
      const blink = Math.exp(-3 * ((run.theirs / 60) % 1)), size = Math.max(0.09, Math.min(0.9, 0.5 / d));
      s.beacon.position.copy(v); s.beacon.scale.setScalar(size * (1.3 + 1.5 * blink)); s.beacon.material.opacity = 0.65 + 0.35 * blink;
      s.core.position.copy(v); s.core.scale.setScalar(size * 0.5);
      const x = v.clone().applyMatrix4(s.cam.projectionMatrix), show = v.z < 0 && Math.abs(x.x) < 1 && Math.abs(x.y) < 1;
      label.style.display = show ? '' : 'none';
      if (show) { label.style.transform = `translate(${((x.x * 0.5 + 0.5) * innerWidth + 24).toFixed(1)}px,${((-x.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`; const say = `${run.customer.name} · ${d.toFixed(d < 10 ? 1 : 0)} rₛ`; if (label.textContent !== say) label.textContent = say; }
    } else label.style.display = 'none';
    if (burst >= 0) {
      const power = bill?.thrown ? 1 : 0.35, h = renderer.domElement.height;
      s.bits.position.copy(s.at); s.ring.position.copy(s.at); s.flash.position.copy(s.at); s.ring.scale.setScalar(2.6 * power + 0.4);
      s.bits.material.uniforms.t.value = burst; s.bits.material.uniforms.size.value = h; s.bits.material.uniforms.power.value = power; s.bits.rotation.y = 0.12 * burst;
      s.ring.material.uniforms.t.value = burst; s.ring.material.uniforms.power.value = power;
      s.flash.scale.setScalar((2 + 5 * power) * (0.4 + Math.min(1, 3 * burst))); s.flash.material.opacity = power * Math.exp(-2.2 * burst); s.flash.material.color.setRGB(1, 0.75 + 0.2 * Math.exp(-4 * burst), 0.45 + 0.5 * Math.exp(-4 * burst));
    }
    renderer.autoClear = false; renderer.clearDepth(); renderer.render(s.scene, s.cam); renderer.autoClear = true;
  }

  // ---- the order of things
  function close(words) { phase = null; run = bill = null; viewBeta = 0; host.ship.aimAt(null); if (words) host.say(words, 7); show(); host.changed(); }
  function pickUp() {
    const p = here(), l = Math.hypot(...p), c = customer();
    v.fromArray(p).divideScalar(l).applyAxisAngle(host.axis, turn % 2 ? -0.62 : 0.62);         // a little to the side, so that the way does not lead straight at the hole
    run = createRun(c, v.multiplyScalar(c.r).toArray()); bill = null; phase = 'flying'; last = null; burst = -1; viewBeta = 0;
    aim(); host.changed(); host.emit('pizza', { what: 'pickup', customer: c.name, radii: c.r });
    host.say(`One Margherita for ${c.name}. In 30 minutes or it is free!`, 8); show();
  }
  function start() {
    if (phase === 'flying') return true;
    const no = host.why(); if (no) { host.say(no, 6); return false; }
    const r = host.radii();
    if (host.ready() && r < 200) { if (r < PICKUP - 3 || r > AT_PIZZERIA) host.atPizzeria(); pickUp(); return true; }
    phase = 'ordered'; run = bill = null; boarded = false;
    if (!host.travel()) { phase = null; show(); return false; }
    host.say('Order taken. The pizzeria is 30 Schwarzschild radii from Sagittarius A*, and the ship is on its way there.', 8); show(); return true;
  }
  function arrived() {
    phase = 'done'; bill = reckon(run); burst = 0; viewBeta = 0; host.ship.stop(); host.ship.aimAt(null);
    sky ??= makeSky(); const d = run.distance(here()); sky.at.copy(place(v)).sub(host.ship.pos).applyQuaternion(inv.copy(host.camera.quaternion).invert()).normalize().multiplyScalar(Math.max(1.2, d));
    if (sky.at.z > -0.6) sky.at.set(0, 0.15, -1.6);          // flown past them within one picture
    if (bill.thrown && !matchMedia('(prefers-reduced-motion: reduce)').matches) host.renderer.domElement.animate([{ filter: 'brightness(4) saturate(1.6) blur(2px)' }, { filter: 'brightness(1.5) saturate(1.8)', offset: 0.35 }, { filter: 'none' }], { duration: 1400, easing: 'ease-out' });
    host.changed(); host.emit('pizza', { what: 'delivered', ...bill }); show();
  }
  function show() {
    root.hidden = !phase; if (!phase) return;
    clocks.hidden = !run; note.hidden = phase === 'ordered'; go.hidden = phase === 'ordered'; root.classList.toggle('done', phase === 'done');
    head.textContent = phase === 'done' ? (bill.free ? 'free of charge' : 'paid in full') : 'invented'; head.className = phase === 'done' ? (bill.free ? 'bad' : 'good') : '';
    if (phase === 'ordered') text.textContent = 'The pizza is waiting at the pizzeria, 30 Schwarzschild radii from the hole.';
    else if (phase === 'flying') text.textContent = `To ${run.customer.name}, ${run.customer.where}. The clocks start when you do. Brake at the door!`;
    else text.textContent = `${bill.customer}: “${bill.complaint}” The pizza: ${Math.round(bill.pizzaC)} °C.`;
    go.textContent = phase === 'done' ? 'Next customer' : 'Aim'; stop.textContent = phase === 'done' ? 'Close' : 'Cancel';
    numbers();
  }
  function numbers() {
    if (!run) return;
    for (const [k, row] of Object.entries(rows)) { const s = run[k]; row.time.textContent = mmss(s); row.bar.style.width = `${Math.min(100, s / PROMISE_MIN / 0.6)}%`; row.row.classList.toggle('late', s > PROMISE_MIN * 60); }
    rows.courier.what.textContent = phase === 'done' ? 'this ship' : `runs at ${(run.rate * 100).toFixed(0)} %`; rows.theirs.what.textContent = `runs at ${(run.theirRate * 100).toFixed(0)} %`;
  }
  go.onclick = (e) => { if (phase === 'done') { turn++; if (!host.ready()) { close(); start(); } else { host.atPizzeria(); pickUp(); } } else aim(); if (e.detail) go.blur(); };
  stop.onclick = (e) => { close(phase === 'done' ? null : 'Order cancelled. The pizzeria will remember this for a long time, by any clock.'); if (e.detail) stop.blur(); };

  return {
    start, cancel: () => { if (phase) close(); return true; },
    go() { aim(); host.ship.ship.throttle = 1; },
    get flying() { return phase === 'flying'; },
    get beta() { return run?.beta ?? 0; },
    get state() { return phase && { phase, customer: customer().name, radii: customer().r, distance: run && phase === 'flying' ? run.distance(here()) : null, speedC: run?.beta ?? null,
      minutes: run && { pizzeria: run.far / 60, courier: run.courier / 60, customer: run.theirs / 60 }, bill }; },
    // the cruise drive's limit during a run (scene units per second watched): below the speed of light, for once
    limit(boost) {
      host.ship.forward(fwd); if ((host.ship.ship.throttle || host.ship.ship.speed) < 0) fwd.negate();
      return limitAt(here(), fwd.toArray(), boost ? HURRY : CRUISE) * (LAPSE / UNIT_S) * host.rs;
    },
    // after the ship has moved; returns the speed for the view (0: none), or null outside a run
    step(dt) {
      if (phase !== 'flying') return null;
      const p = here(); if (last && (run.far || host.ship.ship.speed)) run.step(last, p, dt * LAPSE); last = p;     // the clocks start when the ship does
      const ahead = host.relativistic() && host.ship.ship.speed > 0 ? Math.min(0.95, run.beta) : 0; viewBeta += (ahead - viewBeta) * (1 - Math.exp(-6 * dt));
      if (run.arrived) arrived();
      return viewBeta;
    },
    // once per picture, after the scene
    frame(dt) {
      if (host.aboard()) boarded = true; else if (boarded && phase === 'ordered') close('Order cancelled: nobody is on board any more.'); else if (phase === 'done') close();      // (whoever leaves in flight: below)
      if (phase === 'ordered' && host.ready() && host.radii() < AT_PIZZERIA) { host.arrive(); pickUp(); }
      else if (phase === 'flying' && (!host.ready() || host.radii() > 120)) close('You have left with the pizza. That is one way to do it.');
      if (phase || burst >= 0) draw(dt); else if (label.style.display !== 'none') label.style.display = 'none';
      if (phase === 'flying' && tick-- <= 0) { tick = 5; numbers(); }
    },
    get cargo() { if (phase !== 'flying') return null; cargo ??= createCargo(); return cargo; },
    pizzaC: () => pizzaC(run?.courier ?? 0),
  };
}
