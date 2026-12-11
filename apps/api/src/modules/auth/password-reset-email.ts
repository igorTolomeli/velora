import type { MailMessage } from '../../shared/mail/mailer.js';
import {
  RESET_PASSWORD_APP_PATH,
  RESET_PASSWORD_TOKEN_EXPIRES_IN_SECONDS,
} from './auth.constants.js';

/**
 * Builds the link sent by email. Better Auth's `url` points at its own redirect endpoint; we link
 * straight to the SPA page instead, keeping the `redirectTo` origin the client asked for (already
 * validated against the trusted origins by Better Auth), so links work through the preview tunnel.
 */
export function buildPasswordResetLink(betterAuthUrl: string, token: string, appBaseUrl: string) {
  const callbackURL = new URL(betterAuthUrl).searchParams.get('callbackURL');
  const target = new URL(callbackURL || RESET_PASSWORD_APP_PATH, appBaseUrl).href;
  const separator = target.includes('?') ? '&' : '?';
  return `${target}${separator}token=${encodeURIComponent(token)}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function passwordResetEmail({
  to,
  name,
  link,
}: {
  to: string;
  name: string;
  link: string;
}): MailMessage {
  const firstName = name.trim().split(/\s+/)[0] ?? name;
  const expiresInMinutes = RESET_PASSWORD_TOKEN_EXPIRES_IN_SECONDS / 60;

  const text = [
    `Olá, ${firstName}!`,
    '',
    'Recebemos um pedido para redefinir a senha da sua conta VELORA.',
    'Para criar uma nova senha, acesse o link abaixo:',
    '',
    link,
    '',
    `O link expira em ${expiresInMinutes} minutos e só pode ser usado uma vez.`,
    'Se você não fez esse pedido, ignore este e-mail: sua senha continua a mesma.',
  ].join('\n');

  const safeLink = escapeHtml(link);
  const html = `<!doctype html>
<html lang="pt-BR">
  <body style="margin:0;padding:32px 16px;background:#f8f6fc;font-family:Arial,Helvetica,sans-serif;color:#191433;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border:1px solid #ece8f4;border-radius:16px;padding:32px;">
            <tr><td style="font-size:20px;font-weight:700;letter-spacing:0.08em;color:#6035e8;">VELORA</td></tr>
            <tr><td style="padding-top:24px;font-size:18px;font-weight:700;">Olá, ${escapeHtml(firstName)}!</td></tr>
            <tr><td style="padding-top:12px;font-size:15px;line-height:1.6;color:#6f6a88;">Recebemos um pedido para redefinir a senha da sua conta VELORA. Para criar uma nova senha, clique no botão abaixo.</td></tr>
            <tr>
              <td style="padding-top:24px;">
                <a href="${safeLink}" style="display:inline-block;padding:12px 24px;border-radius:12px;background:#6035e8;color:#ffffff;font-weight:700;text-decoration:none;">Redefinir senha</a>
              </td>
            </tr>
            <tr><td style="padding-top:24px;font-size:13px;line-height:1.6;color:#6f6a88;">O link expira em ${expiresInMinutes} minutos e só pode ser usado uma vez. Se você não fez esse pedido, ignore este e-mail: sua senha continua a mesma.</td></tr>
            <tr><td style="padding-top:16px;font-size:12px;line-height:1.6;color:#9b97b0;word-break:break-all;">Se o botão não funcionar, copie e cole este endereço no navegador:<br>${safeLink}</td></tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { to, subject: 'Redefinição de senha da sua conta VELORA', text, html };
}
