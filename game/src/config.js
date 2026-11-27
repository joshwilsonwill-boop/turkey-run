// Gobble Run: every tuning number and colour in one place.
// The playfield is a fixed 1280 by 720 logical area; the renderer scales it
// to fit the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 640 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** One metre of escape is this many world pixels. */
export const PX_PER_METRE = 40;

/** Distance in metres the turkey must cover to reach the woods and escape. */
export const ESCAPE_DISTANCE = 1500;

export const PLAYER = {
  width: 64,
  height: 76,
  minX: 140,
  maxX: 560,
  runX: 300,
  moveSpeed: 430,
  jumpSpeed: 840,
  gravity: 2200,
  stumbleTime: 0.9,
  invulnerable: 1.6,
};

/** How far behind the turkey the farmer starts, in pixels. */
export const FARMER = {
  startGap: 280,
  maxGap: 340,
  spottedGap: 160,
  calmGap: 220,
  spottedDrain: 8,
  hideGain: 90,
  searchTime: 1.4,
  hitLoss: 60,
  stumbleLoss: 80,
};

export const LIVES = 3;

export const STAGES = [
  { name: 'Farmyard', from: 0, speed: 265, gap: 700, knifeChance: 0.12 },
  { name: 'Barn', from: 400, speed: 305, gap: 620, knifeChance: 0.2 },
  { name: 'Kitchen', from: 900, speed: 345, gap: 545, knifeChance: 0.34 },
  { name: 'Woods', from: 1400, speed: 385, gap: 500, knifeChance: 0.22 },
];

export const OBSTACLE = {
  fence: { width: 46, height: 64 },
  oven: { width: 96, height: 118 },
  knife: { width: 34, height: 26 },
  hay: { width: 96, height: 74 },
  corn: { width: 30, height: 30 },
  feather: { width: 34, height: 26 },
  pumpkin: { width: 44, height: 36 },
};

export const POINTS = { corn: 10, feather: 50, pumpkin: 25, dodge: 2 };

export const PALETTE = {
  backdrop: '#2b1a12',
  skyTop: '#f7b267',
  skyMid: '#f4845f',
  skyLow: '#e9c46a',
  sun: '#ffe8a3',
  hillFar: '#b08954',
  hillNear: '#8a5a2b',
  ground: '#6b4423',
  groundTop: '#8a5a2b',
  grass: '#7a9e3f',
  barn: '#a63d2f',
  barnRoof: '#7c2d22',
  kitchenWall: '#e8dcc8',
  kitchenTile: '#c96f4a',
  kitchenFloor: '#8a6f52',
  turkeyBody: '#8a5230',
  turkeyDark: '#6b3d20',
  tail: ['#a0522d', '#d2691e', '#e8a33c', '#c96f4a'],
  head: '#d9a05b',
  beak: '#e8a33c',
  wattle: '#e5534b',
  farmerHat: '#5b3a1e',
  farmerSkin: '#e8b98a',
  farmerShirt: '#4a6b8a',
  farmerOveralls: '#3a4a6b',
  ovenBody: '#4a4a52',
  ovenDoor: '#2b2b31',
  ovenFire: '#ff7b2f',
  knifeBlade: '#d7dce3',
  knifeHandle: '#3a2a1a',
  hay: '#e8c547',
  hayDark: '#c9a227',
  corn: '#f2c94c',
  cornHusk: '#5a8a3f',
  pumpkin: '#e86a1e',
  feather: '#f2e6c9',
  hudBg: 'rgba(43, 26, 18, 0.72)',
  panel: '#2b1a12',
  panelEdge: '#e8a33c',
  text: '#fff3d6',
  muted: '#d9c9a8',
  danger: '#ff5a3c',
  good: '#b5e61d',
  gold: '#e8a33c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'gobble-run.best';
