'use strict';
/*
 * Procedural sound engine built on the Web Audio API.
 * No audio files: every effect is synthesized at runtime.
 */
(function (NS) {
  // Overall loudness. Earlier builds peaked around 2% of full scale, which is
  // close to inaudible on phone speakers.
  const MASTER_BOOST = 1.0;
  const SFX_BOOST = 4.0;

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuf = null;
      this.sfxOn = true;
      this.musicOn = true;
      this.volume = 0.6;
      this.marchIdx = 0;
      this.ufoFlip = false;
    }

    configure(settings) {
      this.sfxOn = !!settings.sound;
      this.musicOn = !!settings.music;
      this.volume = settings.volume;
      if (this.master) this.master.gain.setValueAtTime(this.volume * MASTER_BOOST, this.ctx.currentTime);
    }

    /**
     * Must be called from a user gesture before audio can play. It is safe to
     * call on every tap or key press: it only does work while audio is locked.
     */
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) {
          try { this.ctx = new AC(); } catch (e2) { this.ctx = null; return; }
        }
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume * MASTER_BOOST;
        // A compressor keeps loud moments (explosions) from clipping now that
        // everything is mixed loud enough for phone speakers.
        this.limiter = this.ctx.createDynamicsCompressor();
        this.limiter.threshold.value = -10;
        this.limiter.knee.value = 6;
        this.limiter.ratio.value = 12;
        this.limiter.attack.value = 0.003;
        this.limiter.release.value = 0.15;
        this.master.connect(this.limiter);
        this.limiter.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 1.0);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      // iPhones mute Web Audio when the ring/silent switch is on, unless the
      // page asks for "playback" audio like a music or video app.
      if (navigator.audioSession) {
        try { if (navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
      } else if (SoundEngine.isIOS()) {
        this.startKeepAlive();
      }
      if (this.ctx.state !== 'running') {
        try {
          const p = this.ctx.resume();
          if (p && p.catch) p.catch(() => {});
        } catch (e) { /* ignore */ }
      }
      if (!this.primed) {
        // Playing a silent buffer inside the gesture fully unlocks older iOS Safari.
        try {
          const b = this.ctx.createBuffer(1, 1, 22050);
          const src = this.ctx.createBufferSource();
          src.buffer = b;
          src.connect(this.ctx.destination);
          src.start(0);
          this.primed = true;
        } catch (e) { /* ignore */ }
      }
    }

    /** Older iOS: a looping silent <audio> element moves the page into the media category. */
    startKeepAlive() {
      if (!this.keepAlive) {
        const el = document.createElement('audio');
        el.setAttribute('playsinline', '');
        el.setAttribute('x-webkit-airplay', 'deny');
        el.loop = true;
        el.preload = 'auto';
        el.src = SoundEngine.silentWavUrl();
        this.keepAlive = el;
      }
      if (this.keepAlive.paused) {
        const p = this.keepAlive.play();
        if (p && p.catch) p.catch(() => {});
      }
    }

    suspend() {
      if (this.keepAlive && !this.keepAlive.paused) this.keepAlive.pause();
    }

    static isIOS() {
      const ua = navigator.userAgent || '';
      return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    static silentWavUrl() {
      const rate = 8000, n = 4000;
      const buf = new ArrayBuffer(44 + n);
      const v = new DataView(buf);
      const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
      str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
      str(36, 'data'); v.setUint32(40, n, true);
      for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
      return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    }

    ok(music) {
      if (!this.ctx || this.volume <= 0) return false;
      return music ? this.musicOn : this.sfxOn;
    }

    tone(o, music) {
      if (!this.ok(music)) return;
      const c = this.ctx;
      const t = c.currentTime + (o.delay || 0);
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(o.freq, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t + o.dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime((o.vol || 0.2) * SFX_BOOST, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + o.dur + 0.03);
    }

    noise(o) {
      if (!this.ok(false)) return;
      const c = this.ctx;
      const t = c.currentTime + (o.delay || 0);
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(o.freq || 2000, t);
      if (o.to) filter.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + o.dur);
      const g = c.createGain();
      g.gain.setValueAtTime((o.vol || 0.3) * SFX_BOOST, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(t, Math.random() * 0.5);
      src.stop(t + o.dur + 0.03);
    }

    shoot() { this.tone({ freq: 1100, to: 260, dur: 0.11, type: 'square', vol: 0.072 }); }
    alienShoot() { this.tone({ freq: 340, to: 140, dur: 0.14, type: 'sawtooth', vol: 0.045 }); }
    alienDie() {
      this.noise({ dur: 0.18, freq: 3200, to: 300, vol: 0.22 });
      this.tone({ freq: 560, to: 90, dur: 0.14, type: 'triangle', vol: 0.1 });
    }
    playerDie() {
      this.noise({ dur: 1.0, freq: 2000, to: 60, vol: 0.45 });
      this.tone({ freq: 420, to: 35, dur: 0.95, type: 'sawtooth', vol: 0.14 });
    }
    shieldHit() { this.noise({ dur: 0.06, freq: 1400, to: 400, vol: 0.08 }); }
    bulletClash() { this.tone({ freq: 1500, to: 700, dur: 0.06, type: 'square', vol: 0.06 }); }
    deflect() { this.tone({ freq: 300, to: 1200, dur: 0.2, type: 'sine', vol: 0.18 }); }
    powerup() {
      [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.09, type: 'square', vol: 0.08, delay: i * 0.06 }));
    }
    extraLife() {
      [784, 988, 1175, 1568, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.08, type: 'triangle', vol: 0.15, delay: i * 0.07 }));
    }
    bomb() {
      this.noise({ dur: 1.2, freq: 900, to: 40, vol: 0.5 });
      this.tone({ freq: 160, to: 30, dur: 1.0, type: 'sine', vol: 0.3 });
    }
    ufoTick() {
      this.ufoFlip = !this.ufoFlip;
      this.tone({ freq: this.ufoFlip ? 620 : 830, to: this.ufoFlip ? 830 : 620, dur: 0.14, type: 'sine', vol: 0.06 });
    }
    ufoHit() {
      this.noise({ dur: 0.5, freq: 4000, to: 200, vol: 0.3 });
      [1200, 900, 1500, 1100, 1800].forEach((f, i) => this.tone({ freq: f, dur: 0.06, type: 'square', vol: 0.06, delay: i * 0.05 }));
    }
    march() {
      // An original six-step minor riff that speeds up with the formation.
      const notes = [110, 130.81, 98, 116.54, 87.31, 103.83];
      const f = notes[this.marchIdx % notes.length];
      this.marchIdx++;
      this.tone({ freq: f, to: f * 0.92, dur: 0.11, type: 'triangle', vol: 0.22 }, true);
    }
    waveClear() {
      [392, 523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'square', vol: 0.08, delay: i * 0.09 }));
    }
    gameOver() {
      [440, 370, 311, 220].forEach((f, i) => this.tone({ freq: f, to: f * 0.97, dur: 0.32, type: 'triangle', vol: 0.2, delay: 0.4 + i * 0.3 }));
    }
    droneShot() { this.tone({ freq: 1600, to: 700, dur: 0.06, type: 'square', vol: 0.035 }); }
    comboUp(mult) {
      const base = 520 * Math.pow(1.12, mult);
      [1, 1.25, 1.5].forEach((k, i) => this.tone({ freq: base * k, dur: 0.07, type: 'square', vol: 0.06, delay: i * 0.05 }));
    }
    mutate() {
      this.tone({ freq: 180, to: 520, dur: 0.25, type: 'sawtooth', vol: 0.06 });
      this.tone({ freq: 190, to: 540, dur: 0.25, type: 'sawtooth', vol: 0.06, delay: 0.02 });
    }
    bombDrop() { this.tone({ freq: 500, to: 160, dur: 0.35, type: 'triangle', vol: 0.07 }); }
    megaBoom() {
      this.noise({ dur: 0.7, freq: 1400, to: 60, vol: 0.4 });
      this.tone({ freq: 140, to: 35, dur: 0.6, type: 'sine', vol: 0.25 });
    }
    freeze() {
      this.tone({ freq: 1800, to: 200, dur: 0.6, type: 'sine', vol: 0.18 });
      [2093, 2637, 3136].forEach((f, i) => this.tone({ freq: f, dur: 0.25, type: 'triangle', vol: 0.05, delay: 0.05 + i * 0.07 }));
    }
    blip() { this.tone({ freq: 880, dur: 0.04, type: 'square', vol: 0.05 }); }
  }

  NS.SoundEngine = SoundEngine;
})(window.NS);
