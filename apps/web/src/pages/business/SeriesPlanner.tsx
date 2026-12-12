import { CalendarSearch } from 'lucide-react';
import { useState } from 'react';
import { FormAlert } from '../../components/form/FormAlert';
import { TextField } from '../../components/form/TextField';
import { StatusBadge } from '../../components/StatusBadge';
import { describeError, fieldErrorsOf } from '../../modules/auth/auth.errors';
import { previewSeries } from '../../modules/business/business.api';
import { SERIES_STATUS_META, type SeriesOccurrence } from '../../modules/business/business.types';
import { formatLocalDate } from '../../shared/datetime';
import styles from './SeriesPlanner.module.css';

const WEEKDAY_CHIPS = [
  { weekday: 1, short: 'Seg', long: 'Segunda-feira' },
  { weekday: 2, short: 'Ter', long: 'Terça-feira' },
  { weekday: 3, short: 'Qua', long: 'Quarta-feira' },
  { weekday: 4, short: 'Qui', long: 'Quinta-feira' },
  { weekday: 5, short: 'Sex', long: 'Sexta-feira' },
  { weekday: 6, short: 'Sáb', long: 'Sábado' },
  { weekday: 0, short: 'Dom', long: 'Domingo' },
];

interface SeriesPlannerProps {
  serviceId: string;
  locationId: string;
  defaultStartDate: string;
  defaultTime: string;
  /** `startsAt` of the occurrences that will be booked. */
  selected: string[];
  onSelectedChange: (startsAt: string[]) => void;
}

function optionalInteger(value: string): number | null {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function SeriesPlanner({
  serviceId,
  locationId,
  defaultStartDate,
  defaultTime,
  selected,
  onSelectedChange,
}: SeriesPlannerProps) {
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [time, setTime] = useState(defaultTime);
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [sessionsPerMonth, setSessionsPerMonth] = useState('');
  const [months, setMonths] = useState('');
  const [sessions, setSessions] = useState('');
  const [occurrences, setOccurrences] = useState<SeriesOccurrence[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  /** Any change to the rule makes the listed dates stale. */
  function edit(apply: () => void) {
    apply();
    setOccurrences(null);
    onSelectedChange([]);
  }

  function toggleWeekday(weekday: number) {
    edit(() =>
      setWeekdays((current) =>
        current.includes(weekday)
          ? current.filter((day) => day !== weekday)
          : [...current, weekday],
      ),
    );
  }

  async function showDates() {
    const localErrors: Record<string, string> = {};
    if (!serviceId || !locationId) localErrors.serviceId = 'Escolha o serviço e o local primeiro.';
    if (weekdays.length === 0) localErrors.weekdays = 'Escolha ao menos um dia da semana.';
    if (!time) localErrors.time = 'Informe o horário.';
    if (!startDate) localErrors.startDate = 'Informe a data de início.';
    if (optionalInteger(months) === null && optionalInteger(sessions) === null) {
      localErrors.months = 'Informe por quantos meses ou quantas sessões.';
    }
    setErrors(localErrors);
    setFormError(null);
    if (Object.keys(localErrors).length > 0) {
      return;
    }
    setIsLoading(true);
    try {
      const result = await previewSeries({
        serviceId,
        locationId,
        startDate,
        time,
        weekdays,
        sessionsPerMonth: optionalInteger(sessionsPerMonth),
        months: optionalInteger(months),
        sessions: optionalInteger(sessions),
      });
      setOccurrences(result.occurrences);
      onSelectedChange(
        result.occurrences
          .filter((occurrence) => occurrence.status === 'available')
          .map((occurrence) => occurrence.startsAt),
      );
    } catch (error) {
      setErrors(fieldErrorsOf(error));
      setFormError(describeError(error, 'Não foi possível calcular as datas.'));
    } finally {
      setIsLoading(false);
    }
  }

  function toggleOccurrence(startsAt: string) {
    onSelectedChange(
      selected.includes(startsAt)
        ? selected.filter((item) => item !== startsAt)
        : [...selected, startsAt],
    );
  }

  const availableCount =
    occurrences?.filter((occurrence) => occurrence.status === 'available').length ?? 0;

  return (
    <div className={styles.planner}>
      {formError && <FormAlert tone="danger">{formError}</FormAlert>}
      {errors.serviceId && <p className={styles.error}>{errors.serviceId}</p>}

      <fieldset className={styles.weekdays}>
        <legend className={styles.legend}>Dias da semana</legend>
        <div className={styles.chips}>
          {WEEKDAY_CHIPS.map((chip) => (
            <button
              key={chip.weekday}
              type="button"
              className={styles.chip}
              aria-pressed={weekdays.includes(chip.weekday)}
              aria-label={chip.long}
              onClick={() => toggleWeekday(chip.weekday)}
            >
              {chip.short}
            </button>
          ))}
        </div>
        {errors.weekdays && <p className={styles.error}>{errors.weekdays}</p>}
      </fieldset>

      <div className={styles.grid}>
        <TextField
          label="Horário"
          type="time"
          value={time}
          onChange={(event) => edit(() => setTime(event.target.value))}
          error={errors.time}
        />
        <TextField
          label="Começa em"
          type="date"
          value={startDate}
          onChange={(event) => edit(() => setStartDate(event.target.value))}
          error={errors.startDate}
        />
        <TextField
          label="Sessões por mês"
          optional
          type="number"
          inputMode="numeric"
          min={1}
          max={31}
          value={sessionsPerMonth}
          hint="Em branco: todos os dias marcados. O mês conta a partir do início."
          onChange={(event) => edit(() => setSessionsPerMonth(event.target.value))}
          error={errors.sessionsPerMonth}
        />
        <TextField
          label="Durante quantos meses"
          type="number"
          inputMode="numeric"
          min={1}
          max={12}
          value={months}
          hint="Ou informe o total de sessões."
          onChange={(event) => edit(() => setMonths(event.target.value))}
          error={errors.months}
        />
        <TextField
          label="Total de sessões"
          optional
          type="number"
          inputMode="numeric"
          min={1}
          max={100}
          value={sessions}
          hint="Para quando atingir este número."
          onChange={(event) => edit(() => setSessions(event.target.value))}
          error={errors.sessions}
        />
      </div>

      <button
        type="button"
        className={`button button--secondary ${styles.previewButton}`}
        disabled={isLoading}
        aria-busy={isLoading || undefined}
        onClick={() => void showDates()}
      >
        <CalendarSearch size={16} aria-hidden="true" />
        {isLoading ? 'Calculando…' : occurrences ? 'Recalcular datas' : 'Ver datas'}
      </button>

      {occurrences && (
        <div className={styles.results}>
          <p className={styles.summary} aria-live="polite">
            {occurrences.length} {occurrences.length === 1 ? 'data' : 'datas'} · {availableCount}{' '}
            {availableCount === 1 ? 'livre' : 'livres'} · {selected.length} selecionada
            {selected.length === 1 ? '' : 's'}
          </p>
          <ul className={styles.list}>
            {occurrences.map((occurrence) => {
              const meta = SERIES_STATUS_META[occurrence.status];
              const bookable = occurrence.status === 'available';
              return (
                <li key={occurrence.startsAt}>
                  <label className={bookable ? styles.item : `${styles.item} ${styles.blocked}`}>
                    <input
                      type="checkbox"
                      checked={selected.includes(occurrence.startsAt)}
                      disabled={!bookable}
                      onChange={() => toggleOccurrence(occurrence.startsAt)}
                    />
                    <span className={styles.itemDate}>
                      {formatLocalDate(occurrence.localDate, {
                        weekday: 'short',
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                      })}{' '}
                      às {occurrence.localTime}
                    </span>
                    <StatusBadge tone={meta.tone} label={meta.label} />
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
