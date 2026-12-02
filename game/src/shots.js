// shots.js — deterministic scenes for the screenshots. A `?shot=` query
// puts the race into a fixed, staged state so each screenshot is a real
// render of the game's own code, taken the same way every run:
//   ?shot=start   the grid at the lights, HUD on, finish line in view
//   ?shot=race    mid-race on lap 2, the field spread through the S-bends
//   ?shot=drift   the player sliding through the hairpin, skid marks behind
//   ?shot=finish  the results panel after three laps
// With no query the game opens on its title screen, as a player sees it.

import { RACE_PHASES, formatRaceTime } from './race.js';

export function applyShotScene(race, renderer, params) {
  const shot = params.get('shot');
  if (!shot) return false;
  const circuit = race.circuit;
  const now = performance.now();

  if (shot === 'start') {
    race.phase = RACE_PHASES.COUNTDOWN;
    race.countdownStartedAt = now - 3 * 850;
    race.countdownStep = 3;
    race.startRace(now);
    // Nudge the field a car-length past the line so the chequered line,
    // the HUD and all four cars read in one frame, then freeze the scene
    // with the cars rolling at launch speed.
    for (const car of race.cars) {
      car.stepPhysics({ throttle: 1, steer: 0, brake: false }, 0.25, circuit);
      car.measureProgress(circuit);
      car.speed = 150;
      car.velocityX = Math.cos(car.angle) * 150;
      car.velocityY = Math.sin(car.angle) * 150;
    }
    race.frozen = true;
    return true;
  }

  if (shot === 'race') {
    race.phase = RACE_PHASES.RACING;
    race.raceStartedAt = now - 48200;
    race.raceElapsed = 48200;
    // Stage the field through the S-bends on lap 2: the player mid-pack,
    // chasing the leader, speed up.
    const placements = [
      { progress: 0.62, speed: 385, offset: 0 },
      { progress: 0.66, speed: 372, offset: -18 },
      { progress: 0.58, speed: 358, offset: 20 },
      { progress: 0.55, speed: 340, offset: -10 },
    ];
    race.cars.forEach((car, i) => {
      const place = placements[i];
      const index = Math.floor(place.progress * circuit.sampleCount) % circuit.sampleCount;
      const p = circuit.centreline[index];
      const heading = circuit.headingAt(index);
      car.x = p[0] + Math.cos(heading + Math.PI / 2) * place.offset;
      car.y = p[1] + Math.sin(heading + Math.PI / 2) * place.offset;
      car.angle = heading;
      car.speed = place.speed;
      car.velocityX = Math.cos(heading) * place.speed;
      car.velocityY = Math.sin(heading) * place.speed;
      car.sampleIndex = index;
      car.progressDistance = circuit.cumulative[index];
      car.lap = 2;
      car.checkpoint = 3;
      car.totalProgress = circuit.totalLength + circuit.cumulative[index];
      car.lastLapStart = 0;
      car.bestLap = 61234;
    });
    race.updatePositions();
    race.frozen = true;
    return true;
  }

  if (shot === 'drift') {
    race.phase = RACE_PHASES.RACING;
    race.raceStartedAt = now - 31200;
    race.raceElapsed = 31200;
    // The hairpin: find the sharpest bend and put the player sliding
    // through it, rivals close behind, with a trail of skid marks.
    let hairpin = 0;
    let sharpest = 0;
    for (let i = 0; i < circuit.sampleCount; i++) {
      const bend = Math.abs(circuit.curvatureAhead(i, 26));
      if (bend > sharpest) {
        sharpest = bend;
        hairpin = i;
      }
    }
    const heading = circuit.headingAt(hairpin);
    const p = circuit.centreline[hairpin];
    const player = race.player;
    player.x = p[0];
    player.y = p[1];
    player.angle = heading + 0.5;
    player.speed = 300;
    player.velocityX = Math.cos(heading) * 300;
    player.velocityY = Math.sin(heading) * 300;
    player.drifting = true;
    player.sampleIndex = hairpin;
    player.progressDistance = circuit.cumulative[hairpin];
    player.lap = 1;
    player.checkpoint = 1;
    player.totalProgress = circuit.cumulative[hairpin];
    player.bestLap = 58900;
    for (let k = 1; k <= 20; k++) {
      const behind = circuit.pointAhead(hairpin, -k * 9);
      renderer.addSkidMark({
        x: behind[0] + (k % 2 === 0 ? 7 : -7),
        y: behind[1] + (k % 2 === 0 ? -5 : 6),
        angle: circuit.headingAt((hairpin - k + circuit.sampleCount) % circuit.sampleCount),
        born: now - k * 40,
      });
    }
    race.cars.slice(1).forEach((car, i) => {
      const index = (hairpin - 55 - i * 42 + circuit.sampleCount * 2) % circuit.sampleCount;
      const point = circuit.centreline[index];
      const carHeading = circuit.headingAt(index);
      car.x = point[0];
      car.y = point[1];
      car.angle = carHeading;
      car.speed = 280 - i * 12;
      car.velocityX = Math.cos(carHeading) * car.speed;
      car.velocityY = Math.sin(carHeading) * car.speed;
      car.sampleIndex = index;
      car.progressDistance = circuit.cumulative[index];
      car.lap = 1;
      car.checkpoint = 1;
      car.totalProgress = circuit.cumulative[index];
    });
    race.updatePositions();
    race.frozen = true;
    return true;
  }

  if (shot === 'finish') {
    race.phase = RACE_PHASES.FINISHED;
    race.raceStartedAt = now - 184500;
    race.raceElapsed = 184500;
    const finishTimes = [184500, 186120, 189340, 192080];
    const order = [race.cars[1], race.cars[0], race.cars[2], race.cars[3]];
    order.forEach((car, i) => {
      car.finished = true;
      car.finishTime = race.raceStartedAt + finishTimes[i];
      car.bestLap = 58400 + i * 1400;
      car.lap = 4;
    });
    race.finishOrder = [...order];
    race.updatePositions();
    race.standings();
    race.showMessage('', 0);
    race.frozen = true;
    void formatRaceTime;
    return true;
  }

  return false;
}
