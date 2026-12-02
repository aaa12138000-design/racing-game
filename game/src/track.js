// Ember Circuit — the track: a closed Catmull-Rom loop sampled into a
// centreline, with checkpoints, boost pads, kerbs and the queries the
// cars, the AI and the renderer need (nearest point, off-track, progress).
import { CONFIG } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    const pts = CONFIG.controlPoints;
    const n = pts.length;
    const per = CONFIG.samplesPerSegment;
    this.points = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let j = 0; j < per; j++) {
        this.points.push(catmullRom(p0, p1, p2, p3, j / per));
      }
    }
    this.count = this.points.length;
    // Cumulative distance along the loop, and heading at each sample.
    this.dist = new Array(this.count + 1).fill(0);
    this.heading = new Array(this.count).fill(0);
    for (let i = 0; i < this.count; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.count];
      this.dist[i + 1] = this.dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
    this.length = this.dist[this.count];
    // Curvature ahead: how sharply the track bends in the next stretch.
    this.curve = new Array(this.count).fill(0);
    for (let i = 0; i < this.count; i++) {
      const h0 = this.heading[i];
      const h1 = this.heading[(i + 24) % this.count];
      let d = h1 - h0;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.curve[i] = Math.abs(d);
    }
    // Checkpoint gates, evenly spaced, gate 0 is the start/finish line.
    this.checkpoints = [];
    for (let g = 0; g < CONFIG.checkpoints; g++) {
      this.checkpoints.push(Math.floor((g * this.count) / CONFIG.checkpoints));
    }
    // Boost pads as sample indices.
    this.boostPads = CONFIG.boostPads.map((f) => Math.floor(f * this.count));
    // World bounds, for the title-screen overview.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of this.points) {
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
    this.bounds = { minX, minY, maxX, maxY };
  }

  pointAt(i) {
    return this.points[((i % this.count) + this.count) % this.count];
  }

  headingAt(i) {
    return this.heading[((i % this.count) + this.count) % this.count];
  }

  distanceAt(i) {
    const j = ((i % this.count) + this.count) % this.count;
    return this.dist[j];
  }

  // Nearest centreline sample to (x, y), searching around a hint index so
  // the call stays cheap and never jumps to the far side of the loop.
  nearest(x, y, hint = 0) {
    const span = 90;
    let best = hint;
    let bestD = Infinity;
    for (let k = -span; k <= span; k++) {
      const i = ((hint + k) % this.count + this.count) % this.count;
      const p = this.points[i];
      const dx = p[0] - x;
      const dy = p[1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // Distance from the centreline, signed: positive is left of travel.
  lateral(x, y, index) {
    const p = this.points[index];
    const h = this.heading[index];
    const dx = x - p[0];
    const dy = y - p[1];
    return -dx * Math.sin(h) + dy * Math.cos(h);
  }

  isOffTrack(x, y, index) {
    return this.nearest(x, y, index).dist > CONFIG.trackWidth / 2;
  }

  // Progress along the lap in px, from the nearest sample.
  progressAt(x, y, hint) {
    const near = this.nearest(x, y, hint);
    return { index: near.index, along: this.dist[near.index], off: near.dist };
  }

  // The start/finish pose: position + heading at sample 0.
  startPose(slot) {
    // Slots are staggered on the grid: two columns behind the line.
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const back = 34 + row * 46;
    const side = (col === 0 ? -26 : 26);
    const i = ((-back / (this.length / this.count)) % this.count + this.count) % this.count;
    const idx = Math.round(i);
    const p = this.points[idx];
    const h = this.heading[idx];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    return { x: p[0] + nx * side, y: p[1] + ny * side, heading: h, index: idx };
  }
}
