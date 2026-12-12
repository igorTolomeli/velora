import type { SelectHTMLAttributes } from 'react';
import styles from './Field.module.css';
import { FieldShell, type FieldMessageProps } from './TextField';

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'aria-invalid'>;

export function SelectField({
  label,
  error,
  hint,
  optional,
  labelAside,
  children,
  ...selectProps
}: FieldMessageProps & SelectProps) {
  return (
    <FieldShell label={label} error={error} hint={hint} optional={optional} labelAside={labelAside}>
      {({ id, describedBy }) => (
        <select
          {...selectProps}
          id={id}
          className={`${styles.control} ${styles.select}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        >
          {children}
        </select>
      )}
    </FieldShell>
  );
}
