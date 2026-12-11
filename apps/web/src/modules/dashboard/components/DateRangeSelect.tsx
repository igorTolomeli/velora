import { CalendarDays, Check, ChevronDown } from 'lucide-react';
import { usePopover } from '../../../shared/hooks/usePopover';
import type { DateRangeOption } from '../dashboard.types';
import styles from './DateRangeSelect.module.css';

const MENU_ID = 'date-range-menu';

interface DateRangeSelectProps {
  options: readonly DateRangeOption[];
  value: string;
  onChange: (id: string) => void;
}

export function DateRangeSelect({ options, value, onChange }: DateRangeSelectProps) {
  const { isOpen, toggle, close, containerRef, triggerRef } = usePopover();
  const selected = options.find((option) => option.id === value);

  function select(id: string) {
    onChange(id);
    close();
    triggerRef.current?.focus();
  }

  return (
    <div ref={containerRef} className={`popover-anchor ${styles.root}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`button button--secondary ${styles.trigger}`}
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={MENU_ID}
        aria-label={`Período: ${selected?.label ?? 'selecionar'}`}
      >
        <CalendarDays size={18} className={styles.icon} aria-hidden="true" />
        <span className={styles.label}>{selected?.label}</span>
        <ChevronDown size={16} className={styles.chevron} aria-hidden="true" />
      </button>

      {isOpen && (
        <div id={MENU_ID} className={`popover ${styles.menu}`}>
          {options.map((option) => {
            const isSelected = option.id === value;
            return (
              <button
                key={option.id}
                type="button"
                className="menu-item"
                aria-pressed={isSelected}
                onClick={() => select(option.id)}
              >
                <span className={styles.optionLabel}>{option.label}</span>
                {isSelected && <Check size={16} aria-hidden="true" />}
              </button>
            );
          })}
          <div className="menu-divider" />
          <p className={styles.note}>Os valores exibidos são dados de demonstração.</p>
        </div>
      )}
    </div>
  );
}
