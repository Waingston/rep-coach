export type Point = { x: number; y: number };

/** Угол ABC в градусах (0–180). Точки должны быть в пикселях, а не в долях кадра. */
export function angleDeg(a: Point, b: Point, c: Point): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const len = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (len === 0) return NaN;
  const cos = Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / len));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Наклон корпуса от вертикали: 0 — стоит прямо, 90 — лежит горизонтально. */
export function torsoTiltDeg(shoulder: Point, hip: Point): number {
  return (Math.atan2(Math.abs(shoulder.x - hip.x), Math.abs(shoulder.y - hip.y)) * 180) / Math.PI;
}
