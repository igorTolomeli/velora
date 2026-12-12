import { Clock, MapPin, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Card } from '../../components/Card';
import { EmptyState, LoadErrorState, LoadingState } from '../../components/EmptyState';
import { FormAlert } from '../../components/form/FormAlert';
import { SelectField } from '../../components/form/SelectField';
import { SubmitButton } from '../../components/form/SubmitButton';
import { TextareaField } from '../../components/form/TextareaField';
import { TextField } from '../../components/form/TextField';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { describeError, fieldErrorsOf } from '../../modules/auth/auth.errors';
import { canManageBusiness } from '../../modules/auth/auth.types';
import { useActiveSession } from '../../modules/auth/useAuth';
import {
  businessPaths,
  createLocation,
  createService,
  deleteLocation,
  deleteService,
  saveBusinessHours,
  updateLocation,
  updateService,
  type LocationInput,
} from '../../modules/business/business.api';
import {
  LOCATION_TYPE_LABELS,
  type BusinessHours,
  type BusinessHoursInterval,
  type Location,
  type LocationType,
  type Service,
} from '../../modules/business/business.types';
import { WEEKDAY_LABELS } from '../../shared/datetime';
import {
  centsToInput,
  formatDuration,
  formatPriceCents,
  parsePriceToCents,
} from '../../shared/format';
import { useApiResource } from '../../shared/hooks/useApiResource';
import { useSubmission } from '../../shared/hooks/useSubmission';
import { useToast } from '../../shared/toast/useToast';
import styles from './BusinessPage.module.css';

type Tab = 'services' | 'locations' | 'hours';

const TABS: { id: Tab; label: string }[] = [
  { id: 'services', label: 'Serviços' },
  { id: 'locations', label: 'Locais' },
  { id: 'hours', label: 'Horário de atendimento' },
];

export function SettingsPage() {
  const { organization } = useActiveSession();
  const canManage = canManageBusiness(organization.role);
  const [tab, setTab] = useState<Tab>('services');

  return (
    <div className={styles.page}>
      <PageHeader
        title="Configurações"
        subtitle="Serviços, locais e horários usados pela agenda e pelo assistente de IA."
      />
      {!canManage && (
        <p className={styles.notice}>
          Somente proprietários e administradores podem alterar estas configurações.
        </p>
      )}
      <div className={styles.tabs} role="tablist" aria-label="Seções de configuração">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={styles.tab}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'services' && <ServicesSection canManage={canManage} />}
      {tab === 'locations' && <LocationsSection canManage={canManage} />}
      {tab === 'hours' && <BusinessHoursSection canManage={canManage} />}
    </div>
  );
}

function ServicesSection({ canManage }: { canManage: boolean }) {
  const services = useApiResource<{ services: Service[] }>(businessPaths.services);
  const locations = useApiResource<{ locations: Location[] }>(businessPaths.locations);
  const [editing, setEditing] = useState<Service | 'new' | null>(null);
  const list = services.data?.services ?? [];

  return (
    <Card
      title="Serviços"
      subtitle="O assistente só informa serviços ativos, com preço e duração cadastrados aqui."
      actions={
        canManage && (
          <button
            type="button"
            className="button button--primary"
            onClick={() => setEditing('new')}
          >
            <Plus size={18} aria-hidden="true" />
            Novo serviço
          </button>
        )
      }
    >
      {services.error ? (
        <LoadErrorState
          message={describeError(services.error, 'Tente novamente.')}
          onRetry={services.reload}
        />
      ) : !services.data ? (
        <LoadingState />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Nenhum serviço cadastrado"
          description="Cadastre seus serviços com duração, preço e locais de atendimento."
        />
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Serviço</th>
                <th scope="col">Duração</th>
                <th scope="col">Preço</th>
                <th scope="col" className={styles.hideMobile}>
                  Locais
                </th>
                <th scope="col">Status</th>
                {canManage && (
                  <th scope="col">
                    <span className="sr-only">Ações</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {list.map((service) => (
                <tr key={service.id}>
                  <td>
                    <strong>{service.name}</strong>
                    {service.description && (
                      <div className={styles.subtle}>{service.description}</div>
                    )}
                  </td>
                  <td>{formatDuration(service.durationMinutes)}</td>
                  <td>{formatPriceCents(service.priceCents)}</td>
                  <td className={`${styles.muted} ${styles.hideMobile}`}>
                    {service.locations.map((location) => location.name).join(', ') ||
                      'Nenhum local'}
                  </td>
                  <td>
                    <StatusBadge
                      tone={service.active ? 'success' : 'neutral'}
                      label={service.active ? 'Ativo' : 'Inativo'}
                    />
                  </td>
                  {canManage && (
                    <td>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Editar ${service.name}`}
                        onClick={() => setEditing(service)}
                      >
                        <Pencil size={18} aria-hidden="true" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ServiceFormModal
          service={editing === 'new' ? undefined : editing}
          locations={locations.data?.locations ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            services.reload();
          }}
        />
      )}
    </Card>
  );
}

interface ServiceFormModalProps {
  service?: Service;
  locations: Location[];
  onClose: () => void;
  onSaved: () => void;
}

function ServiceFormModal({ service, locations, onClose, onSaved }: ServiceFormModalProps) {
  const showToast = useToast();
  const { isSubmitting, run } = useSubmission();
  const [name, setName] = useState(service?.name ?? '');
  const [description, setDescription] = useState(service?.description ?? '');
  const [duration, setDuration] = useState(String(service?.durationMinutes ?? 60));
  const [price, setPrice] = useState(service ? centsToInput(service.priceCents) : '');
  const [active, setActive] = useState(service?.active ?? true);
  const [locationIds, setLocationIds] = useState<string[]>(
    service?.locations.map((location) => location.id) ?? [],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function toggleLocation(id: string) {
    setLocationIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const localErrors: Record<string, string> = {};
    const durationMinutes = Number(duration);
    const priceCents = parsePriceToCents(price);
    if (name.trim().length < 2) {
      localErrors.name = 'Informe o nome do serviço.';
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes % 5 !== 0) {
      localErrors.durationMinutes = 'Use minutos em múltiplos de 5.';
    }
    if (priceCents === null) {
      localErrors.priceCents = 'Informe o preço, por exemplo 150,00.';
    }
    setErrors(localErrors);
    setFormError(null);
    if (Object.keys(localErrors).length > 0 || priceCents === null) {
      return;
    }
    const input = { name, description, durationMinutes, priceCents, active, locationIds };
    void run(async () => {
      try {
        if (service) {
          await updateService(service.id, input);
        } else {
          await createService(input);
        }
        showToast({ title: service ? 'Serviço atualizado' : 'Serviço cadastrado' });
        onSaved();
      } catch (error) {
        setErrors(fieldErrorsOf(error));
        setFormError(describeError(error, 'Não foi possível salvar o serviço.'));
      }
    });
  }

  function onDelete() {
    if (!service) {
      return;
    }
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    void run(async () => {
      try {
        await deleteService(service.id);
        showToast({ title: 'Serviço excluído' });
        onSaved();
      } catch (error) {
        setConfirmDelete(false);
        setFormError(describeError(error, 'Não foi possível excluir o serviço.'));
      }
    });
  }

  return (
    <Modal title={service ? 'Editar serviço' : 'Novo serviço'} onClose={onClose} size="lg">
      <form className={styles.formGrid} onSubmit={onSubmit} noValidate>
        {formError && (
          <div className={styles.full}>
            <FormAlert tone="danger">{formError}</FormAlert>
          </div>
        )}
        <div className={styles.full}>
          <TextField
            label="Nome"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={errors.name}
            maxLength={120}
          />
        </div>
        <div className={styles.full}>
          <TextareaField
            label="Descrição"
            optional
            hint="O assistente usa este texto para explicar o serviço. Não inclua promessas clínicas."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            error={errors.description}
            maxLength={1000}
          />
        </div>
        <TextField
          label="Duração (minutos)"
          type="number"
          min={5}
          max={720}
          step={5}
          value={duration}
          onChange={(event) => setDuration(event.target.value)}
          error={errors.durationMinutes}
        />
        <TextField
          label="Preço (R$)"
          inputMode="decimal"
          placeholder="150,00"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          error={errors.priceCents}
        />
        <fieldset className={`${styles.fieldset} ${styles.full}`}>
          <legend className={styles.legend}>Locais de atendimento</legend>
          {locations.length === 0 ? (
            <p className={styles.subtle}>
              Nenhum local cadastrado. Cadastre um local na aba Locais para poder agendar este
              serviço.
            </p>
          ) : (
            locations.map((location) => (
              <label key={location.id} className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={locationIds.includes(location.id)}
                  onChange={() => toggleLocation(location.id)}
                />
                {location.name}
                {!location.active && <span className={styles.subtle}>(inativo)</span>}
              </label>
            ))
          )}
          {errors.locationIds && <p className={styles.subtle}>{errors.locationIds}</p>}
        </fieldset>
        <label className={`${styles.checkboxRow} ${styles.full}`}>
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          Serviço ativo (disponível para agendamento)
        </label>
        <div className={styles.formActions}>
          {service && (
            <button
              type="button"
              className={`button button--secondary ${styles.dangerButton}`}
              onClick={onDelete}
              disabled={isSubmitting}
            >
              <Trash2 size={16} aria-hidden="true" />
              {confirmDelete ? 'Confirmar exclusão' : 'Excluir'}
            </button>
          )}
          <button type="button" className="button button--secondary" onClick={onClose}>
            Cancelar
          </button>
          <SubmitButton isSubmitting={isSubmitting} submittingLabel="Salvando…">
            Salvar
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}

function LocationsSection({ canManage }: { canManage: boolean }) {
  const locations = useApiResource<{ locations: Location[] }>(businessPaths.locations);
  const [editing, setEditing] = useState<Location | 'new' | null>(null);
  const list = locations.data?.locations ?? [];

  return (
    <Card
      title="Locais"
      subtitle="Onde os serviços são realizados."
      actions={
        canManage && (
          <button
            type="button"
            className="button button--primary"
            onClick={() => setEditing('new')}
          >
            <Plus size={18} aria-hidden="true" />
            Novo local
          </button>
        )
      }
    >
      {locations.error ? (
        <LoadErrorState
          message={describeError(locations.error, 'Tente novamente.')}
          onRetry={locations.reload}
        />
      ) : !locations.data ? (
        <LoadingState />
      ) : list.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="Nenhum local cadastrado"
          description="Cadastre sua clínica, sala ou o atendimento domiciliar."
        />
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Local</th>
                <th scope="col">Tipo</th>
                <th scope="col" className={styles.hideMobile}>
                  Endereço
                </th>
                <th scope="col">Status</th>
                {canManage && (
                  <th scope="col">
                    <span className="sr-only">Ações</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {list.map((location) => (
                <tr key={location.id}>
                  <td>
                    <strong>{location.name}</strong>
                  </td>
                  <td>{LOCATION_TYPE_LABELS[location.type]}</td>
                  <td className={`${styles.muted} ${styles.hideMobile}`}>
                    {location.address ?? '—'}
                  </td>
                  <td>
                    <StatusBadge
                      tone={location.active ? 'success' : 'neutral'}
                      label={location.active ? 'Ativo' : 'Inativo'}
                    />
                  </td>
                  {canManage && (
                    <td>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Editar ${location.name}`}
                        onClick={() => setEditing(location)}
                      >
                        <Pencil size={18} aria-hidden="true" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <LocationFormModal
          location={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            locations.reload();
          }}
        />
      )}
    </Card>
  );
}

interface LocationFormModalProps {
  location?: Location;
  onClose: () => void;
  onSaved: () => void;
}

function LocationFormModal({ location, onClose, onSaved }: LocationFormModalProps) {
  const showToast = useToast();
  const { isSubmitting, run } = useSubmission();
  const [values, setValues] = useState<LocationInput>({
    name: location?.name ?? '',
    address: location?.address ?? '',
    type: location?.type ?? 'clinic',
    active: location?.active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (values.name.trim().length < 2) {
      setErrors({ name: 'Informe o nome do local.' });
      return;
    }
    setErrors({});
    setFormError(null);
    void run(async () => {
      try {
        if (location) {
          await updateLocation(location.id, values);
        } else {
          await createLocation(values);
        }
        showToast({ title: location ? 'Local atualizado' : 'Local cadastrado' });
        onSaved();
      } catch (error) {
        setErrors(fieldErrorsOf(error));
        setFormError(describeError(error, 'Não foi possível salvar o local.'));
      }
    });
  }

  function onDelete() {
    if (!location) {
      return;
    }
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    void run(async () => {
      try {
        await deleteLocation(location.id);
        showToast({ title: 'Local excluído' });
        onSaved();
      } catch (error) {
        setConfirmDelete(false);
        setFormError(describeError(error, 'Não foi possível excluir o local.'));
      }
    });
  }

  return (
    <Modal title={location ? 'Editar local' : 'Novo local'} onClose={onClose}>
      <form className={styles.formGrid} onSubmit={onSubmit} noValidate>
        {formError && (
          <div className={styles.full}>
            <FormAlert tone="danger">{formError}</FormAlert>
          </div>
        )}
        <div className={styles.full}>
          <TextField
            label="Nome"
            value={values.name}
            onChange={(event) => setValues({ ...values, name: event.target.value })}
            error={errors.name}
            maxLength={120}
          />
        </div>
        <div className={styles.full}>
          <SelectField
            label="Tipo"
            value={values.type}
            onChange={(event) => setValues({ ...values, type: event.target.value as LocationType })}
          >
            {(Object.keys(LOCATION_TYPE_LABELS) as LocationType[]).map((type) => (
              <option key={type} value={type}>
                {LOCATION_TYPE_LABELS[type]}
              </option>
            ))}
          </SelectField>
        </div>
        <div className={styles.full}>
          <TextField
            label="Endereço"
            optional
            value={values.address}
            onChange={(event) => setValues({ ...values, address: event.target.value })}
            error={errors.address}
            maxLength={300}
          />
        </div>
        <label className={`${styles.checkboxRow} ${styles.full}`}>
          <input
            type="checkbox"
            checked={values.active}
            onChange={(event) => setValues({ ...values, active: event.target.checked })}
          />
          Local ativo
        </label>
        <div className={styles.formActions}>
          {location && (
            <button
              type="button"
              className={`button button--secondary ${styles.dangerButton}`}
              onClick={onDelete}
              disabled={isSubmitting}
            >
              <Trash2 size={16} aria-hidden="true" />
              {confirmDelete ? 'Confirmar exclusão' : 'Excluir'}
            </button>
          )}
          <button type="button" className="button button--secondary" onClick={onClose}>
            Cancelar
          </button>
          <SubmitButton isSubmitting={isSubmitting} submittingLabel="Salvando…">
            Salvar
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}

/** Monday first, as Brazilian calendars usually show. */
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const MAX_UI_INTERVALS = 2;

type DayHours = { start: string; end: string }[];

function toDays(intervals: BusinessHoursInterval[]): DayHours[] {
  return Array.from({ length: 7 }, (_, weekday) =>
    intervals
      .filter((interval) => interval.weekday === weekday)
      .map(({ start, end }) => ({ start, end })),
  );
}

function BusinessHoursSection({ canManage }: { canManage: boolean }) {
  const { organization } = useActiveSession();
  const hours = useApiResource<BusinessHours>(businessPaths.businessHours);

  return (
    <Card
      title="Horário de atendimento"
      subtitle={`Horários semanais no fuso ${hours.data?.timezone ?? organization.timezone}. A agenda e o assistente só oferecem horários dentro destes intervalos.`}
    >
      {hours.error ? (
        <LoadErrorState
          message={describeError(hours.error, 'Tente novamente.')}
          onRetry={hours.reload}
        />
      ) : !hours.data ? (
        <LoadingState />
      ) : (
        <BusinessHoursForm
          key={JSON.stringify(hours.data.intervals)}
          initial={toDays(hours.data.intervals)}
          canManage={canManage}
          onSaved={hours.reload}
        />
      )}
    </Card>
  );
}

interface BusinessHoursFormProps {
  initial: DayHours[];
  canManage: boolean;
  onSaved: () => void;
}

function BusinessHoursForm({ initial, canManage, onSaved }: BusinessHoursFormProps) {
  const showToast = useToast();
  const { isSubmitting, run } = useSubmission();
  const [days, setDays] = useState<DayHours[]>(initial);
  const [formError, setFormError] = useState<string | null>(null);

  function updateDay(weekday: number, next: DayHours) {
    setDays((current) => current.map((day, index) => (index === weekday ? next : day)));
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const intervals = days.flatMap((day, weekday) =>
      day.map((interval) => ({ weekday, start: interval.start, end: interval.end })),
    );
    if (intervals.some((interval) => interval.end <= interval.start)) {
      setFormError('Em cada intervalo, o horário final deve ser depois do inicial.');
      return;
    }
    void run(async () => {
      try {
        await saveBusinessHours(intervals);
        showToast({ title: 'Horário de atendimento salvo' });
        onSaved();
      } catch (error) {
        const details = Object.values(fieldErrorsOf(error));
        setFormError(details[0] ?? describeError(error, 'Não foi possível salvar o horário.'));
      }
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className={styles.history}>
      {formError && <FormAlert tone="danger">{formError}</FormAlert>}
      {WEEKDAY_ORDER.map((weekday) => {
        const day = days[weekday] ?? [];
        const open = day.length > 0;
        const label = WEEKDAY_LABELS[weekday] ?? '';
        return (
          <div key={weekday} className={styles.historyItem}>
            <label className={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={open}
                disabled={!canManage}
                onChange={(event) =>
                  updateDay(weekday, event.target.checked ? [{ start: '09:00', end: '18:00' }] : [])
                }
              />
              {label}
            </label>
            {open ? (
              <div className={styles.inlineActions}>
                {day.map((interval, index) => (
                  <span key={index} className={styles.inlineActions}>
                    <input
                      type="time"
                      step={300}
                      aria-label={`${label}: início do intervalo ${index + 1}`}
                      className={styles.timeInput}
                      value={interval.start}
                      disabled={!canManage}
                      onChange={(event) =>
                        updateDay(
                          weekday,
                          day.map((item, i) =>
                            i === index ? { ...item, start: event.target.value } : item,
                          ),
                        )
                      }
                    />
                    <input
                      type="time"
                      step={300}
                      aria-label={`${label}: fim do intervalo ${index + 1}`}
                      className={styles.timeInput}
                      value={interval.end}
                      disabled={!canManage}
                      onChange={(event) =>
                        updateDay(
                          weekday,
                          day.map((item, i) =>
                            i === index ? { ...item, end: event.target.value } : item,
                          ),
                        )
                      }
                    />
                    {canManage && index > 0 && (
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Remover intervalo ${index + 1} de ${label}`}
                        onClick={() =>
                          updateDay(
                            weekday,
                            day.filter((_, i) => i !== index),
                          )
                        }
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    )}
                  </span>
                ))}
                {canManage && day.length < MAX_UI_INTERVALS && (
                  <button
                    type="button"
                    className={`button button--secondary ${styles.smallButton}`}
                    onClick={() => updateDay(weekday, [...day, { start: '14:00', end: '18:00' }])}
                  >
                    <Clock size={14} aria-hidden="true" />
                    Adicionar intervalo
                  </button>
                )}
              </div>
            ) : (
              <span className={styles.subtle}>Fechado</span>
            )}
          </div>
        );
      })}
      {canManage && (
        <div className={styles.formActions}>
          <SubmitButton isSubmitting={isSubmitting} submittingLabel="Salvando…">
            Salvar horários
          </SubmitButton>
        </div>
      )}
    </form>
  );
}
