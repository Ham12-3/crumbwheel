/** How much to draw. Resolution drops first; features only go if that is not enough. */
export interface Quality {
  name: 'high' | 'low' | 'phone';
  shells: number;
  ao: boolean;
  focus: boolean;
  shadowSize: number;
  cascades: number;
  maxRatio: number;
  samples: number;
}
const TIERS: Record<Quality['name'], Quality> = {
  high: { name: 'high', shells: 20, ao: true, focus: true, shadowSize: 2048, cascades: 3, maxRatio: 2, samples: 4 },
  low: { name: 'low', shells: 12, ao: false, focus: false, shadowSize: 1536, cascades: 2, maxRatio: 1, samples: 4 },
  phone: { name: 'phone', shells: 9, ao: false, focus: false, shadowSize: 1024, cascades: 2, maxRatio: 1.5, samples: 4 },
};
export function pickQuality(asked: string | null): Quality {
  if (asked && asked in TIERS) return TIERS[asked as Quality['name']];
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
  if (phone) return TIERS.phone;
  return navigator.hardwareConcurrency >= 8 && /Mac|Apple/.test(navigator.platform) ? TIERS.high : navigator.hardwareConcurrency > 8 ? TIERS.high : TIERS.low;
}

/** Nudges the drawing size so frames keep up. */
export class AutoScale {
  scale = 1;
  private times: number[] = [];
  private calm = 0;
  private readonly target: number;
  constructor(targetMs: number) {
    this.target = targetMs;
  }
  /** Returns true when the scale changed. */
  frame(ms: number): boolean {
    if (ms < 250) this.times.push(ms);
    if (this.times.length < 50) return false;
    const mean = this.times.reduce((a, b) => a + b, 0) / this.times.length;
    this.times = [];
    const before = this.scale;
    if (mean > this.target * 1.12) {
      this.scale = Math.max(0.5, this.scale * Math.max(0.8, Math.sqrt(this.target / mean)));
      this.calm = 0;
    } else if (mean < this.target * 1.02 && ++this.calm > 8 && this.scale < 1) {
      // Only climb back after a long smooth spell, so it does not see-saw.
      this.scale = Math.min(1, this.scale * 1.08);
      this.calm = 0;
    }
    return Math.abs(before - this.scale) > 0.001;
  }
}
