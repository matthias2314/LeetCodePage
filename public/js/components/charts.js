/**
 * charts.js — small hand-made SVG charts (no chart library).
 *
 * SVG is to drawings what HTML is to documents: elements in the DOM, styled
 * by CSS. Colours come from classes (.level-easy etc.) and CSS variables, so
 * charts follow dark mode with no JS redraw.
 *
 * Coordinates: viewBox="0 0 W H" defines an internal canvas of W×H units that
 * is scaled to whatever size CSS gives the <svg>. (0,0) is the TOP-left, so y grows
 * downwards, the opposite of a maths plot.
 */
import { el, svgEl } from "../core/dom.js";
import { levelClass } from "../core/format.js";

/**
 * Donut chart.
 * @param {{label: string, value: number}[]} segments  label must be Easy/Medium/Hard
 */
export function donutChart(segments, { centerLabel = "Solved" } = {}) {
  const size = 160;
  const stroke = 22;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const gap = total > 0 && segments.filter((s) => s.value).length > 1 ? 3 : 0;

  let offset = 0;
  const arcs = segments.map((segment) => {
    const length = total ? (segment.value / total) * circumference : 0;
    // A circle's stroke drawn as one dash of `length`, shifted by `offset`
    const arc = svgEl("circle", {
      class: `donut-segment ${levelClass(segment.label)}`,
      cx: size / 2,
      cy: size / 2,
      r: radius,
      "stroke-width": stroke,
      "stroke-dasharray": `${Math.max(0, length - gap)} ${circumference}`,
      "stroke-dashoffset": -offset,
    });
    arc.append(svgEl("title", {}, `${segment.label}: ${segment.value}`));
    offset += length;
    return arc;
  });

  return svgEl(
    "svg",
    {
      class: "donut",
      viewBox: `0 0 ${size} ${size}`,
      role: "img",
      "aria-label": segments.map((s) => `${s.label} ${s.value}`).join(", "),
    },
    svgEl("circle", { class: "donut-track", cx: size / 2, cy: size / 2, r: radius, "stroke-width": stroke }),
    // Rotate -90° so the first segment starts at 12 o'clock instead of 3 o'clock
    svgEl("g", { transform: `rotate(-90 ${size / 2} ${size / 2})` }, arcs),
    svgEl("text", { class: "donut-value", x: "50%", y: "48%" }, String(total)),
    svgEl("text", { class: "donut-label", x: "50%", y: "62%" }, centerLabel),
  );
}

/** Legend for the donut: coloured dot, label, count, percentage. */
export function donutLegend(segments) {
  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1;
  return segments.map((s) =>
    el(
      "li",
      { class: `legend-item ${levelClass(s.label)}` },
      el("span", { class: "dot" }),
      el("span", { class: "legend-label" }, s.label),
      el("span", { class: "legend-value" }, String(s.value)),
      el("span", { class: "legend-percent" }, `${Math.round((s.value / total) * 100)}%`),
    ),
  );
}

/**
 * Area/line chart.
 * @param {{label: string, value: number}[]} points  in x order
 */
export function lineChart(points, { width = 640, height = 240 } = {}) {
  const pad = { top: 16, right: 16, bottom: 28, left: 34 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(1, ...points.map((p) => p.value)));

  // "Scales": convert data values into SVG coordinates
  const x = (i) => pad.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v) => pad.top + innerH - (v / max) * innerH;

  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
  const grid = ticks.map((t) =>
    svgEl("g", { class: "chart-grid" },
      svgEl("line", { x1: pad.left, x2: width - pad.right, y1: y(t), y2: y(t) }),
      svgEl("text", { class: "chart-axis", x: pad.left - 8, y: y(t), "text-anchor": "end", "dominant-baseline": "middle" }, String(Math.round(t))),
    ),
  );

  const linePath = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const areaPath = `${linePath} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;

  const labels = points.map((p, i) =>
    svgEl("text", { class: "chart-axis", x: x(i), y: height - 8, "text-anchor": "middle" }, p.label),
  );

  const dots = points.map((p, i) => {
    const dot = svgEl("circle", { class: "chart-dot", cx: x(i), cy: y(p.value), r: 3.5 });
    dot.append(svgEl("title", {}, `${p.label}: ${p.value}`));
    return dot;
  });

  return svgEl(
    "svg",
    {
      class: "line-chart",
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-label": points.map((p) => `${p.label}: ${p.value}`).join(", "),
    },
    svgEl("defs", {},
      svgEl("linearGradient", { id: "area-gradient", x1: 0, y1: 0, x2: 0, y2: 1 },
        svgEl("stop", { offset: "0%", class: "area-stop-top" }),
        svgEl("stop", { offset: "100%", class: "area-stop-bottom" }),
      ),
    ),
    grid,
    svgEl("path", { class: "chart-area", d: areaPath, fill: "url(#area-gradient)" }),
    svgEl("path", { class: "chart-line", d: linePath }),
    dots,
    labels,
  );
}

/**
 * Stacked column chart.
 * @param {string[]} categories            x-axis labels
 * @param {{label: string, values: number[]}[]} series  one per stack layer (Easy/Medium/Hard)
 */
export function stackedColumns(categories, series, { width = 640, height = 240, xLabel = "" } = {}) {
  const pad = { top: 20, right: 16, bottom: xLabel ? 44 : 30, left: 34 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const totals = categories.map((_, i) => series.reduce((sum, s) => sum + s.values[i], 0));
  const max = niceMax(Math.max(1, ...totals));
  const band = innerW / categories.length;
  const barW = Math.min(48, band * 0.55);
  const y = (v) => pad.top + innerH - (v / max) * innerH;

  const ticks = [0, max / 2, max];
  const grid = ticks.map((t) =>
    svgEl("g", { class: "chart-grid" },
      svgEl("line", { x1: pad.left, x2: width - pad.right, y1: y(t), y2: y(t) }),
      svgEl("text", { class: "chart-axis", x: pad.left - 8, y: y(t), "text-anchor": "end", "dominant-baseline": "middle" }, String(Math.round(t))),
    ),
  );

  const columns = categories.map((category, i) => {
    const cx = pad.left + band * i + band / 2;
    let base = 0;
    const rects = series.map((s) => {
      const value = s.values[i];
      const rect = svgEl("rect", {
        class: `chart-bar ${levelClass(s.label)}`,
        x: cx - barW / 2,
        y: y(base + value),
        width: barW,
        height: y(base) - y(base + value),
        rx: 3,
      });
      rect.append(svgEl("title", {}, `${s.label}, rating ${category}: ${value}`));
      base += value;
      return value ? rect : null;
    });
    return svgEl("g", {},
      rects,
      totals[i] ? svgEl("text", { class: "chart-value", x: cx, y: y(totals[i]) - 6, "text-anchor": "middle" }, String(totals[i])) : null,
      svgEl("text", { class: "chart-axis", x: cx, y: pad.top + innerH + 18, "text-anchor": "middle" }, category),
    );
  });

  const axisTitle = xLabel
    ? svgEl("text", { class: "chart-axis chart-axis-title", x: pad.left + innerW / 2, y: height - 6, "text-anchor": "middle" }, xLabel)
    : null;

  return svgEl(
    "svg",
    { class: "column-chart", viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": "Rating distribution" },
    grid,
    columns,
    axisTitle,
  );
}

/** Horizontal bars as plain HTML (easier text layout than SVG). */
export function topicBars(items) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return items.map((item) =>
    el(
      "li",
      { class: "topic" },
      el("span", { class: "topic-label" }, item.label),
      el("span", { class: "topic-track" },
        el("span", { class: "topic-fill", style: `--value: ${(item.value / max) * 100}%` }),
      ),
      el("span", { class: "topic-value" }, String(item.value)),
    ),
  );
}

/** Round up to a "nice" axis maximum: 7 -> 8, 13 -> 16, 37 -> 40 */
function niceMax(value) {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const steps = [1, 2, 4, 5, 8, 10];
  const normalized = value / magnitude;
  const step = steps.find((s) => s >= normalized) ?? 10;
  return step * magnitude;
}
