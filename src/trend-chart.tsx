import * as React from "react";
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from "chart.js";
import type { closedTrend } from "./statistics";

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

type Buckets = ReturnType<typeof closedTrend>;

const dateLabel = (date: Date) => date.toISOString().slice(0, 10);

export function TrendChart({ buckets, days }: { buckets: Buckets; days: number }) {
  const canvas = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    if (!canvas.current) return;
    const color = getComputedStyle(canvas.current).color;
    const chart = new Chart(canvas.current, {
      type: "bar",
      data: {
        labels: buckets.map(bucket => dateLabel(bucket.start)),
        datasets: [{ data: buckets.map(bucket => bucket.count), backgroundColor: "#0078d4" }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { ticks: { color }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color, precision: 0 }, grid: { color: "rgba(128,128,128,0.3)" } }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: items => {
                const bucket = buckets[items[0].dataIndex];
                return `${bucket.start.toISOString()} – ${bucket.end.toISOString()}`;
              },
              label: item => `${item.parsed.y} completed PRs`
            }
          }
        }
      }
    });
    return () => chart.destroy();
  }, [buckets]);

  return <div className="trend-chart">
    <div className="trend-canvas">
      <canvas ref={canvas} role="img"
        aria-label={`Completed pull requests by close date over the last ${days} days`}>
        {buckets.map(bucket =>
          `${bucket.start.toISOString()} to ${bucket.end.toISOString()}: ${bucket.count} completed PRs`
        ).join("; ")}
      </canvas>
    </div>
    <p>Bucket start dates (UTC)</p>
  </div>;
}
