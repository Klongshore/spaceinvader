'use strict';
/*
 * Nebula Siege - configuration, themes, option schema and persistence.
 * Everything is attached to the global NS namespace so the game runs
 * straight from index.html (file://) without a build step or modules.
 */
window.NS = window.NS || {};
(function (NS) {
  NS.VERSION = '1.0.0';

  // The title screen picks one of these at random every time it is shown.
  NS.TITLES = [
    'Milky Way Marauders',
    'Cosmic Claim Jumpers',
    'Constellation Conquistadors',
    'Pickle People from Planet X',
    'Lean Green Invading Machines',
    "Night Sky Ne'er-do-wells",
    'Middle-Sized Green Men What Want to Take Over the Planet and Drink All Your Beer'
  ];

  NS.STORAGE_KEYS = {
    settings: 'nebulaSiege.settings.v1',
    scores: 'nebulaSiege.scores.v1',
    lastName: 'nebulaSiege.lastName.v1'
  };

  NS.ACTIONS = [
    { id: 'left', label: 'Move left' },
    { id: 'right', label: 'Move right' },
    { id: 'fire', label: 'Fire' },
    { id: 'pause', label: 'Pause / resume' },
    { id: 'freeze', label: 'Stasis freeze (stops aliens)' },
    { id: 'bomb', label: 'Smart bomb' },
    { id: 'left2', label: 'Player 2 left (co-op)' },
    { id: 'right2', label: 'Player 2 right (co-op)' },
    { id: 'fire2', label: 'Player 2 fire (co-op)' }
  ];

  NS.DEFAULT_KEYS = {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    fire: ['Space', 'ArrowUp'],
    pause: ['KeyP', 'Escape'],
    freeze: ['KeyF', 'ShiftLeft'],
    bomb: ['KeyB', 'KeyE'],
    left2: ['KeyJ', 'Numpad4'],
    right2: ['KeyL', 'Numpad6'],
    fire2: ['KeyI', 'Numpad8']
  };

  NS.DEFAULT_SETTINGS = {
    // Mode
    gameMode: 'endless',
    twoPlayer: false,
    // Gameplay
    difficulty: 'normal',
    lives: 3,
    gameSpeed: 1,
    startWave: 1,
    rows: 5,
    cols: 11,
    shields: 4,
    rebuildShields: true,
    shieldMotion: 'off',
    shieldDirection: 'together',
    turret: 'single',
    maxBullets: 1,
    autoFire: false,
    bonusLife: 1500,
    mothership: true,
    powerups: true,
    powerupRate: 'normal',
    bossWaves: true,
    alienVisibility: 'normal',
    zigzagBombs: false,
    ufoBombs: true,
    combo: true,
    mutations: false,
    // Abilities
    freezeAbility: true,
    freezeDuration: 3,
    freezeCooldown: 20,
    smartBombs: 2,
    alwaysRapid: false,
    alwaysPierce: false,
    drone: false,
    // Audio
    sound: true,
    music: true,
    volume: 0.8,
    // Visuals
    theme: 'classic',
    starfield: true,
    particles: true,
    shake: true,
    scanlines: false,
    showFps: false,
    // Testing
    godMode: false,
    // Controls
    keys: NS.DEFAULT_KEYS
  };

  NS.DIFFICULTY = {
    easy:   { label: 'Easy',   stepInterval: 0.90, fireRate: 0.55, maxEnemyBullets: 2, enemyBulletSpeed: 190, scoreMult: 0.5 },
    normal: { label: 'Normal', stepInterval: 0.72, fireRate: 0.95, maxEnemyBullets: 3, enemyBulletSpeed: 240, scoreMult: 1 },
    hard:   { label: 'Hard',   stepInterval: 0.58, fireRate: 1.50, maxEnemyBullets: 5, enemyBulletSpeed: 290, scoreMult: 1.5 },
    insane: { label: 'Insane', stepInterval: 0.45, fireRate: 2.30, maxEnemyBullets: 8, enemyBulletSpeed: 350, scoreMult: 2 }
  };

  NS.DRONE_COLOR = '#9fe8ff';
  NS.COMBO_COLORS = [null, '#d8ffe0', '#7af0ff', '#ffd23d', '#ff8a3d', '#ff4d6d'];

  NS.POWERUP_RATES = { rare: 0.03, normal: 0.07, frequent: 0.14 };

  NS.POWERUPS = {
    rapid:  { label: 'Rapid Fire', letter: 'R', color: '#ffd23d', dur: 10, weight: 3, desc: 'Faster cannon and two extra shots in the air.' },
    spread: { label: 'Tri-Shot',   letter: 'S', color: '#ff7bd5', dur: 10, weight: 3, desc: 'Every shot splits into three.' },
    pierce: { label: 'Piercer',    letter: 'P', color: '#7af0ff', dur: 8,  weight: 2, desc: 'Shots punch straight through aliens.' },
    slow:   { label: 'Time Warp',  letter: 'T', color: '#b48cff', dur: 8,  weight: 2, desc: 'Aliens and their shots move at half speed.' },
    bubble: { label: 'Deflector',  letter: 'D', color: '#5cff8a', dur: 0,  weight: 2, desc: 'A bubble that absorbs one hit.' },
    bomb:   { label: 'Nova Bomb',  letter: 'N', color: '#ff8a3d', dur: 0,  weight: 1, desc: 'Wipes out enemy shots and the lowest alien row.' },
    field:  { label: 'Force Field', letter: 'F', color: '#4dd2ff', dur: 6,  weight: 2, desc: 'A personal energy shield: no shot can touch you for 6 seconds.' },
    wing:   { label: 'Wingmen',    letter: 'W', color: '#ffe066', dur: 12, weight: 2, desc: 'Two extra defenders fly beside you and fire with you for 12 seconds.' },
    life:   { label: 'Extra Life', letter: '+', color: '#ff4d6d', dur: 0,  weight: 1, desc: 'One more cannon in reserve.' }
  };

  NS.ALIENS = {
    scout: { name: 'Glorp Scout',  points: 30, colorIdx: 0 },
    drone: { name: 'Crested Drone', points: 20, colorIdx: 1 },
    grunt: { name: 'Blob Grunt',   points: 10, colorIdx: 2 }
  };

  NS.THEMES = {
    classic: { name: 'Classic Phosphor', bg: '#05070a', text: '#d8ffe0', accent: '#3dff6e', accent2: '#ff5bd1', player: '#3dff6e', player2: '#ffd23d', aliens: ['#ff5bd1', '#56d8ff', '#c9ff57'], ufo: '#ff3b3b', shield: '#3dff6e', pBullet: '#ffffff', eBullet: '#ffd23d', stars: '#ffffff' },
    neon:    { name: 'Neon Nights',      bg: '#0b0016', text: '#f6e9ff', accent: '#ff2bd6', accent2: '#00f0ff', player: '#00f0ff', player2: '#ffe600', aliens: ['#ff2bd6', '#b26bff', '#00ffa3'], ufo: '#ffe600', shield: '#00f0ff', pBullet: '#ffffff', eBullet: '#ff2bd6', stars: '#c9a8ff' },
    amber:   { name: 'Amber Terminal',   bg: '#120a00', text: '#ffd27a', accent: '#ffb000', accent2: '#ff7a00', player: '#ffb000', player2: '#fff1cc', aliens: ['#ffd98a', '#ffb000', '#d98c00'], ufo: '#ff7a00', shield: '#ffb000', pBullet: '#fff1cc', eBullet: '#ff7a00', stars: '#ffcf70' },
    ocean:   { name: 'Deep Ocean',       bg: '#001520', text: '#d6f5ff', accent: '#3ad0ff', accent2: '#2bd9a8', player: '#3ad0ff', player2: '#ffd166', aliens: ['#7affd4', '#3a9bff', '#b8f1ff'], ufo: '#ff8a5c', shield: '#2bd9a8', pBullet: '#ffffff', eBullet: '#ffd166', stars: '#9fe7ff' },
    sunset:  { name: 'Synth Sunset',     bg: '#1a0712', text: '#ffe9dc', accent: '#ff7b54', accent2: '#ffd56b', player: '#ffd56b', player2: '#7affd4', aliens: ['#ff7b54', '#ff4f8b', '#ffb26b'], ufo: '#a06bff', shield: '#ffd56b', pBullet: '#fff6e0', eBullet: '#ff4f8b', stars: '#ffd0e0' },
    pocket:  { name: 'Pocket Handheld',  bg: '#0f380f', text: '#cadc9f', accent: '#9bbc0f', accent2: '#8bac0f', player: '#9bbc0f', player2: '#e0f8d0', aliens: ['#cadc9f', '#9bbc0f', '#8bac0f'], ufo: '#e0f8d0', shield: '#8bac0f', pBullet: '#e0f8d0', eBullet: '#cadc9f', stars: '#306230' },
    mono:    { name: 'Monochrome',       bg: '#000000', text: '#f2f2f2', accent: '#ffffff', accent2: '#9a9a9a', player: '#ffffff', player2: '#9a9a9a', aliens: ['#ffffff', '#d0d0d0', '#a8a8a8'], ufo: '#ffffff', shield: '#bdbdbd', pBullet: '#ffffff', eBullet: '#ffffff', stars: '#888888' }
  };

  const pct = v => Math.round(v * 100) + '%';

  NS.OPTION_SCHEMA = [
    { section: 'Mode' },
    { key: 'gameMode', label: 'Game mode', type: 'select', options: [['endless', 'Endless (waves never stop)'], ['campaign', 'Campaign (beat 10 waves)']] },
    { key: 'twoPlayer', label: 'Two-player co-op (shared keyboard)', type: 'toggle' },
    { section: 'Gameplay' },
    { key: 'difficulty', label: 'Difficulty', type: 'select', options: [['easy', 'Easy (x0.5 score)'], ['normal', 'Normal'], ['hard', 'Hard (x1.5 score)'], ['insane', 'Insane (x2 score)']] },
    { key: 'lives', label: 'Starting lives', type: 'range', min: 1, max: 9, step: 1 },
    { key: 'gameSpeed', label: 'Game speed', type: 'range', min: 0.5, max: 2, step: 0.25, fmt: v => v.toFixed(2) + 'x' },
    { key: 'startWave', label: 'Starting wave', type: 'range', min: 1, max: 10, step: 1 },
    { key: 'rows', label: 'Alien rows', type: 'range', min: 3, max: 7, step: 1 },
    { key: 'cols', label: 'Aliens per row', type: 'range', min: 5, max: 13, step: 1 },
    { key: 'shields', label: 'Shield bunkers', type: 'range', min: 0, max: 6, step: 1, fmt: v => (v === 0 ? 'None' : String(v)) },
    { key: 'rebuildShields', label: 'Rebuild shields each wave', type: 'toggle' },
    { key: 'shieldMotion', label: 'Moving shields', type: 'select', options: [['off', 'Stationary'], ['slow', 'Slide slowly'], ['fast', 'Slide fast']] },
    { key: 'shieldDirection', label: 'Moving shield direction', needs: 'shieldMotion', type: 'select', options: [['together', 'All the same way'], ['opposite', 'Neighbours opposite ways']] },
    { key: 'turret', label: 'Defender cannon', type: 'select', options: [['single', 'Single turret'], ['triple', 'Triple turret']] },
    { key: 'maxBullets', label: 'Your shots on screen', type: 'range', min: 1, max: 5, step: 1 },
    { key: 'autoFire', label: 'Hold fire to auto-fire', type: 'toggle' },
    { key: 'bonusLife', label: 'Bonus life every', type: 'select', options: [['0', 'Never'], ['1000', '1,000 pts'], ['1500', '1,500 pts'], ['3000', '3,000 pts'], ['5000', '5,000 pts']], numeric: true },
    { key: 'mothership', label: 'Overseer mothership', type: 'toggle' },
    { key: 'powerups', label: 'Power-ups', type: 'toggle' },
    { key: 'powerupRate', label: 'Power-up drop rate', needs: 'powerups', type: 'select', options: [['rare', 'Rare'], ['normal', 'Normal'], ['frequent', 'Frequent']] },
    { key: 'bossWaves', label: 'Boss wave every 5th wave', type: 'toggle' },
    { key: 'alienVisibility', label: 'Alien visibility', type: 'select', options: [['normal', 'Visible'], ['flicker', 'Flickering (glimpse each step)'], ['invisible', 'Invisible (flash when hit)']] },
    { key: 'zigzagBombs', label: 'Zigzag alien bombs', type: 'toggle' },
    { key: 'ufoBombs', label: 'Mothership drops area bombs', type: 'toggle' },
    { key: 'combo', label: 'Combo multiplier (chain hits, up to x5)', type: 'toggle' },
    { key: 'mutations', label: 'Alien mutations (armor up or split)', type: 'toggle' },
    { section: 'Defender abilities' },
    { key: 'freezeAbility', label: 'Stasis freeze (stops aliens)', type: 'toggle' },
    { key: 'freezeDuration', label: 'Freeze length', needs: 'freezeAbility', type: 'range', min: 1, max: 8, step: 1, fmt: v => v + 's' },
    { key: 'freezeCooldown', label: 'Freeze recharge', needs: 'freezeAbility', type: 'range', min: 5, max: 60, step: 5, fmt: v => v + 's' },
    { key: 'smartBombs', label: 'Smart bombs per game', type: 'range', min: 0, max: 9, step: 1, fmt: v => (v === 0 ? 'Off' : String(v)) },
    { key: 'alwaysRapid', label: 'Permanent rapid fire', type: 'toggle' },
    { key: 'alwaysPierce', label: 'Permanent piercing laser', type: 'toggle' },
    { key: 'drone', label: 'Wingman drone (fires on its own)', type: 'toggle' },
    { section: 'Audio' },
    { key: 'sound', label: 'Sound effects', type: 'toggle' },
    { key: 'music', label: 'March beat', type: 'toggle' },
    { key: 'volume', label: 'Volume', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
    { section: 'Visuals' },
    { key: 'theme', label: 'Color theme', type: 'select', options: Object.keys(NS.THEMES).map(k => [k, NS.THEMES[k].name]) },
    { key: 'starfield', label: 'Starfield', type: 'toggle' },
    { key: 'particles', label: 'Explosion particles', type: 'toggle' },
    { key: 'shake', label: 'Screen shake', type: 'toggle' },
    { key: 'scanlines', label: 'CRT scanlines', type: 'toggle' },
    { key: 'showFps', label: 'Show FPS', type: 'toggle' },
    { section: 'Testing' },
    { key: 'godMode', label: 'Invulnerable (scores not saved)', type: 'toggle' }
  ];

  NS.GAMEPLAY_KEYS = ['gameMode', 'twoPlayer', 'difficulty', 'lives', 'startWave', 'rows', 'cols', 'shields', 'turret', 'smartBombs'];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function storageSet(key, value) {
    try { window.localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }
  NS.storageGet = storageGet;
  NS.storageSet = storageSet;

  function validValue(def, item, v) {
    if (typeof v !== typeof def) return false;
    if (typeof v === 'number') {
      if (!isFinite(v)) return false;
      if (item && item.type === 'range' && (v < item.min || v > item.max)) return false;
    }
    if (item && item.type === 'select') {
      return item.options.some(o => String(o[0]) === String(v));
    }
    return true;
  }

  NS.loadSettings = function () {
    const out = clone(NS.DEFAULT_SETTINGS);
    let saved = null;
    try { saved = JSON.parse(storageGet(NS.STORAGE_KEYS.settings) || 'null'); } catch (e) { saved = null; }
    if (!saved || typeof saved !== 'object') return out;
    for (const key of Object.keys(out)) {
      if (key === 'keys') continue;
      if (!(key in saved)) continue;
      const item = NS.OPTION_SCHEMA.find(o => o.key === key);
      if (validValue(out[key], item, saved[key])) out[key] = saved[key];
    }
    // Rev 2: zigzag bombs are off by default, including for saved settings.
    if (!(saved.rev >= 2)) out.zigzagBombs = false;
    if (saved.keys && typeof saved.keys === 'object') {
      for (const a of NS.ACTIONS) {
        const k = saved.keys[a.id];
        if (Array.isArray(k) && k.length === 2 && NS.DEFAULT_KEYS[a.id] && k.every(x => x === null || typeof x === 'string')) {
          out.keys[a.id] = k.slice();
        }
      }
    }
    return out;
  };

  // Bump when a default changes and existing players should pick it up.
  NS.SETTINGS_REV = 2;

  NS.saveSettings = function (settings) {
    settings.rev = NS.SETTINGS_REV;
    storageSet(NS.STORAGE_KEYS.settings, JSON.stringify(settings));
  };

  NS.defaultSettings = function () { return clone(NS.DEFAULT_SETTINGS); };
  NS.defaultKeys = function () { return clone(NS.DEFAULT_KEYS); };

  // ---------- High scores ----------
  NS.MAX_SCORES = 10;

  NS.loadScores = function () {
    let list = [];
    try { list = JSON.parse(storageGet(NS.STORAGE_KEYS.scores) || '[]'); } catch (e) { list = []; }
    if (!Array.isArray(list)) return [];
    return list
      .filter(s => s && typeof s.score === 'number' && typeof s.name === 'string')
      .sort((a, b) => b.score - a.score)
      .slice(0, NS.MAX_SCORES);
  };

  NS.saveScores = function (list) {
    storageSet(NS.STORAGE_KEYS.scores, JSON.stringify(list.slice(0, NS.MAX_SCORES)));
  };

  NS.qualifies = function (score) {
    if (score <= 0) return false;
    const list = NS.loadScores();
    return list.length < NS.MAX_SCORES || score > list[list.length - 1].score;
  };

  /** Adds an entry and returns its 0-based rank, or -1 if it did not make the table. */
  NS.addScore = function (entry) {
    const list = NS.loadScores();
    list.push(entry);
    list.sort((a, b) => b.score - a.score);
    const trimmed = list.slice(0, NS.MAX_SCORES);
    NS.saveScores(trimmed);
    return trimmed.indexOf(entry);
  };

  NS.clearScores = function () { NS.saveScores([]); };

  NS.topScore = function () {
    const list = NS.loadScores();
    return list.length ? list[0].score : 0;
  };

  // ---------- Key labels ----------
  const KEY_NAMES = {
    Space: 'Space', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
    Escape: 'Esc', Enter: 'Enter', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl',
    ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt', Tab: 'Tab', Backspace: 'Bksp',
    Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
    Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`'
  };
  NS.keyLabel = function (code) {
    if (!code) return '—';
    if (KEY_NAMES[code]) return KEY_NAMES[code];
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit\d$/.test(code)) return code.slice(5);
    if (/^Numpad/.test(code)) return 'Num ' + code.slice(6);
    return code;
  };
})(window.NS);
