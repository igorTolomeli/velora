import { useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { useActiveSession } from '../modules/auth/useAuth';
import { AIHighlightCard } from '../modules/dashboard/components/AIHighlightCard';
import { DateRangeSelect } from '../modules/dashboard/components/DateRangeSelect';
import { DemoDataNotice } from '../modules/dashboard/components/DemoDataNotice';
import { GrowthChart } from '../modules/dashboard/components/GrowthChart';
import { MetricCard } from '../modules/dashboard/components/MetricCard';
import { RecentActivity } from '../modules/dashboard/components/RecentActivity';
import { UpcomingAppointments } from '../modules/dashboard/components/UpcomingAppointments';
import {
  DATE_RANGE_OPTIONS,
  DEFAULT_DATE_RANGE_ID,
  DEMO_ACTIVITIES,
  DEMO_APPOINTMENTS,
  DEMO_METRICS,
  DEMO_MONTHLY_REVENUE,
} from '../modules/dashboard/dashboard.demo-data';
import styles from './DashboardPage.module.css';

function firstNameOf(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

export function DashboardPage() {
  const { user, organization } = useActiveSession();
  const [dateRangeId, setDateRangeId] = useState(DEFAULT_DATE_RANGE_ID);

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow={organization.name}
        title={`Olá, ${firstNameOf(user.name)}!`}
        subtitle="Esta é a visão geral do seu negócio."
        actions={
          <DateRangeSelect
            options={DATE_RANGE_OPTIONS}
            value={dateRangeId}
            onChange={setDateRangeId}
          />
        }
      />

      <DemoDataNotice organizationName={organization.name} />

      <section className={styles.metrics} aria-label="Indicadores principais">
        {DEMO_METRICS.map((metric) => (
          <MetricCard key={metric.id} metric={metric} />
        ))}
      </section>

      <div className={styles.highlights}>
        <GrowthChart data={DEMO_MONTHLY_REVENUE} />
        <AIHighlightCard />
      </div>

      <div className={styles.details}>
        <UpcomingAppointments appointments={DEMO_APPOINTMENTS} />
        <RecentActivity activities={DEMO_ACTIVITIES} />
      </div>
    </div>
  );
}
