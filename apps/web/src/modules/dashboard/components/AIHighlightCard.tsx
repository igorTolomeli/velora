import { ArrowRight, Bot, Sparkles } from 'lucide-react';
import { useComingSoon } from '../../../shared/toast/useToast';
import styles from './AIHighlightCard.module.css';

export function AIHighlightCard() {
  const comingSoon = useComingSoon();

  return (
    <section className={styles.card} aria-labelledby="ai-highlight-title">
      <span className={styles.glow} aria-hidden="true" />
      <span className={styles.rings} aria-hidden="true" />

      <span className={styles.eyebrow}>
        <Sparkles size={14} aria-hidden="true" />
        VELORA IA
      </span>

      <h2 id="ai-highlight-title" className={styles.title}>
        Automatize seu atendimento com IA
      </h2>
      <p className={styles.description}>
        Responda clientes, agende horários e muito mais, 24h por dia.
      </p>

      <div className={styles.preview} aria-hidden="true">
        <p className={`${styles.bubble} ${styles.incoming}`}>Oi! Tem horário amanhã à tarde?</p>
        <p className={`${styles.bubble} ${styles.outgoing}`}>
          <Bot size={14} />
          Tenho às 14h ou 16h30. Posso reservar?
        </p>
      </div>

      <button
        type="button"
        className={`button button--light ${styles.cta}`}
        onClick={() => comingSoon('Atendimento com IA')}
      >
        Conhecer recursos
        <ArrowRight size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
