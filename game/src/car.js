// Ember Circuit — one car: arcade physics with grip, drift, off-track
// drag and boost. The same step drives the player and the rivals; the
// only difference is who fills in the controls each tick.
import { CONFIG } from './config.js';

export class Car {
  constructor(track, pose, tune, color, name) {
    this.track = track;
    this.x = pose.x;
    this.y = pose.y;
    this.heading = pose.heading;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.tune = tune;
    this.color = color;
    this.name = name;
    this.nearestIndex = pose.index;
    this.along = track.distanceAt(pose.index);
    this.offTrack = false;
    this.lap = 0;
    this.nextCheckpoint = 1; // gate 0 (start/finish) is behind us at the gun
    this.lapsDone = 0;
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.lapStart = 0;
    this.drifting = false;
    this.boostTimer = 0;
    this.boostCooldown = 0;
    this.skid = 0; // 0..1, how hard the tyres are sliding right now
    this.spin = 0; // brief loss of control after a hard shunt
    this.boostPadCooldown = 0;
  }

  get progress() {
    return this.lapsDone * this.track.length + this.along;
  }

  step(dt, ctrl, raceTime) {
    const t = this.tune;
    const off = this.offTrack;
    const top = off ? t.offTrackTop : t.topSpeed;
    const grip = this.drifting ? t.driftGrip : (off ? t.offTrackGrip : t.grip);

    // Steering: full lock only bites at speed; at a standstill the car
    // barely turns, at top speed the lock softens so it stays drivable.
    const spd = Math.hypot(this.vx, this.vy);
    const speedFactor = Math.min(1, spd / 140) * (1 - Math.min(0.45, spd / (top * 2.2)));
    const steer = ctrl.steer * t.steerRate * speedFactor * (ctrl.reverse ? -1 : 1);
    if (this.spin > 0) {
      this.spin -= dt;
      this.heading += this.spin * 6 * dt * (this.spin > 0.2 ? 1 : -1);
    } else {
      this.heading += steer * dt * (this.drifting ? 1.35 : 1);
    }

    // Throttle / brake / reverse.
    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    const forward = this.vx * fx + this.vy * fy;
    if (ctrl.throttle) {
      const a = t.accel * (off ? 0.55 : 1) * (this.boostTimer > 0 ? 1.5 : 1);
      this.vx += fx * a * dt;
      this.vy += fy * a * dt;
    }
    if (ctrl.brake) {
      if (forward > 30) {
        this.vx -= fx * t.brake * dt;
        this.vy -= fy * t.brake * dt;
      } else {
        // Rolling back: reverse up to reverseMax.
        this.vx -= fx * t.accel * 0.6 * dt;
        this.vy -= fy * t.accel * 0.6 * dt;
        const back = -(this.vx * fx + this.vy * fy);
        if (back > t.reverseMax) {
          const s = t.reverseMax / back;
          const dot = this.vx * fx + this.vy * fy;
          this.vx = fx * dot * s + (this.vx - fx * dot);
          this.vy = fy * dot * s + (this.vy - fy * dot);
        }
      }
    }

    // Boost: a pad hit or a held boost adds speed and grip for a moment.
    if (this.boostTimer > 0) {
      this.boostTimer -= dt;
      this.vx += fx * 320 * dt;
      this.vy += fy * 320 * dt;
    }
    if (this.boostCooldown > 0) this.boostCooldown -= dt;
    if (this.boostPadCooldown > 0) this.boostPadCooldown -= dt;

    // Grip: velocity eases toward the heading direction. Drifting keeps
    // the slide alive, which is how the car corners sideways.
    const targetVx = fx * forward;
    const targetVy = fy * forward;
    const k = 1 - Math.exp(-grip * dt);
    this.vx += (targetVx - this.vx) * k;
    this.vy += (targetVy - this.vy) * k;

    // Drag + top speed cap.
    const drag = off ? 0.55 : 0.22;
    this.vx *= Math.exp(-drag * dt);
    this.vy *= Math.exp(-drag * dt);
    const sp2 = Math.hypot(this.vx, this.vy);
    const cap = this.boostTimer > 0 ? top * 1.35 : top;
    if (sp2 > cap) {
      this.vx *= cap / sp2;
      this.vy *= cap / sp2;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.speed = Math.hypot(this.vx, this.vy);

    // Where are we on the track?
    const near = this.track.nearest(this.x, this.y, this.nearestIndex);
    this.nearestIndex = near.index;
    this.offTrack = near.dist > CONFIG.trackWidth / 2;
    const prevAlong = this.along;
    this.along = this.track.distanceAt(near.index);
    // Crossing the start line forward counts only after every checkpoint.
    // A finished car keeps rolling but stops counting laps.
    if (!this.finished && prevAlong > this.track.length * 0.92 && this.along < this.track.length * 0.08) {
      if (this.nextCheckpoint === 0) {
        this.lapsDone++;
        this.lapTimes.push(raceTime - this.lapStart);
        this.lapStart = raceTime;
        if (this.lapsDone >= CONFIG.laps) {
          this.finished = true;
          this.finishTime = raceTime;
        }
      }
      this.nextCheckpoint = 1;
    }
    // Checkpoints must be passed in order, travelling forward along the
    // track; cutting the track never counts, and neither does being
    // shunted backwards through a gate (a spun car can otherwise collect
    // every gate while driving the wrong way round the loop).
    // Gate 0 is the start line itself: it only counts on the crossing above.
    const gate = this.track.checkpoints[this.nextCheckpoint];
    if (gate !== undefined && this.nextCheckpoint !== 0) {
      const d = Math.abs(near.index - gate);
      const wrapped = Math.min(d, this.track.count - d);
      const h = this.track.headingAt(near.index);
      const forwardSpeed = this.vx * Math.cos(h) + this.vy * Math.sin(h);
      if (wrapped < 14 && near.dist < CONFIG.trackWidth * 0.75 && forwardSpeed > 10) {
        this.nextCheckpoint = (this.nextCheckpoint + 1) % CONFIG.checkpoints;
      }
    }

    // Skid amount: sideways velocity while moving fast, or handbrake.
    const lateral = Math.abs(-this.vx * Math.sin(this.heading) + this.vy * Math.cos(this.heading));
    const targetSkid = this.drifting ? 1 : Math.min(1, lateral / 260);
    this.skid += (targetSkid - this.skid) * Math.min(1, dt * 8);
  }

  // A boost pad under the car: one hit per pass.
  tryBoostPad() {
    if (this.boostPadCooldown > 0) return false;
    for (const pad of this.track.boostPads) {
      const d = Math.abs(this.nearestIndex - pad);
      const wrapped = Math.min(d, this.track.count - d);
      if (wrapped < 8 && !this.offTrack) {
        this.boostTimer = 1.1;
        this.boostPadCooldown = 2.5;
        return true;
      }
    }
    return false;
  }

  reset(pose) {
    this.x = pose.x; this.y = pose.y; this.heading = pose.heading;
    this.vx = 0; this.vy = 0; this.speed = 0;
    this.nearestIndex = pose.index;
    this.along = this.track.distanceAt(pose.index);
    this.lap = 0; this.nextCheckpoint = 1; this.lapsDone = 0;
    this.finished = false; this.finishTime = null;
    this.lapTimes = []; this.lapStart = 0;
    this.boostTimer = 0; this.spin = 0; this.skid = 0;
  }
}
