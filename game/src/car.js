// car.js — the cars. One physics model drives both the player and the AI
// rivals: forward speed along the car's heading, a velocity vector that lags
// behind the heading so hard steering slides the tail out, and grip that
// falls away off the asphalt. The AI steers toward a point ahead on the
// centreline and brakes for corners, with a per-driver skill spread so the
// field stays close for a whole race.

import { ROAD_HALF_WIDTH } from './track.js';

export const CAR_LENGTH = 30;
export const CAR_WIDTH = 15;

// Speeds in world pixels per second; the HUD converts to km/h.
const TOP_SPEED = 430;
const ACCELERATION = 330;
const BRAKE_FORCE = 620;
const REVERSE_TOP_SPEED = 130;
const STEER_RATE = 2.9;

export class RaceCar {
  constructor(options) {
    this.name = options.name;
    this.color = options.color;
    this.accent = options.accent;
    this.number = options.number;
    this.isPlayer = Boolean(options.isPlayer);
    // Driving skill: top speed the driver dares to hold, and how late they
    // brake. The player is not capped; rivals are spread around the pace.
    this.skill = options.skill ?? 1;
    this.x = options.x;
    this.y = options.y;
    this.angle = options.angle;
    this.speed = 0;
    this.velocityX = 0;
    this.velocityY = 0;
    this.drifting = false;
    this.offRoad = false;
    this.sampleIndex = 0;
    this.lap = 1;
    this.checkpoint = 0;
    this.progressDistance = 0;
    this.totalProgress = 0;
    this.finished = false;
    this.finishTime = null;
    this.bestLap = null;
    this.lastLapStart = 0;
    this.skidStrength = 0;
  }

  resetToGrid(x, y, angle) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = 0;
    this.velocityX = 0;
    this.velocityY = 0;
    this.drifting = false;
    this.offRoad = false;
    this.lap = 1;
    this.checkpoint = 0;
    this.progressDistance = 0;
    this.totalProgress = 0;
    this.finished = false;
    this.finishTime = null;
    this.bestLap = null;
    this.lastLapStart = 0;
  }

  // One physics step. `drive` carries throttle (-1..1), steering (-1..1) and
  // a brake flag; `dt` is seconds. Returns nothing; the car's fields move.
  stepPhysics(drive, dt, circuit) {
    const offRoad = circuit.isOffRoad(this.x, this.y);
    this.offRoad = offRoad;
    // Grass punishes you: a lower top speed and mushy acceleration, so the
    // racing line matters and cutting a corner costs time.
    const grip = offRoad ? 0.45 : 1;
    const topSpeed = (offRoad ? TOP_SPEED * 0.52 : TOP_SPEED) * (this.isPlayer ? 1 : this.skill);
    if (drive.throttle > 0) {
      this.speed += ACCELERATION * grip * drive.throttle * dt;
    } else if (drive.throttle < 0) {
      this.speed -= BRAKE_FORCE * -drive.throttle * dt;
    }
    if (drive.brake) this.speed -= BRAKE_FORCE * dt;
    if (this.speed > topSpeed) this.speed = topSpeed;
    if (this.speed < -REVERSE_TOP_SPEED) this.speed = -REVERSE_TOP_SPEED;
    // Rolling drag, stronger on grass.
    const drag = offRoad ? 0.9 : 0.25;
    this.speed -= this.speed * drag * dt;
    if (Math.abs(this.speed) < 2 && drive.throttle === 0) this.speed = 0;

    const steerAuthority = Math.min(1, Math.abs(this.speed) / 120);
    const steer = drive.steer * STEER_RATE * steerAuthority * (this.speed < 0 ? -1 : 1);
    this.angle += steer * dt;

    // The velocity vector chases the heading: at full grip it snaps to the
    // nose, under hard steering it lags and the car slides.
    const forwardX = Math.cos(this.angle);
    const forwardY = Math.sin(this.angle);
    const forwardSpeed = this.velocityX * forwardX + this.velocityY * forwardY;
    const slide = Math.abs(this.speed) > 180 && Math.abs(drive.steer) > 0.65;
    this.drifting = slide && Math.abs(this.speed) > 200;
    const chase = this.drifting ? 3.2 : 9.5;
    const targetVx = forwardX * this.speed;
    const targetVy = forwardY * this.speed;
    this.velocityX += (targetVx - this.velocityX) * Math.min(1, chase * dt);
    this.velocityY += (targetVy - this.velocityY) * Math.min(1, chase * dt);
    this.x += this.velocityX * dt;
    this.y += this.velocityY * dt;
    this.skidStrength = this.drifting ? 1 : Math.max(0, this.skidStrength - dt * 3);
    void forwardSpeed;
  }

  // Where this car is along the race: laps completed plus distance round
  // the current lap, so positions can be ranked with one number. Progress
  // is tracked as a running distance, advanced by the wrapped change in
  // nearest sample each step, so cutting across the infield can never fake
  // a lap: only distance actually driven along the road counts.
  measureProgress(circuit) {
    const near = circuit.nearestSample(this.x, this.y);
    const previous = this.sampleIndex;
    this.sampleIndex = near.index;
    let delta = near.index - previous;
    if (delta > circuit.sampleCount / 2) delta -= circuit.sampleCount;
    if (delta < -circuit.sampleCount / 2) delta += circuit.sampleCount;
    const metresPerSample = circuit.totalLength / circuit.sampleCount;
    this.progressDistance = (this.progressDistance ?? 0) + delta * metresPerSample;
    if (this.progressDistance < 0) this.progressDistance = 0;
    this.totalProgress = (this.lap - 1) * circuit.totalLength + this.progressDistance;
    return this.totalProgress;
  }

  // Crossed the next checkpoint, or the start line with every checkpoint
  // banked? The race module calls this after each step.
  crossedCheckpoint(circuit) {
    const lapDistance = this.progressDistance ?? 0;
    if (this.checkpoint < circuit.checkpoints.length) {
      const targetDistance = circuit.cumulative[circuit.checkpoints[this.checkpoint]];
      if (lapDistance >= targetDistance) {
        this.checkpoint++;
        return 'checkpoint';
      }
      return null;
    }
    if (lapDistance >= circuit.totalLength) {
      this.progressDistance = lapDistance - circuit.totalLength;
      this.checkpoint = 0;
      this.lap++;
      return 'lap';
    }
    return null;
  }

  rememberSample() {
    this._prevSample = this.sampleIndex;
  }
}

// Steer an AI car: aim at a point ahead on the centreline, brake when the
// road ahead bends, and ease off when the car ahead is too close.
export function driveAiCar(car, circuit, carsAhead) {
  const lookAhead = 150 + Math.abs(car.speed) * 0.45;
  const aim = circuit.pointAhead(car.sampleIndex, lookAhead);
  const aimAngle = Math.atan2(aim[1] - car.y, aim[0] - car.x);
  let steerError = aimAngle - car.angle;
  while (steerError > Math.PI) steerError -= 2 * Math.PI;
  while (steerError < -Math.PI) steerError += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, steerError * 2.4));

  const bend = Math.abs(circuit.curvatureAhead(car.sampleIndex, 30));
  const cornerSpeed = bend > 0.55 ? 210 : bend > 0.3 ? 300 : TOP_SPEED;
  let throttle = car.speed < cornerSpeed * car.skill ? 1 : 0;
  let brake = false;
  if (car.speed > cornerSpeed * car.skill + 40) brake = true;
  // Do not ram the car ahead: lift off when closing in.
  for (const other of carsAhead) {
    if (other === car || other.finished) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const gap = Math.hypot(dx, dy);
    const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    if (gap < 52 && ahead > 0) {
      throttle = 0;
      if (gap < 34) brake = true;
    }
  }
  return { throttle, steer, brake };
}

export { ROAD_HALF_WIDTH };
