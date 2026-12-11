import {
  CalendarDays,
  ChartColumn,
  LayoutDashboard,
  MessagesSquare,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export interface NavigationItem {
  path: string;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const DASHBOARD_PATH = '/';

export const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  {
    path: DASHBOARD_PATH,
    label: 'Dashboard',
    description: 'Visão geral do seu negócio.',
    icon: LayoutDashboard,
  },
  {
    path: '/agenda',
    label: 'Agenda',
    description: 'Organize horários, profissionais e locais de atendimento.',
    icon: CalendarDays,
  },
  {
    path: '/clientes',
    label: 'Clientes',
    description: 'Histórico, preferências e relacionamento com cada cliente.',
    icon: Users,
  },
  {
    path: '/financeiro',
    label: 'Financeiro',
    description: 'Receitas, despesas, pagamentos e fluxo de caixa.',
    icon: Wallet,
  },
  {
    path: '/atendimento',
    label: 'Atendimento',
    description: 'Conversas com clientes no WhatsApp com apoio de IA.',
    icon: MessagesSquare,
  },
  {
    path: '/relatorios',
    label: 'Relatórios',
    description: 'Indicadores e insights sobre o desempenho do negócio.',
    icon: ChartColumn,
  },
  {
    path: '/configuracoes',
    label: 'Configurações',
    description: 'Dados da empresa, equipe, serviços e preferências.',
    icon: Settings,
  },
];

export function findNavigationItem(path: string): NavigationItem | undefined {
  return NAVIGATION_ITEMS.find((item) => item.path === path);
}
