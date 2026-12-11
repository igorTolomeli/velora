import { useState, type FormEvent } from 'react';
import { FormAlert } from '../../components/form/FormAlert';
import { PasswordField } from '../../components/form/PasswordField';
import { SubmitButton } from '../../components/form/SubmitButton';
import { TextField } from '../../components/form/TextField';
import { AuthLayout } from '../../layouts/auth/AuthLayout';
import { signUp } from '../../modules/auth/auth.api';
import { describeError } from '../../modules/auth/auth.errors';
import {
  PASSWORD_MIN_LENGTH,
  hasErrors,
  normalizeEmail,
  normalizeName,
  validateEmail,
  validateName,
  validateNewPassword,
  validatePasswordConfirmation,
  type FieldErrors,
} from '../../modules/auth/auth.validation';
import { AUTH_PATHS } from '../../modules/auth/route-access';
import { useAuth } from '../../modules/auth/useAuth';
import { useSubmission } from '../../shared/hooks/useSubmission';
import styles from './AuthForm.module.css';

type Field = 'name' | 'email' | 'password' | 'confirmation';

export function RegisterPage() {
  const { refresh } = useAuth();
  const { isSubmitting, run } = useSubmission();
  const [values, setValues] = useState<Record<Field, string>>({
    name: '',
    email: '',
    password: '',
    confirmation: '',
  });
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);

  function update(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FieldErrors<Field> = {
      name: validateName(values.name, 'Informe seu nome completo.'),
      email: validateEmail(values.email),
      password: validateNewPassword(values.password),
      confirmation: validatePasswordConfirmation(values.password, values.confirmation),
    };
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors)) {
      return;
    }

    void run(async () => {
      try {
        await signUp({
          name: normalizeName(values.name),
          email: normalizeEmail(values.email),
          password: values.password,
        });
        await refresh();
      } catch (error) {
        setFormError(describeError(error, 'Não foi possível criar sua conta. Tente novamente.'));
      }
    });
  }

  return (
    <AuthLayout
      title="Crie sua conta"
      subtitle="Comece a organizar seu negócio em poucos minutos."
      footer={
        <>
          Já tem uma conta?{' '}
          <a href={`#${AUTH_PATHS.login}`} className={styles.link}>
            Entrar
          </a>
        </>
      }
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {formError && <FormAlert tone="danger">{formError}</FormAlert>}

        <TextField
          label="Nome completo"
          name="name"
          autoComplete="name"
          placeholder="Como você quer ser chamado(a)"
          value={values.name}
          onChange={(event) => update('name', event.target.value)}
          error={errors.name}
          disabled={isSubmitting}
        />

        <TextField
          label="E-mail"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="voce@empresa.com"
          value={values.email}
          onChange={(event) => update('email', event.target.value)}
          error={errors.email}
          disabled={isSubmitting}
        />

        <PasswordField
          label="Senha"
          name="password"
          autoComplete="new-password"
          value={values.password}
          onChange={(event) => update('password', event.target.value)}
          error={errors.password}
          hint={`Use pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`}
          disabled={isSubmitting}
        />

        <PasswordField
          label="Confirmar senha"
          name="confirmation"
          autoComplete="new-password"
          value={values.confirmation}
          onChange={(event) => update('confirmation', event.target.value)}
          error={errors.confirmation}
          disabled={isSubmitting}
        />

        <SubmitButton isSubmitting={isSubmitting} submittingLabel="Criando conta…">
          Criar conta
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
