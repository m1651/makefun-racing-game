// track.js — the Ember Ridge circuit: a closed loop of asphalt defined by a
// Catmull-Rom spline through hand-placed control points, sampled into a dense
// polyline. Every other module asks this file where the road is: how far a
// point is from the centreline, which way the road runs there, and where the
// start line and the lap checkpoints sit.

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;
export const ROAD_HALF_WIDTH = 46;
export const LAP_COUNT = 3;

// Control points of the circuit, clockwise, in world pixels. The loop mixes a
// long start straight, a fast downhill kink, a tight hairpin that rewards
// braking early, and a sweeping S back onto the straight.
const CONTROL_POINTS = [
  [300, 580], [185, 545], [125, 440], [150, 305], [250, 210],
  [400, 180], [520, 240], [560, 340], [680, 360], [800, 300],
  [880, 200], [1020, 190], [1130, 280], [1150, 420], [1060, 520],
  [940, 560], [840, 500], [780, 600], [640, 640], [480, 620],
];

const SAMPLES_PER_SEGMENT = 32;

// A tiny deterministic generator so the trackside decoration never moves
// between runs (screenshots must be reproducible).
export function makeSeededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleCentreline() {
  const points = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      points.push(catmullRomPoint(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  return points;
}

export class Circuit {
  constructor() {
    this.centreline = sampleCentreline();
    this.sampleCount = this.centreline.length;
    // Cumulative distance along the loop, so progress can be measured in
    // metres rather than sample indexes.
    this.cumulative = new Float64Array(this.sampleCount + 1);
    for (let i = 0; i < this.sampleCount; i++) {
      const a = this.centreline[i];
      const b = this.centreline[(i + 1) % this.sampleCount];
      this.cumulative[i + 1] = this.cumulative[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    this.totalLength = this.cumulative[this.sampleCount];
    // Checkpoints at quarter distance, so a lap only counts after the car
    // has genuinely driven the whole circuit.
    this.checkpoints = [0.25, 0.5, 0.75].map((f) => Math.floor(f * this.sampleCount));
    this.decorations = this.scatterDecorations();
  }

  // Heading of the road at a sample, in radians.
  headingAt(index) {
    const a = this.centreline[(index - 2 + this.sampleCount) % this.sampleCount];
    const b = this.centreline[(index + 2) % this.sampleCount];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  // Curvature ahead of a sample, as the heading change over a look-ahead
  // window: AI drivers brake for this, and the renderer paints it as a
  // corner arrow.
  curvatureAhead(index, lookAhead = 26) {
    const now = this.headingAt(index);
    const later = this.headingAt((index + lookAhead) % this.sampleCount);
    let turn = later - now;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    return turn;
  }

  // Nearest centreline sample to a point, plus how far off the road it is.
  // Coarse pass first (every 8th sample), then a local refine.
  nearestSample(x, y) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.sampleCount; i += 8) {
      const p = this.centreline[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    for (let k = -10; k <= 10; k++) {
      const i = (best + k + this.sampleCount) % this.sampleCount;
      const p = this.centreline[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return { index: best, distance: Math.sqrt(bestDist) };
  }

  distanceOffRoad(x, y) {
    return this.nearestSample(x, y).distance - ROAD_HALF_WIDTH;
  }

  isOffRoad(x, y) {
    return this.distanceOffRoad(x, y) > 0;
  }

  // A point on the centreline a given distance ahead of a sample, used to
  // place the cars on the starting grid and to aim the AI drivers.
  pointAhead(index, distance) {
    const target = this.cumulative[index] + distance;
    const wrapped = ((target % this.totalLength) + this.totalLength) % this.totalLength;
    let lo = 0;
    let hi = this.sampleCount;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cumulative[mid] < wrapped) lo = mid + 1;
      else hi = mid;
    }
    return this.centreline[lo % this.sampleCount];
  }

  // Trees, tyre stacks and a grandstand, placed once with a fixed seed so
  // every run of the game draws the same scenery.
  scatterDecorations() {
    const random = makeSeededRandom(20261202);
    const trees = [];
    const tyres = [];
    let guard = 0;
    while (trees.length < 46 && guard < 900) {
      guard++;
      const x = 30 + random() * (WORLD_WIDTH - 60);
      const y = 30 + random() * (WORLD_HEIGHT - 60);
      if (this.distanceOffRoad(x, y) < 34) continue;
      trees.push({ x, y, radius: 9 + random() * 9, shade: random() });
    }
    guard = 0;
    while (tyres.length < 14 && guard < 900) {
      guard++;
      const index = Math.floor(random() * this.sampleCount);
      const turn = Math.abs(this.curvatureAhead(index, 18));
      if (turn < 0.25) continue;
      const p = this.centreline[index];
      const heading = this.headingAt(index);
      const side = random() < 0.5 ? 1 : -1;
      const off = ROAD_HALF_WIDTH + 14;
      tyres.push({
        x: p[0] + Math.cos(heading + Math.PI / 2) * off * side,
        y: p[1] + Math.sin(heading + Math.PI / 2) * off * side,
      });
    }
    return { trees, tyres };
  }
}
