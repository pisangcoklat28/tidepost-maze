// Tidepost — Pos Terakhir Kampung Tenggelam.
// Every tuning number for the game lives here so the rules read in one place.

export const VIEW = { width: 1280, height: 720 };

// Board geometry on the logical 1280x720 canvas.
export const BOARD = { x: 318, y: 86, width: 918, height: 590, frame: 14 };
export const PANEL = { x: 18, y: 18, width: 276, height: 684 };

export const ROUNDS = [
  { name: 'Gang Pertama', cols: 19, rows: 13, seconds: 150, spirits: 2, gates: 5, stamps: 5, braid: 0.10 },
  { name: 'Pasar Tenggelam', cols: 23, rows: 15, seconds: 165, spirits: 3, gates: 7, stamps: 6, braid: 0.12 },
  { name: 'Menara Lonceng', cols: 27, rows: 17, seconds: 180, spirits: 4, gates: 9, stamps: 7, braid: 0.14 },
];

export const LETTERS_PER_ROUND = 3;
export const PLAYER_SPEED = 5.4; // cells per second
export const SPIRIT_SPEED = 2.15; // cells per second
export const GATE_PERIOD = 14; // seconds between bell tolls
export const SPIRIT_PENALTY_SECONDS = 8;
export const INVULNERABLE_SECONDS = 2.2;
export const STAMP_SCORE = 90;
export const STAMP_SECONDS = 4;
export const DELIVERY_SCORE = 350;
export const STEP_SCORE = -1;
export const WIN_BONUS_PER_SECOND = 10;
export const EXPLORED_RADIUS = 2; // Chebyshev distance around the courier

export const HOUSE_NAMES = ['Rumah Nyi Sari', 'Rumah Pak Darma', 'Rumah Bidan Lastri'];

export const PALETTE = {
  waterDeep: '#07171d',
  waterMid: '#0d2f38',
  waterBright: '#12424a',
  waterExplored: '#1a5a63',
  parchment: '#f2dfba',
  parchmentDim: '#d9c491',
  ink: '#2b1d12',
  gold: '#f4b942',
  ember: '#ff7a45',
  mint: '#7fd1b9',
  roofRed: '#a64a3b',
  plankDark: '#6f4a2f',
  plankLight: '#8a5a35',
  bambooPale: '#c9a86a',
  panel: 'rgba(6, 26, 32, 0.94)',
};
