import { useId } from 'react';
import styles from './Sparkline.module.css';

interface SparklineProps {
  values: readonly number[];
  className?: string;
}

interface Point {
  x: number;
  y: number;
}

const VIEWBOX_WIDTH = 100;
const VIEWBOX_HEIGHT = 40;
const VERTICAL_PADDING = 4;

function toPoints(values: readonly number[]): Point[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const step = values.length > 1 ? VIEWBOX_WIDTH / (values.length - 1) : 0;
  const drawableHeight = VIEWBOX_HEIGHT - VERTICAL_PADDING * 2;

  return values.map((value, index) => ({
    x: index * step,
    y: VERTICAL_PADDING + drawableHeight - ((value - min) / range) * drawableHeight,
  }));
}

function buildSmoothPath(points: Point[]): string {
  const [first, ...rest] = points;
  if (!first) {
    return '';
  }

  let path = `M ${first.x} ${first.y}`;
  rest.forEach((point, index) => {
    const previous = points[index] ?? first;
    const beforePrevious = points[index - 1] ?? previous;
    const next = points[index + 2] ?? point;
    const control1 = {
      x: previous.x + (point.x - beforePrevious.x) / 6,
      y: previous.y + (point.y - beforePrevious.y) / 6,
    };
    const control2 = {
      x: point.x - (next.x - previous.x) / 6,
      y: point.y - (next.y - previous.y) / 6,
    };
    path += ` C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${point.x} ${point.y}`;
  });
  return path;
}

export function Sparkline({ values, className }: SparklineProps) {
  const gradientId = `sparkline-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const linePath = buildSmoothPath(toPoints(values));
  const areaPath = `${linePath} L ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT} L 0 ${VIEWBOX_HEIGHT} Z`;

  return (
    <svg
      className={className ? `${styles.sparkline} ${className}` : styles.sparkline}
      viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
