// Klar DS tones (0.0.685): each status pill is one of the design system's tones — the tokens change with the
// scheme, so a pill reads right on a light and a dark page alike (the DS has no purple: a sent invitation is brand)
const POSITIVE = 'bg-success-soft text-success-soft-foreground border-success-border';
const WARNING = 'bg-warning-soft text-warning-soft-foreground border-warning-border';
const DANGER = 'bg-destructive/10 text-destructive border-destructive/30';
const INFO = 'bg-secondary text-info border-info-border';
const BRAND = 'bg-accent text-accent-foreground border-accent-border';
const NEUTRAL = 'bg-muted text-muted-foreground border-border';

const STATUS_COLOR_MAP: Record<string, string> = {
  // Event status
  in_planung: INFO,
  einladungen_versendet: BRAND,
  bestaetigt: POSITIVE,
  abgeschlossen: NEUTRAL,
  abgesagt: DANGER,
  // RSVP status
  ausstehend: NEUTRAL,
  zugesagt: POSITIVE,
  vielleicht: WARNING,
  // Booking status
  angefragt: INFO,
  angebot_erhalten: WARNING,
  gebucht: POSITIVE,
  storniert: DANGER,
  // Payment status
  offen: WARNING,
  anzahlung: WARNING,
  bezahlt: POSITIVE,
  // Generic
  aktiv: POSITIVE,
  inaktiv: NEUTRAL,
  pausiert: WARNING,
  bestanden: POSITIVE,
  nicht_bestanden: DANGER,
  gut: POSITIVE,
  befriedigend: WARNING,
  beschaedigt: WARNING,
  defekt: DANGER,
  sehr_gut: POSITIVE,
  verfuegbar: POSITIVE,
  in_wartung: WARNING,
  ausgemustert: NEUTRAL,
};

const DEFAULT_COLOR = NEUTRAL;

/** The valence of a status, said by the page — wins over the word table above,
 *  whose guesses are German hotel/event/payment vocabulary ("offen" = warning
 *  there, but neutral for an open position). */
export type StatusTone = 'positive' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE_COLOR: Record<StatusTone, string> = {
  positive: POSITIVE,
  warning: WARNING,
  danger: DANGER,
  info: INFO,
  neutral: DEFAULT_COLOR,
};

interface StatusBadgeProps {
  statusKey: string | undefined;
  label?: string;
  /** Overrides the word table: `tone="neutral"` for a status whose colour the table guesses wrong. */
  tone?: StatusTone;
  className?: string;
}

export function StatusBadge({ statusKey, label, tone, className = '' }: StatusBadgeProps) {
  if (!statusKey) return null;
  const color = getStatusColor(statusKey, tone);
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${color} ${className}`}>
      {label ?? statusKey}
    </span>
  );
}

/** Get the color classes for a status key (useful for custom rendering) */
export function getStatusColor(statusKey: string | undefined, tone?: StatusTone): string {
  if (tone) return TONE_COLOR[tone];
  if (!statusKey) return DEFAULT_COLOR;
  return STATUS_COLOR_MAP[statusKey] ?? DEFAULT_COLOR;
}
