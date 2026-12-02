// Ember Circuit — the game itself: screens, the loop, the camera,
// collisions, juice triggers and the staged screenshot scenes.
// The game is deterministic from a seed: the same seed always stages
// the same race, so screenshots are reproducible.
import { CONFIG } from './config.js';
import { Track } from './track.js';
import { Car } from './car.js';
import { AiDriver } from './ai.js';
import { Particles } from './particles.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { mulberry32 } from './random.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || '7');

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.track = new Track();
    this.particles = new Particles();
    this.sound = new SoundBank();
    this.input = new Input();
    this.screen = 'title';
    this.raceTime = 0;
    this.titleTime = 0;
    this.countdownT = 0;
    this.countdownValue = 3;
    this.lastBeep = -1;
    this.message = '';
    this.messageT = 0;
    this.paused = false;
    this.shake = 0;
    this.bestLap = null;
    this.bestTotal = null;
    try {
      const b = localStorage.getItem('ember-circuit-best');
      if (b) this.bestTotal = Number(b);
    } catch { /* storage unavailable: best time just stays blank */ }
    this.camera = { x: 1200, y: 750, zoom: 0.55 };
    this.cars = [];
    this.drivers = [];
    this.player = null;
    this.finishDelay = 0;
    this.finishShown = false;
    this.rng = mulberry32(SEED);
    this.setupCars();
    this.last = performance.now();
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
    if (SHOT) this.stageShot(SHOT);
  }

  setupCars() {
    this.cars = [];
    this.drivers = [];
    const mk = (slot, tune, color, name) => {
      const car = new Car(this.track, this.track.startPose(slot), tune, color, name);
      this.cars.push(car);
      return car;
    };
    this.player = mk(0, CONFIG.player, CONFIG.playerColor, 'YOU');
    const defs = CONFIG.rivals;
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      const car = mk(i + 1, { ...CONFIG.player, topSpeed: d.topSpeed, accel: d.accel }, d.color, d.name);
      this.drivers.push(new AiDriver(car, d.skill, this.rng));
    }
    // Player gets a shadow driver too: only used to stage screenshots.
    this.playerDriver = new AiDriver(this.player, 0.95, this.rng);
  }

  resetRace() {
    this.particles.clear();
    this.raceTime = 0;
    this.message = '';
    this.messageT = 0;
    this.finishDelay = 0;
    this.finishShown = false;
    this.shake = 0;
    this.cars.forEach((car, i) => car.reset(this.track.startPose(i)));
    this.screen = 'countdown';
    this.countdownT = 0;
    this.countdownValue = 3;
    this.lastBeep = -1;
  }

  startCountdown() {
    this.sound.ensure();
    this.resetRace();
  }

  positionOf(car) {
    const score = (c) => (c.finished ? 1e12 - (c.finishTime ?? 0) : c.progress);
    const sorted = [...this.cars].sort((a, b) => score(b) - score(a));
    return sorted.indexOf(car) + 1;
  }

  // ---- per-frame ----
  frame(now) {
    requestAnimationFrame(this.frame);
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.05) dt = 0.05;
    if (dt <= 0) return;
    this.update(dt);
    this.render();
    this.input.endFrame();
  }

  update(dt) {
    this.titleTime += dt;
    if (this.messageT > 0) {
      this.messageT -= dt;
      if (this.messageT <= 0) this.message = '';
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.2);

    if (this.screen === 'title') {
      // Slow pan over the whole circuit behind the title.
      const b = this.track.bounds;
      this.camera.zoom = Math.min(this.renderer.W / (b.maxX - b.minX + 160), this.renderer.H / (b.maxY - b.minY + 160));
      this.camera.x = (b.minX + b.maxX) / 2 + Math.sin(this.titleTime * 0.11) * 60;
      this.camera.y = (b.minY + b.maxY) / 2 + Math.cos(this.titleTime * 0.09) * 40;
      if (this.input.hit('Enter', 'Space') || this.input.clicked) this.startCountdown();
      return;
    }

    if (this.input.hit('KeyM')) this.sound.setMuted(!this.sound.muted);
    if (this.input.hit('KeyR') && this.screen !== 'title') { this.startCountdown(); return; }

    if (this.screen === 'countdown') {
      this.countdownT += dt;
      const v = 3 - Math.floor(this.countdownT / 0.8);
      this.countdownValue = Math.max(0, v);
      if (this.countdownValue !== this.lastBeep) {
        this.lastBeep = this.countdownValue;
        this.sound.beep(this.countdownValue === 0);
      }
      if (this.countdownT >= 3.2) {
        this.screen = 'race';
        this.message = '';
      }
      this.followCamera(dt, 0.62);
      return;
    }

    if (this.screen === 'finish') {
      // Rivals still trickle home behind the results; then the world rests.
      this.simulate(dt, false);
      if (this.input.hit('Enter', 'Space') || this.input.clicked) this.startCountdown();
      return;
    }

    // Race.
    if (this.input.hit('KeyP')) this.paused = !this.paused;
    if (this.paused) return;
    this.raceTime += dt;
    this.simulate(dt, true);
    this.followCamera(dt, 0.62);

    // Player finish: a beat, then the results.
    if (this.player.finished && !this.finishShown) {
      this.finishDelay += dt;
      if (this.finishDelay > 1.6) {
        this.finishShown = true;
        this.screen = 'finish';
        if (this.bestTotal === null || this.player.finishTime < this.bestTotal) {
          this.bestTotal = this.player.finishTime;
          try { localStorage.setItem('ember-circuit-best', String(this.bestTotal)); } catch { /* ignore */ }
        }
      }
    }
    if (this.player.lapsDone === CONFIG.laps - 1 && this.player.nextCheckpoint === 1 && !this.player.finished && !this._finalLapShown) {
      this._finalLapShown = true;
      this.message = 'FINAL LAP';
      this.messageT = 2.2;
    }
    if (this.player.lapsDone > 0 && this.player.lapsDone < CONFIG.laps && this._lapShown !== this.player.lapsDone) {
      this._lapShown = this.player.lapsDone;
      this.message = `LAP ${this.player.lapsDone + 1}`;
      this.messageT = 1.6;
    }
  }

  simulate(dt, playerDrives) {
    // Controls.
    const pCtrl = playerDrives ? this.input.drive() : { steer: 0, throttle: false, brake: false, reverse: false, drift: false };
    this.player.drifting = pCtrl.drift && this.player.speed > 120;
    this.player.step(dt, pCtrl, this.raceTime);
    for (const d of this.drivers) {
      const ctrl = d.control(dt, this.raceTime, this.player.progress);
      d.car.drifting = false;
      d.car.step(dt, ctrl, this.raceTime);
    }
    // Car-to-car collisions: soft push, a speed tax, a thud and a shake.
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 30;
        if (d > 0.01 && d < min) {
          const nx = dx / d;
          const ny = dy / d;
          const push = (min - d) / 2;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
          const av = a.vx * nx + a.vy * ny;
          const bv = b.vx * nx + b.vy * ny;
          const swap = (av - bv) * 0.4;
          a.vx -= nx * swap; a.vy -= ny * swap;
          b.vx += nx * swap; b.vy += ny * swap;
          if (Math.abs(av - bv) > 120) {
            a.spin = 0.25; b.spin = 0.25;
            this.shake = Math.min(1, this.shake + 0.5);
            this.sound.thud();
          }
        }
      }
    }
    // Juice: skids, dust, boost sparks, speed lines.
    for (const car of this.cars) {
      const rearX = car.x - Math.cos(car.heading) * 16;
      const rearY = car.y - Math.sin(car.heading) * 16;
      if (car.skid > 0.45 && car.speed > 140) {
        const px = -Math.sin(car.heading);
        const py = Math.cos(car.heading);
        this.particles.addSkid(rearX + px * 8, rearY + py * 8, rearX + px * 8 - car.vx * dt, rearY + py * 8 - car.vy * dt);
        this.particles.addSkid(rearX - px * 8, rearY - py * 8, rearX - px * 8 - car.vx * dt, rearY - py * 8 - car.vy * dt);
      }
      if (car.offTrack && car.speed > 100) {
        this.particles.dust(rearX, rearY, -car.vx, -car.vy, '#c9a86a', 1);
      }
      if (car.tryBoostPad()) {
        this.particles.sparks(car.x, car.y, 10);
        if (car === this.player) this.sound.whoosh();
      }
    }
    if (this.player.speed > 520) {
      const a = Math.random() * Math.PI * 2;
      this.particles.speedLine(this.player.x + Math.cos(a) * 420, this.player.y + Math.sin(a) * 260, 60);
    }
    this.particles.step(dt);
    // Sound follows the player.
    this.sound.engine(Math.min(1, this.player.speed / CONFIG.player.topSpeed), pCtrl.throttle);
    this.sound.skid(this.player.skid);
    this.bestLap = this.player.lapTimes.length ? Math.min(...this.player.lapTimes) : this.bestLap;
  }

  followCamera(dt, zoom) {
    const lead = 0.35;
    const tx = this.player.x + this.player.vx * lead;
    const ty = this.player.y + this.player.vy * lead;
    const k = 1 - Math.exp(-4 * dt);
    this.camera.x += (tx - this.camera.x) * k;
    this.camera.y += (ty - this.camera.y) * k;
    this.camera.zoom += (zoom - this.camera.zoom) * k;
  }

  render() {
    const ctx = this.renderer.ctx;
    const cam = this.camera;
    // Screen shake: a decaying random offset on the camera.
    const ox = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 14 : 0;
    const oy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 14 : 0;
    const saved = { x: cam.x, y: cam.y };
    cam.x += ox / cam.zoom;
    cam.y += oy / cam.zoom;
    this.renderer.drawWorld(this);
    cam.x = saved.x;
    cam.y = saved.y;
    if (this.screen === 'title') {
      this.renderer.drawTitle(this);
    } else if (this.screen === 'finish') {
      this.renderer.drawFinish(this);
      this.renderer.drawHud(this);
    } else {
      this.renderer.drawHud(this);
    }
    void ctx;
  }

  // ---- staged screenshots: deterministic scenes from a seed ----
  stageShot(kind) {
    const stepAll = (dt, playerAuto) => {
      // One fixed tick for every car; the player uses its shadow driver
      // when staged, so the scene does not need a human at the wheel.
      const pCtrl = playerAuto
        ? this.playerDriver.control(dt, this.raceTime, this.player.progress)
        : { steer: 0, throttle: true, brake: false, reverse: false, drift: false };
      this.player.drifting = !!pCtrl.drift;
      this.player.step(dt, pCtrl, this.raceTime);
      for (const d of this.drivers) {
        const ctrl = d.control(dt, this.raceTime, this.player.progress);
        d.car.step(dt, ctrl, this.raceTime);
      }
      this.particles.step(dt);
    };
    const runSeconds = (seconds, playerAuto = true) => {
      const dt = 1 / 60;
      const ticks = Math.round(seconds * 60);
      for (let i = 0; i < ticks; i++) {
        this.raceTime += dt;
        stepAll(dt, playerAuto);
      }
    };
    if (kind === 'start') {
      // Title screen over the full circuit, cars on the grid.
      this.screen = 'title';
    } else if (kind === 'play') {
      // Mid-race, lap 2, the pack still together through the chicane.
      this.screen = 'race';
      runSeconds(14);
      this.raceTime = 14;
    } else if (kind === 'action') {
      // The player drifts the hairpin on boost, sparks flying.
      this.screen = 'race';
      runSeconds(18);
      this.player.boostTimer = 0.9;
      this.player.drifting = true;
      const dt = 1 / 60;
      for (let i = 0; i < 36; i++) {
        this.raceTime += dt;
        const pCtrl = { steer: -0.5, throttle: true, brake: false, reverse: false, drift: true };
        this.player.step(dt, pCtrl, this.raceTime);
        for (const d of this.drivers) {
          const ctrl = d.control(dt, this.raceTime, this.player.progress);
          d.car.step(dt, ctrl, this.raceTime);
        }
        const rearX = this.player.x - Math.cos(this.player.heading) * 16;
        const rearY = this.player.y - Math.sin(this.player.heading) * 16;
        this.particles.addSkid(rearX, rearY, rearX - this.player.vx * dt, rearY - this.player.vy * dt);
        if (i % 6 === 0) this.particles.sparks(this.player.x, this.player.y, 3);
        this.particles.step(dt);
      }
      // Let the car settle back onto the racing line at speed.
      for (let i = 0; i < 12; i++) {
        this.raceTime += dt;
        stepAll(dt, true);
      }
      this.camera.zoom = 0.8;
      this.message = '';
    } else if (kind === 'finish') {
      // Results screen: a close 2nd place, times filled in.
      this.screen = 'finish';
      const finals = [204.4, 201.9, 207.7, 212.3];
      const order = [this.cars[1], this.player, this.cars[2], this.cars[3]];
      order.forEach((car, i) => {
        car.finished = true;
        car.finishTime = finals[i];
        car.lapsDone = CONFIG.laps;
        car.lapTimes = [68.2 + i * 1.1, 66.8 + i * 0.9, 67.1 + i * 1.2];
      });
      this.raceTime = 201.9;
      // Park the cars just past the line for the backdrop.
      this.cars.forEach((car, i) => {
        const pose = this.track.startPose(i);
        car.x = pose.x + Math.cos(pose.heading) * 60;
        car.y = pose.y + Math.sin(pose.heading) * 60;
        car.heading = pose.heading;
      });
      this.camera.x = this.player.x;
      this.camera.y = this.player.y;
      this.camera.zoom = 0.62;
    }
    // One render now so the first painted frame is already the scene,
    // then flag it ready for the screenshot tool.
    this.render();
    window.__shotReady = true;
  }
}
