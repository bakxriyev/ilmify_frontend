'use client';
/*
 * The mobile app's UI kit (ilmify_mobile/src/ui/kit.tsx) for the web: the same glass cards,
 * role-coloured crown header, stats, rows, pills and switches, so the site and the app match.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { initials, monthTitle } from './format';
import { useT } from './i18n';
import { Icon, type IconName } from './Icon';
import { ACCENT, C, NUM_FONT, type Accent } from './theme';

/* ----------------------------------------------------------------- accent */

const AccentCtx = createContext<Accent>(ACCENT.student);
export function AccentScope({ accent, children }: { accent: Accent; children: ReactNode }) {
  return <AccentCtx.Provider value={accent}>{children}</AccentCtx.Provider>;
}
export const useAccent = () => useContext(AccentCtx);

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ---------------------------------------------------------------- surface */

/** The coloured field the glass sits on: soft light pools in the role's accent. */
export function Backdrop() {
  const a = useAccent();
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10"
      style={{
        backgroundColor: C.bg,
        backgroundImage: [
          `radial-gradient(circle at 12% 0%, ${a.glow}AA 0%, ${a.glow}00 46%)`,
          `radial-gradient(circle at 100% 22%, ${a.tint}55 0%, ${a.tint}00 42%)`,
          `radial-gradient(circle at 0% 78%, #FFC6E355 0%, #FFC6E300 40%)`,
          `radial-gradient(circle at 92% 100%, ${a.glow}66 0%, ${a.glow}00 45%)`,
        ].join(', '),
      }}
    />
  );
}

export function Glass({ children, className, strong, radius = 24, style, onClick }: { children?: ReactNode; className?: string; strong?: boolean; radius?: number; style?: React.CSSProperties; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cx('app-glass', strong && 'app-glass-strong', className)} style={{ borderRadius: radius, ...style }}>
      {children}
    </div>
  );
}

/* ----------------------------------------------------------------- screen */

/**
 * A screen: the role's gradient crown with a big white title, then content on glass.
 * The first card overlaps the crown's lower edge, as in the app.
 */
export function Screen({ title, subtitle, right, back, children, wide }: { title?: string; subtitle?: string; right?: ReactNode; back?: boolean | string; children: ReactNode; wide?: boolean }) {
  const t = useT();
  const router = useRouter();
  const a = useAccent();
  return (
    <div className={cx('relative mx-auto w-full px-4 pb-32 pt-3 md:px-8 md:pb-12 md:pt-6', wide ? 'max-w-[1120px]' : 'max-w-[880px]')}>
      {title ? (
        <header className="relative isolate mb-4 flex flex-col gap-2 pb-1">
          <div
            aria-hidden
            className="pointer-events-none absolute -z-10 overflow-hidden rounded-b-[36px] md:rounded-[36px]"
            style={{ left: 'var(--crown-x)', right: 'var(--crown-x)', top: 'var(--crown-top)', bottom: -64, background: `linear-gradient(118deg, ${a.deep} 0%, ${a.tint} 62%, ${a.glow} 100%)` }}>
            <span className="absolute rounded-full bg-white opacity-[0.14]" style={{ width: 240, height: 240, right: -70, bottom: -90 }} />
            <span className="absolute rounded-full bg-white opacity-[0.08]" style={{ width: 120, height: 120, left: -40, bottom: 30 }} />
            <span className="absolute rounded-full bg-white opacity-10" style={{ width: 56, height: 56, right: 110, bottom: 70 }} />
          </div>
          {back ? (
            <button
              type="button"
              onClick={() => (typeof back === 'string' ? router.push(back) : window.history.length > 1 ? router.back() : router.push('/dashboard'))}
              aria-label={t('Orqaga')}
              className="app-tap app-glass app-glass-strong flex h-10 w-10 items-center justify-center self-start rounded-[20px]">
              <Icon name="chevronLeft" size={20} color={a.deep} />
            </button>
          ) : null}
          <div className="flex items-end gap-3">
            <div className="min-w-0 flex-1">
              {subtitle ? <p className="mb-0.5 text-[15px] leading-5 text-white/80">{subtitle}</p> : null}
              <h1 className="line-clamp-2 text-[34px] font-extrabold leading-10 tracking-[-0.8px] text-white">{title}</h1>
            </div>
            {right}
          </div>
        </header>
      ) : null}
      <div className="app-in flex flex-col gap-4">{children}</div>
    </div>
  );
}

export function Section({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('flex flex-col gap-2', className)}>
      {title ? (
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[22px] font-bold leading-7 tracking-[-0.4px]" style={{ color: C.ink }}>{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/* ---------------------------------------------------------------- buttons */

type Kind = 'primary' | 'glass' | 'danger' | 'quiet';

export function Button({ label, onClick, href, icon, kind = 'primary', loading, disabled, className, type = 'button' }: { label: string; onClick?: () => void; href?: string; icon?: IconName; kind?: Kind; loading?: boolean; disabled?: boolean; className?: string; type?: 'button' | 'submit' }) {
  const a = useAccent();
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? C.absent : a.deep;
  const body = (
    <>
      {loading ? <span className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-current border-t-transparent" /> : icon ? <Icon name={icon} size={19} color={fg} /> : null}
      <span>{label}</span>
    </>
  );
  const cls = cx(
    'app-tap inline-flex h-[52px] items-center justify-center gap-2 rounded-full px-5 text-[17px] font-bold tracking-[-0.2px] disabled:opacity-45',
    kind === 'glass' || kind === 'danger' ? 'app-glass app-glass-strong' : '',
    className,
  );
  const style: React.CSSProperties = kind === 'primary' ? { background: a.tint, color: fg, boxShadow: `0 10px 24px -10px ${a.tint}` } : { color: fg, borderRadius: 999 };
  if (href && !disabled) return <Link href={href} className={cls} style={style}>{body}</Link>;
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading} aria-busy={!!loading} className={cls} style={style}>
      {body}
    </button>
  );
}

/** Round glass icon button, 44 px, with an optional red count. */
export function IconButton({ icon, label, onClick, href, badge }: { icon: IconName; label: string; onClick?: () => void; href?: string; badge?: number }) {
  const a = useAccent();
  const inner = (
    <>
      <Icon name={icon} size={21} color={a.deep} />
      {badge ? (
        <span className="absolute -right-[3px] -top-[3px] flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-white px-[5px] text-[10px] font-extrabold tabular-nums text-white" style={{ background: C.absent }}>
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
    </>
  );
  const cls = 'app-tap app-glass app-glass-strong relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full';
  return href ? (
    <Link href={href} aria-label={label} className={cls}>{inner}</Link>
  ) : (
    <button type="button" onClick={onClick} aria-label={label} className={cls}>{inner}</button>
  );
}

/* ----------------------------------------------------------------- avatar */

export function Avatar({ src, person, size = 44, ring }: { src?: string; person?: { first_name?: string; last_name?: string } | null; size?: number; ring?: boolean }) {
  const a = useAccent();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <span
      className={cx('flex shrink-0 items-center justify-center overflow-hidden rounded-full', ring && 'border-2 border-white')}
      style={{ width: size, height: size, background: a.soft }}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <span className="font-bold" style={{ color: a.deep, fontSize: size * 0.36 }}>{initials(person)}</span>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------- pill */

const TONES = {
  present: { fg: C.present, bg: C.presentSoft },
  absent: { fg: C.absent, bg: C.absentSoft },
  warn: { fg: C.warn, bg: C.warnSoft },
  none: { fg: C.none, bg: C.noneSoft },
} as const;
export type Tone = keyof typeof TONES | 'accent';

export function Pill({ label, tone, icon }: { label: string; tone: Tone; icon?: IconName }) {
  const a = useAccent();
  const c = tone === 'accent' ? { fg: a.deep, bg: a.soft } : TONES[tone];
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1 self-start whitespace-nowrap rounded-full px-[9px] text-[12px] font-bold" style={{ color: c.fg, background: c.bg }}>
      {icon ? <Icon name={icon} size={14} color={c.fg} /> : null}
      {label}
    </span>
  );
}

/* -------------------------------------------------------------- segmented */

export function Segmented<K extends string>({ value, onChange, items }: { value: K; onChange: (k: K) => void; items: { key: K; label: string }[] }) {
  const a = useAccent();
  const idx = Math.max(0, items.findIndex((i) => i.key === value));
  return (
    <Glass strong radius={14} className="p-[3px]">
      <div role="tablist" className="relative flex">
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 rounded-[11px] bg-white shadow-[0_2px_8px_-2px_rgba(26,35,80,0.25)] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ width: `${100 / items.length}%`, transform: `translateX(${idx * 100}%)` }}
        />
        {items.map((it) => {
          const on = it.key === value;
          return (
            <button
              key={it.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onChange(it.key)}
              className="relative z-[1] h-9 min-w-0 flex-1 truncate px-1.5 text-[14px] transition-colors"
              style={{ color: on ? a.deep : C.ink2, fontWeight: on ? 700 : 500 }}>
              {it.label}
            </button>
          );
        })}
      </div>
    </Glass>
  );
}

/* ------------------------------------------------------------------ chips */

export function Chips<K extends string>({ value, onChange, items }: { value: K; onChange: (k: K) => void; items: { key: K; label: string }[] }) {
  const a = useAccent();
  return (
    <div className="app-noscroll -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0" role="tablist">
      {items.map((it) => {
        const on = it.key === value;
        return (
          <button key={it.key} type="button" role="tab" aria-selected={on} onClick={() => onChange(it.key)} className="app-tap h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-[14px] transition-colors duration-200" style={{ background: on ? a.deep : 'rgba(255,255,255,0.8)', color: on ? '#fff' : C.ink2, fontWeight: on ? 700 : 600 }}>
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------- month switcher */

export function MonthSwitcher({ date, onChange }: { date: Date; onChange: (d: Date) => void }) {
  const t = useT();
  const a = useAccent();
  const now = new Date();
  const atNow = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  const shift = (n: number) => onChange(new Date(date.getFullYear(), date.getMonth() + n, 1));
  return (
    <Glass strong radius={18} className="flex h-[50px] items-center px-1">
      <button type="button" onClick={() => shift(-1)} aria-label={t('Oldingi oy')} className="app-tap flex h-11 w-11 items-center justify-center">
        <Icon name="chevronLeft" size={20} color={a.deep} />
      </button>
      <span className="flex-1 text-center text-[17px] font-semibold tracking-[-0.2px]" style={{ color: C.ink }}>{monthTitle(date)}</span>
      <button type="button" onClick={() => shift(1)} aria-label={t('Keyingi oy')} className="app-tap flex h-11 w-11 items-center justify-center">
        <Icon name="chevronRight" size={20} color={atNow ? C.none : a.deep} />
      </button>
    </Glass>
  );
}

/* --------------------------------------------------------- states & stats */

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text?: string; children?: ReactNode }) {
  const a = useAccent();
  return (
    <Glass className="flex flex-col items-center gap-2 p-7 text-center">
      <span className="mb-1 flex h-14 w-14 items-center justify-center rounded-[18px]" style={{ background: a.soft }}>
        <Icon name={icon} size={27} color={a.tint} />
      </span>
      <p className="text-[17px] font-semibold leading-[22px]" style={{ color: C.ink }}>{title}</p>
      {text ? <p className="max-w-[420px] text-[15px] leading-5" style={{ color: C.ink2 }}>{text}</p> : null}
      {children}
    </Glass>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useT();
  return (
    <Glass className="flex flex-col items-center gap-2 p-7 text-center">
      <span className="mb-1 flex h-14 w-14 items-center justify-center rounded-[18px]" style={{ background: C.absentSoft }}>
        <Icon name="offline" size={25} color={C.absent} />
      </span>
      <p className="text-[17px] font-semibold" style={{ color: C.ink }}>{t('Yuklab bo‘lmadi')}</p>
      <p className="text-[15px]" style={{ color: C.ink2 }}>{message}</p>
      <Button label={t('Qayta urinish')} icon="refresh" kind="glass" onClick={onRetry} className="mt-2" />
    </Glass>
  );
}

export function Skeleton({ h = 72, className }: { h?: number; className?: string }) {
  return <div className={cx('app-skel rounded-[24px] bg-white/70', className)} style={{ height: h }} />;
}

export function Loading() {
  const t = useT();
  return (
    <div className="flex flex-col gap-3" aria-label={t('Yuklanmoqda')} aria-busy>
      <Skeleton h={150} />
      <div className="flex gap-3">
        <Skeleton h={96} className="flex-1" />
        <Skeleton h={96} className="flex-1" />
      </div>
      <Skeleton h={68} />
      <Skeleton h={68} />
    </div>
  );
}

export function Num({ children, size = 28, color = C.ink, className, style }: { children: ReactNode; size?: number; color?: string; className?: string; style?: React.CSSProperties }) {
  return (
    <span className={cx('font-extrabold tabular-nums tracking-[-0.5px]', className)} style={{ fontFamily: NUM_FONT, fontSize: size, lineHeight: `${Math.round(size * 1.15)}px`, color, ...style }}>
      {children}
    </span>
  );
}

export function Stat({ label, value, suffix, tone, icon, hint, className }: { label: string; value: string | number; suffix?: string; tone?: string; icon?: IconName; hint?: string; className?: string }) {
  const a = useAccent();
  const color = tone ?? a.deep;
  const long = String(value).length > 9;
  return (
    <Glass className={cx('flex min-w-0 flex-col gap-1.5 p-4', className)}>
      <span className="flex items-center gap-1.5">
        {icon ? <Icon name={icon} size={16} color={color} /> : null}
        <span className="truncate text-[13px] font-medium leading-[18px]" style={{ color: C.ink3 }}>{label}</span>
      </span>
      <Num size={long ? 22 : 28} color={color} className="truncate">
        {value}
        {suffix ? <span className="text-[15px] font-bold">{suffix}</span> : null}
      </Num>
      {hint ? <span className="line-clamp-2 text-[11px] font-semibold leading-[14px] tracking-[0.2px]" style={{ color: C.ink3 }}>{hint}</span> : null}
    </Glass>
  );
}

export function Row({ left, title, subtitle, right, onClick, href, last, danger, below }: { left?: ReactNode; title: string; subtitle?: string; right?: ReactNode; onClick?: () => void; href?: string; last?: boolean; danger?: boolean; below?: ReactNode }) {
  const body = (
    <div className={cx('flex min-h-14 items-center gap-3 py-3 text-left', !last && 'border-b')} style={{ borderColor: C.line }}>
      {left}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px] font-semibold leading-[22px] tracking-[-0.2px]" style={{ color: danger ? C.absent : C.ink }}>{title}</p>
        {subtitle ? <p className="line-clamp-2 text-[13px] font-medium leading-[18px]" style={{ color: C.ink3 }}>{subtitle}</p> : null}
        {below ? <div className="mt-1 flex flex-wrap gap-1">{below}</div> : null}
      </div>
      {right}
    </div>
  );
  if (href) return <Link href={href} onClick={onClick} className="block transition-opacity active:opacity-60">{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className="block w-full transition-opacity active:opacity-60">{body}</button>;
  return body;
}

export function IconTile({ icon, color, bg, size = 40 }: { icon: IconName; color: string; bg: string; size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center" style={{ width: size, height: size, borderRadius: size * 0.32, background: bg }}>
      <Icon name={icon} size={size * 0.52} color={color} />
    </span>
  );
}

export function MenuRow({ icon, title, subtitle, onClick, href, last, danger }: { icon: IconName; title: string; subtitle?: string; onClick?: () => void; href?: string; last?: boolean; danger?: boolean }) {
  const a = useAccent();
  return (
    <Row
      onClick={onClick}
      href={href}
      last={last}
      danger={danger}
      left={<IconTile icon={icon} color={danger ? C.absent : a.deep} bg={danger ? C.absentSoft : a.soft} size={36} />}
      title={title}
      subtitle={subtitle}
      right={danger ? undefined : <Icon name="chevronRight" size={18} color={C.ink3} />}
    />
  );
}

/* ------------------------------------------------------------------- data */

/** Load once, reload on demand; keeps the last data while reloading. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [n, setN] = useState(0);
  const ref = useRef(fn);
  useLayoutEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    let live = true;
    setLoading((l) => l || data === undefined);
    ref.current()
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { data, error, loading: loading && data === undefined, reload };
}
