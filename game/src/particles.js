// Ember Circuit — skid marks, dust, sparks and speed lines. All of it is
// drawn, nothing is an image, so the game ships no assets at all.
export class Particles {
  constructor() {
    this.skids = [];   // {x1,y1,x2,y2,life} rear-tyre marks, fade slowly
    this.puffs = [];   // {x,y,vx,vy,r,life,maxLife,color} dust and sparks
    this.lines = [];   // {x,y,len,life} speed streaks at the screen edge
  }

  addSkid(x1, y1, x2, y2) {
    this.skids.push({ x1, y1, x2, y2, life: 1 });
    if (this.skids.length > 420) this.skids.splice(0, this.skids.length - 420);
  }

  dust(x, y, vx, vy, color, count = 1) {
    for (let i = 0; i < count; i++) {
      this.puffs.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: vx * 0.3 + (Math.random() - 0.5) * 40,
        vy: vy * 0.3 + (Math.random() - 0.5) * 40,
        r: 3 + Math.random() * 7,
        life: 1,
        maxLife: 0.5 + Math.random() * 0.5,
        color,
      });
    }
    if (this.puffs.length > 260) this.puffs.splice(0, this.puffs.length - 260);
  }

  sparks(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 120 + Math.random() * 260;
      this.puffs.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        r: 1.5 + Math.random() * 2,
        life: 1,
        maxLife: 0.25 + Math.random() * 0.3,
        color: '#ffd76a',
      });
    }
  }

  speedLine(x, y, len) {
    this.lines.push({ x, y, len, life: 1 });
    if (this.lines.length > 40) this.lines.shift();
  }

  step(dt) {
    for (const s of this.skids) s.life -= dt * 0.12;
    this.skids = this.skids.filter((s) => s.life > 0);
    for (const p of this.puffs) {
      p.life -= dt / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-2 * dt);
      p.vy *= Math.exp(-2 * dt);
      p.r += dt * 14;
    }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const l of this.lines) l.life -= dt * 3.2;
    this.lines = this.lines.filter((l) => l.life > 0);
  }

  clear() {
    this.skids.length = 0;
    this.puffs.length = 0;
    this.lines.length = 0;
  }
}
