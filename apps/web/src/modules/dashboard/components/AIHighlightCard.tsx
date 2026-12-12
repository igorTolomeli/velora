import { ArrowRight, Bot, Sparkles } from 'lucide-react';
import styles from './AIHighlightCard.module.css';

export function AIHighlightCard() {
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
        O assistente responde dúvidas sobre seus serviços e agenda horários livres da sua agenda.
      </p>

      <div className={styles.preview} aria-hidden="true">
        <p className={`${styles.bubble} ${styles.incoming}`}>Oi! Tem horário amanhã à tarde?</p>
        <p className={`${styles.bubble} ${styles.outgoing}`}>
          <Bot size={14} />
          Tenho às 14h ou 16h30. Posso reservar?
        </p>
      </div>

      <a href="#/atendimento" className={`button button--light ${styles.cta}`}>
        Testar o assistente
        <ArrowRight size={18} aria-hidden="true" />
      </a>
    </section>
  );
}
