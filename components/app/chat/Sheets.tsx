'use client';
/* The chat's bottom sheets, as in the app (features/chat/Sheets.tsx): who saw / reacted, edit history. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { Icon } from '../Icon';
import { C, type Accent } from '../theme';
import { chatApi, msgId, sameUser, type ChatMessage, type ReadReceipt } from './data';
import { PersonAvatar, photoOf, when } from './look';

export function ChatSheet({ onClose, children, tall, label }: { onClose: () => void; children: ReactNode; tall?: boolean; label: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center md:items-center" role="dialog" aria-modal aria-label={label}>
      <button type="button" aria-label={t('Yopish')} onClick={onClose} className="app-fade absolute inset-0" style={{ background: 'rgba(8,12,32,0.42)' }} />
      <div
        className="app-sheet relative flex max-h-[88dvh] w-full max-w-[640px] flex-col rounded-t-[28px] bg-white pb-[max(16px,env(safe-area-inset-bottom))] pt-2 md:max-w-[520px] md:rounded-[28px]"
        style={tall ? { height: '78dvh' } : undefined}>
        <span className="mx-auto mb-3 h-[5px] w-10 shrink-0 rounded-full md:hidden" style={{ background: 'rgba(14,21,48,0.16)' }} />
        <button type="button" onClick={onClose} aria-label={t('Yopish')} className="app-tap absolute right-4 top-4 hidden h-8 w-8 items-center justify-center rounded-full md:flex" style={{ background: C.bg }}>
          <Icon name="close" size={17} color={C.ink2} />
        </button>
        {children}
      </div>
    </div>
  );
}

type Person = { key: string; id: number | string; name: string; type: string; photo: string | null; seen: string | null; emoji: string | null; reactedAt: string | null };

/**
 * Telegram's "seen by / reacted" list: everyone who reacted (with the emoji and when) and,
 * for the sender and the group's teachers, everyone who has seen it and when.
 */
export function PeopleSheet({
  m,
  me,
  accent,
  canSeeReads,
  filter: initial,
  onClose,
}: {
  m: ChatMessage;
  me: { id: string; type: string };
  accent: Accent;
  canSeeReads: boolean;
  filter?: string | null;
  onClose: () => void;
}) {
  const [reads, setReads] = useState<ReadReceipt[] | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<string | null>(initial ?? null);

  useEffect(() => {
    if (!canSeeReads || Number.isNaN(msgId(m.id))) return;
    let alive = true;
    chatApi
      .reads(m.id)
      .then((r) => alive && setReads(r))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [m.id, canSeeReads]);

  const people = useMemo<Person[]>(() => {
    const out = new Map<string, Person>();
    for (const r of m.reactions ?? []) {
      const k = `${r.user_type}-${r.user_id}`;
      out.set(k, { key: k, id: r.user_id, name: r.user_name, type: r.user_type, photo: null, seen: null, emoji: r.emoji, reactedAt: r.created_at ?? null });
    }
    for (const r of reads ?? []) {
      const k = `${r.user_type}-${r.user_id}`;
      const cur = out.get(k);
      out.set(k, { key: k, id: r.user_id, name: r.name || cur?.name || '', type: r.user_type, photo: r.photo, seen: r.read_at, emoji: cur?.emoji ?? null, reactedAt: cur?.reactedAt ?? null });
    }
    const ts = (x: string | null) => (x ? new Date(x).getTime() : 0);
    return [...out.values()].sort((a, b) => Number(!!b.emoji) - Number(!!a.emoji) || ts(b.reactedAt ?? b.seen) - ts(a.reactedAt ?? a.seen));
  }, [m.reactions, reads]);

  const counts = new Map<string, number>();
  for (const r of m.reactions ?? []) counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);
  const shown = filter ? people.filter((p) => p.emoji === filter) : people;
  const reactionTotal = m.reactions?.length ?? 0;
  const loadingReads = canSeeReads && !reads && !error;
  const summary = [canSeeReads ? (reads ? t('{n} ko‘rgan', { n: reads.length }) : error ? null : t('yuklanmoqda…')) : null, reactionTotal ? t('{n} reaksiya', { n: reactionTotal }) : null]
    .filter(Boolean)
    .join(' · ');

  const chip = (key: string | null, label: ReactNode, count?: number) => {
    const on = filter === key;
    return (
      <button
        key={key ?? 'all'}
        type="button"
        role="tab"
        aria-selected={on}
        onClick={() => setFilter(key)}
        className="app-tap flex h-[34px] shrink-0 items-center gap-[5px] rounded-[17px] px-[13px] text-[14px] font-bold tabular-nums transition-colors"
        style={{ background: on ? accent.tint : C.bg, color: on ? '#fff' : C.ink2 }}>
        {label}
        {count != null ? <span>{count}</span> : null}
      </button>
    );
  };

  return (
    <ChatSheet onClose={onClose} tall={people.length > 6} label={t('Ko‘rganlar')}>
      <div className="mb-3 flex flex-col gap-[2px] px-5">
        <h2 className="text-[22px] font-bold tracking-[-0.4px]" style={{ color: C.ink }}>{canSeeReads && !filter ? t('Ko‘rganlar') : t('Reaksiyalar')}</h2>
        {summary ? <p className="text-[14px]" style={{ color: C.ink3 }}>{summary}</p> : null}
      </div>
      {counts.size ? (
        <div role="tablist" className="app-noscroll flex shrink-0 gap-2 overflow-x-auto px-5 pb-3">
          {chip(null, t('Hammasi'), canSeeReads ? undefined : reactionTotal)}
          {[...counts.entries()].map(([e, n]) => chip(e, <span className="text-[16px]">{e}</span>, n))}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!shown.length ? (
          loadingReads ? (
            <div className="flex justify-center p-8">
              <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-t-transparent" style={{ borderColor: accent.tint, borderTopColor: 'transparent' }} />
            </div>
          ) : (
            <p className="p-8 text-center text-[14px]" style={{ color: C.ink3 }}>{error ? t('Yuklab bo‘lmadi') : t('Hali hech kim ko‘rmagan')}</p>
          )
        ) : (
          shown.map((p) => {
            const self = sameUser(p.id, p.type, me.id, me.type);
            return (
              <div key={p.key} className="flex items-center gap-3 px-5 py-2">
                <PersonAvatar name={p.name || '?'} uri={photoOf(p.type, p.photo)} size={42} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold" style={{ color: C.ink }}>
                    {p.name || t('Foydalanuvchi')}
                    {self ? <span className="text-[14px] font-normal" style={{ color: C.ink3 }}> ({t('siz')})</span> : null}
                  </p>
                  {p.emoji && p.reactedAt ? (
                    <p className="truncate text-[14px]" style={{ color: C.ink3 }}>{t('{n} da bosgan', { n: when(p.reactedAt) })}</p>
                  ) : p.seen ? (
                    <p className="flex items-center gap-1 truncate text-[14px]" style={{ color: C.ink3 }}>
                      <Icon name="checkAll" size={14} color={accent.tint} />
                      {t('{n} da ko‘rgan', { n: when(p.seen) })}
                    </p>
                  ) : null}
                </div>
                {p.emoji ? <span className="text-[24px]">{p.emoji}</span> : null}
              </div>
            );
          })
        )}
      </div>
    </ChatSheet>
  );
}

/** Every version of an edited message, for the group's teachers. */
export function HistorySheet({ m, accent, onClose }: { m: ChatMessage; accent: Accent; onClose: () => void }) {
  const [list, setList] = useState<{ text: string | null; at: string; current?: boolean }[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    chatApi
      .history(m.id)
      .then((r) => alive && setList(r))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [m.id]);
  return (
    <ChatSheet onClose={onClose} tall={(list?.length ?? 0) > 3} label={t('Tahrir tarixi')}>
      <div className="mb-3 flex flex-col gap-[2px] px-5">
        <h2 className="text-[22px] font-bold tracking-[-0.4px]" style={{ color: C.ink }}>{t('Tahrir tarixi')}</h2>
        <p className="text-[14px]" style={{ color: C.ink3 }}>{m.sender_name}</p>
      </div>
      {!list ? (
        error ? (
          <p className="p-8 text-center text-[14px]" style={{ color: C.ink3 }}>{t('Yuklab bo‘lmadi')}</p>
        ) : (
          <div className="flex justify-center p-8">
            <span className="h-6 w-6 animate-spin rounded-full border-[3px]" style={{ borderColor: accent.tint, borderTopColor: 'transparent' }} />
          </div>
        )
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-5 pb-2">
          {list.map((v, i) => (
            <div key={i} className="flex flex-col gap-1 rounded-[14px] p-3" style={{ background: v.current ? accent.soft : C.bg }}>
              <span className="text-[12px] font-bold" style={{ color: v.current ? accent.deep : C.ink3 }}>
                {v.current ? t('Hozirgi') : i === 0 ? t('Asl matn') : t('{n}-variant', { n: i + 1 })} · {when(v.at)}
              </span>
              <p className="whitespace-pre-wrap break-words text-[16px]" style={{ color: C.ink }}>{v.text || '—'}</p>
            </div>
          ))}
        </div>
      )}
    </ChatSheet>
  );
}
