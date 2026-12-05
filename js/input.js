'use strict';
/*
 * Input: keyboard (remappable), gamepad and on-screen touch buttons,
 * all folded into four abstract actions: left, right, fire, pause.
 */
(function (NS) {
  class Input {
    constructor() {
      this.down = new Set();
      this.pressed = new Set();
      this.keys = NS.defaultKeys();
      this.touch = { left: false, right: false, fire: false, pause: false };
      this.touchPressed = new Set();
      this.pad = { left: false, right: false, fire: false, pause: false };
      this.padPressed = new Set();
      this.capture = null;
      this.blockDefaults = false;

      window.addEventListener('keydown', e => this.onKeyDown(e), true);
      window.addEventListener('keyup', e => this.onKeyUp(e), true);
      window.addEventListener('blur', () => this.reset());
    }

    setBindings(keys) { this.keys = keys; }

    /** Next key pressed is handed to cb instead of the game (for remapping). */
    captureNext(cb) { this.capture = cb; }
    cancelCapture() { this.capture = null; }

    isBound(code) {
      return NS.ACTIONS.some(a => this.keys[a.id].indexOf(code) !== -1);
    }

    onKeyDown(e) {
      if (this.capture) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const cb = this.capture;
        this.capture = null;
        cb(e.code);
        return;
      }
      const tag = e.target && e.target.tagName;
      const typing = tag === 'INPUT' && e.target.type === 'text';
      if (typing) return;
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      if (this.blockDefaults && this.isBound(e.code)) e.preventDefault();
    }

    onKeyUp(e) {
      this.down.delete(e.code);
    }

    reset() {
      this.down.clear();
      this.pressed.clear();
      for (const k in this.touch) this.touch[k] = false;
    }

    setTouch(action, state) {
      if (state && !this.touch[action]) this.touchPressed.add(action);
      this.touch[action] = state;
    }

    actionDown(a) {
      const k = this.keys[a];
      return (k[0] && this.down.has(k[0])) || (k[1] && this.down.has(k[1])) || this.touch[a] || this.pad[a];
    }

    actionPressed(a) {
      const k = this.keys[a];
      return (k[0] && this.pressed.has(k[0])) || (k[1] && this.pressed.has(k[1])) ||
        this.touchPressed.has(a) || this.padPressed.has(a);
    }

    pollGamepad() {
      this.padPressed.clear();
      const list = navigator.getGamepads ? navigator.getGamepads() : [];
      const pads = [];
      for (const p of list) { if (p && p.connected) pads.push(p); }
      const prev = this.pad;
      const now = {};
      for (const a of NS.ACTIONS) now[a.id] = false;
      pads.slice(0, 2).forEach((gp, i) => {
        const b = n => !!(gp.buttons[n] && gp.buttons[n].pressed);
        const ax = gp.axes[0] || 0;
        const sfx = i === 0 ? '' : '2';
        now['left' + sfx] = now['left' + sfx] || ax < -0.4 || b(14);
        now['right' + sfx] = now['right' + sfx] || ax > 0.4 || b(15);
        now['fire' + sfx] = now['fire' + sfx] || b(0) || b(1) || b(7) || b(5);
        now.pause = now.pause || b(9);
        now.freeze = now.freeze || b(3) || b(4);
        now.bomb = now.bomb || b(2) || b(6);
      });
      for (const k in now) if (now[k] && !prev[k]) this.padPressed.add(k);
      this.pad = now;
    }

    endFrame() {
      this.pressed.clear();
      this.touchPressed.clear();
    }
  }

  NS.Input = Input;
})(window.NS);
