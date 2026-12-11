import { useState, type FormEvent } from 'react';
import { FormAlert } from '../../components/form/FormAlert';
import { PasswordField } from '../../components/form/PasswordField';
import { SubmitButton } from '../../components/form/SubmitButton';
import { AuthLayout } from '../../layouts/auth/AuthLayout';
import { resetPassword } from '../../modules/auth/auth.api';
import { describeError } from '../../modules/auth/auth.errors';
import {
  PASSWORD_MIN_LENGTH,
  hasErrors,
  validateNewPassword,
  validatePasswordConfirmation,
  type FieldErrors,
} from '../../modules/auth/auth.validation';
import { AUTH_PATHS } from '../../modules/auth/route-access';
import { useAuth } from '../../modules/auth/useAuth';
import { useSubmission } from '../../shared/hooks/useSubmission';
import { PASSWORD_RESET_NOTICE_PARAM } from './LoginPage';
import styles from './AuthForm.module.css';

type Field = 'password' | 'confirmation';

export function ResetPasswordPage({ params }: { params: URLSearchParams }) {
  const token = params.get('token');
  const { refresh } = useAuth();
  const { isSubmitting, run } = useSubmission();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isDone, setIsDone] = useState(false);

  const requestNewLink = (
    <a href={`#${AUTH_PATHS.forgotPassword}`} className={styles.link}>
      Solicitar um novo link
    </a>
  );

  if (!token) {
    return (
      <AuthLayout title="Link inválido" footer={requestNewLink}>
        <p className={styles.message}>
          Este link de redefinição está incompleto. Abra novamente o link recebido por e-mail ou
          solicite um novo.
        </p>
      </AuthLayout>
    );
  }

  if (isDone) {
    return (
      <AuthLayout title="Senha redefinida">
        <div className={styles.message}>
          <p>
            Sua senha foi alterada. Por segurança, encerramos todas as sessões abertas desta conta,
            inclusive neste dispositivo.
          </p>
          <a
            href={`#${AUTH_PATHS.login}?${PASSWORD_RESET_NOTICE_PARAM}`}
            className="button button--primary"
          >
            Entrar com a nova senha
          </a>
        </div>
      </AuthLayout>
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FieldErrors<Field> = {
      password: validateNewPassword(password),
      confirmation: validatePasswordConfirmation(password, confirmation),
    };
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors) || !token) {
      return;
    }

    void run(async () => {
      try {
        await resetPassword({ token, newPassword: password });
      } catch (error) {
        setFormError(describeError(error, 'Não foi possível redefinir a senha. Tente novamente.'));
        return;
      }
      setIsDone(true);
      // The reset revoked every session, including this browser's if it had one.
      await refresh().catch(() => undefined);
    });
  }

  return (
    <AuthLayout
      title="Crie uma nova senha"
      subtitle="Escolha uma senha forte para proteger sua conta."
      footer={requestNewLink}
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {formError && <FormAlert tone="danger">{formError}</FormAlert>}
        <PasswordField
          label="Nova senha"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setErrors((current) => ({ ...current, password: undefined }));
          }}
          error={errors.password}
          hint={`Use pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`}
          disabled={isSubmitting}
        />
        <PasswordField
          label="Confirmar nova senha"
          name="confirmation"
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => {
            setConfirmation(event.target.value);
            setErrors((current) => ({ ...current, confirmation: undefined }));
          }}
          error={errors.confirmation}
          disabled={isSubmitting}
        />
        <SubmitButton isSubmitting={isSubmitting} submittingLabel="Salvando…">
          Redefinir senha
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
