'use client';
/*
 * Telegram's group profile, as the app's app/chat/info/[id].tsx: the photo (teachers can change it),
 * who is in the group and when they were last online, shared photos and files.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import { Icon, type IconName } from '../Icon';
import { C, type Accent } from '../theme';
import { chatApi, chatFileUrl, lastSeenLabel, roomPhoto, sameUser, type ChatMember, type ChatMessage, type RoomInfo } from './data';
import { GroupAvatar, PersonAvatar, photoOf, ROLE_LABEL, when, type Me } from './look';
import { ChatSheet } from './Sheets';

type Tab = 'members' | 'media' | 'files';
const RANK: Record<string, number> = { main_teacher: 0, support_teacher: 1, student: 2, parent: 3 };

export function GroupInfo({
  roomId,
  groupId,
  fallbackTitle,
  me,
  role,
  accent,
  members: liveMembers,
  onClose,
  onDirect,
  onImage,
}: {
  roomId: number;
  groupId?: string;
  fallbackTitle: string;
  me: Me;
  role: string;
  accent: Accent;
  members: ChatMember[];
  onClose: () => void;
  onDirect: (m: ChatMember) => void;
  onImage: (uri: string) => void;
}) {
  const [info, setInfo] = useState<RoomInfo | null>(null);
  const [members, setMembers] = useState<ChatMember[] | null>(liveMembers.length ? liveMembers : null);
  const [tab, setTab] = useState<Tab>('members');
  const [media, setMedia] = useState<Record<'image' | 'file', ChatMessage[] | null>>({ image: null, file: null });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    chatApi.info(roomId).then(setInfo).catch(() => {});
    chatApi.members(roomId).then(setMembers).catch(() => {});
    const iv = setInterval(() => chatApi.members(roomId).then(setMembers).catch(() => {}), 30000);
    return () => clearInterval(iv);
  }, [roomId]);

  const flashNote = (s: string) => {
    setNote(s);
    setTimeout(() => setNote(null), 1800);
  };

  const changeTab = (k: Tab) => {
    setTab(k);
    const type = k === 'media' ? 'image' : k === 'files' ? 'file' : null;
    if (type && !media[type])
      chatApi
        .media(roomId, type)
        .then((list) => setMedia((cur) => ({ ...cur, [type]: list })))
        .catch(() => setMedia((cur) => ({ ...cur, [type]: [] })));
  };

  const setPhoto = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', f, f.name);
      const r = await chatApi.setPhoto(roomId, form);
      setInfo((cur) => (cur ? { ...cur, ...r } : cur));
      flashNote(t('Guruh rasmi yangilandi'));
    } catch {
      flashNote(t('Rasmni yuklab bo‘lmadi'));
    } finally {
      setBusy(false);
    }
  };
  const resetPhoto = async () => {
    setBusy(true);
    try {
      const r = await chatApi.clearPhoto(roomId);
      setInfo((cur) => (cur ? { ...cur, ...r } : cur));
    } catch {
      flashNote(t('Bo‘lmadi'));
    } finally {
      setBusy(false);
    }
  };

  const canDirect = (type: string) => type !== role && (type === 'student' || type === 'teacher') && role !== 'parent';
  const list = useMemo(() => {
    const all = [...(members ?? [])].sort((a, b) => (RANK[a.role ?? 'student'] ?? 9) - (RANK[b.role ?? 'student'] ?? 9) || Number(!!b.isOnline) - Number(!!a.isOnline) || a.userName.localeCompare(b.userName));
    const s = q.trim().toLowerCase();
    return s ? all.filter((m) => m.userName.toLowerCase().includes(s)) : all;
  }, [members, q]);
  const online = (members ?? []).filter((m) => m.isOnline).length;
  const title = info?.title || fallbackTitle;

  const actions: { icon: IconName; label: string; on: () => void }[] = [];
  if (info?.can_manage) {
    actions.push({ icon: 'camera', label: info.photo ? t('Yangi rasm') : t('Rasm qo‘yish'), on: () => fileRef.current?.click() });
    if (info.photo) actions.push({ icon: 'school', label: t('Logoga qaytarish'), on: resetPhoto });
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'members', label: t('A’zolar') },
    { key: 'media', label: t('Rasmlar') },
    { key: 'files', label: t('Fayllar') },
  ];

  return (
    <ChatSheet onClose={onClose} tall label={t('Guruh ma’lumoti')}>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-col items-center gap-1 px-5 pb-3 pt-1 text-center">
          <GroupAvatar id={groupId ?? roomId} name={title} size={92} uri={roomPhoto(info)} />
          <h2 className="mt-2 line-clamp-2 text-[22px] font-bold tracking-[-0.4px]" style={{ color: C.ink }}>{title}</h2>
          <p className="text-[14px]" style={{ color: C.ink3 }}>
            {t('{n} a’zo', { n: members?.length ?? info?.member_count ?? 0 })}
            {members ? <span className="font-bold" style={{ color: accent.tint }}>{` · ${t('{n} onlayn', { n: online })}`}</span> : null}
          </p>
          {actions.length ? (
            <div className="mt-2 flex w-full max-w-[360px] gap-2">
              {actions.map((a) => (
                <button key={a.label} type="button" disabled={busy} onClick={a.on} className="app-tap flex h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-[16px] disabled:opacity-60" style={{ background: accent.soft }}>
                  <Icon name={a.icon} size={20} color={accent.deep} />
                  <span className="text-[13px] font-bold" style={{ color: accent.deep }}>{a.label}</span>
                </button>
              ))}
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { setPhoto(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
          ) : null}
        </div>

        <div role="tablist" className="mx-5 mb-2 flex shrink-0 rounded-full p-1" style={{ background: C.bg }}>
          {tabs.map((x) => (
            <button
              key={x.key}
              type="button"
              role="tab"
              aria-selected={tab === x.key}
              onClick={() => changeTab(x.key)}
              className="h-9 flex-1 rounded-full text-[14px] font-bold transition-[background-color,color,box-shadow] duration-200"
              style={tab === x.key ? { background: '#fff', color: C.ink, boxShadow: '0 1px 4px rgba(26,35,80,0.14)' } : { color: C.ink3 }}>
              {x.label}
            </button>
          ))}
        </div>

        {tab === 'members' ? (
          <div className="flex flex-col">
            {(members?.length ?? 0) > 8 ? (
              <label className="mx-5 mb-2 flex h-10 items-center gap-2 rounded-full px-3" style={{ background: C.bg }}>
                <Icon name="search" size={18} color={C.ink3} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Qidirish')} className="w-full bg-transparent text-[15px] outline-none" style={{ color: C.ink }} />
              </label>
            ) : null}
            {!members ? (
              <Spinner color={accent.tint} />
            ) : !list.length ? (
              <p className="p-8 text-center text-[14px]" style={{ color: C.ink3 }}>{t('Hech kim topilmadi')}</p>
            ) : (
              list.map((m) => {
                const self = sameUser(m.userId, m.userType, me.id, me.type);
                const dm = !self && canDirect(m.userType);
                const live = self || m.isOnline;
                return (
                  <button
                    key={`${m.userType}-${m.userId}`}
                    type="button"
                    disabled={!dm}
                    onClick={() => onDirect(m)}
                    className="flex items-center gap-3 px-5 py-2 text-left enabled:hover:bg-[rgba(14,21,48,0.04)]"
                    aria-label={`${m.userName}, ${self ? t('siz') : lastSeenLabel(m)}${dm ? `, ${t('Shaxsiy yozish')}` : ''}`}>
                    <span className="relative">
                      <PersonAvatar name={m.userName || '?'} uri={photoOf(m.userType, m.userPhoto)} size={44} />
                      {live ? <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white" style={{ background: '#22C55E' }} /> : null}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[16px] font-semibold" style={{ color: C.ink }}>
                        {m.userName}
                        {self ? <span className="text-[14px] font-normal" style={{ color: C.ink3 }}> ({t('siz')})</span> : null}
                      </span>
                      <span className="truncate text-[14px]" style={{ color: live ? accent.tint : C.ink3, fontWeight: live ? 600 : 400 }}>{self ? t('onlayn') : lastSeenLabel(m)}</span>
                    </span>
                    {m.role && m.role !== 'student' ? (
                      <span className="shrink-0 text-[13px] font-bold" style={{ color: accent.tint }}>{t(ROLE_LABEL[m.role] ?? '')}</span>
                    ) : dm ? (
                      <Icon name="message" size={18} color={C.ink3} />
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        ) : tab === 'media' ? (
          !media.image ? (
            <Spinner color={accent.tint} />
          ) : !media.image.length ? (
            <p className="p-8 text-center text-[14px]" style={{ color: C.ink3 }}>{t('Hali rasm yuborilmagan')}</p>
          ) : (
            <div className="grid grid-cols-3 gap-[2px] px-5 pb-2">
              {media.image.map((m) => (
                <button key={String(m.id)} type="button" onClick={() => onImage(chatFileUrl(m.file_url))} className="aspect-square overflow-hidden rounded-[6px]" aria-label={t('{n} yuborgan rasm', { n: m.sender_name })}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={chatFileUrl(m.file_url)} alt="" className="h-full w-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )
        ) : !media.file ? (
          <Spinner color={accent.tint} />
        ) : !media.file.length ? (
          <p className="p-8 text-center text-[14px]" style={{ color: C.ink3 }}>{t('Hali fayl yuborilmagan')}</p>
        ) : (
          media.file.map((m) => (
            <a key={String(m.id)} href={chatFileUrl(m.file_url)} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-5 py-2 hover:bg-[rgba(14,21,48,0.04)]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: accent.soft }}>
                <Icon name="file" size={20} color={accent.deep} />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[16px] font-semibold" style={{ color: C.ink }}>{m.file_name ?? t('Fayl')}</span>
                <span className="truncate text-[14px]" style={{ color: C.ink3 }}>{`${m.sender_name} · ${when(m.created_at)}`}</span>
              </span>
            </a>
          ))
        )}
      </div>
      {note ? (
        <div className="chat-rise pointer-events-none absolute inset-x-0 bottom-6 flex justify-center" role="status">
          <span className="rounded-full px-5 py-[10px] text-[14px] font-semibold text-white" style={{ background: 'rgba(14,21,48,0.86)' }}>{note}</span>
        </div>
      ) : null}
    </ChatSheet>
  );
}

function Spinner({ color }: { color: string }) {
  return (
    <div className="flex justify-center p-8">
      <span className="h-6 w-6 animate-spin rounded-full border-[3px]" style={{ borderColor: color, borderTopColor: 'transparent' }} />
    </div>
  );
}
