import { Pencil, Plus, Search, UserPlus, Users } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Avatar } from '../../components/Avatar';
import { Card } from '../../components/Card';
import { EmptyState, LoadErrorState, LoadingState } from '../../components/EmptyState';
import { FormAlert } from '../../components/form/FormAlert';
import { SubmitButton } from '../../components/form/SubmitButton';
import { TextareaField } from '../../components/form/TextareaField';
import { TextField } from '../../components/form/TextField';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { describeError, fieldErrorsOf } from '../../modules/auth/auth.errors';
import { useActiveSession } from '../../modules/auth/useAuth';
import {
  businessPaths,
  createCustomer,
  updateCustomer,
  type CustomerInput,
} from '../../modules/business/business.api';
import {
  APPOINTMENT_STATUS_META,
  type Customer,
  type CustomerDetail,
} from '../../modules/business/business.types';
import { formatDateTime } from '../../shared/datetime';
import { formatPhone } from '../../shared/format';
import { useApiResource } from '../../shared/hooks/useApiResource';
import { useSubmission } from '../../shared/hooks/useSubmission';
import { useToast } from '../../shared/toast/useToast';
import styles from './BusinessPage.module.css';

const SEARCH_DELAY_MS = 250;

function useDebounced(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function CustomersPage() {
  const [search, setSearch] = useState('');
  const query = useDebounced(search.trim(), SEARCH_DELAY_MS);
  const customers = useApiResource<{ customers: Customer[] }>(businessPaths.customers(query));
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const list = customers.data?.customers ?? [];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Clientes"
        subtitle="Cadastro, contatos e histórico de agendamentos de cada cliente."
        actions={
          <button
            type="button"
            className="button button--primary"
            onClick={() => setCreating(true)}
          >
            <Plus size={18} aria-hidden="true" />
            Novo cliente
          </button>
        }
      />

      <Card>
        <div className={styles.toolbar}>
          <label className={styles.search}>
            <span className="sr-only">Buscar clientes</span>
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Buscar por nome, telefone ou e-mail"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          {customers.data && (
            <span className={styles.subtle}>
              {list.length === 1 ? '1 cliente' : `${list.length} clientes`}
            </span>
          )}
        </div>

        {customers.error ? (
          <LoadErrorState
            message={describeError(customers.error, 'Tente novamente em instantes.')}
            onRetry={customers.reload}
          />
        ) : !customers.data ? (
          <LoadingState />
        ) : list.length === 0 ? (
          query ? (
            <EmptyState
              icon={Search}
              title="Nenhum cliente encontrado"
              description="Tente outro termo."
            />
          ) : (
            <EmptyState
              icon={Users}
              title="Nenhum cliente cadastrado"
              description="Cadastre clientes aqui ou deixe o assistente de IA registrá-los ao agendar."
              action={
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => setCreating(true)}
                >
                  <UserPlus size={18} aria-hidden="true" />
                  Cadastrar cliente
                </button>
              }
            />
          )
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Nome</th>
                  <th scope="col">Telefone</th>
                  <th scope="col" className={styles.hideMobile}>
                    E-mail
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <button
                        type="button"
                        className={styles.rowButton}
                        onClick={() => setSelectedId(customer.id)}
                      >
                        <Avatar name={customer.fullName} size="sm" />
                        {customer.fullName}
                      </button>
                    </td>
                    <td>{formatPhone(customer.phone)}</td>
                    <td className={`${styles.muted} ${styles.hideMobile}`}>
                      {customer.email ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {creating && (
        <CustomerFormModal
          onClose={() => setCreating(false)}
          onSaved={(customer) => {
            setCreating(false);
            customers.reload();
            setSelectedId(customer.id);
          }}
        />
      )}
      {selectedId && (
        <CustomerDetailModal
          key={selectedId}
          customerId={selectedId}
          onClose={() => setSelectedId(null)}
          onChanged={customers.reload}
        />
      )}
    </div>
  );
}

interface CustomerFormModalProps {
  customer?: Customer;
  onClose: () => void;
  onSaved: (customer: Customer) => void;
}

function CustomerFormModal({ customer, onClose, onSaved }: CustomerFormModalProps) {
  const showToast = useToast();
  const { isSubmitting, run } = useSubmission();
  const [values, setValues] = useState<CustomerInput>({
    fullName: customer?.fullName ?? '',
    phone: customer ? formatPhone(customer.phone) : '',
    email: customer?.email ?? '',
    notes: customer?.notes ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  function set<K extends keyof CustomerInput>(key: K, value: CustomerInput[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function validate(): Record<string, string> {
    const result: Record<string, string> = {};
    if (values.fullName.trim().length < 2) {
      result.fullName = 'Informe o nome completo.';
    }
    if (values.phone.replace(/\D/g, '').length < 10) {
      result.phone = 'Informe o telefone com DDD.';
    }
    return result;
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const localErrors = validate();
    setErrors(localErrors);
    setFormError(null);
    if (Object.keys(localErrors).length > 0) {
      return;
    }
    void run(async () => {
      try {
        const response = customer
          ? await updateCustomer(customer.id, values)
          : await createCustomer(values);
        showToast({ title: customer ? 'Cliente atualizado' : 'Cliente cadastrado' });
        onSaved(response.customer);
      } catch (error) {
        setErrors(fieldErrorsOf(error));
        setFormError(describeError(error, 'Não foi possível salvar o cliente.'));
      }
    });
  }

  return (
    <Modal title={customer ? 'Editar cliente' : 'Novo cliente'} onClose={onClose}>
      <form className={styles.formGrid} onSubmit={onSubmit} noValidate>
        {formError && (
          <div className={styles.full}>
            <FormAlert tone="danger">{formError}</FormAlert>
          </div>
        )}
        <div className={styles.full}>
          <TextField
            label="Nome completo"
            value={values.fullName}
            onChange={(event) => set('fullName', event.target.value)}
            error={errors.fullName}
            autoComplete="off"
            maxLength={120}
          />
        </div>
        <TextField
          label="Telefone"
          type="tel"
          value={values.phone}
          onChange={(event) => set('phone', event.target.value)}
          error={errors.phone}
          placeholder="(11) 98765-4321"
          maxLength={30}
        />
        <TextField
          label="E-mail"
          optional
          type="email"
          value={values.email}
          onChange={(event) => set('email', event.target.value)}
          error={errors.email}
          maxLength={254}
        />
        <div className={styles.full}>
          <TextareaField
            label="Observações"
            optional
            hint="Preferências e informações administrativas. Não registre dados de saúde."
            value={values.notes}
            onChange={(event) => set('notes', event.target.value)}
            error={errors.notes}
            maxLength={1000}
          />
        </div>
        <div className={styles.formActions}>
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

interface CustomerDetailModalProps {
  customerId: string;
  onClose: () => void;
  onChanged: () => void;
}

function CustomerDetailModal({ customerId, onClose, onChanged }: CustomerDetailModalProps) {
  const { organization } = useActiveSession();
  const detail = useApiResource<{ customer: CustomerDetail }>(businessPaths.customer(customerId));
  const [editing, setEditing] = useState(false);
  const customer = detail.data?.customer;

  if (editing && customer) {
    return (
      <CustomerFormModal
        customer={customer}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          detail.reload();
          onChanged();
        }}
      />
    );
  }

  return (
    <Modal
      title={customer?.fullName ?? 'Cliente'}
      subtitle={customer ? formatPhone(customer.phone) : undefined}
      onClose={onClose}
      size="lg"
      footer={
        customer && (
          <button
            type="button"
            className="button button--secondary"
            onClick={() => setEditing(true)}
          >
            <Pencil size={16} aria-hidden="true" />
            Editar dados
          </button>
        )
      }
    >
      {detail.error ? (
        <LoadErrorState
          message={describeError(detail.error, 'Tente novamente.')}
          onRetry={detail.reload}
        />
      ) : !customer ? (
        <LoadingState />
      ) : (
        <>
          <dl className={styles.detailList}>
            <dt>Telefone</dt>
            <dd>{formatPhone(customer.phone)}</dd>
            <dt>E-mail</dt>
            <dd>{customer.email ?? '—'}</dd>
            <dt>Observações</dt>
            <dd>{customer.notes ?? '—'}</dd>
            <dt>Cliente desde</dt>
            <dd>{formatDateTime(customer.createdAt, organization.timezone)}</dd>
          </dl>

          <h3 className={styles.sectionTitle}>Histórico de agendamentos</h3>
          {customer.appointments.length === 0 ? (
            <EmptyState compact icon={Users} title="Nenhum agendamento ainda" />
          ) : (
            <ul className={styles.history}>
              {customer.appointments.map((appointment) => {
                const status = APPOINTMENT_STATUS_META[appointment.status];
                return (
                  <li key={appointment.id} className={styles.historyItem}>
                    <div className={styles.historyMain}>
                      <strong>{appointment.service.name}</strong>
                      <span className={styles.subtle}>
                        {formatDateTime(appointment.startsAt, organization.timezone)} ·{' '}
                        {appointment.location.name}
                      </span>
                    </div>
                    <StatusBadge tone={status.tone} label={status.label} withDot />
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Modal>
  );
}
