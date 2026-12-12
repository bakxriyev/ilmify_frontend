'use client';
/* The chat list, as the app's features/chat/ChatList.tsx: group chats first, then private chats. */
import { fileUrl } from '../api';
import { t } from '../i18n';
import { Icon } from '../Icon';
import { C, type Accent } from '../theme';
import { roomPhoto, type InboxItem } from './data';
import { chatTime, GroupAvatar, PersonAvatar, preview } from './look';

const PEER_ROLE: Record<string, string> = {
  support_teacher: 'Yordamchi ustoz',
  main_teacher: 'Ustoz',
  student: 'O‘quvchi',
};

export function ChatRows({
  groups,
  directs,
  me,
  role,
  accent,
  selected,
  onOpen,
}: {
  groups: InboxItem[];
  directs: InboxItem[];
  me: { id: string; type: string };
  role: string;
  accent: Accent;
  selected?: string | null;
  onOpen: (r: InboxItem) => void;
}) {
  const row = (r: InboxItem, i: number, count: number) => {
    const direct = r.kind === 'direct';
    const last = r.last_message;
    const on = selected === `${r.kind}-${r.id}`;
    const sub = direct ? [r.peer ? t(PEER_ROLE[r.peer.role] ?? '') : null, r.group_name].filter(Boolean).join(' · ') : null;
    return (
      <button
        key={`${r.kind}-${r.id}`}
        type="button"
        onClick={() => onOpen(r)}
        aria-current={on ? 'true' : undefined}
        aria-label={`${r.title}${r.unread ? `, ${t('{n} ta yangi xabar', { n: r.unread })}` : ''}`}
        className="flex w-full items-center gap-3 pl-4 text-left transition-colors duration-150 hover:bg-[rgba(14,21,48,0.035)] active:bg-[rgba(14,21,48,0.06)]"
        style={on ? { background: accent.soft } : undefined}>
        {direct ? (
          <span className="relative">
            <PersonAvatar name={r.title} uri={r.peer?.photo ? fileUrl(r.peer.photo, r.peer.type === 'teacher' ? 'teachers' : 'students') : undefined} size={54} />
            {r.peer?.role === 'support_teacher' ? (
              <span className="absolute -bottom-[2px] -right-[2px] flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-white" style={{ background: accent.tint }}>
                <Icon name="support" size={12} color="#fff" />
              </span>
            ) : null}
          </span>
        ) : (
          <GroupAvatar id={r.group_id} name={r.title} size={54} uri={roomPhoto(r)} />
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-[2px] py-3 pr-4" style={i < count - 1 && !on ? { borderBottom: `1px solid ${C.line}` } : undefined}>
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[17px] font-bold leading-[22px]" style={{ color: C.ink }}>{r.title}</span>
            <span className="shrink-0 text-[12px] tabular-nums" style={{ color: r.unread > 0 ? accent.tint : C.ink3, fontWeight: r.unread > 0 ? 700 : 400 }}>{chatTime(last?.created_at)}</span>
          </span>
          {sub ? <span className="truncate text-[12px] font-semibold" style={{ color: accent.tint }}>{sub}</span> : null}
          <span className="flex items-center gap-2">
            <span className={`min-w-0 flex-1 text-[14px] leading-[19px] ${direct ? 'truncate' : 'line-clamp-2'}`} style={{ color: last ? C.ink2 : C.ink3 }}>
              {preview(last, me.id, me.type, direct)}
            </span>
            {r.unread > 0 ? (
              <span key={r.unread} className="app-pop flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-full px-[6px] text-[12px] font-extrabold tabular-nums text-white" style={{ background: accent.tint }}>
                {r.unread > 99 ? '99+' : r.unread}
              </span>
            ) : null}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {groups.length ? <div className="app-glass app-glass-strong overflow-hidden rounded-[26px] py-1">{groups.map((r, i) => row(r, i, groups.length))}</div> : null}
      <div className="flex flex-col gap-2">
        <p className="ml-2 text-[13px] font-bold uppercase tracking-[0.6px]" style={{ color: C.ink3 }}>{t('Shaxsiy')}</p>
        {directs.length ? (
          <div className="app-glass app-glass-strong overflow-hidden rounded-[26px] py-1">{directs.map((r, i) => row(r, i, directs.length))}</div>
        ) : (
          <div className="app-glass app-glass-strong flex items-center gap-3 rounded-[22px] p-4">
            <Icon name="message" size={18} color={accent.tint} />
            <p className="flex-1 text-[14px]" style={{ color: C.ink2 }}>
              {role === 'teacher'
                ? t('O‘quvchilar sizga yozsa, shu yerda ko‘rinadi. Guruh chatida a’zolar ro‘yxatidan ham yozishingiz mumkin.')
                : t('Guruhingizda ustoz topilmadi.')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
