import { ArrowRight, CalendarX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LoadErrorState } from '../../components/EmptyState';
import { SelectField } from '../../components/form/SelectField';
import { TextField } from '../../components/form/TextField';
import { describeError } from '../../modules/auth/auth.errors';
import { businessPaths } from '../../modules/business/business.api';
import type { BusinessHours, Slot } from '../../modules/business/business.types';
import { addDays, formatLocalDate, todayIn, weekdayOf } from '../../shared/datetime';
import { useApiResource } from '../../shared/hooks/useApiResource';
import styles from './SlotPicker.module.css';

/** Matches the API's maximum slot query range. */
const LOOKAHEAD_DAYS = 14;
const ON_WEEKDAY = [
  'aos domingos',
  'às segundas',
  'às terças',
  'às quartas',
  'às quintas',
  'às sextas',
  'aos sábados',
];

interface SlotPickerProps {
  serviceId: string;
  locationId: string;
  timezone: string;
  date: string;
  onDateChange: (date: string) => void;
  selected: Slot | null;
  onSelect: (slot: Slot) => void;
  /** Changing this refetches availability, e.g. after a 409 on booking. */
  refreshKey: number;
  /** Moves to the first day with free times until the user picks a date themselves. */
  autoAdvance?: boolean;
  error?: string;
}

export function SlotPicker({
  serviceId,
  locationId,
  timezone,
  date,
  onDateChange,
  selected,
  onSelect,
  refreshKey,
  autoAdvance = false,
  error,
}: SlotPickerProps) {
  const ready = serviceId !== '' && locationId !== '';
  const [windowStart, setWindowStart] = useState(date);
  const windowEnd = addDays(windowStart, LOOKAHEAD_DAYS - 1);
  if (date < windowStart || date > windowEnd) {
    setWindowStart(date);
  }
  const slots = useApiResource<{ slots: Slot[] }>(
    ready ? businessPaths.slots(serviceId, locationId, windowStart, windowEnd) : null,
  );
  const hours = useApiResource<BusinessHours>(businessPaths.businessHours);
  const today = todayIn(timezone);
  const { reload } = slots;
  const userPickedDate = useRef(!autoAdvance);

  const allSlots = slots.data?.slots ?? [];
  const daySlots = allSlots.filter((slot) => slot.localDate === date);
  const nextFreeDate = allSlots.find((slot) => slot.localDate > date)?.localDate ?? null;
  const closedDay =
    hours.data !== null &&
    !hours.data.intervals.some((interval) => interval.weekday === weekdayOf(date));
  const loaded = ready && slots.data !== null;
  const settled = loaded && !slots.isLoading;

  useEffect(() => {
    if (refreshKey > 0) {
      reload();
    }
  }, [refreshKey, reload]);

  useEffect(() => {
    if (!userPickedDate.current && settled && daySlots.length === 0 && nextFreeDate) {
      onDateChange(nextFreeDate);
    }
  }, [settled, daySlots.length, nextFreeDate, onDateChange]);

  function pickDate(next: string) {
    userPickedDate.current = true;
    onDateChange(next);
  }

  const placeholder = !ready
    ? 'Escolha o serviço e o local'
    : !loaded
      ? 'Consultando horários…'
      : daySlots.length === 0
        ? 'Nenhum horário livre'
        : 'Selecione…';

  return (
    <div className={styles.picker}>
      <div className={styles.fields}>
        <TextField
          label="Data"
          type="date"
          value={date}
          min={today}
          hint={formatLocalDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}
          onChange={(event) => {
            if (event.target.value) {
              pickDate(event.target.value);
            }
          }}
        />
        <SelectField
          label="Horário"
          value={selected?.startsAt ?? ''}
          disabled={!loaded || daySlots.length === 0}
          error={error}
          onChange={(event) => {
            const slot = daySlots.find((item) => item.startsAt === event.target.value);
            if (slot) {
              onSelect(slot);
            }
          }}
        >
          <option value="">{placeholder}</option>
          {daySlots.map((slot) => (
            <option key={slot.startsAt} value={slot.startsAt}>
              {slot.localTime}
            </option>
          ))}
        </SelectField>
      </div>

      {ready && slots.error ? (
        <LoadErrorState
          message={describeError(slots.error, 'Não foi possível consultar os horários.')}
          onRetry={slots.reload}
        />
      ) : (
        loaded &&
        daySlots.length === 0 && (
          <div className={styles.notice} role="status">
            <CalendarX size={18} aria-hidden="true" className={styles.noticeIcon} />
            <div className={styles.noticeBody}>
              <p className={styles.noticeTitle}>
                {closedDay ? 'Fechado neste dia' : 'Nenhum horário livre neste dia'}
              </p>
              <p className={styles.noticeText}>
                {closedDay
                  ? `Não há horário de atendimento ${ON_WEEKDAY[weekdayOf(date)] ?? ''}.`
                  : date === today
                    ? 'Os horários de hoje já passaram ou estão ocupados.'
                    : 'Todos os horários deste dia estão ocupados.'}
              </p>
            </div>
            <button
              type="button"
              className={`button button--secondary ${styles.jump}`}
              onClick={() => pickDate(nextFreeDate ?? addDays(windowEnd, 1))}
            >
              {nextFreeDate
                ? `Próximo dia livre: ${formatLocalDate(nextFreeDate, { weekday: 'short', day: 'numeric', month: 'short' })}`
                : 'Ver datas seguintes'}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        )
      )}
    </div>
  );
}
