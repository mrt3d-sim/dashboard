export type Point = readonly [x: number, y: number];

/**
 * SVG path through every point, smooth and monotone between two of them (Steffen 1990): flat at peaks and valleys, so
 * the curve never shows a value the data does not have. The points run in one direction of x, left or right.
 */
export function smoothPath(points: readonly Point[]): string {
  const f = (n: number) => String(Math.round(n * 10) / 10);
  const slope = (i: number) => (points[i + 1]![1] - points[i]![1]) / (points[i + 1]![0] - points[i]![0] || 1);
  const tangent = (i: number): number => {
    if (i === 0) return slope(0);
    if (i === points.length - 1) return slope(i - 1);
    const [a, b] = [slope(i - 1), slope(i)];
    if (a * b <= 0) return 0;
    const [h0, h1] = [points[i]![0] - points[i - 1]![0], points[i + 1]![0] - points[i]![0]];
    return Math.sign(a) * Math.min(2 * Math.abs(a), 2 * Math.abs(b), Math.abs((a * h1 + b * h0) / (h0 + h1)));
  };
  return points.reduce((d, [x, y], i) => {
    if (i === 0) return `M${f(x)} ${f(y)}`;
    const [px, py] = points[i - 1]!;
    const third = (x - px) / 3;
    return `${d}C${f(px + third)} ${f(py + tangent(i - 1) * third)} ${f(x - third)} ${f(y - tangent(i) * third)} ${f(x)} ${f(y)}`;
  }, '');
}
