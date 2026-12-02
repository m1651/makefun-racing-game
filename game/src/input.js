// input.js — keyboard and mouse, kept in one place so the driving code
// never touches the DOM. Arrows and WASD drive; Space brakes; R restarts;
// the mouse starts the race, and holding the left button is an alternative
// throttle with the pointer steering left or right of screen centre.

export class InputState {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.clicked = null;
    this.pressedKeys = new Set();

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressedKeys.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = event.clientX - rect.left;
      this.mouseY = event.clientY - rect.top;
    });
    canvas.addEventListener('mousedown', (event) => {
      this.mouseDown = true;
      const rect = canvas.getBoundingClientRect();
      this.clicked = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
  }

  keyIsDown(...names) {
    return names.some((name) => this.keys.has(name));
  }

  // True once for a key pressed since the last frame; the race module calls
  // this every frame so a single press is never read twice.
  keyWasPressed(...names) {
    return names.some((name) => this.pressedKeys.has(name));
  }

  endFrame() {
    this.pressedKeys.clear();
    this.clicked = null;
  }

  // Throttle and steering for the player car, from keys first, mouse second.
  readDrive() {
    let throttle = 0;
    let steer = 0;
    let brake = false;
    if (this.keyIsDown('arrowup', 'w')) throttle += 1;
    if (this.keyIsDown('arrowdown', 's')) throttle -= 1;
    if (this.keyIsDown('arrowleft', 'a')) steer -= 1;
    if (this.keyIsDown('arrowright', 'd')) steer += 1;
    if (this.keyIsDown(' ')) brake = true;
    if (this.mouseDown && throttle === 0) {
      throttle = 1;
      const centre = 640;
      steer = Math.max(-1, Math.min(1, (this.mouseX - centre) / 260));
    }
    return { throttle, steer, brake };
  }
}
