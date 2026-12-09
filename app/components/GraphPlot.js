"use client";

import { useId } from "react";

/* ---------- Graph plotter for sheet questions that have `graph_data` ---------- */

const fmtNum = (n) => String(+n.toFixed(2)).replace("-", "−"); // typographic minus, no 1e-16 noise

// A tick spacing of 1, 2, 5 or 10 × 10ⁿ that gives roughly six grid cells across `span`.
function niceStep(span) {
  const raw = Math.max(span, 1e-9) / 6;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

/**
 * Coordinate grid built with plain React SVG elements (no HTML injection).
 *   points: [[x, y], ...] straight from the sheet's graph_data column.
 * The range always includes the axes, grows to fit every point, and the plotted
 * points are labelled. Collinear points are drawn as one straight line running to
 * the edges of the grid; anything else is joined point to point.
 */
export default function GraphPlot({ points }) {
  const clipId = useId().replace(/:/g, "");
  const W = 320;
  const H = 320;
  const pad = 34;

  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const stepX = niceStep(Math.max(...xs, 0) - Math.min(...xs, 0));
  const stepY = niceStep(Math.max(...ys, 0) - Math.min(...ys, 0));
  const minX = Math.floor(Math.min(...xs, 0) / stepX) * stepX - stepX;
  const maxX = Math.ceil(Math.max(...xs, 0) / stepX) * stepX + stepX;
  const minY = Math.floor(Math.min(...ys, 0) / stepY) * stepY - stepY;
  const maxY = Math.ceil(Math.max(...ys, 0) / stepY) * stepY + stepY;

  const sx = (x) => pad + ((x - minX) / (maxX - minX)) * (W - 2 * pad);
  const sy = (y) => H - pad - ((y - minY) / (maxY - minY)) * (H - 2 * pad);

  const ticks = (min, max, step) => {
    const out = [];
    for (let k = Math.ceil(min / step - 1e-9); k * step <= max + 1e-9; k++) out.push(+(k * step).toFixed(10));
    return out;
  };
  const xTicks = ticks(minX, maxX, stepX);
  const yTicks = ticks(minY, maxY, stepY);

  // Are all points on one straight line? (cross product against the first two distinct points)
  const [a] = points;
  const b = points.find((p) => p[0] !== a[0] || p[1] !== a[1]);
  const collinear = points.every(
    (p) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) < 1e-9
  );
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const far = (maxX - minX + maxY - minY) * 2;
  const len = Math.hypot(dx, dy);
  const line = collinear
    ? { x1: a[0] - (dx / len) * far, y1: a[1] - (dy / len) * far, x2: a[0] + (dx / len) * far, y2: a[1] + (dy / len) * far }
    : null;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} role="img" aria-label={`Graph through the points ${points.map(([x, y]) => `(${fmtNum(x)}, ${fmtNum(y)})`).join(", ")}`}>
      <defs>
        <clipPath id={clipId}>
          <rect x={pad} y={pad} width={W - 2 * pad} height={H - 2 * pad} />
        </clipPath>
      </defs>

      {xTicks.map((t) => <line key={`gx${t}`} className="gl" x1={sx(t)} y1={sy(minY)} x2={sx(t)} y2={sy(maxY)} />)}
      {yTicks.map((t) => <line key={`gy${t}`} className="gl" x1={sx(minX)} y1={sy(t)} x2={sx(maxX)} y2={sy(t)} />)}

      <line className="ax" x1={sx(minX)} y1={sy(0)} x2={sx(maxX)} y2={sy(0)} />
      <line className="ax" x1={sx(0)} y1={sy(minY)} x2={sx(0)} y2={sy(maxY)} />
      <text className="tx acc" x={sx(maxX) - 4} y={sy(0) - 8} textAnchor="end">x</text>
      <text className="tx acc" x={sx(0) + 9} y={sy(maxY) + 12}>y</text>

      {xTicks.filter((t) => t !== 0).map((t) => (
        <text key={`lx${t}`} className="tx soft" x={sx(t)} y={sy(0) + 15} textAnchor="middle">{fmtNum(t)}</text>
      ))}
      {yTicks.filter((t) => t !== 0).map((t) => (
        <text key={`ly${t}`} className="tx soft" x={sx(0) - 7} y={sy(t) + 4} textAnchor="end">{fmtNum(t)}</text>
      ))}

      <g clipPath={`url(#${clipId})`}>
        {line ? (
          <line className="ln" x1={sx(line.x1)} y1={sy(line.y1)} x2={sx(line.x2)} y2={sy(line.y2)} />
        ) : (
          <polyline className="ln" fill="none" points={points.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} />
        )}
      </g>

      {points.map(([x, y], i) => {
        const left = sx(x) > W - pad - 60;
        return (
          <g key={i}>
            <circle className="pt" cx={sx(x)} cy={sy(y)} r="5" />
            <text className="tx" x={sx(x) + (left ? -9 : 9)} y={sy(y) - 8} textAnchor={left ? "end" : "start"}>
              ({fmtNum(x)}, {fmtNum(y)})
            </text>
          </g>
        );
      })}
    </svg>
  );
}
