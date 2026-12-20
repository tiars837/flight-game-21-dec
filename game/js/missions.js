// The night's three sorties and the bookkeeping that scores them.
import { WORLD } from './world.js';

export const SORTIES = [
  {
    id: 'gates', name: '1 · Light the Gates', wind: [-2.5, 1.0],
    brief: 'Fly through all six aurora gates over the fjord, then land back at Skaervik strip.',
    gates: [
      { x: 900, y: 1400, alt: 380 }, { x: 1700, y: 2600, alt: 470 },
      { x: 2250, y: 3700, alt: 540 }, { x: 1500, y: 4800, alt: 620 },
      { x: 0, y: 4300, alt: 640 }, { x: -700, y: 2400, alt: 520 },
    ],
  },
  {
    id: 'medicine', name: '2 · Medicine for the Light', wind: [3.5, -2.0],
    brief: 'Carry the medicine crate south-east and drop it (B) by the Havbris lighthouse, then come home.',
    drop: { x: WORLD.lighthouse.x - 260, y: WORLD.lighthouse.y + 180, radius: 330 },
  },
  {
    id: 'rescue', name: '3 · Skiers on the Ice', wind: [-4.5, -1.5],
    brief: 'Land on the frozen lake north-west, stop by the skiers to pick them up, then fly them home.',
    pickup: { x: WORLD.lake.x + 180, y: WORLD.lake.y - 120, radius: 260 },
  },
];

export function newSortie(sortie) {
  return {
    sortie, phase: 'outbound', gatesLit: 0, dropped: false, dropScore: 0,
    pickedUp: false, done: false, failed: false, reason: '',
    time: 0, message: sortie.brief, messageUntil: 14,
  };
}

const dist = (f, p) => Math.hypot(f.x - p.x, f.y - p.y);

// Returns the current objective point for the HUD marker, or null.
export function objective(state) {
  const s = state.sortie;
  if (state.phase === 'home') return { x: WORLD.strip.x, y: WORLD.strip.y, alt: WORLD.strip.elev, label: 'Skaervik strip' };
  if (s.gates) {
    const g = s.gates[state.gatesLit];
    return g ? { ...g, label: `Gate ${state.gatesLit + 1} of ${s.gates.length}` } : null;
  }
  if (s.drop) return { ...s.drop, alt: 40, label: 'Lighthouse drop zone' };
  if (s.pickup) return { ...s.pickup, alt: WORLD.lake.elev, label: 'Skiers on the ice' };
  return null;
}

export function stepSortie(state, f, dt, events) {
  if (state.done || state.failed) return state;
  state.time += dt;
  const s = state.sortie;
  const say = (msg) => { state.message = msg; state.messageUntil = state.time + 6; };

  if (f.crashed) { state.failed = true; state.reason = 'The mail plane is a write-off.'; return state; }
  if (f.ditched) { state.failed = true; state.reason = 'Down in the fjord — the boat crew will fish you out.'; return state; }
  if (f.fuel <= 0 && !f.airborne && f.speed < 1) {
    state.failed = true; state.reason = 'Out of fuel, short of home.'; return state;
  }

  if (state.phase === 'outbound') {
    if (s.gates) {
      const g = s.gates[state.gatesLit];
      if (g && f.airborne && dist(f, g) < 150 && Math.abs(f.alt - g.alt) < 95) {
        state.gatesLit++;
        events.push('gate');
        if (state.gatesLit >= s.gates.length) {
          state.phase = 'home'; say('All six gates lit. Bring her home to Skaervik.');
        } else say(`Gate lit — ${s.gates.length - state.gatesLit} to go.`);
      }
    } else if (s.drop) {
      if (events.includes('drop-request') && !state.dropped && f.airborne) {
        state.dropped = true;
        const d = dist(f, s.drop);
        state.dropScore = Math.max(0, Math.round(100 - Math.max(0, d - 90) / 6));
        state.phase = 'home';
        say(d < 240 ? 'Crate away — right by the lighthouse!' :
            d < 520 ? 'Crate away — a short sled ride for the keeper.' :
                      'Crate away… somewhere in the snow. Head home.');
        events.push('dropped');
      }
    } else if (s.pickup) {
      if (!f.airborne && f.speed < 2 && dist(f, s.pickup) < s.pickup.radius) {
        state.pickedUp = true;
        state.phase = 'home';
        say('Skiers aboard, cocoa issued. Take off and head home.');
        events.push('pickup');
      }
    }
  } else if (state.phase === 'home') {
    const onStrip = Math.abs(f.x - WORLD.strip.x) < 90 &&
      f.y > WORLD.strip.y - 60 && f.y < WORLD.strip.y + WORLD.strip.length;
    if (!f.airborne && f.speed < 2 && onStrip) {
      state.done = true;
      events.push('complete');
    }
  }
  return state;
}

export function sortieScore(state, f) {
  if (state.failed) return 0;
  let score = 400;
  score += Math.round(f.hull * 2.2);
  score += Math.round(f.fuel * 1.4);
  score += Math.max(0, 260 - Math.round(state.time));
  if (state.sortie.gates) score += state.gatesLit * 60;
  if (state.sortie.drop) score += state.dropScore * 3;
  if (state.sortie.pickup && state.pickedUp) score += 300;
  return score;
}
