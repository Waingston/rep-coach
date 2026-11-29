import type { Thresholds } from "./exercises.ts";

export type Phase = "search" | "up" | "moving" | "down";
export type RepEvent =
  | { type: "rep"; t: number; minAngle: number; durationMs: number }
  | { type: "shallow"; t: number; minAngle: number }
  | { type: "tooFast"; t: number; durationMs: number };

/**
 * Счётчик повторов — автомат состояний:
 *   search → up → moving → down → up (= повтор)
 *                    └─ вернулся вверх, не дойдя до низа → неполный повтор
 * Два порога (гистерезис) + подтверждение по времени + минимальная длительность
 * защищают от дрожания точек и двойного счёта.
 */
export class RepCounter {
  phase: Phase = "search";
  angle: number | null = null;
  reps = 0;
  shallow = 0;
  tooFast = 0;
  depths: number[] = [];

  private lastT: number | null = null;
  private lastSeen: number | null = null;
  private since: number | null = null; // когда угол зашёл за нужный порог
  private startT = 0;
  private minAngle = 180;
  private th: Thresholds;

  constructor(th: Thresholds) {
    this.th = th;
  }

  setThresholds(th: Thresholds) {
    this.th = th;
  }

  /** raw = null, если точки не видны или поза не подходит. t — время в мс. */
  update(raw: number | null, t: number): RepEvent | null {
    if (this.lastSeen !== null && t - this.lastSeen > this.th.maxGapMs) this.reset();
    if (raw === null || !Number.isFinite(raw)) {
      this.since = null;
      return null;
    }
    this.lastSeen = t;

    // Экспоненциальное сглаживание, не зависящее от частоты кадров.
    const dt = this.lastT === null ? 0 : Math.max(0, t - this.lastT);
    this.lastT = t;
    const k = this.th.smoothMs <= 0 ? 1 : 1 - Math.exp(-dt / this.th.smoothMs);
    this.angle = this.angle === null ? raw : this.angle + k * (raw - this.angle);
    const a = this.angle;
    const { upAngle, downAngle, shallowMargin } = this.th;

    switch (this.phase) {
      case "search":
        if (this.held(a > upAngle, t)) this.go("up");
        return null;

      case "up":
        if (a < upAngle) {
          this.go("moving");
          this.startT = t;
          this.minAngle = a;
        }
        return null;

      case "moving":
        this.minAngle = Math.min(this.minAngle, a);
        if (a < downAngle) {
          if (this.held(true, t)) this.go("down");
          return null;
        }
        if (this.held(a > upAngle, t)) {
          const min = this.minAngle;
          this.go("up");
          if (min < upAngle - shallowMargin) {
            this.shallow++;
            return { type: "shallow", t, minAngle: min };
          }
        }
        return null;

      case "down": {
        this.minAngle = Math.min(this.minAngle, a);
        if (!this.held(a > upAngle, t)) return null;
        const durationMs = t - this.startT;
        const min = this.minAngle;
        this.go("up");
        if (durationMs < this.th.minRepMs) {
          this.tooFast++;
          return { type: "tooFast", t, durationMs };
        }
        this.reps++;
        this.depths.push(min);
        return { type: "rep", t, minAngle: min, durationMs };
      }
    }
  }

  private held(cond: boolean, t: number): boolean {
    if (!cond) {
      this.since = null;
      return false;
    }
    if (this.since === null) this.since = t;
    return t - this.since >= this.th.confirmMs;
  }

  private go(p: Phase) {
    this.phase = p;
    this.since = null;
  }

  /** Сброс текущей попытки; уже засчитанные повторы остаются. */
  private reset() {
    this.go("search");
    this.angle = null;
    this.lastT = null;
    this.lastSeen = null;
  }
}
