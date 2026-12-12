/* Dates, money and names, the same way the mobile app writes them (lib/format.ts there). */
import { getLang, t } from './i18n';

const MONTHS_UZ = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD_UZ = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WDS_UZ = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
const WDS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const en = () => getLang() === 'en';
export const months = () => (en() ? MONTHS_EN : MONTHS_UZ);
export const monthShort = (m: number) => months()[m - 1]?.slice(0, 3) ?? '';
export const monthName = (m: number) => months()[m - 1] ?? '';

/** Server dates arrive as "2026-12-02T00:00:00.000Z" or "2026-12-02"; the day is the first 10 chars. */
export function dayKey(v: string | Date | null | undefined): string {
  if (!v) return '';
  if (v instanceof Date) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  }
  return String(v).slice(0, 10);
}
export const todayKey = () => dayKey(new Date());

export function fromKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function dayLabel(k: string): string {
  const d = fromKey(k);
  return en() ? `${MONTHS_EN[d.getMonth()]} ${d.getDate()}` : `${d.getDate()} ${MONTHS_UZ[d.getMonth()].toLowerCase()}`;
}

export function weekday(k: string, short = false): string {
  const i = fromKey(k).getDay();
  return short ? (en() ? WDS_EN : WDS_UZ)[i] : (en() ? WD_EN : WD_UZ)[i];
}

export function relativeDay(k: string): string {
  if (k === todayKey()) return t('Bugun');
  const tm = new Date();
  tm.setDate(tm.getDate() + 1);
  if (k === dayKey(tm)) return t('Ertaga');
  const ys = new Date();
  ys.setDate(ys.getDate() - 1);
  if (k === dayKey(ys)) return t('Kecha');
  return `${weekday(k)}, ${dayLabel(k)}`;
}

export const monthTitle = (d: Date) => `${months()[d.getMonth()]} ${d.getFullYear()}`;

export const hm = (s: string | null | undefined) => (s ? s.slice(0, 5) : '');
export function timeRange(start?: string | null, end?: string | null): string {
  const s = hm(start);
  const e = hm(end);
  return s && e ? `${s} – ${e}` : s || e || '';
}

/** 1800000 → "1 800 000" */
export function money(n: number | string | null | undefined): string {
  const v = Math.round(Number(n) || 0);
  return v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
export const sum = () => t('so‘m');

export function ago(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return t('hozirgina');
  if (diff < 3600) return t('{n} daqiqa oldin', { n: Math.floor(diff / 60) });
  if (diff < 86400) return t('{n} soat oldin', { n: Math.floor(diff / 3600) });
  if (diff < 86400 * 7) return t('{n} kun oldin', { n: Math.floor(diff / 86400) });
  return dayLabel(dayKey(iso));
}

export const fullName = (p?: { first_name?: string; last_name?: string } | null) => (p ? `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() : '');
export const initials = (p?: { first_name?: string; last_name?: string } | null) =>
  `${p?.first_name?.[0] ?? ''}${p?.last_name?.[0] ?? ''}`.toUpperCase() || '?';

export function prettyPhone(p?: string | null): string {
  if (!p) return '';
  const d = p.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('998')) return `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10, 12)}`;
  return p;
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return t('Xayrli tun');
  if (h < 12) return t('Xayrli tong');
  if (h < 18) return t('Xayrli kun');
  return t('Xayrli kech');
}

/** 07.12 — day and month, the way the app's lists show a date. */
export const ddmm = (d?: string | null) => {
  if (!d) return '—';
  const x = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  return Number.isNaN(x.getTime()) ? '—' : `${String(x.getDate()).padStart(2, '0')}.${String(x.getMonth() + 1).padStart(2, '0')}`;
};

/** 09:05 — the local clock time of an ISO moment. */
export const clock = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** A unit card's date: "2-dek" in Uzbek, "Dec 2" in English. */
export const dayMon = (d?: string | null) => {
  if (!d) return '';
  const day = Number(d.slice(8, 10));
  const mon = monthShort(Number(d.slice(5, 7)));
  return en() ? `${mon} ${day}` : `${day}-${mon.toLowerCase()}`;
};
