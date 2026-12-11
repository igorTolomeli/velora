import styles from './BrandLogo.module.css';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  wordmarkClassName?: string;
}

export function BrandLogo({ variant = 'light', wordmarkClassName }: BrandLogoProps) {
  return (
    <span className={`${styles.logo} ${styles[variant]}`}>
      <span className={styles.mark} aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path
            d="M5 6.5 10.6 18a1.5 1.5 0 0 0 2.7 0L19 6.5"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="19" cy="6.5" r="1.8" fill="currentColor" />
        </svg>
      </span>
      <span
        className={wordmarkClassName ? `${styles.wordmark} ${wordmarkClassName}` : styles.wordmark}
      >
        VELORA
      </span>
    </span>
  );
}
