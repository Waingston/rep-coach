import { angleDeg, torsoTiltDeg, type Point } from "./angles.ts";
import type { Exercise, Thresholds } from "./exercises.ts";
import { RepCounter, type RepEvent } from "./repCounter.ts";

export type Landmark = { x: number; y: number; visibility?: number };
export type Frame = {
  t: number;
  raw: number | null;
  side: 0 | 1;
  visibility: number;
  tilt: number | null;
  status: "ok" | "noBody" | "lowVisibility" | "wrongPose";
  event: RepEvent | null;
};

/** Точки тела → угол нужного сустава → счётчик. */
export class Analyzer {
  readonly counter: RepCounter;
  private side: 0 | 1 = 0;
  private ex: Exercise;
  private th: Thresholds;

  constructor(ex: Exercise, th: Thresholds) {
    this.ex = ex;
    this.th = th;
    this.counter = new RepCounter(th);
  }

  setThresholds(th: Thresholds) {
    this.th = th;
    this.counter.setThresholds(th);
  }

  /** w и h — размер кадра: MediaPipe даёт координаты в долях, без пересчёта углы исказятся. */
  process(lm: Landmark[] | undefined, w: number, h: number, t: number): Frame {
    if (!lm) return this.out(null, t, 0, null, "noBody");
    const px = (i: number): Point => ({ x: lm[i].x * w, y: lm[i].y * h });
    const idx = (s: 0 | 1) => [...this.ex.joints[s], 11 + s, 23 + s];
    const vis = (s: 0 | 1) => Math.min(...idx(s).map((i) => lm[i].visibility ?? 0));

    // Сторону меняем только между повторами и только если другая видна заметно лучше.
    const p = this.counter.phase;
    const other: 0 | 1 = this.side === 0 ? 1 : 0;
    if ((p === "search" || p === "up") && vis(other) > vis(this.side) + 0.15) this.side = other;

    const v = vis(this.side);
    if (v < this.th.minVisibility) return this.out(null, t, v, null, "lowVisibility");
    const tilt = torsoTiltDeg(px(11 + this.side), px(23 + this.side));
    if (tilt < this.ex.tilt[0] || tilt > this.ex.tilt[1]) return this.out(null, t, v, tilt, "wrongPose");
    const [a, b, c] = this.ex.joints[this.side];
    return this.out(angleDeg(px(a), px(b), px(c)), t, v, tilt, "ok");
  }

  private out(
    raw: number | null,
    t: number,
    visibility: number,
    tilt: number | null,
    status: Frame["status"],
  ): Frame {
    return { t, raw, side: this.side, visibility, tilt, status, event: this.counter.update(raw, t) };
  }
}
