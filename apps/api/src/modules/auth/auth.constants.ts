export const AUTH_BASE_PATH = '/api/auth';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 120;
export const EMAIL_MAX_LENGTH = 254;

export const SESSION_EXPIRES_IN_SECONDS = 60 * 60 * 24 * 7;
export const SESSION_UPDATE_AGE_SECONDS = 60 * 60 * 24;
export const RESET_PASSWORD_TOKEN_EXPIRES_IN_SECONDS = 60 * 60;

/** Frontend route that receives `?token=` from the password reset email. */
export const RESET_PASSWORD_APP_PATH = '/#/redefinir-senha';
