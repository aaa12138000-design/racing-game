// Ember Circuit — keyboard and mouse. Arrow keys / WASD drive, Space is
// the handbrake, Enter starts, R restarts, M mutes, P pauses. A click
// (or tap) also starts the race from the title screen.
export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered, consumed each frame
    this.clicked = false;
    this.clickX = 0;
    this.clickY = 0;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('mousedown', (e) => {
      this.clicked = true;
      this.clickX = e.clientX;
      this.clickY = e.clientY;
    });
  }

  down(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  hit(...codes) {
    return codes.some((c) => this.pressed.has(c));
  }

  // Driving controls, read fresh every tick.
  drive() {
    const steer = (this.down('ArrowLeft', 'KeyA') ? -1 : 0) + (this.down('ArrowRight', 'KeyD') ? 1 : 0);
    return {
      steer,
      throttle: this.down('ArrowUp', 'KeyW'),
      brake: this.down('ArrowDown', 'KeyS'),
      reverse: this.down('ArrowDown', 'KeyS'),
      drift: this.down('Space'),
    };
  }

  // Clear the edge-triggered set at the end of each frame.
  endFrame() {
    this.pressed.clear();
    this.clicked = false;
  }
}
