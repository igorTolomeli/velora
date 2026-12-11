import { toneClassName, type AccentTone } from '../shared/tones';
import styles from './Avatar.module.css';

interface AvatarProps {
  name: string;
  tone?: AccentTone;
  size?: 'sm' | 'md';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
}

export function Avatar({ name, tone, size = 'md' }: AvatarProps) {
  const toneClass = tone ? `${styles.toned} ${toneClassName(tone)}` : styles.brand;

  return (
    <span className={`${styles.avatar} ${toneClass} ${styles[size]}`} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}
