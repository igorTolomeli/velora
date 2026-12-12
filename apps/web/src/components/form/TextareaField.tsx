import type { TextareaHTMLAttributes } from 'react';
import styles from './Field.module.css';
import { FieldShell, type FieldMessageProps } from './TextField';

type TextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'aria-invalid'>;

export function TextareaField({
  label,
  error,
  hint,
  optional,
  labelAside,
  ...textareaProps
}: FieldMessageProps & TextareaProps) {
  return (
    <FieldShell label={label} error={error} hint={hint} optional={optional} labelAside={labelAside}>
      {({ id, describedBy }) => (
        <textarea
          rows={3}
          {...textareaProps}
          id={id}
          className={`${styles.control} ${styles.textarea}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
      )}
    </FieldShell>
  );
}
