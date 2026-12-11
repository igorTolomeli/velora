import type { ReactNode } from 'react';
import { Spinner } from '../Spinner';
import styles from './SubmitButton.module.css';

interface SubmitButtonProps {
  isSubmitting: boolean;
  submittingLabel: string;
  children: ReactNode;
}

export function SubmitButton({ isSubmitting, submittingLabel, children }: SubmitButtonProps) {
  return (
    <button
      type="submit"
      className={`button button--primary ${styles.button}`}
      disabled={isSubmitting}
      aria-busy={isSubmitting || undefined}
    >
      {isSubmitting ? (
        <>
          <Spinner />
          {submittingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}
