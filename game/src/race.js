// race.js — the race itself: title screen, starting lights, three laps
// against three rivals, lap times, positions and the finish. It owns the
// clock and the standings; car.js owns the driving, render.js owns the
// drawing.

import { Circuit, LAP_COUNT } from './track.js';
import { RaceCar, driveAiCar } from './car.js';

export const RACE_PHASES = {
  TITLE: 'title',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

const RIVALS = [
  { name: 'Comet', color: '#19b5a6', accent: '#0d7a70', number: 7, skill: 0.94 },
  { name: 'Nova', color: '#8b5cf6', accent: '#5b34b8', number: 12, skill: 0.90 },
  { name: 'Blaze', color: '#ef4444', accent: '#991b1b', number: 23, skill: 0.86 },
];

export function formatRaceTime(milliseconds) {
  const total = Math.max(0, Math.floor(milliseconds));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function formatSpeed(pixelsPerSecond) {
  // One world pixel is about a tenth of a metre at this scale.
  return Math.round(Math.abs(pixelsPerSecond) * 0.36);
}

export class Race {
  constructor(sound) {
    this.sound = sound;
    this.circuit = new Circuit();
    this.phase = RACE_PHASES.TITLE;
    this.cars = [];
    this.countdownStartedAt = 0;
    this.countdownStep = 0;
    this.raceStartedAt = 0;
    this.raceElapsed = 0;
    this.finishOrder = [];
    this.lastLapFlash = 0;
    this.message = '';
    this.messageUntil = 0;
    // Staged screenshot scenes freeze the simulation so the frame the
    // camera catches is exactly the one the scene describes.
    this.frozen = false;
    this.buildGrid();
  }

  buildGrid() {
    const circuit = this.circuit;
    const startHeading = circuit.headingAt(0);
    // Grid slots: two columns behind the start line, player at the back so
    // the race is a chase from the first corner.
    const slots = [
      { name: 'You', color: '#f59e0b', accent: '#92400e', number: 1, skill: 1, isPlayer: true },
      ...RIVALS,
    ];
    this.cars = slots.map((spec, i) => {
      const row = Math.floor(i / 2);
      const column = i % 2;
      const back = 34 + row * 46;
      const side = column === 0 ? -26 : 26;
      const ahead = circuit.pointAhead(0, -back);
      const x = ahead[0] + Math.cos(startHeading + Math.PI / 2) * side;
      const y = ahead[1] + Math.sin(startHeading + Math.PI / 2) * side;
      const car = new RaceCar({ ...spec, x, y, angle: startHeading });
      car.sampleIndex = 0;
      return car;
    });
    this.player = this.cars[0];
    this.finishOrder = [];
  }

  startCountdown(now) {
    this.phase = RACE_PHASES.COUNTDOWN;
    this.countdownStartedAt = now;
    this.countdownStep = 0;
    this.raceElapsed = 0;
    for (const car of this.cars) {
      car.lastLapStart = 0;
    }
    this.sound.ensureContext();
    this.sound.countdownBeep(false);
  }

  startRace(now) {
    this.phase = RACE_PHASES.RACING;
    this.raceStartedAt = now;
    for (const car of this.cars) {
      car.lastLapStart = 0;
    }
    this.sound.countdownBeep(true);
    this.showMessage('GO!', 1200);
  }

  restart(now) {
    this.buildGrid();
    this.phase = RACE_PHASES.TITLE;
    this.raceElapsed = 0;
    this.lastLapFlash = 0;
    void now;
  }

  showMessage(text, durationMs) {
    this.message = text;
    this.messageUntil = performance.now() + durationMs;
  }

  // The lights: three reds, one a second, then green. Returns the light
  // count lit, or -1 once the race is under way.
  countdownLights(now) {
    if (this.phase !== RACE_PHASES.COUNTDOWN) return -1;
    const elapsed = now - this.countdownStartedAt;
    const step = Math.floor(elapsed / 850);
    if (step !== this.countdownStep) {
      this.countdownStep = step;
      if (step < 3) this.sound.countdownBeep(false);
    }
    if (step >= 3) {
      this.startRace(now);
      return -1;
    }
    return step + 1;
  }

  update(now, dt, drive) {
    if (this.phase === RACE_PHASES.COUNTDOWN) {
      this.countdownLights(now);
      return;
    }
    if (this.phase !== RACE_PHASES.RACING) return;
    this.raceElapsed = now - this.raceStartedAt;

    for (const car of this.cars) {
      const input = car.isPlayer ? drive : driveAiCar(car, this.circuit, this.cars);
      car.stepPhysics(input, dt, this.circuit);
      car.measureProgress(this.circuit);
      const event = car.crossedCheckpoint(this.circuit);
      if (event === 'lap') this.onLapCompleted(car, now);
      if (event === 'checkpoint' && car.isPlayer) this.showMessage('CHECKPOINT', 700);
    }
    this.updatePositions();
    this.sound.updateEngine(this.player.speed, true);

    // The race ends for the player at the line; rivals keep driving until
    // they finish, then the results screen opens.
    if (this.player.finished && this.finishOrder.length >= this.cars.length) {
      this.phase = RACE_PHASES.FINISHED;
      this.sound.updateEngine(0, false);
    } else if (this.player.finished && now - this.player.finishTime > 6000) {
      this.phase = RACE_PHASES.FINISHED;
      this.sound.updateEngine(0, false);
    }
  }

  onLapCompleted(car, now) {
    const lapTime = now - this.raceStartedAt - car.lastLapStart;
    car.lastLapStart = now - this.raceStartedAt;
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    if (car.lap > LAP_COUNT) {
      car.finished = true;
      car.finishTime = now;
      this.finishOrder.push(car);
      if (car.isPlayer) {
        this.showMessage(`FINISH — ${formatRaceTime(this.raceElapsed)}`, 4000);
        this.sound.lapChime();
      }
      return;
    }
    if (car.isPlayer) {
      this.lastLapFlash = now;
      this.showMessage(`LAP ${car.lap} — ${formatRaceTime(lapTime)}`, 1800);
      this.sound.lapChime();
    }
  }

  updatePositions() {
    const ranked = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    ranked.forEach((car, i) => {
      car.position = i + 1;
    });
  }

  playerPosition() {
    return this.player.position ?? 4;
  }

  standings() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
  }

  // Skid marks and dust live here so the renderer only draws them.
  recordSkid(car) {
    if (!car.drifting) return null;
    const rearX = car.x - Math.cos(car.angle) * 13;
    const rearY = car.y - Math.sin(car.angle) * 13;
    return { x: rearX, y: rearY, angle: car.angle, born: performance.now() };
  }
}
