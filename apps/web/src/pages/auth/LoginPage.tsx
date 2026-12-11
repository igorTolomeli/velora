import { useState, type FormEvent } from 'react';
import { FormAlert } from '../../components/form/FormAlert';
import { PasswordField } from '../../components/form/PasswordField';
import { SubmitButton } from '../../components/form/SubmitButton';
import { TextField } from '../../components/form/TextField';
import { AuthLayout } from '../../layouts/auth/AuthLayout';
import { signIn } from '../../modules/auth/auth.api';
import { describeError } from '../../modules/auth/auth.errors';
import {
  hasErrors,
  normalizeEmail,
  validateEmail,
  type FieldErrors,
} from '../../modules/auth/auth.validation';
import { AUTH_PATHS } from '../../modules/auth/route-access';
import { useAuth } from '../../modules/auth/useAuth';
import { useSubmission } from '../../shared/hooks/useSubmission';
import styles from './AuthForm.module.css';

type Field = 'email' | 'password';

export const PASSWORD_RESET_NOTICE_PARAM = 'senha-redefinida';

export function LoginPage({ params }: { params: URLSearchParams }) {
  const { refresh } = useAuth();
  const { isSubmitting, run } = useSubmission();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const showResetNotice = params.has(PASSWORD_RESET_NOTICE_PARAM);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FieldErrors<Field> = {
      email: validateEmail(email),
      password: password ? undefined : 'Informe sua senha.',
    };
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors)) {
      return;
    }

    void run(async () => {
      try {
        await signIn({ email: normalizeEmail(email), password, rememberMe });
        await refresh();
      } catch (error) {
        setFormError(describeError(error, 'Não foi possível entrar. Tente novamente.'));
      }
    });
  }

  return (
    <AuthLayout
      title="Bem-vindo(a) de volta"
      subtitle="Entre para acessar o painel do seu negócio."
      footer={
        <>
          Ainda não tem conta?{' '}
          <a href={`#${AUTH_PATHS.register}`} className={styles.link}>
            Criar conta
          </a>
        </>
      }
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {showResetNotice && !formError && (
          <FormAlert tone="success">Senha redefinida. Entre com a nova senha.</FormAlert>
        )}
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
            setErrors((current) => ({ ...current, email: undefined }));
          }}
          error={errors.email}
          disabled={isSubmitting}
        />

        <PasswordField
          label="Senha"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setErrors((current) => ({ ...current, password: undefined }));
          }}
          error={errors.password}
          disabled={isSubmitting}
          labelAside={
            <a href={`#${AUTH_PATHS.forgotPassword}`} className={styles.smallLink}>
              Esqueceu a senha?
            </a>
          }
        />

        <label className={styles.checkbox}>
          <input
            type="checkbox"
            name="rememberMe"
            checked={rememberMe}
            onChange={(event) => setRememberMe(event.target.checked)}
            disabled={isSubmitting}
          />
          Manter conectado neste dispositivo
        </label>

        <SubmitButton isSubmitting={isSubmitting} submittingLabel="Entrando…">
          Entrar
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
