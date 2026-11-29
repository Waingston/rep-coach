import test from "node:test";
import assert from "node:assert/strict";
import { angleDeg, torsoTiltDeg } from "../src/lib/angles.ts";
import { EXERCISES } from "../src/lib/exercises.ts";
import { RepCounter } from "../src/lib/repCounter.ts";
import { Analyzer, type Landmark } from "../src/lib/analyzer.ts";
import { countError } from "../src/lib/metrics.ts";

const th = EXERCISES.squat.defaults;
type Opts = { n: number; top?: number; bottom: number; period?: number; noise?: number; fps?: number; t0?: number };

/** Синтетическое движение: угол плавно ходит от top до bottom n раз. */
function run(c: RepCounter, { n, top = 172, bottom, period = 2000, noise = 0, fps = 30, t0 = 0 }: Opts) {
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const dt = 1000 / fps;
  const total = 500 + n * period + 600;
  for (let s = 0; s < total; s += dt) {
    const m = s - 500;
    const moving = m >= 0 && m < n * period;
    const a = moving ? top - ((top - bottom) * (1 - Math.cos((2 * Math.PI * m) / period))) / 2 : top;
    c.update(a + noise * rnd(), t0 + s);
  }
}

test("угол и наклон", () => {
  assert.equal(Math.round(angleDeg({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })), 90);
  assert.equal(Math.round(angleDeg({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })), 180);
  assert.equal(Math.round(torsoTiltDeg({ x: 0, y: 0 }, { x: 5, y: 0 })), 90);
});

test("10 полных повторов", () => {
  const c = new RepCounter(th);
  run(c, { n: 10, bottom: 75 });
  assert.deepEqual([c.reps, c.shallow, c.tooFast], [10, 0, 0]);
});

test("низкая частота кадров (12 к/с)", () => {
  const c = new RepCounter(th);
  run(c, { n: 10, bottom: 75, fps: 12 });
  assert.equal(c.reps, 10);
});

test("дрожание точек ±12° не даёт лишних повторов", () => {
  const c = new RepCounter(th);
  run(c, { n: 10, bottom: 75, noise: 12 });
  assert.equal(c.reps, 10);
});

test("неполные приседы не засчитываются", () => {
  const c = new RepCounter(th);
  run(c, { n: 5, bottom: 115 });
  assert.deepEqual([c.reps, c.shallow], [0, 5]);
});

test("покачивание наверху не считается ничем", () => {
  const c = new RepCounter(th);
  run(c, { n: 8, top: 165, bottom: 145 });
  assert.deepEqual([c.reps, c.shallow], [0, 0]);
});

test("пауза внизу с дрожанием у нижнего порога — один повтор", () => {
  const c = new RepCounter(th);
  let t = 0;
  const hold = (angle: (i: number) => number, ms: number) => {
    for (let i = 0; i < ms / 33; i++, t += 33) c.update(angle(i), t);
  };
  hold(() => 170, 500);
  hold(() => 90, 400);
  hold((i) => (i % 8 < 4 ? 94 : 112), 3000);
  hold(() => 170, 600);
  assert.equal(c.reps, 1);
});

test("слишком быстрый повтор отбрасывается", () => {
  const c = new RepCounter({ ...th, smoothMs: 0, confirmMs: 0 });
  run(c, { n: 3, bottom: 75, period: 350 });
  assert.deepEqual([c.reps, c.tooFast], [0, 3]);
});

test("долгая потеря точек сбрасывает попытку, но не счёт", () => {
  const c = new RepCounter(th);
  run(c, { n: 2, bottom: 75 });
  c.update(90, 10000);
  c.update(null, 11000);
  assert.equal(c.phase, "search");
  assert.equal(c.reps, 2);
  run(c, { n: 1, bottom: 75, t0: 12000 });
  assert.equal(c.reps, 3);
});

test("короткая потеря точек не ломает повтор", () => {
  const c = new RepCounter(th);
  for (let t = 0; t < 2000; t += 33) {
    const gap = t >= 1000 && t < 1300;
    c.update(gap ? null : t < 500 || t >= 1300 ? 170 : 80, t);
  }
  assert.equal(c.reps, 1);
});

test("анализатор учитывает пропорции кадра, видимость и позу", () => {
  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  lm[11] = { x: 0.5, y: 0.1, visibility: 0.9 };
  lm[25] = { x: 0.6, y: 0.6, visibility: 0.9 };
  lm[27] = { x: 0.6, y: 0.9, visibility: 0.9 };
  const a = new Analyzer(EXERCISES.squat, th);
  const f = a.process(lm, 1280, 720, 0);
  assert.equal(f.status, "ok");
  // Бедро→колено: 128 px по x и 72 px по y, угол = 90° + atan(72/128)
  assert.ok(f.raw !== null && Math.abs(f.raw - 119.4) < 0.2, String(f.raw));
  assert.equal(new Analyzer(EXERCISES.pushup, th).process(lm, 1280, 720, 0).status, "wrongPose");
  for (const p of lm) p.visibility = 0.2;
  assert.equal(a.process(lm, 1280, 720, 33).status, "lowVisibility");
  assert.equal(a.process(undefined, 1280, 720, 66).status, "noBody");
});

test("пропуски и лишние не компенсируют друг друга", () => {
  assert.equal(countError(20, 2, 2), 0.2);
  assert.equal(countError(0, 0, 0), null);
});
