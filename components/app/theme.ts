/**
 * The Ilmify app's design tokens, shared with the mobile app (ilmify_mobile/src/ui/theme.ts):
 * light liquid glass over the role's colour, one accent per role.
 */
export type Role = 'student' | 'teacher' | 'parent';

export interface Accent {
  tint: string;
  deep: string;
  soft: string;
  glow: string;
}

export const ACCENT: Record<Role, Accent> = {
  student: { tint: '#2F5BFF', deep: '#1B33C9', soft: '#E6ECFF', glow: '#7FA0FF' },
  teacher: { tint: '#7C4DFF', deep: '#4B23C4', soft: '#EFE8FF', glow: '#B79CFF' },
  parent: { tint: '#0EA597', deep: '#06756F', soft: '#DDF6F2', glow: '#6FE0D2' },
};

export const C = {
  bg: '#EEF2FB',
  ink: '#0E1530',
  ink2: '#4A5272',
  ink3: '#69708C',
  line: 'rgba(14,21,48,0.08)',
  present: '#14A06A',
  presentSoft: '#DDF5EA',
  absent: '#E5384F',
  absentSoft: '#FDE3E7',
  warn: '#D98A00',
  warnSoft: '#FFF1D6',
  none: '#8A90A8',
  noneSoft: '#ECEEF5',
} as const;

/** CSS variables for one role's accent; the kit reads them as var(--a-tint) and so on. */
export function accentVars(a: Accent): React.CSSProperties {
  return { '--a-tint': a.tint, '--a-deep': a.deep, '--a-soft': a.soft, '--a-glow': a.glow } as React.CSSProperties;
}

export const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", system-ui, sans-serif';
export const NUM_FONT = 'ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif';
