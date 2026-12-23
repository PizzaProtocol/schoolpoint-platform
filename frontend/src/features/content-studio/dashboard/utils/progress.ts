/**
 * Процент выполнения 0..100. Возвращает 0 при planned <= 0,
 * а также защищает от NaN/Infinity и отрицательных значений.
 */
export function progressPercent(
  actual: number | null | undefined,
  planned: number | null | undefined,
): number {
  const safePlanned = Number.isFinite(planned) ? Number(planned) : 0;
  if (safePlanned <= 0) return 0;

  const safeActual = Number.isFinite(actual) ? Math.max(0, Number(actual)) : 0;
  const percent = (safeActual / safePlanned) * 100;
  if (!Number.isFinite(percent)) return 0;
  return Math.min(100, Math.max(0, Math.round(percent)));
}
