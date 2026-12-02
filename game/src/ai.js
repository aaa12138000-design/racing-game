// Ember Circuit — the rival drivers: each follows the racing line with
// its own skill, brakes for corners, and rubber-bands a little so the
// field stays close for the whole race.
export class AiDriver {
  constructor(car, skill, rng) {
    this.car = car;
    this.skill = skill;
    this.rng = rng;
    // Each rival holds its own line through the corners.
    this.lineOffset = (rng() - 0.5) * 44;
    this.wobble = rng() * Math.PI * 2;
    this.cornerBrake = 0.82 + rng() * 0.12;
  }

  // Fill in the controls for this tick. `raceTime` and `playerProgress`
  // drive the rubber-band: a rival far behind gets a nudge, one far
  // ahead eases off, so the pack never strings out.
  control(dt, raceTime, playerProgress) {
    const car = this.car;
    const track = car.track;
    const speed = car.speed;
    const look = Math.round(26 + speed * 0.045);
    const aimIndex = (car.nearestIndex + look) % track.count;
    const aim = track.pointAt(aimIndex);
    // Wobble the aim point a touch so rivals do not drive in lockstep.
    const wob = Math.sin(raceTime * 0.9 + this.wobble) * 6;
    const h = track.headingAt(aimIndex);
    const ax = aim[0] + -Math.sin(h) * (this.lineOffset + wob);
    const ay = aim[1] + Math.cos(h) * (this.lineOffset + wob);
    const want = Math.atan2(ay - car.y, ax - car.x);
    let dh = want - car.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, dh * 2.4));

    // Corner speed: the sharpest bend in the stretch ahead decides how
    // early they lift — the kink rewards braking before it, not in it.
    let maxCurve = 0;
    for (let k = 30; k <= 110; k += 8) {
      maxCurve = Math.max(maxCurve, track.curve[(car.nearestIndex + k) % track.count]);
    }
    const cornerSpeed = car.tune.topSpeed * (1 - 0.55 * Math.min(1, maxCurve / 1.1));
    let target = Math.min(car.tune.topSpeed, cornerSpeed);

    // Rubber-band: within a window, rivals chase the player's progress.
    const gap = playerProgress - car.progress;
    if (gap > 500) target *= 1.06;
    else if (gap > 150) target *= 1.03;
    else if (gap < -500) target *= 0.94;
    else if (gap < -150) target *= 0.97;

    // Final lap: the field tightens and everyone finds a little more.
    if (car.lapsDone >= 2) target *= 1.04;

    const throttle = speed < target * this.skill;
    const brake = speed > target * 1.12;
    return {
      steer,
      throttle,
      brake,
      reverse: false,
      drift: false,
    };
  }
}
