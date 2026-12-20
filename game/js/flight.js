// Flight model for the little mail plane: throttle, pitch and bank in,
// position, speed, fuel and hull out. Pure functions, no DOM, so the same
// code can be exercised headlessly.

export const PLANE = {
  maxSpeed: 74,        // m/s at full throttle, level
  stallSpeed: 21,      // m/s, below this the wing lets go
  rotateSpeed: 26,
  fuelBurn: 0.55,      // units per second at full throttle
  tank: 100,
};

export function newFlight(x, y, alt, heading) {
  return {
    x, y, alt, heading,          // metres, metres, metres, radians (0 = north)
    speed: 0, pitch: 0, bank: 0, // m/s, radians nose-up, radians right-down
    throttle: 0, vspeed: 0,
    fuel: PLANE.tank, hull: 100,
    airborne: false, stalled: false, crashed: false, ditched: false,
    windX: 0, windY: 0,
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// input: {throttleDelta, pitch, bank} each roughly -1..1 (pitch + = climb)
// ground: terrain height under the plane; surface: 'land' | 'water' | 'ice' | 'strip'
export function stepFlight(f, input, dt, ground, surface) {
  if (f.crashed || f.ditched) return f;
  f.throttle = clamp(f.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const authority = clamp(f.speed / 34, 0.12, 1);
  f.pitch = clamp(f.pitch + input.pitch * dt * 0.85 * authority, -0.52, 0.46);
  f.bank = clamp(f.bank + input.bank * dt * 1.7 * authority, -1.05, 1.05);
  if (!input.bank) f.bank -= f.bank * Math.min(1, dt * 1.6);   // wings level themselves
  if (!input.pitch && f.airborne) f.pitch -= f.pitch * Math.min(1, dt * 0.7);

  const engine = f.fuel > 0 ? f.throttle : 0;
  if (f.fuel > 0) f.fuel = Math.max(0, f.fuel - PLANE.fuelBurn * f.throttle * dt);

  // Energy: thrust pushes toward max speed, gravity trades speed for height,
  // a steep bank bleeds speed in the turn.
  const target = engine * PLANE.maxSpeed;
  let accel = (target - f.speed) * 0.16 - Math.sin(f.pitch) * 9.81 * 0.92;
  accel -= Math.abs(Math.sin(f.bank)) * f.speed * 0.045;
  if (!f.airborne) accel -= f.speed * 0.05;                    // rolling resistance
  f.speed = Math.max(0, f.speed + accel * dt);

  f.stalled = f.airborne && f.speed < PLANE.stallSpeed;
  let climb = Math.sin(f.pitch) * f.speed;
  if (f.stalled) climb -= Math.min(11, (PLANE.stallSpeed - f.speed) * 0.85 + 3.2);
  if (!f.airborne) climb = 0;
  f.vspeed = climb;

  // Coordinated turn: bank angle and speed set the turn rate.
  if (f.airborne && f.speed > 4) {
    f.heading += (9.81 * Math.tan(f.bank) / Math.max(12, f.speed)) * dt;
  }
  const vx = Math.sin(f.heading) * f.speed * Math.cos(f.pitch) + f.windX;
  const vy = Math.cos(f.heading) * f.speed * Math.cos(f.pitch) + f.windY;
  f.x += vx * dt;
  f.y += vy * dt;
  f.alt += climb * dt;

  const floor = Math.max(ground, 0);
  if (!f.airborne) {
    f.alt = floor;
    if (f.speed >= PLANE.rotateSpeed && f.pitch > 0.06) {
      f.airborne = true;
      f.alt = floor + 1.5;
    }
  } else if (f.alt <= floor + 0.4) {
    touchDown(f, surface, floor);
  }
  return f;
}

function touchDown(f, surface, floor) {
  const sink = -f.vspeed;
  const bankDeg = Math.abs(f.bank) * 57.3;
  if (surface === 'water') {
    f.ditched = true; f.alt = 0; f.speed = 0; f.hull = Math.min(f.hull, 35);
    return;
  }
  let damage = 0;
  if (sink > 3.2) damage += (sink - 3.2) * 9;
  if (bankDeg > 14) damage += (bankDeg - 14) * 1.6;
  if (surface === 'land' && f.speed > 30) damage += (f.speed - 30) * 0.8;
  if (sink > 9 || bankDeg > 42) damage = 100;
  f.hull = Math.max(0, f.hull - damage);
  f.alt = floor;
  f.airborne = false;
  f.pitch = Math.min(f.pitch, 0.05);
  if (f.hull <= 0) { f.crashed = true; f.speed = 0; }
}

// How the landing just made should read in the debrief.
export function landingGrade(f, onStrip) {
  if (f.crashed) return 'wrecked on arrival';
  if (f.ditched) return 'ditched in the fjord';
  if (!onStrip) return 'down in one piece, off-field';
  if (f.hull >= 98) return 'greased it on';
  if (f.hull >= 85) return 'firm but fair';
  if (f.hull >= 60) return 'arrived, mostly';
  return 'walked away from it';
}

export function headingDeg(f) {
  const d = (f.heading * 57.29578) % 360;
  return (d + 360) % 360;
}
