import nodemailer from 'nodemailer';
import type { MailConfig } from '../../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  /** Resolves only after the SMTP server accepted the message; rejects otherwise. */
  send(message: MailMessage): Promise<void>;
}

export class MailDeliveryError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'MailDeliveryError';
  }
}

const SMTP_TIMEOUT_MS = 10_000;

export function createMailer(config: MailConfig): Mailer {
  const { smtp } = config;
  if (!smtp) {
    return {
      send: () =>
        Promise.reject(
          new MailDeliveryError('Email delivery is not configured (SMTP_HOST is empty).'),
        ),
    };
  }

  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: smtp.user && smtp.password ? { user: smtp.user, pass: smtp.password } : undefined,
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
  });

  return {
    async send(message) {
      try {
        const info = await transport.sendMail({ from: config.from, ...message });
        if (info.rejected.length > 0) {
          throw new MailDeliveryError('The SMTP server rejected the recipient.');
        }
      } catch (error) {
        if (error instanceof MailDeliveryError) {
          throw error;
        }
        throw new MailDeliveryError('The SMTP server did not accept the message.', {
          cause: error,
        });
      }
    },
  };
}
