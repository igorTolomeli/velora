import { useState, type FormEvent } from 'react';
import { FormAlert } from '../../components/form/FormAlert';
import { SubmitButton } from '../../components/form/SubmitButton';
import { TextField } from '../../components/form/TextField';
import { AuthLayout } from '../../layouts/auth/AuthLayout';
import { requestPasswordReset } from '../../modules/auth/auth.api';
import { describeError } from '../../modules/auth/auth.errors';
import { normalizeEmail, validateEmail } from '../../modules/auth/auth.validation';
import { AUTH_PATHS } from '../../modules/auth/route-access';
import { useSubmission } from '../../shared/hooks/useSubmission';
import styles from './AuthForm.module.css';

const BACK_TO_LOGIN = (
  <a href={`#${AUTH_PATHS.login}`} className={styles.link}>
    Voltar para o login
  </a>
);

export function ForgotPasswordPage() {
  const { isSubmitting, run } = useSubmission();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [requestedFor, setRequestedFor] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = validateEmail(email);
    setEmailError(error);
    setFormError(null);
    if (error) {
      return;
    }

    const normalized = normalizeEmail(email);
    void run(async () => {
      try {
        await requestPasswordReset(normalized);
        setRequestedFor(normalized);
      } catch (requestError) {
        setFormError(
          describeError(requestError, 'Não foi possível solicitar a redefinição. Tente novamente.'),
        );
      }
    });
  }

  if (requestedFor) {
    return (
      <AuthLayout title="Verifique seu e-mail" footer={BACK_TO_LOGIN}>
        <div className={styles.message}>
          {/* The API answers the same way for unknown emails, so this must stay conditional. */}
          <p>
            Se existir uma conta VELORA para <strong>{requestedFor}</strong>, você receberá um link
            para criar uma nova senha. O link é válido por 1 hora.
          </p>
          <p>Não recebeu? Confira a caixa de spam ou solicite novamente em alguns minutos.</p>
          <button
            type="button"
            className={styles.secondaryAction}
            onClick={() => setRequestedFor(null)}
          >
            Usar outro e-mail
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Esqueceu sua senha?"
      subtitle="Informe o e-mail da sua conta para receber um link de redefinição."
      footer={BACK_TO_LOGIN}
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {formError && <FormAlert tone="danger">{formError}</FormAlert>}
        <TextField
          label="E-mail"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="voce@empresa.com"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailError(undefined);
          }}
          error={emailError}
          disabled={isSubmitting}
        />
        <SubmitButton isSubmitting={isSubmitting} submittingLabel="Enviando…">
          Enviar link de redefinição
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
