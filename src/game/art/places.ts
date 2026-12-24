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
  /** Two canes carry the road across here. */
  alley?: { from: number; to: number };
  /** Clothes line on two props: x of each end, z, height. */
  washing?: { from: number; to: number; z: number; y: number; towels: number[] };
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
