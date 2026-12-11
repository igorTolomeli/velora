import { Briefcase, Dumbbell, HeartPulse, Sparkles, type LucideIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { FormAlert } from '../../components/form/FormAlert';
import { SubmitButton } from '../../components/form/SubmitButton';
import { TextField } from '../../components/form/TextField';
import { AuthLayout } from '../../layouts/auth/AuthLayout';
import { ApiError } from '../../shared/api/http-client';
import { useSubmission } from '../../shared/hooks/useSubmission';
import { createOrganization } from '../../modules/auth/auth.api';
import { describeError } from '../../modules/auth/auth.errors';
import { ORGANIZATION_TYPE_OPTIONS, type OrganizationType } from '../../modules/auth/auth.types';
import { normalizeName, validateName } from '../../modules/auth/auth.validation';
import { useAuth } from '../../modules/auth/useAuth';
import authStyles from './AuthForm.module.css';
import styles from './OnboardingPage.module.css';

const TYPE_ICONS: Record<OrganizationType, LucideIcon> = {
  health_wellness: HeartPulse,
  beauty_aesthetics: Sparkles,
  fitness_sports: Dumbbell,
  other_services: Briefcase,
};

const UNAUTHORIZED = 401;
const CONFLICT = 409;

export function OnboardingPage() {
  const { state, refresh, signOut } = useAuth();
  const { isSubmitting, run } = useSubmission();
  const [name, setName] = useState('');
  const [type, setType] = useState<OrganizationType | null>(null);
  const [nameError, setNameError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const email = state.status === 'authenticated' ? state.me.user.email : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = validateName(name, 'Informe o nome do seu negócio.');
    setNameError(error);
    setFormError(null);
    if (error) {
      return;
    }

    void run(async () => {
      try {
        await createOrganization({ name: normalizeName(name), type });
        await refresh();
      } catch (requestError) {
        const status = requestError instanceof ApiError ? requestError.status : null;
        if (status === CONFLICT || status === UNAUTHORIZED) {
          // Already onboarded (e.g. in another tab) or signed out: reload and let routing decide.
          await refresh().catch(() => undefined);
          return;
        }
        setFormError(
          describeError(requestError, 'Não foi possível configurar seu negócio. Tente novamente.'),
        );
      }
    });
  }

  function handleSignOut() {
    void run(async () => {
      try {
        await signOut();
      } catch {
        setFormError('Não foi possível sair agora. Tente novamente.');
      }
    });
  }

  return (
    <AuthLayout
      title="Configure seu negócio"
      subtitle="Essas informações identificam seu espaço de trabalho na VELORA."
      footer={
        email && (
          <>
            Conectado como <strong>{email}</strong> ·{' '}
            <button
              type="button"
              className={authStyles.link}
              onClick={handleSignOut}
              disabled={isSubmitting}
            >
              Sair
            </button>
          </>
        )
      }
    >
      <form className={authStyles.form} onSubmit={handleSubmit} noValidate>
        {formError && <FormAlert tone="danger">{formError}</FormAlert>}

        <TextField
          label="Nome do negócio"
          name="businessName"
          autoComplete="organization"
          placeholder="Ex.: Clínica Bem-Estar"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setNameError(undefined);
          }}
          error={nameError}
          disabled={isSubmitting}
        />

        <fieldset className={styles.typeGroup} disabled={isSubmitting}>
          <legend className={styles.legend}>
            Tipo de negócio <span className={styles.optional}>(opcional)</span>
          </legend>
          <div className={styles.typeGrid}>
            {ORGANIZATION_TYPE_OPTIONS.map(({ value, label }) => {
              const Icon = TYPE_ICONS[value];
              return (
                <label key={value} className={styles.typeOption}>
                  <input
                    type="radio"
                    name="businessType"
                    value={value}
                    checked={type === value}
                    onChange={() => setType(value)}
                    className={styles.typeInput}
                  />
                  <span className={styles.typeIcon} aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span className={styles.typeLabel}>{label}</span>
                </label>
              );
            })}
          </div>
          {type && (
            <button type="button" className={styles.clearType} onClick={() => setType(null)}>
              Prefiro não informar
            </button>
          )}
        </fieldset>

        <SubmitButton isSubmitting={isSubmitting} submittingLabel="Configurando…">
          Continuar para o painel
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
