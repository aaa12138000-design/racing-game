// Ember Circuit — everything on screen: the canyon circuit, the cars,
// the dust and skid marks, and the HUD (lap, position, speed, time,
// minimap). Canvas only; no images, no fonts fetched from anywhere.
import { CONFIG } from './config.js';

const TAU = Math.PI * 2;

function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = CONFIG.canvasWidth;
    this.H = CONFIG.canvasHeight;
  }

  // ---- world ----
  drawWorld(game) {
    const ctx = this.ctx;
    const { track } = game;
    const cam = game.camera;
    ctx.save();
    ctx.clearRect(0, 0, this.W, this.H);
    // Grass: two-tone checker mown into the infield and outfield.
    ctx.fillStyle = CONFIG.colors.grassA;
    ctx.fillRect(0, 0, this.W, this.H);
    ctx.fillStyle = CONFIG.colors.grassB;
    const cell = 260;
    const ox = Math.round(-cam.x * cam.zoom) % cell;
    const oy = Math.round(-cam.y * cam.zoom) % cell;
    for (let x = ox; x < this.W; x += cell) {
      for (let y = oy; y < this.H; y += cell) {
        if (((Math.round((x - ox) / cell) + Math.round((y - oy) / cell)) % 2 + 2) % 2 === 0) {
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
    ctx.translate(this.W / 2, this.H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    // Sand runoff ring around the asphalt.
    this.strokeTrack(track, CONFIG.trackWidth + 52, CONFIG.colors.sand);
    // Asphalt.
    this.strokeTrack(track, CONFIG.trackWidth, CONFIG.colors.track);
    // Centre dashes.
    ctx.save();
    ctx.setLineDash([26, 34]);
    ctx.lineDashOffset = -game.raceTime * 0; // static dashes
    this.strokeTrack(track, 2, 'rgba(255,255,255,0.35)');
    ctx.restore();
    // Edge lines.
    this.strokeTrack(track, CONFIG.trackWidth - 4, CONFIG.colors.trackEdge, 3);
    // Kerbs on the outside of the two tightest corners: red/white blocks.
    this.drawKerbs(track, game);
    // Boost pads: chevron arrows on the asphalt.
    this.drawBoostPads(track, game);
    // Start/finish: a checkered band across the track at sample 0.
    this.drawStartLine(track);
    // Skid marks, dust, sparks.
    this.drawParticles(game.particles);
    // Cars, slowest first so the leader draws on top.
    const cars = [...game.cars].sort((a, b) => a.progress - b.progress);
    for (const car of cars) this.drawCar(car, car === game.player);
    ctx.restore();
  }

  strokeTrack(track, width, color, lineWidth = null) {
    const ctx = this.ctx;
    ctx.beginPath();
    const pts = track.points;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.lineWidth = lineWidth ?? width;
    ctx.strokeStyle = color;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  drawKerbs(track, game) {
    const ctx = this.ctx;
    // Kerb blocks ride the track edge at the chicane and the hairpin.
    const spans = [
      [0.60, 0.68, 1], [0.86, 0.94, -1],
    ];
    for (const [f0, f1, side] of spans) {
      const i0 = Math.floor(f0 * track.count);
      const i1 = Math.floor(f1 * track.count);
      for (let i = i0; i < i1; i += 2) {
        const p = track.pointAt(i);
        const h = track.headingAt(i);
        const nx = -Math.sin(h) * side;
        const ny = Math.cos(h) * side;
        const w = CONFIG.trackWidth / 2;
        ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? CONFIG.colors.kerbRed : CONFIG.colors.kerbWhite;
        ctx.save();
        ctx.translate(p[0] + nx * (w + 4), p[1] + ny * (w + 4));
        ctx.rotate(h);
        ctx.fillRect(-7, -7, 14, 14);
        ctx.restore();
      }
    }
  }

  drawBoostPads(track, game) {
    const ctx = this.ctx;
    for (const pad of track.boostPads) {
      const p = track.pointAt(pad);
      const h = track.headingAt(pad);
      const pulse = 0.55 + 0.45 * Math.sin(game.raceTime * 6 + pad);
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(h);
      ctx.globalAlpha = 0.35 + 0.4 * pulse;
      ctx.fillStyle = '#37e0ff';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 16 + 14, -26);
        ctx.lineTo(k * 16 + 26, 0);
        ctx.lineTo(k * 16 + 14, 26);
        ctx.lineTo(k * 16 + 4, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawStartLine(track) {
    const ctx = this.ctx;
    const p = track.pointAt(0);
    const h = track.headingAt(0);
    const w = CONFIG.trackWidth / 2;
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(h);
    const rows = 2;
    const cols = 8;
    const cw = (w * 2) / cols;
    const ch = 9;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
        ctx.fillRect(-w + c * cw, -ch + r * ch, cw, ch);
      }
    }
    ctx.restore();
  }

  drawParticles(particles) {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    for (const s of particles.skids) {
      ctx.strokeStyle = `rgba(20, 20, 24, ${0.55 * s.life})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    for (const p of particles.puffs) {
      ctx.globalAlpha = Math.max(0, p.life) * 0.7;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  drawCar(car, isPlayer) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 22, 12, 0, 0, TAU);
    ctx.fill();
    // Body: a long nose, a cabin, a rear wing. Silhouette differs by team colour.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(14, -9);
    ctx.lineTo(-14, -10);
    ctx.lineTo(-20, -7);
    ctx.lineTo(-20, 7);
    ctx.lineTo(-14, 10);
    ctx.lineTo(14, 9);
    ctx.closePath();
    ctx.fill();
    // Cabin + windshield.
    ctx.fillStyle = 'rgba(16, 20, 28, 0.9)';
    ctx.beginPath();
    ctx.ellipse(2, 0, 9, 6.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 220, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(7, 0, 4, 5, 0, 0, TAU);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(-22, -11, 4, 22);
    // Racing stripe down the middle.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-18, -1.5, 38, 3);
    // Number roundel on the roof.
    ctx.fillStyle = '#10141a';
    ctx.beginPath();
    ctx.arc(-6, 0, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.name[0], -6, 0.5);
    // Player marker: a small chevron above the car.
    if (isPlayer) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(-6, -32);
      ctx.lineTo(6, -32);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- HUD ----
  drawHud(game) {
    const ctx = this.ctx;
    const { player } = game;
    const W = this.W;
    const H = this.H;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    // Top-left: position + lap.
    this.panel(16, 14, 250, 86);
    ctx.fillStyle = CONFIG.colors.hudText;
    ctx.font = '800 34px sans-serif';
    ctx.textAlign = 'left';
    const pos = game.positionOf(player);
    ctx.fillText(`${pos}${this.ordinal(pos)}`, 30, 52);
    ctx.font = '600 15px sans-serif';
    ctx.fillStyle = '#c9d2dc';
    ctx.fillText(`of ${game.cars.length}  ·  LAP ${Math.min(player.lapsDone + 1, CONFIG.laps)}/${CONFIG.laps}`, 96, 50);
    ctx.font = '600 15px sans-serif';
    ctx.fillStyle = player.lapsDone + 1 === CONFIG.laps && !player.finished ? CONFIG.colors.hudAccent : '#c9d2dc';
    ctx.fillText(player.finished ? 'FINISHED' : (player.lapsDone + 1 === CONFIG.laps ? 'FINAL LAP' : (player.nextCheckpoint === 0 ? 'TO THE LINE' : `CHECKPOINT ${player.nextCheckpoint}/${CONFIG.checkpoints}`)), 30, 78);
    // Top-right: race time + best lap.
    this.panel(W - 266, 14, 250, 86);
    ctx.textAlign = 'right';
    ctx.fillStyle = CONFIG.colors.hudText;
    ctx.font = '800 30px sans-serif';
    ctx.fillText(fmtTime(game.raceTime), W - 30, 50);
    ctx.font = '600 15px sans-serif';
    ctx.fillStyle = '#c9d2dc';
    const best = player.lapTimes.length ? Math.min(...player.lapTimes) : game.bestLap;
    ctx.fillText(`BEST LAP ${fmtTime(best)}`, W - 30, 78);
    // Bottom-right: speed.
    this.panel(W - 206, H - 96, 190, 82);
    ctx.textAlign = 'right';
    ctx.fillStyle = CONFIG.colors.hudText;
    ctx.font = '800 44px sans-serif';
    ctx.fillText(String(Math.round(player.speed * 0.32)), W - 66, H - 34);
    ctx.font = '600 15px sans-serif';
    ctx.fillStyle = '#c9d2dc';
    ctx.fillText('km/h', W - 30, H - 34);
    if (player.boostTimer > 0) {
      ctx.fillStyle = '#37e0ff';
      ctx.font = '800 15px sans-serif';
      ctx.fillText('BOOST!', W - 30, H - 66);
    }
    // Bottom-left: minimap.
    this.drawMinimap(game, 16, H - 116, 190, 102);
    // Centre messages: countdown, final lap, finish.
    ctx.textAlign = 'center';
    if (game.screen === 'countdown') {
      const n = game.countdownValue;
      ctx.font = '900 120px sans-serif';
      ctx.fillStyle = n === 0 ? '#37e08b' : '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 18;
      ctx.fillText(n === 0 ? 'GO!' : String(n), W / 2, H / 2 - 40);
      ctx.shadowBlur = 0;
    }
    if (game.message) {
      ctx.font = '800 44px sans-serif';
      ctx.fillStyle = CONFIG.colors.hudAccent;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 14;
      ctx.fillText(game.message, W / 2, 150);
      ctx.shadowBlur = 0;
    }
    // Off-track warning.
    if (player.offTrack && game.screen === 'race' && player.speed > 60) {
      ctx.font = '700 18px sans-serif';
      ctx.fillStyle = '#ffd23c';
      ctx.fillText('OFF TRACK — SLOW DOWN', W / 2, H - 24);
    }
    // Pause veil.
    if (game.paused) {
      ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      ctx.font = '800 54px sans-serif';
      ctx.fillText('PAUSED', W / 2, H / 2 - 10);
      ctx.font = '600 20px sans-serif';
      ctx.fillStyle = '#c9d2dc';
      ctx.fillText('Press P to resume', W / 2, H / 2 + 30);
    }
    ctx.restore();
  }

  panel(x, y, w, h) {
    const ctx = this.ctx;
    ctx.fillStyle = CONFIG.colors.hudBg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
  }

  ordinal(n) {
    return n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th';
  }

  drawMinimap(game, x, y, w, h) {
    const ctx = this.ctx;
    const b = game.track.bounds;
    const pad = 26;
    const sx = w / (b.maxX - b.minX + pad * 2);
    const sy = h / (b.maxY - b.minY + pad * 2);
    const s = Math.min(sx, sy);
    const ox = x + (w - (b.maxX - b.minX) * s) / 2;
    const oy = y + (h - (b.maxY - b.minY) * s) / 2;
    this.panel(x, y, w, h);
    ctx.save();
    ctx.translate(ox - b.minX * s, oy - b.minY * s);
    ctx.scale(s, s);
    ctx.beginPath();
    const pts = game.track.points;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.lineWidth = 10 / s;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.stroke();
    for (const car of game.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(car.x, car.y, 14 / s, 0, TAU);
      ctx.fill();
      if (car === game.player) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3 / s;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ---- screens ----
  drawTitle(game) {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    // Dim the track behind the title.
    ctx.fillStyle = 'rgba(8, 12, 18, 0.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb03c';
    ctx.font = '800 26px sans-serif';
    ctx.fillText('S U N S E T   G R A N D   P R I X', W / 2, 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 96px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 24;
    ctx.fillText('EMBER CIRCUIT', W / 2, 224);
    ctx.shadowBlur = 0;
    ctx.font = '600 22px sans-serif';
    ctx.fillStyle = '#e8eef4';
    ctx.fillText('3 laps · 4 cars · boost pads · one sunset straight', W / 2, 266);
    // Start button.
    const bx = W / 2 - 170;
    const by = 330;
    const pulse = 0.75 + 0.25 * Math.sin(game.titleTime * 3);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#37e08b';
    ctx.beginPath();
    ctx.roundRect(bx, by, 340, 64, 14);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0c1410';
    ctx.font = '800 26px sans-serif';
    ctx.fillText('START RACE', W / 2, by + 42);
    ctx.fillStyle = '#e8eef4';
    ctx.font = '600 19px sans-serif';
    ctx.fillText('↑ / W  accelerate      ↓ / S  brake & reverse', W / 2, 448);
    ctx.fillText('← → / A D  steer      SPACE  handbrake drift', W / 2, 480);
    ctx.fillText('Enter / click to start  ·  R restart  ·  M mute  ·  P pause', W / 2, 512);
    if (game.bestTotal !== null) {
      ctx.fillStyle = CONFIG.colors.hudAccent;
      ctx.font = '700 20px sans-serif';
      ctx.fillText(`Your best race: ${fmtTime(game.bestTotal)}`, W / 2, 560);
    }
    ctx.restore();
  }

  drawFinish(game) {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    ctx.fillStyle = 'rgba(8, 12, 18, 0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.textAlign = 'center';
    const pos = game.positionOf(game.player);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px sans-serif';
    ctx.fillText(pos === 1 ? 'YOU WIN!' : 'RACE OVER', W / 2, 150);
    ctx.font = '800 30px sans-serif';
    ctx.fillStyle = CONFIG.colors.hudAccent;
    ctx.fillText(`You finished ${pos}${this.ordinal(pos)} of ${game.cars.length}`, W / 2, 200);
    // Standings.
    const rows = [...game.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
    ctx.font = '600 22px sans-serif';
    let y = 258;
    rows.forEach((car, i) => {
      ctx.fillStyle = car === game.player ? '#ffffff' : '#c9d2dc';
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}.`, W / 2 - 220, y);
      ctx.fillStyle = car.color;
      ctx.fillRect(W / 2 - 180, y - 16, 18, 18);
      ctx.fillStyle = car === game.player ? '#ffffff' : '#c9d2dc';
      ctx.fillText(car.name, W / 2 - 152, y);
      ctx.textAlign = 'right';
      ctx.fillText(fmtTime(car.finishTime), W / 2 + 220, y);
      y += 36;
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8eef4';
    ctx.font = '600 20px sans-serif';
    ctx.fillText(`Total time ${fmtTime(game.player.finishTime)}   ·   Best lap ${fmtTime(game.player.lapTimes.length ? Math.min(...game.player.lapTimes) : null)}`, W / 2, y + 16);
    ctx.fillStyle = '#37e08b';
    ctx.font = '800 24px sans-serif';
    ctx.fillText('Press R or click to race again', W / 2, y + 64);
    ctx.restore();
  }
}
