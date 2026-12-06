// Keyboard and mouse across all three view scales. Held keys give a steering direction;
// one-shot presses (confirm, pause, shortcut, mode switches, mute) are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost and never counted
// twice. Pointer position is reported in field coordinates (1280x480), so clicks land on
// the world they point at.

const ACTION_CONFIRM = 1; // one-shot: confirm / launch / drill / lift off
const ACTION_PAUSE = 2; // one-shot: pause / resume
const ACTION_SHORTCUT = 4; // one-shot: relic shortcut jump
const ACTION_MODE_FLIGHT = 8; // one-shot: switch to flight
const ACTION_MODE_CHART = 16; // one-shot: switch to chart
const ACTION_MODE_SURFACE = 32; // one-shot: switch to surface / land
const ACTION_MUTE = 64; // one-shot: mute toggle

const KEY_LEFT = ['ArrowLeft', 'KeyA'];
const KEY_RIGHT = ['ArrowRight', 'KeyD'];
const KEY_UP = ['ArrowUp', 'KeyW'];
const KEY_DOWN = ['ArrowDown', 'KeyS'];
const KEY_CONFIRM = ['Space', 'Enter'];
const KEY_PAUSE = ['KeyP', 'Escape'];
const KEY_SHORTCUT = ['KeyR', 'KeyC'];
const KEY_MUTE = ['KeyM'];

/** One input controller for the whole game. Attach it to the canvas. */
class InputController {
  constructor(canvas) {
    this.canvas = canvas;
    this.left = false;
    this.right = false;
    this.up = false;
    this.down = false;
    this.actions = 0;
    this.mouse = { x: FIELD.width / 2, y: FIELD.height / 2, inside: false };
    this.click = null;
    this.drillHeld = false;
    const ctl = this;
    window.addEventListener('keydown', (event) => {
      const code = event.code;
      if (KEY_LEFT.includes(code)) ctl.left = true;
      else if (KEY_RIGHT.includes(code)) ctl.right = true;
      else if (KEY_UP.includes(code)) ctl.up = true;
      else if (KEY_DOWN.includes(code)) ctl.down = true;
      else if (KEY_CONFIRM.includes(code)) {
        if (!event.repeat) ctl.actions |= ACTION_CONFIRM;
      } else if (KEY_PAUSE.includes(code)) {
        if (!event.repeat) ctl.actions |= ACTION_PAUSE;
      } else if (KEY_SHORTCUT.includes(code)) {
        if (!event.repeat) ctl.actions |= ACTION_SHORTCUT;
      } else if (code === 'Digit1') {
        if (!event.repeat) ctl.actions |= ACTION_MODE_FLIGHT;
      } else if (code === 'Digit2') {
        if (!event.repeat) ctl.actions |= ACTION_MODE_CHART;
      } else if (code === 'Digit3') {
        if (!event.repeat) ctl.actions |= ACTION_MODE_SURFACE;
      } else if (KEY_MUTE.includes(code)) {
        if (!event.repeat) ctl.actions |= ACTION_MUTE;
      } else return;
      event.preventDefault();
    });
    window.addEventListener('keyup', (event) => {
      const code = event.code;
      if (KEY_LEFT.includes(code)) ctl.left = false;
      else if (KEY_RIGHT.includes(code)) ctl.right = false;
      else if (KEY_UP.includes(code)) ctl.up = false;
      else if (KEY_DOWN.includes(code)) ctl.down = false;
    });
    // A key released while the tab is hidden never sends keyup: let go of everything on blur.
    window.addEventListener('blur', () => {
      ctl.left = false;
      ctl.right = false;
      ctl.up = false;
      ctl.down = false;
    });
    canvas.addEventListener('pointermove', (event) => {
      const pt = ctl.toField(event.clientX, event.clientY);
      ctl.mouse.x = pt.x;
      ctl.mouse.y = pt.y;
      ctl.mouse.inside = true;
    });
    canvas.addEventListener('pointerdown', (event) => {
      const pt = ctl.toField(event.clientX, event.clientY);
      ctl.mouse.x = pt.x;
      ctl.mouse.y = pt.y;
      ctl.mouse.inside = true;
      ctl.click = { x: pt.x, y: pt.y };
      ctl.actions |= ACTION_CONFIRM;
      ctl.drillHeld = true;
    });
    window.addEventListener('pointerup', () => {
      ctl.drillHeld = false;
    });
    canvas.addEventListener('pointerleave', () => {
      ctl.mouse.inside = false;
    });
  }
  /** Convert a client point to field coordinates (the canvas letterboxes the 1280x480 field). */
  toField(clientX, clientY) {
    const box = this.canvas.getBoundingClientRect();
    const zoom = Math.min(box.width / FIELD.width, box.height / FIELD.height);
    const offX = (box.width - FIELD.width * zoom) / 2;
    const offY = (box.height - FIELD.height * zoom) / 2;
    return {
      x: (clientX - box.left - offX) / zoom,
      y: (clientY - box.top - offY) / zoom,
    };
  }
  /** Steering: -1/0/1 on each axis (left/right, up/down). */
  steer() {
    const rx = (this.right ? 1 : 0) - (this.left ? 1 : 0);
    const ry = (this.down ? 1 : 0) - (this.up ? 1 : 0);
    return { x: rx, y: ry };
  }
  /** True while the drill is held (Down key or pointer held down). */
  drilling() {
    return this.down || this.drillHeld;
  }
  /** The one-shot presses since the last call, as ACTION_* flags. */
  takeActions() {
    const queued = this.actions;
    this.actions = 0;
    return queued;
  }
  /** The last pointer click in field coordinates, or null; consuming clears it. */
  takeClick() {
    const tap = this.click;
    this.click = null;
    return tap;
  }
}
