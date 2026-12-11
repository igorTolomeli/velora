/*
 * DEMONSTRATION DATA — placeholder values for the dashboard layout.
 * None of these numbers come from the API. Replace each export with real queries as the
 * scheduling, customers, finance and messaging modules are implemented.
 */
import {
  CalendarCheck,
  CalendarPlus,
  CircleDollarSign,
  MessageCircle,
  Star,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  Activity,
  Appointment,
  DateRangeOption,
  Metric,
  MonthlyRevenue,
} from './dashboard.types';

export const DEMO_METRICS: readonly Metric[] = [
  {
    id: 'appointments',
    label: 'Agendamentos',
    value: 48,
    format: 'integer',
    trend: { direction: 'up', label: '+12%' },
    tone: 'primary',
    icon: CalendarCheck,
    series: [28, 32, 30, 36, 34, 41, 39, 44, 48],
  },
  {
    id: 'active-customers',
    label: 'Clientes ativos',
    value: 324,
    format: 'integer',
    trend: { direction: 'up', label: '+8%' },
    tone: 'info',
    icon: Users,
    series: [262, 270, 268, 281, 290, 296, 305, 316, 324],
  },
  {
    id: 'revenue',
    label: 'Faturamento',
    value: 12_480,
    format: 'currency',
    trend: { direction: 'up', label: '+18%' },
    tone: 'success',
    icon: Wallet,
    series: [7_200, 8_100, 7_600, 9_300, 10_100, 9_800, 10_580, 11_400, 12_480],
  },
  {
    id: 'rating',
    label: 'Avaliação média',
    value: 4.9,
    format: 'rating',
    trend: { direction: 'up', label: '+0,2' },
    tone: 'warning',
    icon: Star,
    series: [4.6, 4.7, 4.6, 4.7, 4.8, 4.7, 4.8, 4.9, 4.9],
  },
];

export const DEMO_MONTHLY_REVENUE: readonly MonthlyRevenue[] = [
  { month: 'Jul', monthLong: 'julho', value: 7_200 },
  { month: 'Ago', monthLong: 'agosto', value: 8_100 },
  { month: 'Set', monthLong: 'setembro', value: 7_600 },
  { month: 'Out', monthLong: 'outubro', value: 9_300 },
  { month: 'Nov', monthLong: 'novembro', value: 10_580 },
  { month: 'Dez', monthLong: 'dezembro', value: 12_480 },
];

export const DEMO_APPOINTMENTS: readonly Appointment[] = [
  {
    id: 'a1',
    customerName: 'Mariana Costa',
    serviceName: 'Sessão de fisioterapia',
    dayLabel: 'Hoje',
    time: '14:00',
    status: 'confirmed',
    tone: 'primary',
  },
  {
    id: 'a2',
    customerName: 'Rafael Lima',
    serviceName: 'Limpeza de pele',
    dayLabel: 'Hoje',
    time: '16:30',
    status: 'pending',
    tone: 'warning',
  },
  {
    id: 'a3',
    customerName: 'Juliana Mendes',
    serviceName: 'Consultoria de imagem',
    dayLabel: 'Amanhã',
    time: '09:00',
    status: 'rescheduled',
    tone: 'info',
  },
];

export const DEMO_ACTIVITIES: readonly Activity[] = [
  {
    id: 'act1',
    title: 'Novo agendamento',
    description: 'Mariana Costa agendou Sessão de fisioterapia.',
    minutesAgo: 5,
    tone: 'primary',
    icon: CalendarPlus,
  },
  {
    id: 'act2',
    title: 'Pagamento recebido',
    description: 'R$ 180,00 de Rafael Lima via Pix.',
    minutesAgo: 32,
    tone: 'success',
    icon: CircleDollarSign,
  },
  {
    id: 'act3',
    title: 'Nova mensagem',
    description: 'Juliana Mendes enviou uma mensagem no WhatsApp.',
    minutesAgo: 75,
    tone: 'info',
    icon: MessageCircle,
  },
  {
    id: 'act4',
    title: 'Novo cliente',
    description: 'Carlos Souza foi cadastrado.',
    minutesAgo: 190,
    tone: 'warning',
    icon: UserPlus,
  },
];

export const DATE_RANGE_OPTIONS: readonly DateRangeOption[] = [
  { id: 'today', label: 'Hoje' },
  { id: 'last-7-days', label: 'Últimos 7 dias' },
  { id: 'last-30-days', label: 'Últimos 30 dias' },
  { id: 'this-month', label: 'Este mês' },
  { id: 'last-6-months', label: 'Últimos 6 meses' },
];

export const DEFAULT_DATE_RANGE_ID = 'this-month';
