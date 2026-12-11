import { CircleAlert } from 'lucide-react';
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import styles from './Field.module.css';

export interface FieldMessageProps {
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  /** Extra content on the label row, e.g. a "Forgot password?" link. */
  labelAside?: ReactNode;
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'aria-invalid'>;

interface FieldShellProps extends FieldMessageProps {
  children: (control: { id: string; describedBy: string | undefined }) => ReactNode;
}

export function FieldShell({
  label,
  error,
  hint,
  optional,
  labelAside,
  children,
}: FieldShellProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor={id} className={styles.label}>
          {label}
          {optional && <span className={styles.optional}> (opcional)</span>}
        </label>
        {labelAside}
      </div>
      {children({ id, describedBy })}
      {error ? (
        <p id={errorId} className={styles.error}>
          <CircleAlert size={14} aria-hidden="true" />
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId} className={styles.hint}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function TextField({
  label,
  error,
  hint,
  optional,
  labelAside,
  className,
  ...inputProps
}: FieldMessageProps & InputProps) {
  return (
    <FieldShell label={label} error={error} hint={hint} optional={optional} labelAside={labelAside}>
      {({ id, describedBy }) => (
        <input
          {...inputProps}
          id={id}
          className={className ? `${styles.control} ${className}` : styles.control}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
      )}
    </FieldShell>
  );
}
