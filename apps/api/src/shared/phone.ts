const BRAZIL_COUNTRY_CODE = '55';

/**
 * Normalizes a phone number to `+<country code><number>`. Numbers without a country code are
 * taken as Brazilian (10 or 11 digits with area code). Returns `null` when it cannot be a phone.
 */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!/^[+\d\s().-]+$/.test(trimmed)) {
    return null;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }

  const national = digits.replace(/^0+/, '');
  if (national.length === 10 || national.length === 11) {
    return `+${BRAZIL_COUNTRY_CODE}${national}`;
  }
  if (
    (national.length === 12 || national.length === 13) &&
    national.startsWith(BRAZIL_COUNTRY_CODE)
  ) {
    return `+${national}`;
  }
  return null;
}
