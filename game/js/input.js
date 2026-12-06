// Keyboard and mouse across all three view scales. Held keys give a steering
// direction; one-shot presses (confirm, pause, shortcut, mode switches, mute) are
// queued as bit flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice. Pointer position is reported in field
// coordinates (1280x480), so clicks land on the world they point at.

const ACT_OK = 1;
const ACT_PAUSE = 2;
const ACT_JUMP = 4;
const ACT_FLY = 8;
const ACT_MAP = 16;
const ACT_LAND = 32;
const ACT_MUTE = 64;

const KEYS_LEFT = ['ArrowLeft', 'KeyA'];
const KEYS_RIGHT = ['ArrowRight', 'KeyD'];
const KEYS_UP = ['ArrowUp', 'KeyW'];
const KEYS_DOWN = ['ArrowDown', 'KeyS'];
const KEYS_OK = ['Space', 'Enter'];
const KEYS_PAUSE = ['KeyP', 'Escape'];
const KEYS_JUMP = ['KeyR', 'KeyC'];
const KEYS_MUTE = ['KeyM'];

/** One input controller for the whole game. Attach it to the canvas. */
class ControlPad {
  constructor(canvas) {
    this.canvas = canvas;
    this.left = false;
    this.right = false;
    this.up = false;
    this.down = false;
    this.queued = 0;
    this.mouse = { px: PLAYFIELD.width / 2, py: PLAYFIELD.height / 2, within: false };
    this.click = null;
    this.drillDown = false;
    const pad = this;
    window.addEventListener('keydown', (event) => {
      if (KEYS_LEFT.includes(event.code)) pad.left = true;
      else if (KEYS_RIGHT.includes(event.code)) pad.right = true;
      else if (KEYS_UP.includes(event.code)) pad.up = true;
      else if (KEYS_DOWN.includes(event.code)) pad.down = true;
      else if (KEYS_OK.includes(event.code)) {
        if (!event.repeat) pad.queued |= ACT_OK;
      } else if (KEYS_PAUSE.includes(event.code)) {
        if (!event.repeat) pad.queued |= ACT_PAUSE;
      } else if (KEYS_JUMP.includes(event.code)) {
        if (!event.repeat) pad.queued |= ACT_JUMP;
      } else if (event.code === 'Digit1') {
        if (!event.repeat) pad.queued |= ACT_FLY;
      } else if (event.code === 'Digit2') {
        if (!event.repeat) pad.queued |= ACT_MAP;
      } else if (event.code === 'Digit3') {
        if (!event.repeat) pad.queued |= ACT_LAND;
      } else if (KEYS_MUTE.includes(event.code)) {
        if (!event.repeat) pad.queued |= ACT_MUTE;
      } else return;
      event.preventDefault();
    });
    window.addEventListener('keyup', (event) => {
      if (KEYS_LEFT.includes(event.code)) pad.left = false;
      else if (KEYS_RIGHT.includes(event.code)) pad.right = false;
      else if (KEYS_UP.includes(event.code)) pad.up = false;
      else if (KEYS_DOWN.includes(event.code)) pad.down = false;
    });
    // A key released while the tab is hidden never sends keyup: let go of everything on blur.
    window.addEventListener('blur', () => {
      pad.left = false;
      pad.right = false;
      pad.up = false;
      pad.down = false;
    });
    canvas.addEventListener('pointermove', (event) => {
      const p = pad.toWorld(event.clientX, event.clientY);
      pad.mouse.px = p.x;
      pad.mouse.py = p.y;
      pad.mouse.within = true;
    });
    canvas.addEventListener('pointerdown', (event) => {
      const p = pad.toWorld(event.clientX, event.clientY);
      pad.mouse.px = p.x;
      pad.mouse.py = p.y;
      pad.mouse.within = true;
      pad.click = { x: p.x, y: p.y };
      pad.queued |= ACT_OK;
      pad.drillDown = true;
    });
    window.addEventListener('pointerup', () => {
      pad.drillDown = false;
    });
    canvas.addEventListener('pointerleave', () => {
      pad.mouse.within = false;
    });
  }
  /** Convert a client point to field coordinates (the canvas letterboxes the 1280x480 field). */
  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / PLAYFIELD.width, rect.height / PLAYFIELD.height);
    const ox = (rect.width - PLAYFIELD.width * scale) / 2;
    const oy = (rect.height - PLAYFIELD.height * scale) / 2;
    return {
      x: (clientX - rect.left - ox) / scale,
      y: (clientY - rect.top - oy) / scale,
    };
  }
  /** Steering: -1/0/1 on each axis (left/right, up/down). */
  direction() {
    return {
      x: (this.right ? 1 : 0) - (this.left ? 1 : 0),
      y: (this.down ? 1 : 0) - (this.up ? 1 : 0),
    };
  }
  /** True while the drill is held (Down key or pointer held down). */
  isDrilling() {
    return this.down || this.drillDown;
  }
  /** The one-shot presses since the last call, as ACT_* flags. */
  takeQueued() {
    const taken = this.queued;
    this.queued = 0;
    return taken;
  }
  /** The last pointer click in field coordinates, or null; consuming clears it. */
  takeTap() {
    const c = this.click;
    this.click = null;
    return c;
  }
}
