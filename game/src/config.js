// Ember Circuit — tuning, track shape, cars and colours.
// One place for every number a designer would tweak.
export const CONFIG = {
  canvasWidth: 1280,
  canvasHeight: 720,
  laps: 3,
  trackWidth: 120,
  // World-space control points of the circuit centreline, clockwise from
  // the start straight. A paperclip loop with a chicane on the left side.
  controlPoints: [
    [420, 1050], [950, 1230], [1550, 1180], [1980, 920], [2040, 560],
    [1860, 300], [1400, 250], [950, 320], [640, 540], [880, 640], [700, 900],
  ],
  // Sampled centreline resolution: one point per ~6 px of track.
  samplesPerSegment: 48,
  checkpoints: 8,
  // Boost pads: fractions along the lap (0..1) where a pad sits.
  boostPads: [0.18, 0.52, 0.86],
  // Car physics (world units are pixels, time is seconds).
  player: {
    accel: 430,
    brake: 760,
    reverseMax: 190,
    topSpeed: 565,
    grip: 8.5,        // how fast velocity aligns with heading (1/s)
    driftGrip: 2.6,   // grip while the handbrake is held
    steerRate: 3.6,   // rad/s at full lock, scaled by speed
    offTrackTop: 300, // top speed on grass/sand
    offTrackGrip: 4.2,
    radius: 15,
  },
  rivals: [
    { name: 'VEX',    color: '#ff5a3c', topSpeed: 545, accel: 405, skill: 0.97 },
    { name: 'NOVA',   color: '#3cc8ff', topSpeed: 532, accel: 398, skill: 0.93 },
    { name: 'JUNO',   color: '#ffd23c', topSpeed: 518, accel: 388, skill: 0.89 },
  ],
  playerColor: '#37e08b',
  // Look and feel.
  colors: {
    grassA: '#3f7a34',
    grassB: '#386e2e',
    sand: '#c9a86a',
    track: '#3c3f46',
    trackEdge: '#f2f2f2',
    kerbRed: '#d84040',
    kerbWhite: '#f5f5f5',
    startLine: '#ffffff',
    hudBg: 'rgba(12, 16, 22, 0.72)',
    hudText: '#ffffff',
    hudAccent: '#ffb03c',
  },
};
