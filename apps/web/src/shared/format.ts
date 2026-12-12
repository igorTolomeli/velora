const LOCALE = 'pt-BR';

const currencyFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

const compactCurrencyFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const numberFormatter = new Intl.NumberFormat(LOCALE);

const relativeTimeFormatter = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

const RELATIVE_UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

export function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

const priceFormatter = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'BRL' });

export function formatPriceCents(cents: number): string {
  return priceFormatter.format(cents / 100);
}

/** Parses a price typed in reais ("150", "150,50", "1.250,00") into cents; `null` when invalid. */
export function parsePriceToCents(value: string): number | null {
  const normalized = value
    .trim()
    .replace(/^R\$\s*/, '')
    .replace(/\./g, '')
    .replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  return Math.round(Number(normalized) * 100);
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

/** Formats `+55DDNNNNNNNNN` as "(DD) NNNNN-NNNN"; other numbers are returned as stored. */
export function formatPhone(phone: string): string {
  const match = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(phone);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : phone;
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) {
    return `${rest} min`;
  }
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function formatCompactCurrency(value: number): string {
  return compactCurrencyFormatter.format(value);
}

export function formatNumber(value: number, fractionDigits = 0): string {
  return fractionDigits === 0
    ? numberFormatter.format(value)
    : value.toLocaleString(LOCALE, {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      });
}

function formatRelativeSeconds(diffSeconds: number): string {
  for (const [unit, secondsInUnit] of RELATIVE_UNITS) {
    if (Math.abs(diffSeconds) >= secondsInUnit) {
      return relativeTimeFormatter.format(Math.round(diffSeconds / secondsInUnit), unit);
    }
  }
  return 'agora mesmo';
}

export function formatTimeAgo(minutesAgo: number): string {
  return formatRelativeSeconds(-minutesAgo * 60);
}

export function formatTimeSince(iso: string, now = Date.now()): string {
  return formatRelativeSeconds(Math.round((new Date(iso).getTime() - now) / 1000));
}
