/** What stands where. x runs along the street, y is up, z is right. One unit is about 5 cm. */
export interface House { from: number; to: number; ridge: number; cover: 'slate' | 'tile' }
/** Something on a roof slope: along the street, side (-1 left, 1 right), and how far down from the ridge. */
export interface OnRoof { x: number; side: -1 | 1; down: number }
/** Something lying on the road, clear of the riding line. */
export interface Lost { name: string; s: number; e: number; y?: number; turn?: [number, number, number]; scale?: number }

export interface Place {
  houses: House[];
  /** Party walls that stick up through the roof, with a coping on top. */
  parapets: { x: number; ridge: number; rise: number }[];
  /** Brick end wall facing back down the street. */
  gable?: { x: number; ridge: number };
  /** x, y, z, turn, and which row of pots it wears. */
  stacks: [number, number, number, number?, ('A' | 'B' | 'C')?][];
  smoking: number[];
  skylights: OnRoof[];
  dormers: OnRoof[];
  aerials: [number, number, number, number][];
  /** Where the terrace carries on beyond our own roofs. */
  terraceFrom: number;
  bakery: boolean;
  /** More brick end walls. */
  gables?: { x: number; ridge: number }[];
  /** Washing strung between two poles: x of each end, z, height, and what hangs where. */
  lines?: { from: number; to: number; z: number; y: number; items: [string, number][]; /** What hangs there at Christmas instead. */ xmas?: [string, number][] }[];
  /** Bunting over the finish. */
  bunting?: boolean;
  /** Two canes carry the road across here. */
  alley?: { from: number; to: number };
  /** Clothes line on two props: x of each end, z, height. */
  washing?: { from: number; to: number; z: number; y: number; towels: number[] };
  /** Father Christmas and the trees. The first number is always which stack. */
  xmas?: {
    /** On a stack's ledge: how far along it, and which way he faces. */
    waving: [number, number, number][];
    /** Climbing into a pot, or head first down one: which pot. */
    climbing: [number, number][];
    stuck: [number, number][];
    /** Growing out of a pot: which pot, and how big. */
    trees: [number, number, number][];
  };
  /** Level 4: tables end to end on a flat roof. Where they start, how many, the middle, and the height of the cloth. */
  table?: { from: number; count: number; z: number; top: number };
  /** Level 5: the middle of the clock tower. */
  tower?: { x: number; z: number };
  /** The sun climbs as you ride: degrees left of straight ahead and degrees up, at the start and at the finish. */
  sunrise?: { from: [number, number]; to: [number, number] };
  lost: Lost[];
  feather: [number, number, number];
}

export const corner: Place = {
  houses: [{ from: -24, to: 96, ridge: -2.5, cover: 'slate' }],
  parapets: [], stacks: [[47, -30, 24], [97, -23, -3, 0.01], [-21, -30, -34, 0.02]], smoking: [], skylights: [], dormers: [],
  aerials: [[66, -10.5, -11, 0.62]], terraceFrom: 146, bakery: false,
  lost: [{ name: 'ticket', s: 11.2, e: -1.62, y: 0.035, turn: [0.05, 0.45, 0.03], scale: 0.95 }],
  feather: [16.4, -2.7, 1.85],
};

export const sill: Place = {
  houses: [
    { from: -60, to: 146, ridge: -2.5, cover: 'slate' },
    { from: 146, to: 262, ridge: -4, cover: 'tile' },
    { from: 289, to: 446, ridge: -3, cover: 'slate' },
  ],
  parapets: [{ x: 146, ridge: -2.5, rise: 1.7 }, { x: 260, ridge: -4, rise: 2.0 }, { x: 291, ridge: -3, rise: 1.0 }],
  gable: { x: 288.2, ridge: -3 },
  stacks: [[64, -30, 24, 0, 'B'], [146, -31, 27], [146, -40, -48, 0.01, 'C'], [214, -32, 12, 0.02, 'C'], [260, -31, 27, Math.PI, 'B'], [316, -30, 21, 0, 'A'], [372, -38, 9, 0, 'B'], [418, -27, -22, 0.01, 'C']],
  smoking: [1, 3, 5],
  skylights: [{ x: 92, side: -1, down: 24 }, { x: 176, side: -1, down: 30 }, { x: 312, side: -1, down: 26 }, { x: 356, side: -1, down: 38 }],
  dormers: [{ x: 118, side: -1, down: 46 }, { x: 236, side: -1, down: 44 }, { x: 396, side: -1, down: 50 }],
  aerials: [[78, -10.5, 6, 0.62], [168, -15, 13, 0.7], [334, -14, 8, 0.66], [404, -12, -2, 0.7]],
  terraceFrom: 520, bakery: true,
  alley: { from: 262, to: 289 },
  washing: { from: 256, to: 297, z: -21, y: 8.5, towels: [265.5, 281.5] },
  xmas: { waving: [[1, -10, Math.PI - 0.32]], climbing: [[6, 0]], stuck: [[4, 3]], trees: [[0, 0, 0.72], [3, 2, 0.95], [5, 1, 0.8], [6, 2, 0.8]] },
  lost: [
    { name: 'button', s: 34, e: 1.72, y: 0.03, turn: [0, 0.4, 0.04], scale: 0.62 },
    { name: 'ticket', s: 57, e: -1.7, y: 0.035, turn: [0.05, 0.45, 0.03], scale: 0.95 },
    { name: 'match', s: 72.6, e: 1.45, y: 0.02, turn: [0, 0.5, 0], scale: 1 },
    { name: 'leaf', s: 101, e: 1.45, y: 0.02, turn: [0.05, 2.2, 0], scale: 0.8 },
    { name: 'thimble', s: 128, e: 1.55, y: 0.0, turn: [0, 0, 0], scale: 0.85 },
    { name: 'peg', s: 196, e: -1.6, y: 0.0, turn: [0, 1.2, 0], scale: 0.9 },
    { name: 'button', s: 262, e: -1.55, y: 0.03, turn: [0, 0.2, 0], scale: 0.55 },
    { name: 'peg', s: 274, e: 1.5, y: 0.0, turn: [0, -0.35, 0], scale: 0.9 },
    { name: 'leaf', s: 325, e: 1.5, y: 0.02, turn: [0, 0.6, 0], scale: 0.7 },
    { name: 'match', s: 385, e: -1.5, y: 0.02, turn: [0, -0.7, 0], scale: 1 },
    { name: 'saucer', s: 419.8, e: 0, y: 0.0, turn: [0, 0, 0], scale: 1.05 },
  ],
  feather: [48, -2.7, 1.85],
};

/** Level 2. Two streets back to back, with a yard full of washing between them. */
export const lines: Place = {
  houses: [
    { from: -60, to: 134, ridge: -2.5, cover: 'slate' },
    { from: 134, to: 249, ridge: -3.6, cover: 'tile' },
    { from: 285, to: 540, ridge: -3.4, cover: 'slate' },
  ],
  parapets: [{ x: 134, ridge: -2.5, rise: 1.4 }, { x: 247.5, ridge: -3.6, rise: 1.2 }, { x: 287.5, ridge: -3.4, rise: 1.0 }, { x: 420, ridge: -3.4, rise: 1.5 }],
  gable: { x: 284.6, ridge: -3.4 },
  stacks: [[30, -31, -26, 0.01, 'B'], [134, -31, 28, 0, 'A'], [134, -36, -34, 0.02, 'C'], [196, -40, -24, 0, 'B'], [238, -34, 40, 0.01, 'C'], [332, -32, 27, 0, 'A'], [420, -30, 27, 0.01, 'B'], [420, -36, -34, 0, 'C'], [492, -30, -20, 0, 'A']],
  smoking: [1, 3, 7],
  skylights: [{ x: 78, side: -1, down: 26 }, { x: 166, side: -1, down: 30 }, { x: 306, side: -1, down: 26 }, { x: 400, side: 1, down: 22 }],
  dormers: [{ x: 104, side: 1, down: 44 }, { x: 220, side: -1, down: 46 }, { x: 368, side: 1, down: 44 }],
  aerials: [[50, -10.5, -9, 0.62], [174, -14, -12, 0.7], [318, -14, -11, 0.66], [446, -12, 14, 0.7]],
  terraceFrom: 600, bakery: false, bunting: true,
  lines: [
    { from: 40, to: 92, z: 27, y: 10, items: [['shirt', 53], ['socks', 66], ['towel', 75], ['socks', 84]], xmas: [['stocking', 52], ['stocking', 58], ['coat', 70], ['trousers', 82]] },
    { from: 150, to: 200, z: -17, y: 8.5, items: [['towel', 160], ['shirt', 176], ['socks', 190]], xmas: [['trousers', 159], ['coat', 172], ['socks', 183], ['stocking', 190]] },
    // Either side of the road across the yard. The spoons hang from lines tied between these two.
    { from: 246, to: 289, z: 2.4, y: 8.9, items: [['shirt', 260], ['towel', 273.5], ['socks', 281]], xmas: [['stocking', 254], ['coat', 264], ['trousers', 275], ['stocking', 283]] },
    { from: 246, to: 289, z: 17.4, y: 8.9, items: [['sheet', 268], ['socks', 285]], xmas: [['stocking', 252], ['sheet', 268], ['stocking', 285]] },
    { from: 247, to: 288, z: -20, y: 12, items: [['sheet', 267]] },
    { from: 247, to: 288, z: 42, y: 13, items: [['shirt', 258], ['shirt', 277]], xmas: [['shirt', 258], ['coat', 277]] },
    { from: 344, to: 392, z: -24, y: 8, items: [['shirt', 358], ['towel', 374], ['socks', 384]], xmas: [['coat', 356], ['trousers', 368], ['stocking', 377], ['stocking', 384]] },
  ],
  xmas: { waving: [[5, -10, Math.PI - 0.32]], climbing: [[2, 3]], stuck: [[6, 0]], trees: [[0, 3, 0.75], [1, 0, 0.8], [3, 3, 0.85], [8, 3, 0.85]] },
  lost: [
    { name: 'peg', s: 26, e: 1.9, turn: [0, 0.6, 0], scale: 0.9 },
    { name: 'button', s: 58, e: -1.6, y: 0.03, turn: [0, 0.4, 0.04], scale: 0.62 },
    { name: 'leaf', s: 90, e: 1.5, y: 0.02, turn: [0.05, 2.2, 0], scale: 0.8 },
    { name: 'thimble', s: 118, e: -1.9, turn: [0, 0, 0], scale: 0.85 },
    { name: 'peg', s: 160, e: 1.7, turn: [0, -0.8, 0], scale: 0.9 },
    { name: 'match', s: 200, e: 1.5, y: 0.02, turn: [0, 0.5, 0], scale: 1 },
    { name: 'peg', s: 230, e: -1.5, turn: [0, 1.2, 0], scale: 0.9 },
    { name: 'button', s: 292, e: 1.7, y: 0.03, turn: [0, 0.2, 0], scale: 0.55 },
    { name: 'ticket', s: 334, e: 1.8, y: 0.035, turn: [0.05, 0.45, 0.03], scale: 0.95 },
    { name: 'leaf', s: 390, e: -1.6, y: 0.02, turn: [0, 0.6, 0], scale: 0.7 },
    { name: 'thimble', s: 446, e: 1.5, turn: [0, 0, 0], scale: 0.85 },
  ],
  feather: [20, -2.7, 1.85],
};

/** Level 3. The road runs between long rows of smoking pots, with open sky where the gull comes in. */
const ROW = Math.PI / 2;
export const chimneys: Place = {
  houses: [
    { from: -60, to: 124, ridge: -2.5, cover: 'tile' },
    { from: 124, to: 270, ridge: -3.2, cover: 'slate' },
    { from: 270, to: 560, ridge: -2.8, cover: 'slate' },
  ],
  parapets: [{ x: 124, ridge: -2.5, rise: 1.3 }, { x: 270, ridge: -2.8, rise: 1.2 }, { x: 420, ridge: -2.8, rise: 1.4 }],
  stacks: [
    [34, -31, 25, 0, 'B'], [124, -33, 26, 0, 'C'],
    // The first wind: it blows from the left row to the right one, across the road.
    [146, -39, -14.5, ROW, 'A'], [184, -39.6, -14.8, ROW + 0.01, 'C'], [156, -41, 14.5, ROW, 'B'],
    [222, -38, 34, 0, 'A'], [246, -36, -36, 0.02, 'B'],
    // The row itself, close on both sides.
    [298, -37.5, 1.4, ROW, 'C'], [292, -39, -25, ROW, 'A'], [330, -40, -27, ROW + 0.01, 'B'],
    [420, -33, 34, 0, 'C'], [392, -40, -15, ROW, 'B'], [470, -33, 26, 0.01, 'A'],
  ],
  smoking: [2, 3, 4, 7, 8, 11],
  skylights: [{ x: 62, side: 1, down: 24 }, { x: 206, side: 1, down: 22 }, { x: 352, side: 1, down: 28 }],
  dormers: [{ x: 92, side: 1, down: 44 }, { x: 232, side: -1, down: 46 }, { x: 446, side: -1, down: 46 }],
  aerials: [[76, -12.5, 9, 0.66], [212, -13, -12, 0.7], [360, -13, -14, 0.66], [452, -12, 12, 0.7]],
  terraceFrom: 620, bakery: false, bunting: true,
  xmas: { waving: [[1, -10, Math.PI - 0.32]], climbing: [[5, 0]], stuck: [[6, 3], [9, 1]], trees: [[0, 0, 0.75], [1, 0, 0.7], [5, 3, 0.8], [10, 0, 0.8], [12, 1, 0.85]] },
  lost: [
    { name: 'leaf', s: 30, e: 1.9, y: 0.02, turn: [0, 0.6, 0], scale: 0.7 },
    { name: 'feather', s: 52, e: 1.3, y: 0.06, turn: [0.1, 0.8, 0], scale: 0.8 },
    { name: 'button', s: 108, e: -1.7, y: 0.03, turn: [0, 0.4, 0.04], scale: 0.62 },
    { name: 'leaf', s: 139, e: 1.6, y: 0.02, turn: [0.05, 2.2, 0], scale: 0.8 },
    { name: 'feather', s: 200, e: -1.2, y: 0.06, turn: [0.1, -0.5, 0], scale: 0.8 },
    { name: 'match', s: 262, e: 1.4, y: 0.02, turn: [0, 0.5, 0], scale: 1 },
    { name: 'ticket', s: 318, e: -1.6, y: 0.035, turn: [0.05, 0.45, 0.03], scale: 0.95 },
    { name: 'thimble', s: 366, e: -1.7, turn: [0, 0, 0], scale: 0.85 },
    { name: 'feather', s: 382, e: 1.4, y: 0.06, turn: [0.1, 1.4, 0], scale: 0.8 },
    { name: 'leaf', s: 446, e: 1.6, y: 0.02, turn: [0, 0.6, 0], scale: 0.7 },
  ],
  feather: [16, -2.7, 1.85],
};

/** Level 4. Off the slates and on to a roof terrace, where somebody has laid a very long table for tea. */
export const tea: Place = {
  houses: [{ from: -60, to: 46, ridge: -2.5, cover: 'slate' }],
  parapets: [{ x: 46, ridge: -2.5, rise: 0.9 }],
  stacks: [
    [22, -31, -26, 0.01, 'B'], [104, -31, 35, 0, 'A'], [172, -32, -31, 0.01, 'C'], [250, -31, 38, 0, 'B'],
    [318, -32, -30, 0, 'A'], [398, -31, 36, 0.01, 'C'], [468, -32, -30, 0, 'B'],
  ],
  smoking: [1, 3, 4],
  skylights: [], dormers: [{ x: 22, side: 1, down: 44 }],
  aerials: [[30, -10.5, 9, 0.62]],
  terraceFrom: 620, bakery: false, bunting: true,
  xmas: { waving: [[3, -10, Math.PI - 0.32]], climbing: [[2, 3]], stuck: [[5, 0]], trees: [[0, 3, 0.75], [1, 0, 0.8], [4, 3, 0.85], [6, 3, 0.85]] },
  table: { from: 52, count: 7, z: 2.2, top: -2.6 },
  lost: [
    { name: 'leaf', s: 26, e: 1.9, y: 0.02, turn: [0, 0.6, 0], scale: 0.7 },
    { name: 'button', s: 95, e: -1.7, y: 0.03, turn: [0, 0.4, 0.04], scale: 0.62 },
    { name: 'match', s: 163, e: 1.6, y: 0.02, turn: [0, 0.5, 0], scale: 1 },
    { name: 'thimble', s: 206, e: -1.7, turn: [0, 0, 0], scale: 0.85 },
    { name: 'ticket', s: 262, e: 1.6, y: 0.035, turn: [0.05, 0.45, 0.03], scale: 0.95 },
    { name: 'button', s: 352, e: 1.8, y: 0.03, turn: [0, 0.2, 0], scale: 0.55 },
    { name: 'leaf', s: 462, e: -1.6, y: 0.02, turn: [0, 0.6, 0], scale: 0.7 },
  ],
  feather: [16, -2.7, 1.85],
};

export const tower: Place = {
  houses: [{ from: -60, to: 37, ridge: -2.5, cover: 'slate' }],
  parapets: [],
  stacks: [
    [16, -31, -25, 0.01, 'B'], [62, -33, 52, 0, 'A'], [132, -31, 14, 0, 'C'], [140, -32, -52, 0.02, 'B'], [56, -33, -98, 0, 'A'], [-14, -32, -56, 0.01, 'C'],
  ],
  smoking: [1, 2, 4, 5],
  skylights: [{ x: 14, side: 1, down: 24 }], dormers: [],
  aerials: [[24, -10.5, 11, 0.62]],
  terraceFrom: 190, bakery: false, bunting: true,
  xmas: { waving: [[0, 10, Math.PI + 0.2]], climbing: [], stuck: [[2, 0]], trees: [[0, 0, 0.8], [1, 3, 0.8], [3, 1, 0.8]] },
  tower: { x: 66.85, z: -23.51 },
  sunrise: { from: [74, 6], to: [7, 15] },
  lost: [
    { name: 'button', s: 14, e: 1.8, y: 0.03, turn: [0, 0.4, 0.04], scale: 0.62 },
    { name: 'ticket', s: 82, e: 1.8, y: 0.035, turn: [0.05, 0.45, 0.03], scale: 0.95 },
    { name: 'match', s: 174, e: 1.7, y: 0.02, turn: [0, 0.5, 0], scale: 1 },
    { name: 'thimble', s: 246, e: 1.8, turn: [0, 0, 0], scale: 0.85 },
    { name: 'leaf', s: 352, e: 1.8, y: 0.02, turn: [0, 0.6, 0], scale: 0.7 },
    { name: 'button', s: 452, e: 1.8, y: 0.03, turn: [0, 0.2, 0], scale: 0.55 },
  ],
  feather: [16, -2.7, 1.85],
};
