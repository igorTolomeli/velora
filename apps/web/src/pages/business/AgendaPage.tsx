import { Bot, CalendarDays, CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Card } from '../../components/Card';
import { LoadErrorState, LoadingState } from '../../components/EmptyState';
import { FormAlert } from '../../components/form/FormAlert';
import { SelectField } from '../../components/form/SelectField';
import { SubmitButton } from '../../components/form/SubmitButton';
import { TextareaField } from '../../components/form/TextareaField';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { ApiError } from '../../shared/api/http-client';
import { describeError, fieldErrorsOf } from '../../modules/auth/auth.errors';
import { useActiveSession } from '../../modules/auth/useAuth';
import {
  businessPaths,
  cancelAppointment,
  createAppointment,
  createSeries,
  updateAppointment,
} from '../../modules/business/business.api';
import {
  APPOINTMENT_STATUS_META,
  type Appointment,
  type AppointmentStatus,
  type Customer,
  type Service,
  type Slot,
} from '../../modules/business/business.types';
import {
  addDays,
  formatDateTime,
  formatLocalDate,
  formatTime,
  localDateOf,
  startOfWeek,
  todayIn,
  zonedToInstant,
} from '../../shared/datetime';
import { formatDuration, formatPhone, formatPriceCents } from '../../shared/format';
import { useApiResource } from '../../shared/hooks/useApiResource';
import { useSubmission } from '../../shared/hooks/useSubmission';
import { useToast } from '../../shared/toast/useToast';
import styles from './AgendaPage.module.css';
import page from './BusinessPage.module.css';
import { SeriesPlanner } from './SeriesPlanner';
import { SlotPicker } from './SlotPicker';

const DAYS_IN_WEEK = 7;

export function AgendaPage() {
  const { organization } = useActiveSession();
  const timezone = organization.timezone;
  const today = todayIn(timezone);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today));
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Appointment | null>(null);

  const days = useMemo(
    () => Array.from({ length: DAYS_IN_WEEK }, (_, index) => addDays(weekStart, index)),
    [weekStart],
  );
  const from = zonedToInstant(weekStart, '00:00', timezone).toISOString();
  const to = zonedToInstant(addDays(weekStart, DAYS_IN_WEEK), '00:00', timezone).toISOString();
  const appointments = useApiResource<{ appointments: Appointment[] }>(
    businessPaths.appointments(from, to),
  );

  const byDay = useMemo(() => {
    const groups = new Map<string, Appointment[]>();
    for (const appointment of appointments.data?.appointments ?? []) {
      const day = localDateOf(new Date(appointment.startsAt), timezone);
      groups.set(day, [...(groups.get(day) ?? []), appointment]);
    }
    return groups;
  }, [appointments.data, timezone]);

  const lastDay = days[DAYS_IN_WEEK - 1] ?? weekStart;
  const rangeLabel = `${formatLocalDate(weekStart, { day: 'numeric', month: 'short' })} – ${formatLocalDate(lastDay, { day: 'numeric', month: 'short', year: 'numeric' })}`;

  return (
    <div className={page.page}>
      <PageHeader
        title="Agenda"
        subtitle={`Agendamentos da semana.`}
        actions={
          <button
            type="button"
            className="button button--primary"
            onClick={() => setCreating(true)}
          >
            <CalendarPlus size={18} aria-hidden="true" />
            Novo agendamento
          </button>
        }
      />

      <Card>
        <div className={page.toolbar}>
          <div className={page.inlineActions}>
            <button
              type="button"
              className="icon-button"
              aria-label="Semana anterior"
              onClick={() => setWeekStart(addDays(weekStart, -DAYS_IN_WEEK))}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`button button--secondary ${page.smallButton}`}
              onClick={() => setWeekStart(startOfWeek(today))}
            >
              Hoje
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Próxima semana"
              onClick={() => setWeekStart(addDays(weekStart, DAYS_IN_WEEK))}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
          <h2 className={page.sectionTitle} aria-live="polite">
            {rangeLabel}
          </h2>
        </div>

        {appointments.error ? (
          <LoadErrorState
            message={describeError(appointments.error, 'Tente novamente.')}
            onRetry={appointments.reload}
          />
        ) : !appointments.data ? (
          <LoadingState />
        ) : (
          <div className={styles.week}>
            {days.map((day) => {
              const items = byDay.get(day) ?? [];
              return (
                <section
                  key={day}
                  className={day === today ? `${styles.day} ${styles.today}` : styles.day}
                  aria-label={formatLocalDate(day, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}
                >
                  <header className={styles.dayHeader}>
                    <span className={styles.weekday}>
                      {formatLocalDate(day, { weekday: 'short' })}
                    </span>
                    <span className={styles.dayNumber}>
                      {formatLocalDate(day, { day: 'numeric' })}
                    </span>
                  </header>
                  {items.length === 0 ? (
                    <p className={styles.free}>Sem agendamentos</p>
                  ) : (
                    <ul className={styles.items}>
                      {items.map((appointment) => (
                        <li key={appointment.id}>
                          <AppointmentChip
                            appointment={appointment}
                            timezone={timezone}
                            onOpen={() => setSelected(appointment)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </Card>

      {creating && (
        <CreateAppointmentModal
          timezone={timezone}
          onClose={() => setCreating(false)}
          onCreated={(appointment) => {
            setCreating(false);
            setWeekStart(startOfWeek(localDateOf(new Date(appointment.startsAt), timezone)));
            appointments.reload();
          }}
        />
      )}
      {selected && (
        <AppointmentDetailModal
          key={selected.id}
          appointment={selected}
          timezone={timezone}
          onClose={() => setSelected(null)}
          onChanged={(updated) => {
            setSelected(updated);
            appointments.reload();
          }}
        />
      )}
    </div>
  );
}

function AppointmentChip({
  appointment,
  timezone,
  onOpen,
}: {
  appointment: Appointment;
  timezone: string;
  onOpen: () => void;
}) {
  const status = APPOINTMENT_STATUS_META[appointment.status];
  return (
    <button
      type="button"
      className={`${styles.chip} ${styles[appointment.status]}`}
      onClick={onOpen}
      aria-label={`${formatTime(appointment.startsAt, timezone)}, ${appointment.customer.fullName}, ${appointment.service.name}, ${status.label}`}
    >
      <span className={styles.chipTime}>
        {formatTime(appointment.startsAt, timezone)}–{formatTime(appointment.endsAt, timezone)}
        {appointment.source === 'ai_assistant' && (
          <Bot size={14} aria-label="Agendado pelo assistente" className={styles.aiIcon} />
        )}
      </span>
      <span className={styles.chipCustomer}>{appointment.customer.fullName}</span>
      <span className={styles.chipService}>{appointment.service.name}</span>
    </button>
  );
}

function errorCode(error: unknown): string | null {
  return error instanceof ApiError ? error.code : null;
}

interface CreateAppointmentModalProps {
  timezone: string;
  onClose: () => void;
  onCreated: (appointment: Appointment) => void;
}

function CreateAppointmentModal({ timezone, onClose, onCreated }: CreateAppointmentModalProps) {
  const showToast = useToast();
  const { isSubmitting, run } = useSubmission();
  const customers = useApiResource<{ customers: Customer[] }>(businessPaths.customers());
  const services = useApiResource<{ services: Service[] }>(businessPaths.services);
  const [customerId, setCustomerId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [date, setDate] = useState(() => todayIn(timezone));
  const [slot, setSlot] = useState<Slot | null>(null);
  const [notes, setNotes] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [repeat, setRepeat] = useState(false);
  const [seriesSelected, setSeriesSelected] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const bookable = (services.data?.services ?? []).filter(
    (service) => service.active && service.locations.some((location) => location.active),
  );
  const service = bookable.find((item) => item.id === serviceId);
  const locations = service?.locations.filter((location) => location.active) ?? [];

  function submitSeries() {
    void run(async () => {
      try {
        const { appointments, skipped } = await createSeries({
          customerId,
          serviceId,
          locationId,
          occurrences: seriesSelected,
          notes,
        });
        const count = appointments.length;
        showToast({
          title: count === 1 ? '1 sessão agendada' : `${count} sessões agendadas`,
          description:
            skipped.length > 0
              ? `${skipped.length} ${skipped.length === 1 ? 'data ficou indisponível e não foi agendada' : 'datas ficaram indisponíveis e não foram agendadas'}.`
              : undefined,
        });
        const first = appointments[0];
        if (first) {
          onCreated(first);
        }
      } catch (error) {
        setErrors(fieldErrorsOf(error));
        setFormError(describeError(error, 'Não foi possível criar os agendamentos.'));
      }
    });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const localErrors: Record<string, string> = {};
    if (!customerId) localErrors.customerId = 'Selecione o cliente.';
    if (!serviceId) localErrors.serviceId = 'Selecione o serviço.';
    if (!locationId) localErrors.locationId = 'Selecione o local.';
    if (repeat && seriesSelected.length === 0) {
      localErrors.occurrences = 'Clique em "Ver datas" e mantenha ao menos uma data marcada.';
    }
    if (!repeat && !slot) localErrors.startsAt = 'Escolha um horário livre.';
    setErrors(localErrors);
    setFormError(null);
    if (Object.keys(localErrors).length > 0) {
      return;
    }
    if (repeat) {
      submitSeries();
      return;
    }
    if (!slot) {
      return;
    }
    void run(async () => {
      try {
        const { appointment } = await createAppointment({
          customerId,
          serviceId,
          locationId,
          startsAt: slot.startsAt,
          notes,
        });
        showToast({
          title: 'Agendamento criado',
          description: formatDateTime(appointment.startsAt, timezone),
        });
        onCreated(appointment);
      } catch (error) {
        const code = errorCode(error);
        if (
          code === 'SLOT_UNAVAILABLE' ||
          code === 'OUTSIDE_BUSINESS_HOURS' ||
          code === 'APPOINTMENT_IN_PAST'
        ) {
          setSlot(null);
          setRefreshKey((key) => key + 1);
        }
        setErrors(fieldErrorsOf(error));
        setFormError(describeError(error, 'Não foi possível criar o agendamento.'));
      }
    });
  }

  const loadError = customers.error ?? services.error;

  return (
    <Modal title="Novo agendamento" onClose={onClose} size="lg">
      {loadError ? (
        <LoadErrorState
          message={describeError(loadError, 'Tente novamente.')}
          onRetry={() => {
            customers.reload();
            services.reload();
          }}
        />
      ) : !customers.data || !services.data ? (
        <LoadingState />
      ) : (
        <form className={page.formGrid} onSubmit={onSubmit} noValidate>
          {formError && (
            <div className={page.full}>
              <FormAlert tone="danger">{formError}</FormAlert>
            </div>
          )}
          {bookable.length === 0 && (
            <p className={`${page.notice} ${page.full}`}>
              Nenhum serviço ativo com local ativo. Cadastre serviços e locais em Configurações.
            </p>
          )}
          {customers.data.customers.length === 0 && (
            <p className={`${page.notice} ${page.full}`}>
              Nenhum cliente cadastrado. Cadastre o cliente na página Clientes.
            </p>
          )}
          <div className={page.full}>
            <SelectField
              label="Cliente"
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              error={errors.customerId}
            >
              <option value="">Selecione…</option>
              {customers.data.customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.fullName} · {formatPhone(customer.phone)}
                </option>
              ))}
            </SelectField>
          </div>
          <SelectField
            label="Serviço"
            value={serviceId}
            onChange={(event) => {
              const next = bookable.find((item) => item.id === event.target.value);
              const nextLocations = next?.locations.filter((location) => location.active) ?? [];
              setServiceId(event.target.value);
              setLocationId(nextLocations.length === 1 ? (nextLocations[0]?.id ?? '') : '');
              setSlot(null);
              setSeriesSelected([]);
            }}
            error={errors.serviceId}
          >
            <option value="">Selecione…</option>
            {bookable.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {formatDuration(item.durationMinutes)} ·{' '}
                {formatPriceCents(item.priceCents)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Local"
            value={locationId}
            disabled={!service}
            onChange={(event) => {
              setLocationId(event.target.value);
              setSlot(null);
              setSeriesSelected([]);
            }}
            error={errors.locationId}
          >
            <option value="">Selecione…</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </SelectField>
          <label className={`${page.checkboxRow} ${page.full}`}>
            <input
              type="checkbox"
              checked={repeat}
              onChange={(event) => {
                setRepeat(event.target.checked);
                setSeriesSelected([]);
              }}
            />
            Repetir em vários dias (pacote de sessões)
          </label>
          {repeat ? (
            <fieldset className={`${page.fieldset} ${page.full}`}>
              <legend className={page.legend}>Sessões recorrentes</legend>
              <SeriesPlanner
                key={`${serviceId}:${locationId}`}
                serviceId={serviceId}
                locationId={locationId}
                defaultStartDate={date}
                defaultTime={slot?.localTime ?? ''}
                selected={seriesSelected}
                onSelectedChange={setSeriesSelected}
              />
              {errors.occurrences && <p className={page.subtle}>{errors.occurrences}</p>}
            </fieldset>
          ) : (
            <div className={page.full}>
              <SlotPicker
                serviceId={serviceId}
                locationId={locationId}
                timezone={timezone}
                date={date}
                onDateChange={(next) => {
                  setDate(next);
                  setSlot(null);
                }}
                selected={slot}
                onSelect={setSlot}
                refreshKey={refreshKey}
                autoAdvance
                error={errors.startsAt}
              />
            </div>
          )}
          <div className={page.full}>
            <TextareaField
              label="Observações"
              optional
              hint="Informações administrativas. Não registre dados de saúde."
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              error={errors.notes}
              maxLength={1000}
            />
          </div>
          <div className={page.formActions}>
            <button type="button" className="button button--secondary" onClick={onClose}>
              Cancelar
            </button>
            <SubmitButton isSubmitting={isSubmitting} submittingLabel="Agendando…">
              {repeat
                ? seriesSelected.length > 0
                  ? `Agendar ${seriesSelected.length} ${seriesSelected.length === 1 ? 'sessão' : 'sessões'}`
                  : 'Agendar sessões'
                : 'Confirmar agendamento'}
            </SubmitButton>
          </div>
        </form>
      )}
    </Modal>
  );
}

interface AppointmentDetailModalProps {
  appointment: Appointment;
  timezone: string;
  onClose: () => void;
  onChanged: (appointment: Appointment) => void;
}

function AppointmentDetailModal({
  appointment,
  timezone,
  onClose,
  onChanged,
}: AppointmentDetailModalProps) {
  const showToast = useToast();
  const { isSubmitting, run } = useSubmission();
  const [rescheduling, setRescheduling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [date, setDate] = useState(() => localDateOf(new Date(appointment.startsAt), timezone));
  const [slot, setSlot] = useState<Slot | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const status = APPOINTMENT_STATUS_META[appointment.status];
  const editable = appointment.status === 'pending' || appointment.status === 'confirmed';

  function act(task: () => Promise<{ appointment: Appointment }>, success: string) {
    setFormError(null);
    void run(async () => {
      try {
        const result = await task();
        showToast({ title: success });
        setRescheduling(false);
        setConfirmCancel(false);
        setSlot(null);
        onChanged(result.appointment);
      } catch (error) {
        if (errorCode(error) === 'SLOT_UNAVAILABLE') {
          setSlot(null);
          setRefreshKey((key) => key + 1);
        }
        setFormError(describeError(error, 'Não foi possível atualizar o agendamento.'));
      }
    });
  }

  function setStatus(next: AppointmentStatus, success: string) {
    act(() => updateAppointment(appointment.id, { status: next }), success);
  }

  return (
    <Modal
      title={appointment.service.name}
      subtitle={formatDateTime(appointment.startsAt, timezone)}
      onClose={onClose}
      size="lg"
      footer={
        editable && (
          <div className={page.inlineActions}>
            <button
              type="button"
              className={`button button--secondary ${page.dangerButton}`}
              disabled={isSubmitting}
              onClick={() =>
                confirmCancel
                  ? act(() => cancelAppointment(appointment.id), 'Agendamento cancelado')
                  : setConfirmCancel(true)
              }
            >
              {confirmCancel ? 'Confirmar cancelamento' : 'Cancelar agendamento'}
            </button>
            <button
              type="button"
              className="button button--secondary"
              disabled={isSubmitting}
              onClick={() => setRescheduling((value) => !value)}
            >
              {rescheduling ? 'Fechar remarcação' : 'Remarcar'}
            </button>
            {appointment.status === 'pending' && (
              <button
                type="button"
                className="button button--secondary"
                disabled={isSubmitting}
                onClick={() => setStatus('confirmed', 'Agendamento confirmado')}
              >
                Confirmar
              </button>
            )}
            <button
              type="button"
              className="button button--primary"
              disabled={isSubmitting}
              onClick={() => setStatus('completed', 'Atendimento concluído')}
            >
              Marcar como concluído
            </button>
          </div>
        )
      }
    >
      {formError && <FormAlert tone="danger">{formError}</FormAlert>}
      <dl className={page.detailList}>
        <dt>Status</dt>
        <dd>
          <StatusBadge tone={status.tone} label={status.label} withDot />
        </dd>
        <dt>Cliente</dt>
        <dd>
          {appointment.customer.fullName} · {formatPhone(appointment.customer.phone)}
        </dd>
        <dt>Horário</dt>
        <dd>
          {formatTime(appointment.startsAt, timezone)}–{formatTime(appointment.endsAt, timezone)} (
          {formatDuration(appointment.service.durationMinutes)})
        </dd>
        <dt>Local</dt>
        <dd>{appointment.location.name}</dd>
        <dt>Preço</dt>
        <dd>{formatPriceCents(appointment.service.priceCents)}</dd>
        <dt>Origem</dt>
        <dd>{appointment.source === 'ai_assistant' ? 'Assistente de IA' : 'Equipe'}</dd>
        <dt>Observações</dt>
        <dd>{appointment.notes ?? '—'}</dd>
      </dl>

      {rescheduling && editable && (
        <div className={page.fieldset}>
          <h3 className={page.sectionTitle}>Novo horário</h3>
          <SlotPicker
            serviceId={appointment.service.id}
            locationId={appointment.location.id}
            timezone={timezone}
            date={date}
            onDateChange={(next) => {
              setDate(next);
              setSlot(null);
            }}
            selected={slot}
            onSelect={setSlot}
            refreshKey={refreshKey}
          />
          <div className={page.formActions}>
            <button
              type="button"
              className="button button--primary"
              disabled={!slot || isSubmitting}
              onClick={() =>
                slot &&
                act(
                  () => updateAppointment(appointment.id, { startsAt: slot.startsAt }),
                  'Agendamento remarcado',
                )
              }
            >
              <CalendarDays size={16} aria-hidden="true" />
              {slot ? `Remarcar para ${slot.localTime}` : 'Escolha um horário'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
