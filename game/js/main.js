// Aurora Post main loop: input, sortie flow, parcel drop, debrief.
// Screenshot scenes for the entry cover live behind #shot-* hashes and
// freeze a representative moment of the real game.
import { WORLD, groundAt } from './world.js';
import { newFlight, stepFlight, landingGrade } from './flight.js';
import { SORTIES, newSortie, stepSortie, sortieScore } from './missions.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { AuroraAudio } from './audio.js';

const view = document.getElementById('view');
const hud = document.getElementById('hud');
const banner = document.getElementById('banner');
const menu = document.getElementById('menu');
const debrief = document.getElementById('debrief');
const vctx = view.getContext('2d');
const hctx = hud.getContext('2d');
const audio = new AuroraAudio();

let mode = 'chase';
let paused = false;
let flight = null;
let state = null;
let parcel = null;
let lastAirborne = false;
const keys = new Set();
const mouse = { x: 0, y: 0, active: false };
const best = JSON.parse(localStorage.getItem('aurora-post-best') || '{}');

function surfaceAt(f) {
  const onStrip = Math.abs(f.x - WORLD.strip.x) < 70 &&
    f.y > WORLD.strip.y - 80 && f.y < WORLD.strip.y + WORLD.strip.length + 40;
  if (onStrip) return 'strip';
  if (Math.hypot(f.x - WORLD.lake.x, f.y - WORLD.lake.y) < WORLD.lake.radius) return 'ice';
  return groundAt(f.x, f.y) < 1.5 ? 'water' : 'land';
}

function startSortie(sortie) {
  flight = newFlight(WORLD.strip.x, WORLD.strip.y + 30, WORLD.strip.elev, 0);
  flight.windX = sortie.wind[0];
  flight.windY = sortie.wind[1];
  state = newSortie(sortie);
  parcel = null;
  paused = false;
  menu.style.display = 'none';
  debrief.hidden = true;
  audio.start();
}

function showMenu() {
  flight = null; state = null;
  menu.style.display = 'flex';
  debrief.hidden = true;
  banner.textContent = '';
  const box = document.getElementById('sorties');
  box.innerHTML = '';
  for (const sortie of SORTIES) {
    const btn = document.createElement('button');
    btn.className = 'sortie';
    btn.innerHTML = `<b>${sortie.name}</b><span>${sortie.brief}</span>` +
      (best[sortie.id] ? `<span class="best">Best score ${best[sortie.id]}</span>` : '');
    btn.onclick = () => startSortie(sortie);
    box.appendChild(btn);
  }
  // Menu backdrop: a slow orbit over the home fjord.
  flight = newFlight(500, -1500, 420, 0.5);
  flight.speed = 52; flight.airborne = true; flight.throttle = 0.7;
  state = newSortie(SORTIES[0]);
}

function showDebrief() {
  const score = sortieScore(state, flight);
  if (state.done && score > (best[state.sortie.id] || 0)) {
    best[state.sortie.id] = score;
    localStorage.setItem('aurora-post-best', JSON.stringify(best));
  }
  const mins = Math.floor(state.time / 60), secs = Math.round(state.time % 60);
  const onStrip = surfaceAt(flight) === 'strip';
  debrief.innerHTML = `
    <h2>${state.done ? 'MAIL DELIVERED' : 'SORTIE LOST'}</h2>
    <div class="rows">
      ${state.done ? `Landing: ${landingGrade(flight, onStrip)}` : state.reason}<br>
      Time ${mins}:${String(secs).padStart(2, '0')} · Hull ${Math.round(flight.hull)}% ·
      Fuel ${Math.round(flight.fuel)}%<br>
      <b>Score ${score}</b>${best[state.sortie.id] ? ` · Best ${best[state.sortie.id]}` : ''}
    </div>
    <button id="again">Back to the hangar</button>`;
  debrief.hidden = false;
  document.getElementById('again').onclick = showMenu;
}

function readInput(dt) {
  const input = { throttleDelta: 0, pitch: 0, bank: 0 };
  if (keys.has('KeyW')) input.throttleDelta += 1;
  if (keys.has('KeyS')) input.throttleDelta -= 1;
  if (keys.has('ArrowUp')) input.pitch -= 1;
  if (keys.has('ArrowDown')) input.pitch += 1;
  if (keys.has('ArrowLeft')) input.bank -= 1;
  if (keys.has('ArrowRight')) input.bank += 1;
  if (mouse.active) {
    input.bank += mouse.x * 1.4;
    input.pitch += -mouse.y * 1.1;
  }
  input.pitch = Math.max(-1, Math.min(1, input.pitch));
  input.bank = Math.max(-1, Math.min(1, input.bank));
  return input;
}

let dropQueued = false;
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyC') mode = mode === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'KeyP') paused = !paused;
  if (e.code === 'KeyB') dropQueued = true;
  if (e.code === 'Escape' && flight && menu.style.display === 'none') showMenu();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
view.addEventListener('mousemove', (e) => {
  const r = view.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
  mouse.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
  mouse.active = Math.abs(mouse.x) > 0.08 || Math.abs(mouse.y) > 0.08;
});
view.addEventListener('mouseleave', () => { mouse.active = false; });
view.addEventListener('wheel', (e) => {
  if (flight) flight.throttle = Math.max(0, Math.min(1, flight.throttle - Math.sign(e.deltaY) * 0.06));
}, { passive: true });

function step(dt, t) {
  if (!flight || paused) return;
  const inMenu = menu.style.display !== 'none';
  if (inMenu) {
    flight.heading += dt * 0.045;
    flight.x += Math.sin(flight.heading) * flight.speed * dt;
    flight.y += Math.cos(flight.heading) * flight.speed * dt;
    flight.bank = 0.32;
    return;
  }
  const events = [];
  if (dropQueued) { events.push('drop-request'); dropQueued = false; }
  const wasAirborne = flight.airborne;
  const sinkBefore = flight.vspeed;
  stepFlight(flight, readInput(dt), dt, groundAt(flight.x, flight.y), surfaceAt(flight));
  if (wasAirborne && !flight.airborne) audio.thump(sinkBefore < -4);
  if (events.includes('drop-request') && state.sortie.drop && !state.dropped && flight.airborne) {
    parcel = {
      x: flight.x, y: flight.y, alt: flight.alt - 4,
      vx: Math.sin(flight.heading) * flight.speed, vy: Math.cos(flight.heading) * flight.speed,
      vz: flight.vspeed,
    };
  }
  stepSortie(state, flight, dt, events);
  if (events.includes('gate')) audio.gate();
  if (events.includes('pickup')) audio.pickup();
  if (events.includes('dropped')) audio.dropped();
  if (events.includes('complete')) { audio.complete(); showDebrief(); }
  if (state.failed && debrief.hidden) showDebrief();
  if (parcel) {
    parcel.vz = Math.max(parcel.vz - 9.81 * dt, -7.5);   // parachute drag
    parcel.vx *= (1 - dt * 0.55); parcel.vy *= (1 - dt * 0.55);
    parcel.x += (parcel.vx + flight.windX) * dt;
    parcel.y += (parcel.vy + flight.windY) * dt;
    parcel.alt += parcel.vz * dt;
    if (parcel.alt <= Math.max(groundAt(parcel.x, parcel.y), 0)) parcel = null;
  }
  audio.update(flight);
  banner.textContent = state.time < state.messageUntil ? state.message : '';
}

// Frozen representative moments for the entry screenshots.
function shotScene(name) {
  menu.style.display = 'none';
  const scenes = {
    'shot-gates': () => {
      startSortie(SORTIES[0]);
      Object.assign(flight, { x: 1150, y: 1950, alt: 430, heading: 0.62, speed: 56, throttle: 0.78, bank: 0.30, pitch: 0.05, airborne: true });
      state.gatesLit = 1; state.time = 74;
    },
    'shot-strip': () => {
      startSortie(SORTIES[0]);
      Object.assign(flight, { x: -30, y: -620, alt: 150, heading: 0.03, speed: 41, throttle: 0.34, bank: -0.06, pitch: -0.07, airborne: true });
      state.phase = 'home'; state.gatesLit = 6; state.time = 318;
    },
    'shot-cockpit': () => {
      startSortie(SORTIES[1]);
      mode = 'cockpit';
      Object.assign(flight, { x: 3150, y: -1680, alt: 310, heading: 2.28, speed: 58, throttle: 0.82, bank: -0.22, pitch: 0.03, airborne: true });
      state.time = 196;
    },
    'shot-lake': () => {
      startSortie(SORTIES[2]);
      Object.assign(flight, { x: WORLD.lake.x + 760, y: WORLD.lake.y - 720, alt: 265, heading: -0.72, speed: 44, throttle: 0.42, bank: 0.18, pitch: -0.05, airborne: true });
      state.time = 241;
    },
  };
  (scenes[name] || scenes['shot-gates'])();
  state.messageUntil = 0;
  banner.textContent = '';
  paused = true;
}

const shot = location.hash.replace('#', '');
if (shot.startsWith('shot-')) shotScene(shot);
else showMenu();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  step(dt, t);
  if (flight) {
    const project = drawScene(vctx, flight, state, mode, t, parcel);
    if (menu.style.display === 'none') drawHud(hctx, flight, state, project, t);
    else hctx.clearRect(0, 0, hud.width, hud.height);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
