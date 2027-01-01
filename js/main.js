'use strict';
/*
 * Nebula Siege - menus, options UI, high scores and the main loop.
 */
(function (NS) {
  const $ = id => document.getElementById(id);

  const settings = NS.loadSettings();
  const sound = new NS.SoundEngine();
  const input = new NS.Input();
  const canvas = $('game');
  const game = new NS.Game(canvas, sound, input, { onGameOver });

  const SCREENS = ['menu', 'options', 'controls', 'scores', 'help', 'pause', 'over'];
  const SUB_SCREENS = ['options', 'controls', 'scores', 'help'];
  let currentScreen = 'menu';
  let navStack = [];
  let highlightRank = -1;
  let lastResult = null;
  const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;

  // ---------------------------------------------------------------- settings

  function applySettings() {
    input.setBindings(settings.keys);
    sound.configure(settings);
    game.applySettings(settings);
    const t = NS.THEMES[settings.theme] || NS.THEMES.classic;
    const root = document.documentElement.style;
    root.setProperty('--bg', t.bg);
    root.setProperty('--fg', t.text);
    root.setProperty('--accent', t.accent);
    root.setProperty('--accent2', t.accent2);
    root.setProperty('--panel', hexToRgba(t.bg, 0.86));
    document.body.style.background = t.bg;
    $('scanlines').classList.toggle('hidden', !settings.scanlines);
    updateMenuHint();
  }

  function hexToRgba(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function save() { NS.saveSettings(settings); }

  function updateMenuHint() {
    const k = a => NS.keyLabel(settings.keys[a][0]);
    const parts = [k('left') + ' ' + k('right') + ' move', k('fire') + ' fire'];
    if (settings.freezeAbility) parts.push(k('freeze') + ' freeze');
    if (settings.smartBombs > 0) parts.push(k('bomb') + ' bomb');
    parts.push(k('pause') + ' pause');
    let text = parts.join(' · ');
    if (settings.twoPlayer) text += ' — Player 2: ' + k('left2') + ' ' + k('right2') + ' move, ' + k('fire2') + ' fire';
    $('menu-hint').textContent = text;
  }

  // ---------------------------------------------------------------- screens

  let lastTitle = -1;
  function pickTitle() {
    let i = Math.floor(Math.random() * NS.TITLES.length);
    if (NS.TITLES.length > 1 && i === lastTitle) i = (i + 1 + Math.floor(Math.random() * (NS.TITLES.length - 1))) % NS.TITLES.length;
    lastTitle = i;
    const title = NS.TITLES[i];
    const el = $('game-title');
    el.textContent = title;
    el.classList.toggle('medium', title.length > 14 && title.length <= 30);
    el.classList.toggle('long', title.length > 30);
    document.title = title;
  }

  function show(name) {
    if (name === 'menu' && currentScreen !== 'menu') pickTitle();
    currentScreen = name;
    for (const s of SCREENS) $('screen-' + s).classList.toggle('hidden', s !== name);
    input.blockDefaults = name === 'none';
    if (name !== 'controls') { input.cancelCapture(); }
    $('touch').classList.toggle('idle', name !== 'none');
    if (name === 'none') {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      return;
    }
    if (name === 'over') return; // focus handled by the game-over flow
    const el = $('screen-' + name);
    const btn = el.querySelector('[data-action="back"]') || el.querySelector('button');
    if (btn && !isTouch) btn.focus({ preventScroll: true });
    $('screen-' + name).scrollTop = 0;
  }

  function openSub(name) {
    navStack.push(currentScreen);
    if (name === 'options') { buildOptions(); $('options-note').classList.toggle('hidden', game.state !== 'paused'); }
    if (name === 'controls') buildControls();
    if (name === 'scores') renderScores();
    if (name === 'help') buildHelp();
    show(name);
  }

  function back() {
    if (currentScreen === 'scores') highlightRank = -1;
    const prev = navStack.pop() || (game.state === 'paused' ? 'pause' : 'menu');
    show(prev);
  }

  function startGame() {
    sound.unlock();
    navStack = [];
    highlightRank = -1;
    game.start();
    input.endFrame();
    show('none');
  }

  function pauseGame() {
    if (game.state !== 'playing') return;
    game.pause();
    navStack = [];
    show('pause');
  }

  function resumeGame() {
    if (game.state !== 'paused') return;
    game.resume();
    navStack = [];
    input.endFrame();
    show('none');
  }

  function quitToMenu() {
    game.quit();
    navStack = [];
    show('menu');
  }

  // ---------------------------------------------------------------- options UI

  function buildOptions() {
    const grid = $('options-grid');
    grid.innerHTML = '';
    for (const item of NS.OPTION_SCHEMA) {
      if (item.section) {
        const h = document.createElement('div');
        h.className = 'opt-section';
        h.textContent = item.section;
        grid.appendChild(h);
        continue;
      }
      const id = 'opt-' + item.key;
      const label = document.createElement('label');
      label.htmlFor = id;
      label.textContent = item.label;
      const wrap = document.createElement('div');
      wrap.className = 'opt-control';

      if (item.type === 'select') {
        const sel = document.createElement('select');
        sel.id = id;
        for (const [value, text] of item.options) {
          const o = document.createElement('option');
          o.value = String(value);
          o.textContent = text;
          sel.appendChild(o);
        }
        sel.value = String(settings[item.key]);
        sel.addEventListener('change', () => setOption(item.key, item.numeric ? Number(sel.value) : sel.value));
        wrap.appendChild(sel);
      } else if (item.type === 'range') {
        const range = document.createElement('input');
        range.type = 'range';
        range.id = id;
        range.min = item.min;
        range.max = item.max;
        range.step = item.step;
        range.value = settings[item.key];
        const out = document.createElement('output');
        const fmt = item.fmt || (v => String(v));
        out.textContent = fmt(settings[item.key]);
        range.addEventListener('input', () => {
          const v = Number(range.value);
          out.textContent = fmt(v);
          setOption(item.key, v);
        });
        wrap.appendChild(range);
        wrap.appendChild(out);
      } else if (item.type === 'toggle') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = id;
        btn.className = 'switch';
        btn.setAttribute('role', 'switch');
        const paint = () => {
          btn.setAttribute('aria-checked', settings[item.key] ? 'true' : 'false');
          btn.textContent = settings[item.key] ? 'On' : 'Off';
        };
        paint();
        btn.addEventListener('click', () => {
          setOption(item.key, !settings[item.key]);
          paint();
          sound.unlock();
          sound.blip();
        });
        wrap.appendChild(btn);
      }
      grid.appendChild(label);
      grid.appendChild(wrap);
    }
    updateOptionAvailability();
  }

  // Grey out options that do nothing while the option they depend on is off.
  function updateOptionAvailability() {
    for (const item of NS.OPTION_SCHEMA) {
      if (!item.needs) continue;
      const control = $('opt-' + item.key);
      if (!control) continue;
      const parent = settings[item.needs];
      const off = !parent || parent === 'off';
      control.disabled = off;
      control.parentNode.classList.toggle('inactive', off);
      control.parentNode.previousElementSibling.classList.toggle('inactive', off);
    }
  }

  function setOption(key, value) {
    settings[key] = value;
    save();
    applySettings();
    updateOptionAvailability();
  }

  // ---------------------------------------------------------------- controls UI

  function buildControls() {
    const grid = $('controls-grid');
    grid.innerHTML = '';
    const used = {};
    for (const a of NS.ACTIONS) for (const k of settings.keys[a.id]) if (k) used[k] = (used[k] || 0) + 1;
    for (const a of NS.ACTIONS) {
      const label = document.createElement('span');
      label.textContent = a.label;
      grid.appendChild(label);
      for (let i = 0; i < 2; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'key-slot';
        const code = settings.keys[a.id][i];
        btn.textContent = NS.keyLabel(code);
        if (code && used[code] > 1) btn.classList.add('conflict');
        btn.addEventListener('click', () => listenForKey(btn, a.id, i));
        grid.appendChild(btn);
      }
    }
  }

  function listenForKey(btn, action, slot) {
    document.querySelectorAll('.key-slot.listening').forEach(b => b.classList.remove('listening'));
    btn.classList.add('listening');
    btn.textContent = 'Press a key…';
    input.captureNext(code => {
      const value = code === 'Backspace' ? null : code;
      if (value) {
        // A key can only drive one action: free it everywhere else first.
        for (const a of NS.ACTIONS) {
          for (let i = 0; i < 2; i++) if (settings.keys[a.id][i] === value) settings.keys[a.id][i] = null;
        }
      }
      settings.keys[action][slot] = value;
      save();
      applySettings();
      buildControls();
    });
  }

  // ---------------------------------------------------------------- scores UI

  function modeLabel(s) {
    const d = (NS.DIFFICULTY[s.difficulty] || {}).label || '';
    const m = s.mode === 'campaign' ? 'Campaign' : 'Endless';
    return d + ' ' + m + (s.coop ? ' Co-op' : '');
  }

  function renderScores() {
    const body = $('scores-body');
    body.innerHTML = '';
    const list = NS.loadScores();
    if (!list.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.className = 'empty';
      td.textContent = 'No scores yet. Go set one!';
      tr.appendChild(td);
      body.appendChild(tr);
      return;
    }
    list.forEach((s, i) => {
      const tr = document.createElement('tr');
      if (i === highlightRank) tr.className = 'highlight';
      const cells = [i + 1, s.name, s.score.toLocaleString(), s.wave || '', modeLabel(s), s.date || ''];
      for (const v of cells) {
        const td = document.createElement('td');
        td.textContent = String(v);
        tr.appendChild(td);
      }
      body.appendChild(tr);
    });
  }

  let clearTimer = null;
  function clearScoresClick(btn) {
    if (btn.dataset.armed === '1') {
      NS.clearScores();
      btn.dataset.armed = '';
      btn.textContent = 'Clear scores';
      clearTimeout(clearTimer);
      highlightRank = -1;
      renderScores();
      return;
    }
    btn.dataset.armed = '1';
    btn.textContent = 'Click again to confirm';
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => { btn.dataset.armed = ''; btn.textContent = 'Clear scores'; }, 3000);
  }

  // ---------------------------------------------------------------- help UI

  function buildHelp() {
    const t = NS.THEMES[settings.theme] || NS.THEMES.classic;
    const aliens = $('help-aliens');
    aliens.innerHTML = '';
    const addSprite = (sprite, color, scale, text) => {
      const div = document.createElement('div');
      div.className = 'help-item';
      const img = document.createElement('img');
      img.src = NS.getSprite(sprite, 0, color, scale).toDataURL();
      img.alt = '';
      const span = document.createElement('span');
      span.textContent = text;
      div.appendChild(img);
      div.appendChild(span);
      aliens.appendChild(div);
    };
    for (const k of Object.keys(NS.ALIENS)) {
      const a = NS.ALIENS[k];
      addSprite(k, t.aliens[a.colorIdx], 3, a.name + ': ' + a.points + ' pts');
    }
    addSprite('ufo', t.ufo, 2, 'Overseer mothership: 50 to 300 pts, always drops a power-up');
    addSprite('boss', t.aliens[0], 2, 'Hive Queen: boss of every 5th wave, 1,000+ pts');

    const pu = $('help-powerups');
    pu.innerHTML = '';
    for (const k of Object.keys(NS.POWERUPS)) {
      const p = NS.POWERUPS[k];
      const div = document.createElement('div');
      div.className = 'help-item';
      const badge = document.createElement('span');
      badge.className = 'help-badge';
      badge.style.color = p.color;
      badge.textContent = p.letter;
      const span = document.createElement('span');
      span.textContent = p.label + ': ' + p.desc;
      div.appendChild(badge);
      div.appendChild(span);
      pu.appendChild(div);
    }

    const k = a => NS.keyLabel(settings.keys[a][0]);
    const ab = $('help-abilities');
    ab.innerHTML = '';
    const lines = [
      'Stasis freeze [' + k('freeze') + ']: stops every alien and their shots for ' + settings.freezeDuration + 's, then recharges for ' + settings.freezeCooldown + 's.' + (settings.freezeAbility ? '' : ' (Currently off in Options.)'),
      'Smart bomb [' + k('bomb') + ']: clears enemy shots and the lowest alien row. You get ' + settings.smartBombs + ' per game.',
      'Triple turret: switch the Defender cannon in Options to fire three parallel shots.',
      'Moving shields: make the bunkers slide side to side in Options.',
      'Co-op: turn on two-player mode in Options. Player 2 uses ' + k('left2') + ' ' + k('right2') + ' and ' + k('fire2') + ', or a second gamepad. You share the ship reserve.',
      'Combo multiplier: every hit in a row builds your chain. Each 5 hits raises the multiplier (up to x5). A volley that hits nothing, or losing a ship, resets it.',
      'Alien mutations: every few seconds a surviving alien grows armor (brackets around it, one extra hit per layer) or splits into a twin in an empty spot next to it.',
      'Wingman drone: a little drone hovers above your cannon, lines up under the nearest alien and fires on its own.',
      'Mothership bombs: the Overseer sometimes drops slow, blinking bombs that blast a wide area when they land. Shoot one to set it off early.',
      'Campaign mode ends in victory after wave 10. Endless mode keeps going as long as you survive.'
    ];
    for (const l of lines) {
      const li = document.createElement('li');
      li.textContent = l;
      ab.appendChild(li);
    }
  }

  // ---------------------------------------------------------------- game over

  function onGameOver(result) {
    lastResult = result;
    const titles = { destroyed: 'Game Over', invaded: 'Invasion!', victory: 'Victory!' };
    $('over-title').textContent = titles[result.reason] || 'Game Over';
    const stats = $('over-stats');
    stats.innerHTML = '';
    const rows = [
      ['Score', result.score.toLocaleString()],
      ['Wave reached', result.wave],
      ['Aliens destroyed', result.kills],
      ['Bosses defeated', result.bosses],
      ['Accuracy', result.accuracy + '%'],
      ['Best combo chain', result.bestCombo || 0],
      ['Mode', modeLabel(result)]
    ];
    if (result.testMode) rows.push(['Test mode', 'score not saved']);
    for (const [a, b] of rows) {
      const s1 = document.createElement('span');
      s1.textContent = a;
      const s2 = document.createElement('span');
      s2.textContent = String(b);
      stats.appendChild(s1);
      stats.appendChild(s2);
    }
    const form = $('name-form');
    const qualifies = !result.testMode && NS.qualifies(result.score);
    form.classList.toggle('hidden', !qualifies);
    navStack = [];
    show('over');
    if (qualifies) {
      const inp = $('name-input');
      inp.value = NS.storageGet(NS.STORAGE_KEYS.lastName) || '';
      inp.focus();
      inp.select();
    }
  }

  $('name-form').addEventListener('submit', e => {
    e.preventDefault();
    if (!lastResult) return;
    const name = ($('name-input').value || '').trim().toUpperCase().slice(0, 12) || 'PILOT';
    NS.storageSet(NS.STORAGE_KEYS.lastName, name);
    highlightRank = NS.addScore({
      name, score: lastResult.score, wave: lastResult.wave, difficulty: lastResult.difficulty,
      mode: lastResult.mode, coop: lastResult.coop, date: new Date().toISOString().slice(0, 10)
    });
    lastResult = null;
    $('name-form').classList.add('hidden');
    sound.powerup();
    navStack.push('over');
    renderScores();
    show('scores');
  });

  // ---------------------------------------------------------------- events

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    sound.unlock();
    sound.blip();
    switch (btn.dataset.action) {
      case 'play': startGame(); break;
      case 'options': case 'controls': case 'scores': case 'help': openSub(btn.dataset.action); break;
      case 'back': back(); break;
      case 'reset-options': {
        const keys = settings.keys;
        Object.assign(settings, NS.defaultSettings());
        settings.keys = keys;
        save();
        applySettings();
        buildOptions();
        break;
      }
      case 'reset-keys':
        settings.keys = NS.defaultKeys();
        save();
        applySettings();
        buildControls();
        break;
      case 'clear-scores': clearScoresClick(btn); break;
      case 'test-sound': sound.unlock(); sound.powerup(); sound.alienDie(); break;
      case 'resume': resumeGame(); break;
      case 'restart': startGame(); break;
      case 'quit': case 'menu': quitToMenu(); break;
    }
  });

  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' && SUB_SCREENS.indexOf(currentScreen) !== -1) {
      e.preventDefault();
      input.pressed.delete(e.code);
      back();
    }
  });

  document.addEventListener('visibilitychange', () => { if (document.hidden) { pauseGame(); sound.suspend(); } });

  // Browsers (especially iOS Safari) only allow audio to start inside a real
  // user gesture, so try to unlock it on every kind of tap, click or key press.
  const unlockAudio = () => sound.unlock();
  ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'click', 'keydown'].forEach(ev => {
    window.addEventListener(ev, unlockAudio, { capture: true, passive: true });
  });
  window.addEventListener('blur', () => pauseGame());

  // Touch buttons
  document.querySelectorAll('[data-touch]').forEach(btn => {
    const action = btn.dataset.touch;
    const release = () => { input.setTouch(action, false); btn.classList.remove('active'); };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      sound.unlock();
      if (action === 'pause') { pauseGame(); return; }
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      input.setTouch(action, true);
      btn.classList.add('active');
    });
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    btn.addEventListener('contextmenu', e => e.preventDefault());
  });

  // ---------------------------------------------------------------- loop

  let last = performance.now();
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;
    input.pollGamepad();
    if (game.state === 'playing' && input.actionPressed('pause')) pauseGame();
    else if (game.state === 'paused' && currentScreen === 'pause' && input.actionPressed('pause')) resumeGame();
    else if (currentScreen === 'menu' && input.padPressed.has('pause')) startGame();
    game.update(dt);
    game.render();
    input.endFrame();
    requestAnimationFrame(frame);
  }

  if (isTouch) {
    document.body.classList.add('is-touch');
    $('touch').classList.remove('hidden');
  }
  applySettings();
  pickTitle();
  show('menu');
  requestAnimationFrame(frame);

  // Handy for debugging from the console.
  NS.app = { game, settings, sound, input, startGame, pauseGame, resumeGame, show: name => show(name) };
})(window.NS);
