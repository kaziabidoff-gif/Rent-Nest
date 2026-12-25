"use client";

import { useState } from "react";
import { Segmented } from "@/features/admin/components/admin-ui";
import type { Granularity, TrendPoint } from "../analytics.api";
import {
  bucketLabel,
  countAxisMax,
  formatBdt,
  formatBdtShort,
  formatCount,
  labelIndexes,
  niceMax,
} from "../format";

type Metric =
  | "bookings"
  | "grossBookingValue"
  | "inquiries"
  | "visits"
  | "newListings"
  | "reviews"
  | "favourites";

const METRICS: Array<[Metric, string]> = [
  ["bookings", "Bookings"],
  ["grossBookingValue", "Gross value"],
  ["inquiries", "Inquiries"],
  ["visits", "Visits"],
  ["newListings", "New listings"],
  ["reviews", "Reviews"],
  ["favourites", "Favourites"],
];

const WIDTH = 720;
const HEIGHT = 240;
const PAD = { top: 14, right: 12, bottom: 30, left: 58 };
const INNER_W = WIDTH - PAD.left - PAD.right;
const INNER_H = HEIGHT - PAD.top - PAD.bottom;

const valueOf = (point: TrendPoint, metric: Metric) =>
  metric === "grossBookingValue" ? Number(point.grossBookingValue) || 0 : point[metric];

/**
 * Dependency-free SVG bar chart of one metric over the report's buckets. Each bar has a hover title, and the
 * same numbers are available as a table for screen readers and for copying.
 */
export function TrendChart({
  points,
  granularity,
}: {
  points: TrendPoint[];
  granularity: Granularity;
}) {
  const [metric, setMetric] = useState<Metric>("bookings");
  const money = metric === "grossBookingValue";
  const values = points.map((point) => valueOf(point, metric));
  const axisMax = money ? niceMax(values) : countAxisMax(values);
  const total = values.reduce((sum, value) => sum + value, 0);
  const format = (value: number) => (money ? formatBdt(value) : formatCount(value));
  const metricLabel = METRICS.find(([value]) => value === metric)?.[1] ?? "";

  const slot = points.length ? INNER_W / points.length : INNER_W;
  const barWidth = Math.max(2, Math.min(42, slot * 0.68));
  const y = (value: number) => PAD.top + INNER_H - (value / axisMax) * INNER_H;
  const ticks = [0, axisMax / 2, axisMax];
  const labels = new Set(labelIndexes(points.length));

  return (
    <div className="analytics-chart">
      <div className="analytics-chart-head">
        <Segmented label="Chart metric" value={metric} options={METRICS} onChange={setMetric} />
        <span className="analytics-chart-total">
          Total: <strong>{format(total)}</strong>
        </span>
      </div>
      {total === 0 ? (
        <p className="admin-state">No {metricLabel.toLowerCase()} in this period.</p>
      ) : (
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="analytics-svg"
          role="img"
          aria-label={`${metricLabel} per ${granularity}, total ${format(total)}`}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y(tick)}
                y2={y(tick)}
                className="analytics-grid"
              />
              <text
                x={PAD.left - 8}
                y={y(tick)}
                className="analytics-axis"
                textAnchor="end"
                dominantBaseline="middle"
              >
                {money ? formatBdtShort(tick) : formatCount(tick)}
              </text>
            </g>
          ))}
          {points.map((point, index) => {
            const value = values[index] ?? 0;
            const x = PAD.left + slot * index + (slot - barWidth) / 2;
            const top = y(value);
            const label = bucketLabel(point.start, point.end, granularity);
            return (
              <g key={point.start}>
                <rect
                  x={x}
                  y={top}
                  width={barWidth}
                  height={Math.max(0, PAD.top + INNER_H - top)}
                  rx={Math.min(4, barWidth / 3)}
                  className={value > 0 ? "analytics-bar" : "analytics-bar is-zero"}
                >
                  <title>{`${label}: ${format(value)}`}</title>
                </rect>
                {labels.has(index) && (
                  <text
                    x={x + barWidth / 2}
                    y={HEIGHT - 8}
                    className="analytics-axis"
                    textAnchor="middle"
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      <details className="analytics-data">
        <summary>Show data table</summary>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Period</th>
                <th scope="col">{metricLabel}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point, index) => (
                <tr key={point.start}>
                  <td>{bucketLabel(point.start, point.end, granularity)}</td>
                  <td>{format(values[index] ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
