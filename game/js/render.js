// Rendering: aurora sky, projected fjord terrain, villages, gates, the
// lighthouse beam and the mail plane herself, chase or cockpit view.
import { WORLD, heightGrid, groundAt, villages, pineForest, mulberry } from './world.js';

const VILLAGES = villages();
const TREES = pineForest();
const STARS = (() => {
  const rnd = mulberry(777);
  return Array.from({ length: 340 }, () => ({
    az: rnd() * Math.PI * 2, el: 0.06 + rnd() * 1.25, r: 0.6 + rnd() * 1.5,
    tw: rnd() * Math.PI * 2,
  }));
})();

export function makeCamera(f, mode, t) {
  const back = mode === 'cockpit' ? 2 : 58;
  const up = mode === 'cockpit' ? 3.2 : 17;
  return {
    x: f.x - Math.sin(f.heading) * back,
    y: f.y - Math.cos(f.heading) * back,
    alt: f.alt + up,
    heading: f.heading,
    pitch: f.pitch * 0.55 - (mode === 'cockpit' ? 0.02 : 0.10),
    roll: f.bank * (mode === 'cockpit' ? 0.92 : 0.38),
    t,
  };
}

// World point -> screen. Returns null behind the camera.
function projector(cam, w, h) {
  const focal = h * 0.92;
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
  const sr = Math.sin(cam.roll), cr = Math.cos(cam.roll);
  return (x, y, alt) => {
    const dx = x - cam.x, dy = y - cam.y, dz = alt - cam.alt;
    const fwd = dx * sh + dy * ch;
    const right = dx * ch - dy * sh;
    if (fwd < 6) return null;
    const up1 = dz * cp - fwd * sp;
    const fwd2 = dz * sp + fwd * cp;
    if (fwd2 < 6) return null;
    const rx = right * cr - up1 * sr;
    const ry = right * sr + up1 * cr;
    return { x: w / 2 + (rx / fwd2) * focal, y: h / 2 - (ry / fwd2) * focal, d: fwd2, s: focal / fwd2 };
  };
}

function skyGradient(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  g.addColorStop(0, '#02061a');
  g.addColorStop(0.45, '#0a1e42');
  g.addColorStop(0.78, '#1d3d6e');
  g.addColorStop(1, '#3d639b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawStarsAndMoon(ctx, cam, w, h) {
  for (const s of STARS) {
    let az = s.az - cam.heading;
    az = Math.atan2(Math.sin(az), Math.cos(az));
    if (Math.abs(az) > 1.15) continue;
    const x = w / 2 + Math.tan(az) * h * 0.92;
    const y = h / 2 - Math.tan(s.el - cam.pitch) * h * 0.92;
    if (y < -4 || y > h * 0.62) continue;
    const tw = 0.55 + 0.45 * Math.sin(cam.t * 2.2 + s.tw);
    ctx.fillStyle = `rgba(220,238,255,${(0.75 * tw).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(x, y, s.r, 0, 7); ctx.fill();
  }
  // Moon, fixed in the south-east sky.
  let az = 2.35 - cam.heading;
  az = Math.atan2(Math.sin(az), Math.cos(az));
  if (Math.abs(az) < 1.2) {
    const x = w / 2 + Math.tan(az) * h * 0.92;
    const y = h / 2 - Math.tan(0.52 - cam.pitch) * h * 0.92;
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 90);
    glow.addColorStop(0, 'rgba(235,244,255,0.85)');
    glow.addColorStop(0.25, 'rgba(190,215,255,0.28)');
    glow.addColorStop(1, 'rgba(190,215,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 95, y - 95, 190, 190);
    ctx.fillStyle = '#eef4ff';
    ctx.beginPath(); ctx.arc(x, y, 21, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(170,190,220,0.5)';
    ctx.beginPath(); ctx.arc(x - 6, y + 4, 4.5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 7, y - 7, 3.2, 0, 7); ctx.fill();
  }
}

// Three drifting aurora curtains, brightest toward the north.
function drawAurora(ctx, cam, w, h) {
  const northness = 0.35 + 0.65 * Math.max(0, Math.cos(cam.heading));
  for (let band = 0; band < 3; band++) {
    const baseY = h * (0.10 + band * 0.085);
    const amp = h * (0.045 + band * 0.02);
    const hue = [150, 165, 275][band];
    ctx.beginPath();
    for (let x = -40; x <= w + 40; x += 26) {
      const ph = x * 0.0042 + cam.t * (0.24 + band * 0.07) + band * 2.1 + cam.heading * 1.6;
      const y = baseY + Math.sin(ph) * amp + Math.sin(ph * 2.7 + 1.3) * amp * 0.38;
      if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    const depth = h * (0.30 - band * 0.05);
    for (let x = w + 40; x >= -40; x -= 26) {
      const ph = x * 0.0042 + cam.t * (0.24 + band * 0.07) + band * 2.1 + cam.heading * 1.6;
      const y = baseY + Math.sin(ph) * amp + Math.sin(ph * 2.7 + 1.3) * amp * 0.38;
      const ray = 0.72 + 0.28 * Math.sin(x * 0.055 + cam.t * 1.7 + band);
      ctx.lineTo(x, y + depth * ray);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, baseY - amp, 0, baseY + depth);
    const a = (0.22 - band * 0.055) * northness;
    g.addColorStop(0, `hsla(${hue}, 95%, 68%, ${a})`);
    g.addColorStop(0.55, `hsla(${hue + 24}, 90%, 55%, ${a * 0.55})`);
    g.addColorStop(1, `hsla(${hue + 40}, 90%, 50%, 0)`);
    ctx.fillStyle = g;
    ctx.fill();
  }
}

function terrainColour(hgt, slope, depth) {
  let r, g, b;
  if (hgt < 1.5) { r = 16; g = 48; b = 92; }                    // fjord water
  else if (hgt < 9) { r = 148; g = 178; b = 214; }             // shore ice
  else if (hgt < 190) { r = 196; g = 216; b = 240; }           // snowfields
  else if (hgt < 430) { r = 158; g = 188; b = 226; }
  else { r = 226; g = 238; b = 252; }                          // high snow
  if (hgt >= 9 && hgt < 300 && slope < 0.55) { r = 52; g = 96; b = 104; } // pine forest
  const shade = 1 - Math.min(0.42, slope * 0.5);
  const fog = Math.min(0.82, depth / 6800);
  r = r * shade + (61 - r * shade) * fog;
  g = g * shade + (99 - g * shade) * fog;
  b = b * shade + (155 - b * shade) * fog;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function drawTerrain(ctx, cam, project, w, h) {
  const { heights, n, step, half } = heightGrid();
  const range = 5600;
  const ci = Math.round((cam.x + half) / step), cj = Math.round((cam.y + half) / step);
  const cells = Math.ceil(range / step);
  const quads = [];
  for (let j = Math.max(0, cj - cells); j < Math.min(n, cj + cells); j++) {
    for (let i = Math.max(0, ci - cells); i < Math.min(n, ci + cells); i++) {
      const x0 = -half + i * step, y0 = -half + j * step;
      const cx = x0 + step / 2, cy = y0 + step / 2;
      const dx = cx - cam.x, dy = cy - cam.y;
      if (dx * dx + dy * dy > range * range) continue;
      const a = heights[j * (n + 1) + i], b = heights[j * (n + 1) + i + 1];
      const c = heights[(j + 1) * (n + 1) + i + 1], d = heights[(j + 1) * (n + 1) + i];
      const p0 = project(x0, y0, Math.max(a, 0)), p1 = project(x0 + step, y0, Math.max(b, 0));
      const p2 = project(x0 + step, y0 + step, Math.max(c, 0)), p3 = project(x0, y0 + step, Math.max(d, 0));
      if (!p0 || !p1 || !p2 || !p3) continue;
      const depth = (p0.d + p2.d) / 2;
      if (depth > range) continue;
      const avg = (a + b + c + d) / 4;
      const slope = (Math.abs(b - a) + Math.abs(d - a)) / step;
      quads.push({ p0, p1, p2, p3, depth, avg, slope });
    }
  }
  quads.sort((q1, q2) => q2.depth - q1.depth);
  for (const q of quads) {
    ctx.fillStyle = terrainColour(q.avg, q.slope, q.depth);
    ctx.beginPath();
    ctx.moveTo(q.p0.x, q.p0.y); ctx.lineTo(q.p1.x, q.p1.y);
    ctx.lineTo(q.p2.x, q.p2.y); ctx.lineTo(q.p3.x, q.p3.y);
    ctx.closePath(); ctx.fill();
  }
}

function drawStrip(ctx, project) {
  const s = WORLD.strip;
  const corners = [
    [s.x - s.width / 2, s.y - 40], [s.x + s.width / 2, s.y - 40],
    [s.x + s.width / 2, s.y + s.length], [s.x - s.width / 2, s.y + s.length],
  ].map(([x, y]) => project(x, y, s.elev + 0.6));
  if (corners.some((p) => !p)) return;
  ctx.fillStyle = '#42597a';
  ctx.beginPath();
  corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath(); ctx.fill();
  // Centreline dashes and edge lights.
  for (let d = 0; d <= s.length; d += 46) {
    const p = project(s.x, s.y + d, s.elev + 0.8);
    if (p) { ctx.fillStyle = 'rgba(240,248,255,0.9)'; ctx.fillRect(p.x - p.s * 1.1, p.y - p.s * 0.5, p.s * 2.2, Math.max(1, p.s)); }
  }
  for (let d = -30; d <= s.length + 10; d += 72) {
    for (const side of [-1, 1]) {
      const p = project(s.x + side * (s.width / 2 + 4), s.y + d, s.elev + 1.2);
      if (!p) continue;
      const r = Math.max(1.4, p.s * 1.5);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
      glow.addColorStop(0, 'rgba(255,214,140,0.95)');
      glow.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, 7); ctx.fill();
    }
  }
}

function drawVillages(ctx, cam, project) {
  for (const v of VILLAGES) {
    if (Math.hypot(v.x - cam.x, v.y - cam.y) > 5200) continue;
    for (const house of v.houses) {
      const base = project(house.x, house.y, 16);
      const roof = project(house.x, house.y, 16 + house.h);
      if (!base || !roof || base.d > 4600) continue;
      const wpx = Math.max(1.5, house.w * base.s * 0.62);
      const hpx = Math.max(1.5, base.y - roof.y);
      ctx.fillStyle = '#1d2c46';
      ctx.fillRect(base.x - wpx / 2, roof.y, wpx, hpx);
      ctx.fillStyle = '#e8f1fc';
      ctx.beginPath();
      ctx.moveTo(base.x - wpx * 0.62, roof.y + hpx * 0.22);
      ctx.lineTo(base.x, roof.y - hpx * 0.34);
      ctx.lineTo(base.x + wpx * 0.62, roof.y + hpx * 0.22);
      ctx.closePath(); ctx.fill();
      if (base.d < 2600) {
        ctx.fillStyle = `rgba(255,196,96,${0.75 * house.warm})`;
        const ww = Math.max(1, wpx * 0.16);
        ctx.fillRect(base.x - wpx * 0.3, roof.y + hpx * 0.45, ww, ww);
        ctx.fillRect(base.x + wpx * 0.14, roof.y + hpx * 0.45, ww, ww);
      }
    }
  }
}

function drawTrees(ctx, cam, project) {
  for (const t of TREES) {
    const dx = t.x - cam.x, dy = t.y - cam.y;
    if (dx * dx + dy * dy > 2400 * 2400) continue;
    const base = project(t.x, t.y, t.h);
    const top = project(t.x, t.y, t.h + 17 * t.s);
    if (!base || !top) continue;
    const wpx = Math.max(1, 7 * t.s * base.s);
    ctx.fillStyle = 'rgba(18,52,54,0.92)';
    ctx.beginPath();
    ctx.moveTo(base.x - wpx, base.y);
    ctx.lineTo(top.x, top.y);
    ctx.lineTo(base.x + wpx, base.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(235,245,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(top.x - wpx * 0.34, top.y + (base.y - top.y) * 0.3);
    ctx.lineTo(top.x, top.y);
    ctx.lineTo(top.x + wpx * 0.34, top.y + (base.y - top.y) * 0.3);
    ctx.closePath(); ctx.fill();
  }
}

function drawLighthouse(ctx, cam, project) {
  const L = WORLD.lighthouse;
  const ground = Math.max(groundAt(L.x, L.y), 4);
  const base = project(L.x, L.y, ground);
  const top = project(L.x, L.y, ground + 44);
  if (!base || !top || base.d > 6000) return;
  const wpx = Math.max(2, 9 * base.s);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#c33d31' : '#eef2f8';
    const y0 = base.y - (base.y - top.y) * (i / 4);
    const y1 = base.y - (base.y - top.y) * ((i + 1) / 4);
    ctx.fillRect(base.x - wpx / 2 * (1 - i * 0.12), y1, wpx * (1 - i * 0.12), y0 - y1);
  }
  // Rotating beam.
  const ang = cam.t * 0.55;
  const tip = project(L.x + Math.sin(ang) * 1500, L.y + Math.cos(ang) * 1500, ground + 30);
  if (tip) {
    const g = ctx.createLinearGradient(top.x, top.y, tip.x, tip.y);
    g.addColorStop(0, 'rgba(255,240,190,0.55)');
    g.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(tip.x, tip.y - 26 * tip.s);
    ctx.lineTo(tip.x, tip.y + 26 * tip.s);
    ctx.closePath(); ctx.fill();
  }
  const glow = ctx.createRadialGradient(top.x, top.y, 0, top.x, top.y, Math.max(8, 30 * top.s));
  glow.addColorStop(0, 'rgba(255,244,200,0.95)');
  glow.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(8, 30 * top.s), 0, 7); ctx.fill();
}

function drawGates(ctx, project, gates, lit, t) {
  gates.forEach((g, i) => {
    const p = project(g.x, g.y, g.alt);
    if (!p || p.d > 6200) return;
    const r = Math.max(3, 74 * p.s);
    const next = i === lit;
    ctx.strokeStyle = i < lit ? 'rgba(120,255,190,0.35)' :
      next ? `rgba(110,255,205,${0.82 + 0.18 * Math.sin(t * 4)})` : 'rgba(150,190,255,0.55)';
    ctx.lineWidth = Math.max(1.6, 5.5 * p.s);
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(1, 1.8 * p.s);
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.86, 0, 7); ctx.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + t * (next ? 0.7 : 0.15);
      ctx.fillStyle = next ? '#b8ffe2' : 'rgba(190,220,255,0.8)';
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, Math.max(1.4, 4.4 * p.s), 0, 7);
      ctx.fill();
    }
  });
}

function drawSkiers(ctx, project, pickup, t) {
  const p = project(pickup.x, pickup.y, WORLD.lake.elev + 2);
  if (!p || p.d > 4200) return;
  // Tent, sled and three waving figures with a lantern.
  const s = Math.max(0.7, p.s);
  ctx.fillStyle = '#d9542b';
  ctx.beginPath();
  ctx.moveTo(p.x - 16 * s, p.y); ctx.lineTo(p.x, p.y - 15 * s); ctx.lineTo(p.x + 16 * s, p.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.moveTo(p.x - 5 * s, p.y); ctx.lineTo(p.x, p.y - 9 * s); ctx.lineTo(p.x + 5 * s, p.y);
  ctx.closePath(); ctx.fill();
  for (let i = 0; i < 3; i++) {
    const fx = p.x + (26 + i * 15) * s, fy = p.y + 2 * s;
    ctx.strokeStyle = ['#ffd23e', '#3ec6ff', '#ff5e7a'][i];
    ctx.lineWidth = Math.max(1.4, 3.4 * s);
    ctx.beginPath();
    ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 13 * s);
    ctx.moveTo(fx, fy - 10 * s);
    ctx.lineTo(fx + Math.sin(t * 5 + i) * 8 * s, fy - 18 * s);
    ctx.stroke();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath(); ctx.arc(fx, fy - 16 * s, Math.max(1.2, 3.4 * s), 0, 7); ctx.fill();
  }
  const glow = ctx.createRadialGradient(p.x + 20 * s, p.y - 6 * s, 0, p.x + 20 * s, p.y - 6 * s, 60 * s);
  glow.addColorStop(0, 'rgba(255,205,110,0.8)');
  glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(p.x + 20 * s, p.y - 6 * s, 60 * s, 0, 7); ctx.fill();
}

// The mail plane from behind and slightly above: high wing, skis, tail
// feathers, nav lights and a blurred propeller disc ahead of the nose.
function drawPlane(ctx, f, w, h, t) {
  const cx = w / 2, cy = h * 0.60 + f.pitch * h * 0.16;
  const span = w * 0.30;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-f.bank * 0.82);
  // Propeller disc peeking past the nose.
  ctx.fillStyle = 'rgba(200,225,255,0.16)';
  ctx.beginPath(); ctx.ellipse(0, -span * 0.055, span * 0.30, span * 0.30, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(220,240,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, -span * 0.055, span * 0.30, span * 0.30, 0, 0, 7); ctx.stroke();
  // Skis.
  ctx.strokeStyle = '#8fa8c4'; ctx.lineWidth = span * 0.016; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * span * 0.13, span * 0.10);
    ctx.lineTo(side * span * 0.15, span * 0.185);
    ctx.lineTo(side * span * 0.15, span * 0.26);
    ctx.quadraticCurveTo(side * span * 0.15, span * 0.30, side * span * 0.11, span * 0.295);
    ctx.stroke();
  }
  // Main wing with red tips and snow dusting.
  const wing = ctx.createLinearGradient(-span / 2, 0, span / 2, 0);
  wing.addColorStop(0, '#b8352c'); wing.addColorStop(0.16, '#e8eef6');
  wing.addColorStop(0.5, '#f7fafd'); wing.addColorStop(0.84, '#e8eef6');
  wing.addColorStop(1, '#b8352c');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-span / 2, -span * 0.028);
  ctx.quadraticCurveTo(0, -span * 0.085, span / 2, -span * 0.028);
  ctx.lineTo(span / 2, span * 0.030);
  ctx.quadraticCurveTo(0, -span * 0.012, -span / 2, span * 0.030);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(30,50,80,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Wing struts.
  ctx.strokeStyle = '#5d748f'; ctx.lineWidth = span * 0.011;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * span * 0.07, span * 0.13);
    ctx.lineTo(side * span * 0.30, span * 0.012);
    ctx.stroke();
  }
  // Fuselage tapering to the tail.
  const body = ctx.createLinearGradient(0, -span * 0.09, 0, span * 0.24);
  body.addColorStop(0, '#f2f6fb'); body.addColorStop(0.55, '#c9d6e6'); body.addColorStop(1, '#93a9c2');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -span * 0.095);
  ctx.quadraticCurveTo(span * 0.075, -span * 0.02, span * 0.062, span * 0.10);
  ctx.quadraticCurveTo(span * 0.045, span * 0.20, span * 0.020, span * 0.255);
  ctx.lineTo(-span * 0.020, span * 0.255);
  ctx.quadraticCurveTo(-span * 0.045, span * 0.20, -span * 0.062, span * 0.10);
  ctx.quadraticCurveTo(-span * 0.075, -span * 0.02, 0, -span * 0.095);
  ctx.closePath(); ctx.fill();
  // Red cheatline and cabin windows, lit warm.
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-span * 0.058, span * 0.045, span * 0.116, span * 0.020);
  ctx.fillStyle = '#ffd98a';
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++)
      ctx.fillRect(side * span * 0.052 - span * 0.008, -span * 0.028 + i * span * 0.026, span * 0.016, span * 0.018);
  // Tailplane and fin with the post horn roundel.
  ctx.fillStyle = '#e8eef6';
  ctx.beginPath();
  ctx.moveTo(-span * 0.19, span * 0.235); ctx.lineTo(span * 0.19, span * 0.235);
  ctx.lineTo(span * 0.165, span * 0.275); ctx.lineTo(-span * 0.165, span * 0.275);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(0, span * 0.10);
  ctx.quadraticCurveTo(span * 0.030, span * 0.17, span * 0.026, span * 0.262);
  ctx.lineTo(-span * 0.026, span * 0.262);
  ctx.quadraticCurveTo(-span * 0.030, span * 0.17, 0, span * 0.10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath(); ctx.arc(0, span * 0.205, span * 0.021, 0, 7); ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.beginPath(); ctx.arc(0, span * 0.205, span * 0.012, 0, 7); ctx.fill();
  // Nav lights: red left, green right, white tail strobe.
  const light = (x, y, colour) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, span * 0.045);
    g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, span * 0.045, 0, 7); ctx.fill();
  };
  light(-span / 2, 0, 'rgba(255,70,60,0.95)');
  light(span / 2, 0, 'rgba(70,255,150,0.95)');
  if (Math.sin(t * 6) > 0.86) light(0, span * 0.27, 'rgba(255,255,255,0.95)');
  ctx.restore();
}

function drawCockpit(ctx, f, w, h) {
  // Panel silhouette with lit dials along the bottom.
  ctx.fillStyle = '#0b1526';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.80);
  ctx.quadraticCurveTo(w / 2, h * 0.70, w, h * 0.80);
  ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(125,240,200,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  const dial = (x, y, r, frac, label) => {
    ctx.fillStyle = '#101f38';
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7df0c8'; ctx.lineWidth = 2; ctx.stroke();
    const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); ctx.stroke();
    ctx.fillStyle = '#b9d4f5';
    ctx.font = `600 ${Math.round(r * 0.42)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + r * 1.45);
  };
  const cy = h * 0.885, r = h * 0.052;
  dial(w * 0.30, cy, r, Math.min(1, f.speed / 80), 'SPD');
  dial(w * 0.42, cy, r, Math.min(1, f.alt / 900), 'ALT');
  dial(w * 0.58, cy, r, f.throttle, 'THR');
  dial(w * 0.70, cy, r, f.fuel / 100, 'FUEL');
  // Glareshield compass card.
  ctx.fillStyle = '#ffd98a';
  ctx.font = `700 ${Math.round(h * 0.030)}px sans-serif`;
  ctx.textAlign = 'center';
  const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((f.heading * 57.3) % 360) + 360) % 360 / 45) % 8;
  ctx.fillText(pts[idx], w / 2, h * 0.775);
}

export function drawScene(ctx, f, state, mode, t, parcel) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const cam = makeCamera(f, mode, t);
  const project = projector(cam, w, h);
  skyGradient(ctx, w, h);
  drawStarsAndMoon(ctx, cam, w, h);
  drawAurora(ctx, cam, w, h);
  drawTerrain(ctx, cam, project, w, h);
  drawStrip(ctx, project);
  drawTrees(ctx, cam, project);
  drawVillages(ctx, cam, project);
  drawLighthouse(ctx, cam, project);
  const s = state.sortie;
  if (s.gates) drawGates(ctx, project, s.gates, state.gatesLit, t);
  if (s.pickup && !state.pickedUp) drawSkiers(ctx, project, s.pickup, t);
  if (s.drop && !state.dropped) {
    const p = project(s.drop.x, s.drop.y, 30);
    if (p && p.d < 5200) {
      ctx.strokeStyle = `rgba(255,217,138,${0.65 + 0.3 * Math.sin(t * 4)})`;
      ctx.lineWidth = Math.max(1.6, 4 * p.s);
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(4, 120 * p.s), 0, 7); ctx.stroke();
    }
  }
  if (parcel) {
    const p = project(parcel.x, parcel.y, parcel.alt);
    if (p) {
      const s2 = Math.max(2, 14 * p.s);
      ctx.fillStyle = '#e8eef6';
      ctx.beginPath();
      ctx.arc(p.x, p.y - s2 * 1.5, s2 * 1.25, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#c9d6e6'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x - s2 * 1.25, p.y - s2 * 1.5); ctx.lineTo(p.x, p.y);
      ctx.moveTo(p.x + s2 * 1.25, p.y - s2 * 1.5); ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = '#b07a3f';
      ctx.fillRect(p.x - s2 * 0.55, p.y, s2 * 1.1, s2 * 0.9);
    }
  }
  if (mode === 'cockpit') drawCockpit(ctx, f, w, h);
  else drawPlane(ctx, f, w, h, t);
  // Gentle vignette for night depth.
  const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  v.addColorStop(0, 'rgba(0,0,10,0)');
  v.addColorStop(1, 'rgba(0,0,12,0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  return project;
}
