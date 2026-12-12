import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatCurrency, formatNumber } from '../../../shared/format';
import { toneClassName } from '../../../shared/tones';
import type { Metric, MetricFormat } from '../dashboard.types';
import { Sparkline } from './Sparkline';
import styles from './MetricCard.module.css';

function formatMetricValue(value: number, format: MetricFormat): string {
  switch (format) {
    case 'currency':
      return formatCurrency(value);
    case 'rating':
      return formatNumber(value, 1);
    case 'integer':
      return formatNumber(value);
  }
}

interface MetricCardProps {
  metric: Metric;
}

export function MetricCard({ metric }: MetricCardProps) {
  const { label, value, format, trend, caption, tone, icon: Icon, series } = metric;
  const TrendIcon = trend?.direction === 'down' ? TrendingDown : TrendingUp;

  return (
    <article className={`${styles.card} ${toneClassName(tone)}`}>
      <div className={styles.header}>
        <span className={`tone-tile ${styles.icon}`} aria-hidden="true">
          <Icon size={20} />
        </span>
        {trend && (
          <span className={styles.trend} data-direction={trend.direction}>
            <TrendIcon size={14} aria-hidden="true" />
            {trend.label}
            <span className="sr-only"> em relação ao período anterior</span>
          </span>
        )}
      </div>
      <div className={styles.body}>
        <h3 className={styles.label}>{label}</h3>
        <p className={styles.value}>{formatMetricValue(value, format)}</p>
        {caption && <p className={styles.caption}>{caption}</p>}
      </div>
      {series && <Sparkline values={series} className={styles.sparkline} />}
    </article>
  );
}
