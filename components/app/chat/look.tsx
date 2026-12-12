'use client';
/* Avatars, name colours and the wallpaper of the app's chat (features/chat/look.tsx, util.ts). */
import { useState } from 'react';
import { fileUrl } from '../api';
import { dayKey, dayLabel, relativeDay, todayKey } from '../format';
import { t } from '../i18n';
import { sameUser, type ChatMessage, type Quote } from './data';

/** Sender name colours, Telegram-style: stable per person, readable on white. */
const NAME_COLORS = ['#E0533D', '#D97706', '#7C4DFF', '#0EA597', '#2F5BFF', '#C2408A', '#1F9D55', '#B45309'];
const GROUP_FILLS: [string, string][] = [
  ['#6A8BFF', '#2F5BFF'],
  ['#A98BFF', '#7C4DFF'],
  ['#4FD6C6', '#0EA597'],
  ['#FFB36B', '#F2711C'],
  ['#FF8FB0', '#E0457B'],
  ['#7ED957', '#2E9E3F'],
];

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

export const nameColor = (key: string) => NAME_COLORS[hash(key) % NAME_COLORS.length];

export function initialsOf(name: string): string {
  const parts = name.replace(/[()]/g, ' ').split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function GroupAvatar({ id, name, size = 52, uri }: { id: number | string; name: string; size?: number; uri?: string }) {
  const [a, b] = GROUP_FILLS[hash(String(id)) % GROUP_FILLS.length];
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ width: size, height: size, background: `linear-gradient(135deg, ${a}, ${b})` }}>
      <span className="font-extrabold text-white" style={{ fontSize: size * 0.36, letterSpacing: -0.3 }}>{initialsOf(name)}</span>
      {uri && failed !== uri ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={uri} alt="" className="absolute inset-0 h-full w-full bg-white object-cover" onError={() => setFailed(uri)} />
      ) : null}
    </span>
  );
}

export function PersonAvatar({ name, uri, size = 32 }: { name: string; uri?: string; size?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ width: size, height: size, background: nameColor(name) }}>
      <span className="font-extrabold text-white" style={{ fontSize: size * 0.38 }}>{initialsOf(name)}</span>
      {uri && failed !== uri ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={uri} alt="" className="absolute inset-0 h-full w-full object-cover" onError={() => setFailed(uri)} />
      ) : null}
    </span>
  );
}

/** Soft pastel fields per role, like Telegram's default chat backgrounds, with a tiled doodle pattern. */
const WALLS: Record<string, { colors: [string, string, string, string]; ink: string }> = {
  student: { colors: ['#A9C2FF', '#CFDDFF', '#BFE0F5', '#D9D2FF'], ink: '#1F3FB8' },
  teacher: { colors: ['#C9B6FF', '#E4DAFF', '#C7CFFF', '#F0D4F2'], ink: '#4B2AB8' },
  parent: { colors: ['#9FE3D6', '#D2F2EA', '#BDE3F2', '#D8F0C9'], ink: '#0B6E63' },
};

export function Wallpaper({ role }: { role: string }) {
  const w = WALLS[role] ?? WALLS.student;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: `linear-gradient(135deg, ${w.colors[0]} 0%, ${w.colors[1]} 38%, ${w.colors[2]} 70%, ${w.colors[3]} 100%)` }}>
      <div
        className="absolute inset-0"
        style={{
          opacity: 0.13,
          backgroundColor: w.ink,
          WebkitMaskImage: 'url(/chat/doodles.png)',
          maskImage: 'url(/chat/doodles.png)',
          WebkitMaskSize: '360px 360px',
          maskSize: '360px 360px',
          WebkitMaskRepeat: 'repeat',
          maskRepeat: 'repeat',
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ utils */

export type Me = { id: string; type: string; name: string };

export const hm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const ROLE_LABEL: Record<string, string> = {
  main_teacher: 'Asosiy ustoz',
  support_teacher: 'Yordamchi ustoz',
  student: 'O‘quvchi',
};

export const quoteText = (q: Pick<Quote, 'message_type' | 'text' | 'file_name'> & { deleted?: boolean }) =>
  q.deleted
    ? t('O‘chirilgan xabar')
    : q.message_type === 'image'
      ? q.text
        ? t('Rasm · {n}', { n: q.text })
        : t('Rasm')
      : q.message_type === 'file'
        ? t('Fayl · {n}', { n: q.file_name ?? '' })
        : q.text ?? '';

export function photoOf(type: string, photo?: string | null) {
  return photo ? fileUrl(photo, type === 'teacher' ? 'teachers' : 'students') : undefined;
}

/** "bugun 17:05", "kecha 09:12", "3 dekabr 18:40". */
export function when(iso: string) {
  const k = dayKey(iso);
  const rel = k === todayKey() ? t('Bugun') : relativeDay(k);
  const day = rel === t('Bugun') || rel === t('Kecha') ? rel.toLowerCase() : dayLabel(k);
  return `${day} ${hm(iso)}`;
}

/** One chip per emoji, yours marked. */
export function groupReactions(m: ChatMessage, me: { id: string; type: string }) {
  const by = new Map<string, { emoji: string; count: number; mine: boolean }>();
  for (const r of m.reactions ?? []) {
    const cur = by.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
    cur.count++;
    if (sameUser(r.user_id, r.user_type, me.id, me.type)) cur.mine = true;
    by.set(r.emoji, cur);
  }
  return [...by.values()];
}

export function chatTime(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return hm(iso);
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return t('Kecha');
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function preview(m: ChatMessage | null | undefined, meId: string, meType: string, direct = false): string {
  if (!m) return direct ? t('Savolingiz bo‘lsa, shu yerga yozing') : t('Hali xabar yo‘q. Birinchi bo‘lib yozing!');
  const mine = String(m.sender_id) === meId && m.sender_type === meType;
  const who = mine ? t('Siz') : direct ? '' : (m.sender_name || '').split(' ')[0];
  const body = m.message_type === 'image' ? `${t('Rasm')}${m.text ? ` · ${m.text}` : ''}` : m.message_type === 'file' ? t('Fayl · {n}', { n: m.file_name ?? '' }) : m.text ?? '';
  return who ? `${who}: ${body}` : body;
}
