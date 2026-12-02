// main.js — the entry point: build the race, run the frame loop, and wire
// the player's keys and clicks into it. The game starts on its title
// screen; Enter or a click on START RACE lights the countdown.

import { InputState } from './input.js';
import { Renderer } from './render.js';
import { Race, RACE_PHASES } from './race.js';
import { SoundEngine } from './sound.js';
import { applyShotScene } from './shots.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const sound = new SoundEngine();
const race = new Race(sound);
const input = new InputState(canvas);

renderer.resizeToWindow();
window.addEventListener('resize', () => renderer.resizeToWindow());

const params = new URLSearchParams(window.location.search);
const stagedShot = applyShotScene(race, renderer, params);

// A handle for automated play-testing: the page exposes the race state,
// never anything the game needs to run.
window.__emberRidge = {
  race,
  input,
  version: 'ember-ridge-1',
  state() {
    return {
      phase: race.phase,
      lap: race.player.lap,
      position: race.playerPosition(),
      speed: race.player.speed,
      elapsed: race.raceElapsed,
      finished: race.player.finished,
      bestLap: race.player.bestLap,
      standings: race.standings().map((car) => ({ name: car.name, lap: car.lap, progress: Math.round(car.totalProgress) })),
    };
  },
};

function startButtonHit(click) {
  if (!click) return false;
  const rect = canvas.getBoundingClientRect();
  const scaleX = 1280 / rect.width;
  const scaleY = 720 / rect.height;
  const x = click.x * scaleX;
  const y = click.y * scaleY;
  // Title START RACE button, and the results RACE AGAIN button.
  if (race.phase === RACE_PHASES.TITLE) return x >= 510 && x <= 770 && y >= 422 && y <= 482;
  if (race.phase === RACE_PHASES.FINISHED) return x >= 530 && x <= 750 && y >= 444 && y <= 492;
  return false;
}

let lastFrame = performance.now();

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
  lastFrame = now;

  if (!stagedShot) {
    if (race.phase === RACE_PHASES.TITLE) {
      if (input.keyWasPressed('enter') || startButtonHit(input.clicked)) {
        race.startCountdown(now);
      }
    } else if (race.phase === RACE_PHASES.FINISHED) {
      if (input.keyWasPressed('r') || startButtonHit(input.clicked)) {
        race.restart(now);
        race.startCountdown(now);
      }
    } else if (input.keyWasPressed('r')) {
      race.restart(now);
    }
  }
  if (input.keyWasPressed('m')) sound.toggle();

  const drive = input.readDrive();
  if (!race.frozen) race.update(now, dt, drive);

  // Skid marks behind a sliding car, dust behind one on the grass.
  if (!race.frozen) {
    for (const car of race.cars) {
      const mark = race.recordSkid(car);
      if (mark) renderer.addSkidMark(mark);
      if (car.offRoad && Math.abs(car.speed) > 60 && Math.random() < 0.5) {
        renderer.addDust(car.x - Math.cos(car.angle) * 12, car.y - Math.sin(car.angle) * 12);
      }
    }
  }

  renderer.draw(race, now);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
