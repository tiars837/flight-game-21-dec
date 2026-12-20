// Heads-up display: heading tape, altitude and speed ladders, artificial
// horizon, throttle/fuel/hull bars, objective marker and the fjord minimap.
import { WORLD, groundAt } from './world.js';
import { headingDeg } from './flight.js';
import { objective } from './missions.js';

const INK = '#d8f4ff';
const ACCENT = '#7df0c8';
const WARN = '#ff7a6b';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(5,16,34,0.58)';
  ctx.strokeStyle = 'rgba(125,240,200,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill(); ctx.stroke();
}

function headingTape(ctx, f, w) {
  const cx = w / 2, y = 34, span = 460;
  panel(ctx, cx - span / 2, 12, span, 46);
  const hdg = headingDeg(f);
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - span / 2 + 4, 14, span - 8, 42); ctx.clip();
  ctx.fillStyle = INK;
  ctx.font = '600 17px sans-serif';
  ctx.textAlign = 'center';
  const pts = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -90; d <= 90; d += 15) {
    const deg = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const x = cx + (d - (hdg - Math.round(hdg / 15) * 15)) * 4.6;
    ctx.fillRect(x - 1, 44, 2, deg % 45 === 0 ? 12 : 7);
    if (pts[deg]) ctx.fillText(pts[deg], x, 38);
  }
  ctx.restore();
  ctx.fillStyle = ACCENT;
  ctx.beginPath();
  ctx.moveTo(cx - 7, 58); ctx.lineTo(cx + 7, 58); ctx.lineTo(cx, 48);
  ctx.closePath(); ctx.fill();
  ctx.font = '700 19px sans-serif';
  ctx.fillText(`${String(Math.round(hdg)).padStart(3, '0')}°`, cx, 82);
}

function ladder(ctx, x, y, h, value, step, label, unit) {
  panel(ctx, x - 44, y, 88, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(x - 42, y + 3, 84, h - 6); ctx.clip();
  ctx.fillStyle = INK;
  ctx.font = '600 15px sans-serif';
  ctx.textAlign = 'center';
  const mid = y + h / 2;
  const base = Math.round(value / step) * step;
  for (let k = -4; k <= 4; k++) {
    const v = base + k * step;
    if (v < 0) continue;
    const yy = mid - (v - value) * (h / (step * 7));
    ctx.fillRect(x - 34, yy - 1, 14, 2);
    ctx.fillText(String(v), x + 12, yy + 5);
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(10,40,34,0.9)';
  ctx.strokeStyle = ACCENT;
  ctx.beginPath(); ctx.roundRect(x - 40, mid - 15, 80, 30, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#eafff5';
  ctx.font = '700 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(value)}`, x, mid + 7);
  ctx.fillStyle = ACCENT;
  ctx.font = '600 13px sans-serif';
  ctx.fillText(`${label} ${unit}`, x, y - 8);
}

function horizon(ctx, f, cx, cy, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-f.bank);
  const pitchPx = f.pitch * r * 1.5;
  ctx.fillStyle = '#2a5d9e';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#7d94b4';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.6;
  for (const d of [-20, -10, 10, 20]) {
    const yy = pitchPx - d * r / 34;
    ctx.beginPath(); ctx.moveTo(-r * 0.32, yy); ctx.lineTo(r * 0.32, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = ACCENT; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx, cy + r * 0.13);
  ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
}

function bar(ctx, x, y, w, frac, label, colour) {
  ctx.fillStyle = 'rgba(5,16,34,0.58)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 17, 8); ctx.fill();
  ctx.fillStyle = frac < 0.22 ? WARN : colour;
  if (frac > 0.01) {
    ctx.beginPath(); ctx.roundRect(x + 2, y + 2, (w - 4) * Math.min(1, frac), 13, 6); ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.font = '600 12.5px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 8, y + 13);
}

function minimap(ctx, f, state, w, h) {
  const size = 168, x0 = w - size - 22, y0 = h - size - 22;
  panel(ctx, x0 - 8, y0 - 8, size + 16, size + 16);
  const scale = size / WORLD.size;
  const mx = (x) => x0 + (x + WORLD.size / 2) * scale;
  const my = (y) => y0 + size - (y + WORLD.size / 2) * scale;
  // Fjord water hint: sample the heightfield coarsely.
  for (let gy = 0; gy < 28; gy++) {
    for (let gx = 0; gx < 28; gx++) {
      const wx = -WORLD.size / 2 + (gx + 0.5) * WORLD.size / 28;
      const wy = -WORLD.size / 2 + (gy + 0.5) * WORLD.size / 28;
      const hgt = groundAt(wx, wy);
      ctx.fillStyle = hgt < 1.5 ? 'rgba(38,92,160,0.85)' :
        hgt < 200 ? 'rgba(120,150,190,0.55)' : 'rgba(210,228,248,0.7)';
      ctx.fillRect(x0 + gx * size / 28, y0 + size - (gy + 1) * size / 28, size / 28 + 0.5, size / 28 + 0.5);
    }
  }
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(mx(WORLD.strip.x) - 2, my(WORLD.strip.y + 300) - 2, 4, 4);
  const obj = objective(state);
  if (obj) {
    ctx.strokeStyle = ACCENT; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx(obj.x), my(obj.y), 6, 0, 7); ctx.stroke();
  }
  if (state.sortie.gates) {
    ctx.fillStyle = 'rgba(125,240,200,0.8)';
    for (const g of state.sortie.gates) ctx.fillRect(mx(g.x) - 2, my(g.y) - 2, 4, 4);
  }
  // Own ship, pointing along heading.
  ctx.save();
  ctx.translate(mx(f.x), my(f.y));
  ctx.rotate(f.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = ACCENT;
  ctx.font = '600 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SKAERVIK', x0 + 2, y0 + 14);
}

function objectiveMarker(ctx, f, state, project, w, h) {
  const obj = objective(state);
  if (!obj || !project) return;
  const p = project(obj.x, obj.y, obj.alt ?? 60);
  const dist = Math.hypot(f.x - obj.x, f.y - obj.y);
  const label = `${obj.label} · ${(dist / 1000).toFixed(1)} km`;
  ctx.font = '600 16px sans-serif';
  ctx.textAlign = 'center';
  if (p && p.x > 60 && p.x < w - 60 && p.y > 90 && p.y < h - 90) {
    ctx.strokeStyle = ACCENT; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 15); ctx.lineTo(p.x + 11, p.y); ctx.lineTo(p.x, p.y + 15); ctx.lineTo(p.x - 11, p.y);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = 'rgba(5,16,34,0.66)';
    const tw = ctx.measureText(label).width + 18;
    ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y + 20, tw, 26, 8); ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillText(label, p.x, p.y + 38);
  } else {
    // Edge arrow toward the objective.
    const bearing = Math.atan2(obj.x - f.x, obj.y - f.y);
    let rel = bearing - f.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const x = w / 2 + Math.sin(rel) * w * 0.40;
    const y = h * 0.30 - Math.cos(rel) * h * 0.10;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rel);
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(11, 9); ctx.lineTo(0, 3); ctx.lineTo(-11, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.fillText(label, x, y + 34);
  }
}

export function drawHud(ctx, f, state, project, t) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  headingTape(ctx, f, w);
  ladder(ctx, 76, h * 0.30, h * 0.40, f.speed * 1.944, 20, 'SPD', 'kt');
  ladder(ctx, w - 76, h * 0.30, h * 0.40, Math.max(0, f.alt * 3.281), 200, 'ALT', 'ft');
  horizon(ctx, f, 118, h - 118, 62);
  bar(ctx, 216, h - 168, 190, f.throttle, 'THROTTLE', '#7df0c8');
  bar(ctx, 216, h - 142, 190, f.fuel / 100, 'FUEL', '#ffd98a');
  bar(ctx, 216, h - 116, 190, f.hull / 100, 'HULL', '#8fd0ff');
  // Vertical speed readout under the altitude ladder.
  ctx.fillStyle = INK;
  ctx.font = '600 16px sans-serif';
  ctx.textAlign = 'center';
  const vs = Math.round(f.vspeed * 196.85);
  ctx.fillText(`${vs >= 0 ? '▲' : '▼'} ${Math.abs(vs)} fpm`, w - 76, h * 0.74);
  // Wind sock readout, top left.
  const windKt = Math.round(Math.hypot(f.windX, f.windY) * 1.944);
  const windFrom = ((Math.atan2(-f.windX, -f.windY) * 57.3) + 360) % 360;
  panel(ctx, 18, 16, 196, 52);
  ctx.fillStyle = INK;
  ctx.font = '600 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`WIND ${String(Math.round(windFrom)).padStart(3, '0')}° / ${windKt} kt`, 32, 39);
  ctx.fillStyle = ACCENT;
  ctx.font = '600 14px sans-serif';
  ctx.fillText(state.phase === 'home' ? 'PHASE · HOMEWARD' : 'PHASE · OUTBOUND', 32, 60);
  if (f.stalled && Math.sin(t * 9) > -0.2) {
    ctx.fillStyle = WARN;
    ctx.font = '800 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STALL', w / 2, h * 0.30);
  }
  if (f.fuel < 18 && f.fuel > 0) {
    ctx.fillStyle = '#ffd98a';
    ctx.font = '700 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOW FUEL', w / 2, h * 0.36);
  }
  objectiveMarker(ctx, f, state, project, w, h);
  minimap(ctx, f, state, w, h);
}
