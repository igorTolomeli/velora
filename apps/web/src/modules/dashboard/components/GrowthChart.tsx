import { TrendingDown, TrendingUp } from 'lucide-react';
import { Card } from '../../../components/Card';
import { StatusBadge } from '../../../components/StatusBadge';
import { formatCompactCurrency, formatCurrency } from '../../../shared/format';
import type { MonthlyRevenue } from '../dashboard.types';
import styles from './GrowthChart.module.css';

const TICK_COUNT = 3;
const NICE_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

function niceCeiling(value: number): number {
  if (value <= 0) {
    return 1;
  }
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = NICE_STEPS.find((candidate) => candidate >= normalized) ?? 10;
  return step * magnitude;
}

function percentChange(current: number, previous: number): number {
  return previous === 0 ? 0 : Math.round(((current - previous) / previous) * 100);
}

interface GrowthChartProps {
  data: readonly MonthlyRevenue[];
}

export function GrowthChart({ data }: GrowthChartProps) {
  const current = data[data.length - 1];
  const previous = data[data.length - 2];
  const maxValue = niceCeiling(Math.max(...data.map(({ value }) => value)));
  const ticks = Array.from(
    { length: TICK_COUNT + 1 },
    (_, index) => (maxValue / TICK_COUNT) * index,
  );
  const change = current && previous ? percentChange(current.value, previous.value) : 0;
  const TrendIcon = change >= 0 ? TrendingUp : TrendingDown;

  return (
    <Card
      title="Seu crescimento em foco"
      subtitle="Acompanhe o desempenho do seu negócio nos últimos meses."
      actions={<StatusBadge tone="warning" label="Exemplo ilustrativo" withDot />}
      className={styles.card}
    >
      {current && (
        <div className={styles.summary}>
          <p className={styles.total}>{formatCurrency(current.value)}</p>
          <div className={styles.summaryMeta}>
            <span className={styles.change} data-direction={change >= 0 ? 'up' : 'down'}>
              <TrendIcon size={14} aria-hidden="true" />
              {change >= 0 ? '+' : ''}
              {change}%
            </span>
            <span className={styles.caption}>
              em {current.monthLong}
              {previous && ` vs. ${previous.monthLong}`}
            </span>
          </div>
        </div>
      )}

      <div className={styles.chart} aria-hidden="true">
        <div className={styles.yAxis}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className={styles.tickLabel}
              style={{ bottom: `${(tick / maxValue) * 100}%` }}
            >
              {formatCompactCurrency(tick)}
            </span>
          ))}
        </div>

        <div className={styles.plot}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className={styles.gridLine}
              style={{ bottom: `${(tick / maxValue) * 100}%` }}
            />
          ))}
          <ol className={styles.bars}>
            {data.map((entry, index) => (
              <li key={entry.month} className={styles.barSlot}>
                <div
                  className={styles.bar}
                  data-current={index === data.length - 1}
                  style={{ height: `${(entry.value / maxValue) * 100}%` }}
                >
                  <span className={styles.tooltip}>{formatCurrency(entry.value)}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <span />
        <ol className={styles.months}>
          {data.map((entry, index) => (
            <li key={entry.month} className={styles.month} data-current={index === data.length - 1}>
              {entry.month}
            </li>
          ))}
        </ol>
      </div>

      <table className="sr-only">
        <caption>Faturamento mensal (dados de demonstração)</caption>
        <thead>
          <tr>
            <th scope="col">Mês</th>
            <th scope="col">Faturamento</th>
          </tr>
        </thead>
        <tbody>
          {data.map((entry) => (
            <tr key={entry.month}>
              <th scope="row">{entry.monthLong}</th>
              <td>{formatCurrency(entry.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
