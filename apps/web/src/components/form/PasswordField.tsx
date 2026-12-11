import { Eye, EyeOff } from 'lucide-react';
import { useState, type InputHTMLAttributes } from 'react';
import { FieldShell, type FieldMessageProps } from './TextField';
import styles from './Field.module.css';

type PasswordInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'id' | 'type' | 'aria-invalid' | 'className'
>;

export function PasswordField({
  label,
  error,
  hint,
  optional,
  labelAside,
  ...inputProps
}: FieldMessageProps & PasswordInputProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <FieldShell label={label} error={error} hint={hint} optional={optional} labelAside={labelAside}>
      {({ id, describedBy }) => (
        <div className={styles.controlWrap}>
          <input
            {...inputProps}
            id={id}
            type={isVisible ? 'text' : 'password'}
            className={`${styles.control} ${styles.withToggle}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
          />
          <button
            type="button"
            className={styles.toggle}
            onClick={() => setIsVisible((visible) => !visible)}
            aria-label={isVisible ? 'Ocultar senha' : 'Mostrar senha'}
            aria-pressed={isVisible}
            aria-controls={id}
          >
            {isVisible ? (
              <EyeOff size={18} aria-hidden="true" />
            ) : (
              <Eye size={18} aria-hidden="true" />
            )}
          </button>
        </div>
      )}
    </FieldShell>
  );
}
