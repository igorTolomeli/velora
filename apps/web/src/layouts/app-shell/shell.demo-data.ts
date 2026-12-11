/*
 * Placeholder data for the application shell. Replace with the authenticated user and real
 * notifications once authentication and the notifications module exist.
 */
import { CalendarPlus, CircleDollarSign, MessageCircle, type LucideIcon } from 'lucide-react';

export interface DemoUser {
  firstName: string;
  fullName: string;
  role: string;
}

export interface DemoNotification {
  id: string;
  title: string;
  description: string;
  minutesAgo: number;
  icon: LucideIcon;
}

export const DEMO_USER: DemoUser = {
  firstName: 'Ana',
  fullName: 'Ana Ribeiro',
  role: 'Administradora',
};

export const DEMO_NOTIFICATIONS: readonly DemoNotification[] = [
  {
    id: 'n1',
    title: 'Novo agendamento',
    description: 'Mariana Costa agendou para hoje às 14:00.',
    minutesAgo: 5,
    icon: CalendarPlus,
  },
  {
    id: 'n2',
    title: 'Pagamento confirmado',
    description: 'Rafael Lima pagou R$ 180,00 via Pix.',
    minutesAgo: 32,
    icon: CircleDollarSign,
  },
  {
    id: 'n3',
    title: 'Nova mensagem',
    description: 'Juliana Mendes enviou uma mensagem no WhatsApp.',
    minutesAgo: 75,
    icon: MessageCircle,
  },
];
