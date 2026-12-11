export type AccentTone = 'primary' | 'info' | 'success' | 'warning';

export function toneClassName(tone: AccentTone): string {
  return `tone-${tone}`;
}
