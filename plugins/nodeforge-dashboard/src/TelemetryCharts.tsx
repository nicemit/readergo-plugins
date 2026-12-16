import type { TelemetryPoint } from './api';
import { buildSeries } from './chart';
import { formatHeap, formatRssi, formatUptime } from './format';

const WIDTH = 280;
const HEIGHT = 72;

function MiniChart({
  title,
  values,
  stroke,
  fill,
  formatValue,
}: {
  title: string;
  values: number[];
  stroke: string;
  fill: string;
  formatValue: (value: number) => string;
}) {
  const series = buildSeries(values, {
    width: WIDTH,
    height: HEIGHT,
    padX: 4,
    padY: 6,
  });

  if (!series) {
    return (
      <div className="rounded-md border border-border/50 bg-background/40 px-2.5 py-2">
        <p className="text-[11px] font-medium text-foreground">{title}</p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          Need at least 2 telemetry samples.
        </p>
      </div>
    );
  }

  const gradientId = `nf-${title.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <div className="rounded-md border border-border/50 bg-background/40 px-2.5 py-2">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <p className="text-[11px] font-medium text-foreground">{title}</p>
        <p className="font-mono text-[11px] text-muted-foreground">
          {series.latest == null ? '-' : formatValue(series.latest)}
        </p>
      </div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-16 w-full"
        role="img"
        aria-label={`${title} chart with ${series.count} points`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fill} stopOpacity="0.35" />
            <stop offset="100%" stopColor={fill} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={series.areaPath} fill={`url(#${gradientId})`} />
        <path
          d={series.linePath}
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      <p className="mt-0.5 text-[10px] text-muted-foreground">
        {series.count} points · last window from device telemetryHistory
      </p>
    </div>
  );
}

export function TelemetryCharts({ history }: { history: TelemetryPoint[] }) {
  const points = history.length > 0 ? history : [];

  return (
    <div className="space-y-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Graphs
      </p>
      <MiniChart
        title="RSSI"
        values={points.map((point) => point.rssi)}
        stroke="#34d399"
        fill="#34d399"
        formatValue={formatRssi}
      />
      <MiniChart
        title="Heap"
        values={points.map((point) => point.heap)}
        stroke="#60a5fa"
        fill="#60a5fa"
        formatValue={formatHeap}
      />
      <MiniChart
        title="Uptime"
        values={points.map((point) => point.uptime)}
        stroke="#fbbf24"
        fill="#fbbf24"
        formatValue={formatUptime}
      />
    </div>
  );
}
