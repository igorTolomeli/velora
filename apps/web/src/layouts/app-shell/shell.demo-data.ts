/*
 * Placeholder notifications for the application shell (shown labelled as demonstration data).
 * Replace with real notifications once the notifications module exists.
 */
import { CalendarPlus, CircleDollarSign, MessageCircle, type LucideIcon } from 'lucide-react';

export interface DemoNotification {
  id: string;
  title: string;
  description: string;
  minutesAgo: number;
  icon: LucideIcon;
}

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
