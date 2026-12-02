// render.js — everything the player sees, drawn on one canvas: grass and
// trackside scenery, the asphalt with its curbs and corner arrows, the
// checkered start line, the four cars with skid marks and dust, the speed
// lines, and the HUD with lap, speed, time, best lap and position. The
// whole circuit fits the screen, so one screenshot shows the entire race.

import { WORLD_WIDTH, WORLD_HEIGHT, ROAD_HALF_WIDTH, LAP_COUNT } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { RACE_PHASES, formatRaceTime, formatSpeed } from './race.js';

const HUD_HEIGHT = 0;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.skidMarks = [];
    this.dust = [];
    this.speedLines = [];
  }

  resizeToWindow() {
    const scale = Math.min(window.innerWidth / WORLD_WIDTH, window.innerHeight / WORLD_HEIGHT);
    this.canvas.width = WORLD_WIDTH;
    this.canvas.height = WORLD_HEIGHT;
    this.canvas.style.width = `${Math.floor(WORLD_WIDTH * scale)}px`;
    this.canvas.style.height = `${Math.floor(WORLD_HEIGHT * scale)}px`;
  }

  addSkidMark(mark) {
    if (!mark) return;
    this.skidMarks.push(mark);
    if (this.skidMarks.length > 420) this.skidMarks.splice(0, this.skidMarks.length - 420);
  }

  addDust(x, y) {
    this.dust.push({ x, y, born: performance.now(), radius: 3 + Math.random() * 5 });
    if (this.dust.length > 120) this.dust.splice(0, this.dust.length - 120);
  }

  clearMarks() {
    this.skidMarks = [];
    this.dust = [];
  }

  draw(race, now) {
    const ctx = this.ctx;
    this.drawGrass(ctx, race, now);
    this.drawTrack(ctx, race);
    this.drawStartLine(ctx, race);
    this.drawSkidMarks(ctx, now);
    this.drawDust(ctx, now);
    this.drawCars(ctx, race, now);
    this.drawSpeedLines(ctx, race, now);
    this.drawHud(ctx, race, now);
    if (race.phase === RACE_PHASES.TITLE) this.drawTitle(ctx, race, now);
    if (race.phase === RACE_PHASES.COUNTDOWN) this.drawCountdownLights(ctx, race, now);
    if (race.phase === RACE_PHASES.FINISHED) this.drawResults(ctx, race, now);
    if (race.message && now < race.messageUntil) this.drawMessage(ctx, race, now);
  }

  drawGrass(ctx, race, now) {
    void now;
    const gradient = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    gradient.addColorStop(0, '#3f7a3a');
    gradient.addColorStop(1, '#356b31');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    // Mown stripes across the infield, for a sense of place.
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < WORLD_HEIGHT; y += 56) {
      ctx.fillRect(0, y, WORLD_WIDTH, 28);
    }
    const { trees, tyres } = race.circuit.decorations;
    for (const tree of trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(tree.x + 3, tree.y + 4, tree.radius, tree.radius * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tree.shade > 0.5 ? '#2c5c28' : '#3a7031';
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4c8a3f';
      ctx.beginPath();
      ctx.arc(tree.x - tree.radius * 0.25, tree.y - tree.radius * 0.25, tree.radius * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const tyre of tyres) {
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(tyre.x, tyre.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(tyre.x, tyre.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grandstand in the clear grass of the bottom-right corner, facing the
    // circuit's southern loop.
    ctx.fillStyle = '#475569';
    ctx.fillRect(1000, 652, 220, 42);
    ctx.fillStyle = '#64748b';
    for (let i = 0; i < 5; i++) ctx.fillRect(1006 + i * 44, 656 + i * 2, 36, 6);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EMBER RIDGE', 1110, 644);
  }

  traceCentreline(ctx, circuit) {
    ctx.beginPath();
    const points = circuit.centreline;
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
  }

  drawTrack(ctx, race) {
    const circuit = race.circuit;
    // Red-and-white curb: a wide dashed stroke under the asphalt.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.traceCentreline(ctx, circuit);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 12;
    ctx.setLineDash([26, 26]);
    ctx.stroke();
    this.traceCentreline(ctx, circuit);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 12;
    ctx.setLineDash([26, 26]);
    ctx.lineDashOffset = 26;
    ctx.stroke();
    ctx.setLineDash([]);
    // Asphalt.
    this.traceCentreline(ctx, circuit);
    ctx.strokeStyle = '#3a3f47';
    ctx.lineWidth = ROAD_HALF_WIDTH * 2;
    ctx.stroke();
    // Centre dashes and edge lines.
    this.traceCentreline(ctx, circuit);
    ctx.strokeStyle = 'rgba(248,250,252,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
    this.traceCentreline(ctx, circuit);
    ctx.strokeStyle = 'rgba(248,250,252,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Corner arrows where the road bends hard.
    ctx.fillStyle = 'rgba(245,158,11,0.9)';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < circuit.sampleCount; i += 90) {
      const turn = circuit.curvatureAhead(i, 26);
      if (Math.abs(turn) < 0.42) continue;
      const p = circuit.centreline[i];
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(circuit.headingAt(i));
      ctx.fillText(turn > 0 ? '›' : '‹', 0, 0);
      ctx.restore();
    }
  }

  drawStartLine(ctx, race) {
    const circuit = race.circuit;
    const p = circuit.centreline[0];
    const heading = circuit.headingAt(0);
    const across = heading + Math.PI / 2;
    const square = 11.5;
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(heading);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 8; col++) {
        const dark = (row + col) % 2 === 0;
        ctx.fillStyle = dark ? '#111827' : '#f8fafc';
        ctx.fillRect(-square + row * square, -ROAD_HALF_WIDTH + col * square, square, square);
      }
    }
    ctx.restore();
    void across;
    // "START" painted on the road just past the line.
    ctx.save();
    ctx.translate(p[0] + Math.cos(heading) * 46, p[1] + Math.sin(heading) * 46);
    ctx.rotate(heading);
    ctx.fillStyle = 'rgba(248,250,252,0.9)';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('START', 0, 0);
    ctx.restore();
  }

  drawSkidMarks(ctx, now) {
    ctx.strokeStyle = 'rgba(17,24,39,0.65)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const mark of this.skidMarks) {
      const age = now - mark.born;
      if (age > 8000) continue;
      ctx.globalAlpha = 0.65 * (1 - age / 8000);
      ctx.beginPath();
      ctx.moveTo(mark.x - Math.cos(mark.angle) * 7, mark.y - Math.sin(mark.angle) * 7);
      ctx.lineTo(mark.x + Math.cos(mark.angle) * 7, mark.y + Math.sin(mark.angle) * 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawDust(ctx, now) {
    for (const puff of this.dust) {
      const age = now - puff.born;
      if (age > 900) continue;
      ctx.globalAlpha = 0.4 * (1 - age / 900);
      ctx.fillStyle = '#d6c9a8';
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.radius + age / 90, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawCars(ctx, race, now) {
    // Slowest first so the leader paints on top.
    const ordered = [...race.cars].sort((a, b) => a.totalProgress - b.totalProgress);
    for (const car of ordered) this.drawCar(ctx, car, race, now);
  }

  drawCar(ctx, car, race, now) {
    void race;
    void now;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(1, 3, CAR_LENGTH / 2 + 1, CAR_WIDTH / 2 + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: a wedge with a pointed nose, told apart by colour and number.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(CAR_LENGTH / 2, 0);
    ctx.lineTo(CAR_LENGTH / 2 - 7, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2, 0);
    ctx.lineTo(-CAR_LENGTH / 2 + 3, CAR_WIDTH / 2);
    ctx.lineTo(CAR_LENGTH / 2 - 7, CAR_WIDTH / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = car.accent;
    ctx.fillRect(-CAR_LENGTH / 2 + 4, -CAR_WIDTH / 2, 5, CAR_WIDTH);
    // Windshield and roof.
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    ctx.beginPath();
    ctx.roundRect(1, -CAR_WIDTH / 2 + 3, 9, CAR_WIDTH - 6, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(248,250,252,0.9)';
    ctx.beginPath();
    ctx.roundRect(-9, -CAR_WIDTH / 2 + 3, 7, CAR_WIDTH - 6, 3);
    ctx.fill();
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -5.5, 0.5);
    // Headlights.
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 + 2, 2, 3);
    ctx.fillRect(CAR_LENGTH / 2 - 3, CAR_WIDTH / 2 - 5, 2, 3);
    ctx.restore();
    // Player marker: a small chevron above the player's car.
    if (car.isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y - 26);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.lineTo(-7, -4);
      ctx.lineTo(7, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawSpeedLines(ctx, race, now) {
    void now;
    const player = race.player;
    const speed = Math.abs(player.speed);
    if (race.phase !== RACE_PHASES.RACING || speed < 300) return;
    const count = Math.min(10, Math.floor((speed - 300) / 14));
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < count; i++) {
      const seed = (i * 97 + Math.floor(now / 90)) % 360;
      const angle = (seed / 360) * Math.PI * 2;
      const radius = 90 + (seed % 5) * 22;
      const x = player.x + Math.cos(angle) * radius;
      const y = player.y + Math.sin(angle) * radius;
      const dir = Math.atan2(player.velocityY, player.velocityX);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(dir) * 26, y + Math.sin(dir) * 26);
      ctx.stroke();
    }
  }

  drawHud(ctx, race, now) {
    const player = race.player;
    const panel = (x, y, w, h) => {
      ctx.fillStyle = 'rgba(15,23,42,0.82)';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(248,250,252,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    const label = (x, y, text) => {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(text, x, y);
    };
    const value = (x, y, text, color = '#f8fafc', size = 26) => {
      ctx.fillStyle = color;
      ctx.font = `bold ${size}px sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(text, x, y);
    };
    // Lap counter.
    panel(16, 14, 150, 64);
    label(30, 32, 'LAP');
    value(30, 62, `${Math.min(player.lap, LAP_COUNT)} / ${LAP_COUNT}`);
    // Speed.
    panel(178, 14, 170, 64);
    label(192, 32, 'SPEED');
    value(192, 62, `${formatSpeed(player.speed)}`, '#fbbf24');
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('km/h', 292, 62);
    // Race clock and best lap.
    panel(360, 14, 250, 64);
    label(374, 32, 'TIME');
    value(374, 62, formatRaceTime(race.raceElapsed), '#f8fafc', 22);
    label(516, 32, 'BEST LAP');
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(player.bestLap === null ? '--:--.---' : formatRaceTime(player.bestLap), 516, 62);
    // Position.
    panel(622, 14, 130, 64);
    label(636, 32, 'POSITION');
    const position = race.playerPosition();
    value(636, 62, `${position} / 4`, position === 1 ? '#4ade80' : '#f8fafc');
    // Title, top right.
    ctx.fillStyle = 'rgba(15,23,42,0.82)';
    ctx.beginPath();
    ctx.roundRect(1010, 14, 254, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EMBER RIDGE GP', 1137, 42);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px sans-serif';
    ctx.fillText('3 laps  •  4 cars  •  arrows / WASD', 1137, 62);
    // Off-track warning.
    if (race.phase === RACE_PHASES.RACING && player.offRoad) {
      ctx.fillStyle = '#f97316';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOW!', 640, 108);
    }
    void now;
    void HUD_HEIGHT;
  }

  drawMessage(ctx, race, now) {
    const remaining = race.messageUntil - now;
    const alpha = Math.min(1, remaining / 400);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillText(race.message, WORLD_WIDTH / 2, 190);
    ctx.restore();
  }

  drawTitle(ctx, race, now) {
    void race;
    ctx.fillStyle = 'rgba(15,23,42,0.55)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EMBER RIDGE', WORLD_WIDTH / 2, 250);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('GRAND PRIX', WORLD_WIDTH / 2, 306);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('A 3-lap circuit race against three rivals. Brake early for the hairpin.', WORLD_WIDTH / 2, 356);
    ctx.fillText('Arrows or WASD to drive  •  Space to brake  •  hold mouse to accelerate', WORLD_WIDTH / 2, 384);
    // Start button.
    const pulse = 1 + Math.sin(now / 280) * 0.04;
    ctx.save();
    ctx.translate(WORLD_WIDTH / 2, 452);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.roundRect(-130, -30, 260, 60, 12);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('START RACE', 0, 1);
    ctx.restore();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px sans-serif';
    ctx.fillText('or press Enter', WORLD_WIDTH / 2, 512);
  }

  drawCountdownLights(ctx, race, now) {
    const lit = race.countdownLights(now);
    if (lit < 0) return;
    const y = 150;
    for (let i = 0; i < 3; i++) {
      const x = WORLD_WIDTH / 2 - 70 + i * 70;
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i < lit ? '#ef4444' : '#334155';
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.fill();
      if (i < lit) {
        ctx.fillStyle = 'rgba(239,68,68,0.35)';
        ctx.beginPath();
        ctx.arc(x, y, 28, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawResults(ctx, race, now) {
    void now;
    ctx.fillStyle = 'rgba(15,23,42,0.72)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    const standings = race.standings();
    const playerPlace = standings.indexOf(race.player) + 1;
    const panelX = 390;
    const panelY = 130;
    const panelW = 500;
    const panelH = 380;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelW, panelH, 16);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RACE FINISHED', WORLD_WIDTH / 2, panelY + 52);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`You finished ${playerPlace}${playerPlace === 1 ? 'st' : playerPlace === 2 ? 'nd' : playerPlace === 3 ? 'rd' : 'th'} of 4`, WORLD_WIDTH / 2, panelY + 88);
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'left';
    let y = panelY + 132;
    standings.forEach((car, i) => {
      const time = car.finished ? formatRaceTime(car.finishTime - race.raceStartedAt) : 'DNF';
      ctx.fillStyle = car.isPlayer ? '#fbbf24' : '#e2e8f0';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(`${i + 1}.  ${car.name}  #${car.number}`, panelX + 40, y);
      ctx.textAlign = 'right';
      ctx.fillText(time, panelX + panelW - 40, y);
      ctx.textAlign = 'left';
      y += 34;
    });
    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText(`Your best lap: ${race.player.bestLap === null ? '--:--.---' : formatRaceTime(race.player.bestLap)}`, panelX + 40, y + 12);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.roundRect(WORLD_WIDTH / 2 - 110, panelY + panelH - 66, 220, 48, 10);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RACE AGAIN (R)', WORLD_WIDTH / 2, panelY + panelH - 35);
  }
}
