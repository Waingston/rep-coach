/** Ошибка счёта: пропуски и лишние складываются, чтобы они не скрывали друг друга. */
export function countError(actual: number, missed: number, extra: number): number | null {
  return actual > 0 ? (missed + extra) / actual : null;
}
