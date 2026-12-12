import { Bot, CalendarCheck, CalendarDays, Users } from 'lucide-react';
import { LoadErrorState, LoadingState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { describeError } from '../modules/auth/auth.errors';
import { useActiveSession } from '../modules/auth/useAuth';
import { businessPaths } from '../modules/business/business.api';
import type { DashboardSummary } from '../modules/business/business.types';
import { AIHighlightCard } from '../modules/dashboard/components/AIHighlightCard';
import { DemoDataNotice } from '../modules/dashboard/components/DemoDataNotice';
import { GrowthChart } from '../modules/dashboard/components/GrowthChart';
import { MetricCard } from '../modules/dashboard/components/MetricCard';
import { RecentActivity } from '../modules/dashboard/components/RecentActivity';
import { UpcomingAppointments } from '../modules/dashboard/components/UpcomingAppointments';
import { DEMO_MONTHLY_REVENUE } from '../modules/dashboard/dashboard.demo-data';
import type { Metric } from '../modules/dashboard/dashboard.types';
import { useApiResource } from '../shared/hooks/useApiResource';
import styles from './DashboardPage.module.css';

function firstNameOf(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function toMetrics({ metrics }: DashboardSummary): Metric[] {
  return [
    {
      id: 'today',
      label: 'Agendamentos hoje',
      value: metrics.appointmentsToday,
      format: 'integer',
      caption: `${plural(metrics.upcomingWeek, 'agendamento', 'agendamentos')} nos próximos 7 dias`,
      tone: 'primary',
      icon: CalendarCheck,
    },
    {
      id: 'customers',
      label: 'Clientes cadastrados',
      value: metrics.totalCustomers,
      format: 'integer',
      tone: 'info',
      icon: Users,
    },
    {
      id: 'month',
      label: 'Agendamentos no mês',
      value: metrics.appointmentsThisMonth,
      format: 'integer',
      caption: 'Sem contar cancelados',
      tone: 'success',
      icon: CalendarDays,
    },
    {
      id: 'assistant',
      label: 'Agendados pela IA no mês',
      value: metrics.assistantBookingsThisMonth,
      format: 'integer',
      caption:
        metrics.pendingHandoffs > 0
          ? `${plural(metrics.pendingHandoffs, 'conversa aguarda', 'conversas aguardam')} a equipe`
          : 'Nenhuma conversa aguardando a equipe',
      tone: 'warning',
      icon: Bot,
    },
  ];
}

export function DashboardPage() {
  const { user, organization } = useActiveSession();
  const response = useApiResource<{ summary: DashboardSummary }>(businessPaths.dashboard);
  const summary = { ...response, data: response.data?.summary ?? null };
  const timezone = summary.data?.timezone ?? organization.timezone;

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow={organization.name}
        title={`Olá, ${firstNameOf(user.name)}!`}
        subtitle="Esta é a visão geral do seu negócio."
      />

      {summary.error ? (
        <LoadErrorState
          message={describeError(summary.error, 'Não foi possível carregar os indicadores.')}
          onRetry={summary.reload}
        />
      ) : !summary.data ? (
        <LoadingState label="Carregando indicadores…" />
      ) : (
        <section className={styles.metrics} aria-label="Indicadores principais">
          {toMetrics(summary.data).map((metric) => (
            <MetricCard key={metric.id} metric={metric} />
          ))}
        </section>
      )}

      <div className={styles.highlights}>
        <GrowthChart data={DEMO_MONTHLY_REVENUE} />
        <AIHighlightCard />
      </div>

      <DemoDataNotice organizationName={organization.name} />

      {summary.data && (
        <div className={styles.details}>
          <UpcomingAppointments appointments={summary.data.upcoming} timezone={timezone} />
          <RecentActivity activities={summary.data.recentActivity} timezone={timezone} />
        </div>
      )}
    </div>
  );
}
