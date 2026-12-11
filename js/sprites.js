'use strict';
/*
 * Original pixel-art sprites, stored as text grids and rendered
 * to cached offscreen canvases in whatever color the theme asks for.
 */
(function (NS) {
  NS.SPRITES = {
    scout: [
      [
        '....XXX....',
        '..XXXXXXX..',
        '.XX.XXX.XX.',
        'XXXXXXXXXXX',
        '..XX...XX..',
        '.XX.XXX.XX.',
        'XX.......XX',
        '...........'
      ],
      [
        '....XXX....',
        '..XXXXXXX..',
        '.XX.XXX.XX.',
        'XXXXXXXXXXX',
        '..XX...XX..',
        '..X.XXX.X..',
        '.X.X...X.X.',
        '...........'
      ]
    ],
    drone: [
      [
        'X....X....X',
        '.X..XXX..X.',
        '..XXXXXXX..',
        '.XXX.X.XXX.',
        'XXXXXXXXXXX',
        'X.XXXXXXX.X',
        'X.X.....X.X',
        '...XX.XX...'
      ],
      [
        '...........',
        'X...XXX...X',
        '.XXXXXXXXX.',
        '.XXX.X.XXX.',
        'XXXXXXXXXXX',
        '..XXXXXXX..',
        '.X.X...X.X.',
        'X.........X'
      ]
    ],
    grunt: [
      [
        '...XXXXX...',
        '.XXXXXXXXX.',
        'XXX..X..XXX',
        'XXXXXXXXXXX',
        '.XXX...XXX.',
        '..X.XXX.X..',
        '.X.......X.',
        '..X.....X..'
      ],
      [
        '...XXXXX...',
        '.XXXXXXXXX.',
        'XX..XXX..XX',
        'XXXXXXXXXXX',
        '.XXX...XXX.',
        '..XX.X.XX..',
        'XX.......XX',
        '...........'
      ]
    ],
    ufo: [
      [
        '......XXXX......',
        '...XXXXXXXXXX...',
        '..XXXXXXXXXXXX..',
        '.XX.XX.XX.XX.XX.',
        'XXXXXXXXXXXXXXXX',
        '..XXX..XX..XXX..',
        '...X........X...'
      ],
      [
        '......XXXX......',
        '...XXXXXXXXXX...',
        '..XXXXXXXXXXXX..',
        '.X.XX.XX.XX.XX.X',
        'XXXXXXXXXXXXXXXX',
        '..XXX..XX..XXX..',
        '....X......X....'
      ]
    ],
    player: [
      [
        '......X......',
        '.....XXX.....',
        '.....XXX.....',
        '..X.XXXXX.X..',
        '.XXXXXXXXXXX.',
        'XXXXXXXXXXXXX',
        'XXXX.XXX.XXXX',
        'XX.........XX'
      ]
    ],
    drone: [
      [
        '...X...',
        '.XXXXX.',
        'XX.X.XX',
        '.XXXXX.',
        'X.....X'
      ],
      [
        '...X...',
        '.XXXXX.',
        'XX.X.XX',
        '.XXXXX.',
        '.X...X.'
      ]
    ],
    turret3: [
      [
        '..X.......X.......X..',
        '.XXX.....XXX.....XXX.',
        '.XXX.....XXX.....XXX.',
        '.XXX.X.XXXXXXX.X.XXX.',
        'XXXXXXXXXXXXXXXXXXXXX',
        'XXXXXXXXXXXXXXXXXXXXX',
        'XXXX.XXXX.XXX.XXXX.XX',
        'XX.................XX'
      ]
    ],
    boss: [
      [
        '.......XXXXXXXX.......',
        '....XXXXXXXXXXXXXX....',
        '..XXXXXXXXXXXXXXXXXX..',
        '.XXX..XXXXXXXXXX..XXX.',
        'XXXX..XXXXXXXXXX..XXXX',
        'XXXXXXXXXXXXXXXXXXXXXX',
        'XXXXXXX.XXXXXX.XXXXXXX',
        '.XXXXXXXXXXXXXXXXXXXX.',
        '..XX.XXXX....XXXX.XX..',
        '.XX...XX......XX...XX.',
        'XX....X........X....XX',
        'X....................X'
      ],
      [
        '.......XXXXXXXX.......',
        '....XXXXXXXXXXXXXX....',
        '..XXXXXXXXXXXXXXXXXX..',
        '.XXX.XXXXXXXXXXXX.XXX.',
        'XXX..XXXXXXXXXXXX..XXX',
        'XXXXXXXXXXXXXXXXXXXXXX',
        'XXXXXXXX.XXXX.XXXXXXXX',
        '.XXXXXXXXXXXXXXXXXXXX.',
        '..XX.XXXX....XXXX.XX..',
        '...XX.XX......XX.XX...',
        '....XX..........XX....',
        '...X..............X...'
      ]
    ]
  };

  const cache = new Map();

  /** Returns a canvas with the sprite drawn at the given pixel scale. */
  NS.getSprite = function (name, frame, color, scale) {
    scale = scale || 3;
    const frames = NS.SPRITES[name];
    const grid = frames[frame % frames.length];
    const key = name + '|' + (frame % frames.length) + '|' + color + '|' + scale;
    let c = cache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = grid[0].length * scale;
    c.height = grid.length * scale;
    const g = c.getContext('2d');
    g.fillStyle = color;
    for (let y = 0; y < grid.length; y++) {
      for (let x = 0; x < grid[y].length; x++) {
        if (grid[y][x] === 'X') g.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    cache.set(key, c);
    return c;
  };

  NS.spriteSize = function (name, scale) {
    scale = scale || 3;
    const g = NS.SPRITES[name][0];
    return { w: g[0].length * scale, h: g.length * scale };
  };
})(window.NS);
