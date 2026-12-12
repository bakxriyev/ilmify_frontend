'use client';
/*
 * A chat room, as the app's app/chat/[id].tsx: glass header with presence or "yozmoqda…", the pinned
 * message, Telegram bubbles on the role's wallpaper, and the composer with reply / edit bars.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dayKey, dayLabel, relativeDay, todayKey } from '../format';
import { t, useT } from '../i18n';
import { Icon } from '../Icon';
import { C, type Accent } from '../theme';
import { Bubble, type MsgItem } from './Bubble';
import { chatApi, lastSeenLabel, roomPhoto, sameUser, useRoom, type ChatMember, type ChatMessage } from './data';
import { GroupInfo } from './GroupInfo';
import { GroupAvatar, PersonAvatar, photoOf, quoteText, ROLE_LABEL, Wallpaper, type Me } from './look';
import { MessageMenu, type MenuTarget } from './MessageMenu';
import { HistorySheet, PeopleSheet } from './Sheets';

type Item = MsgItem | { kind: 'day'; key: string };

export type RoomParams = { id: number; name?: string; groupId?: string; kind?: 'group' | 'direct'; peerId?: string; peerType?: string; peerRole?: string };

export function ChatRoom({
  params,
  me,
  role,
  accent,
  onBack,
  onOpenDirect,
  backVisible,
}: {
  params: RoomParams;
  me: Me;
  role: string;
  accent: Accent;
  onBack: () => void;
  onOpenDirect: (p: RoomParams) => void;
  backVisible: boolean;
}) {
  useT();
  const roomId = params.id;
  const direct = params.kind === 'direct';
  const room = useRoom(roomId, me);
  const title = (direct ? params.name : room.info?.title || params.name) ?? (direct ? t('Shaxsiy chat') : t('Guruh'));
  const staff = !!room.info?.can_manage;

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [people, setPeople] = useState<{ id: string; filter: string | null } | null>(null);
  const [historyOf, setHistoryOf] = useState<ChatMessage | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [info, setInfo] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const say = useCallback((s: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text: s });
    toastTimer.current = setTimeout(() => setToast(null), 1800);
  }, []);

  // A new room starts clean.
  useEffect(() => {
    setText('');
    setReplyTo(null);
    setEditing(null);
    setMenu(null);
    setPeople(null);
    setHistoryOf(null);
    setInfo(false);
  }, [roomId]);

  // Newest first; the list is laid out bottom-up (column-reverse), so it opens at the latest message.
  const items = useMemo<Item[]>(() => {
    const list = room.messages;
    const out: Item[] = [];
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      const prev = list[i - 1];
      const next = list[i + 1];
      const mine = sameUser(m.sender_id, m.sender_type, me.id, me.type);
      const k = dayKey(m.created_at);
      const same = (a?: ChatMessage) => !!a && sameUser(a.sender_id, a.sender_type, m.sender_id, m.sender_type) && dayKey(a.created_at) === k;
      out.push({ kind: 'msg', m, mine, head: !same(prev), tail: !same(next) });
      if (!prev || dayKey(prev.created_at) !== k) out.push({ kind: 'day', key: k });
    }
    return out;
  }, [room.messages, me.id, me.type]);

  // Sending your own message brings you back to the bottom.
  const newest = room.messages[room.messages.length - 1];
  useEffect(() => {
    if (newest && newest.pending) listRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [newest]);

  const peer: ChatMember | undefined = direct ? room.members.find((x) => !sameUser(x.userId, x.userType, me.id, me.type)) : undefined;
  const students = room.members.filter((x) => x.userType === 'student').length;
  const peopleMsg = people ? room.messages.find((x) => String(x.id) === people.id) ?? null : null;

  const grow = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(130, el.scrollHeight)}px`;
  };
  useEffect(grow, [text]);

  const onChange = (v: string) => {
    setText(v);
    if (editing) return;
    room.setTypingState(v.length > 0);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => room.setTypingState(false), 2500);
  };

  const focusInput = () => setTimeout(() => inputRef.current?.focus(), 60);

  const send = () => {
    if (!text.trim()) return;
    if (editing) {
      const target = editing;
      setEditing(null);
      setText('');
      room.edit(target, text).catch(() => say(t('O‘zgartirib bo‘lmadi')));
      return;
    }
    room.sendText(text, replyTo);
    setText('');
    setReplyTo(null);
    room.setTypingState(false);
    focusInput();
  };

  const pickImage = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      say(t('Faqat rasm yuborish mumkin'));
      return;
    }
    room.sendImage(f, text, replyTo);
    setText('');
    setReplyTo(null);
  };

  const startReply = (m: ChatMessage) => {
    setMenu(null);
    if (editing) {
      setEditing(null);
      setText('');
    }
    setReplyTo(m);
    focusInput();
  };

  const startEdit = (m: ChatMessage) => {
    setMenu(null);
    setReplyTo(null);
    setEditing(m);
    setText(m.text ?? '');
    focusInput();
  };

  const cancelCompose = () => {
    if (editing) setText('');
    setEditing(null);
    setReplyTo(null);
  };

  const jumpTo = useCallback(
    (id: number | string) => {
      const el = document.getElementById(`m-${id}`);
      if (!el) {
        say(t('Bu xabar ancha oldin yozilgan: yuqoriga aylantiring'));
        return;
      }
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      setFlash(String(id));
      setTimeout(() => setFlash(null), 1400);
    },
    [say],
  );

  const openDirect = useCallback(
    async (peerId: number | string, peerType: string, peerName: string) => {
      try {
        const r = await chatApi.direct(peerId);
        setMenu(null);
        setInfo(false);
        onOpenDirect({ id: r.id, name: peerName, groupId: String(r.group_id), kind: 'direct', peerId: String(peerId), peerType });
      } catch {
        say(t('Shaxsiy chat ochilmadi'));
      }
    },
    [onOpenDirect, say],
  );
  // Teachers write to students, students to teachers.
  const canDirect = (type: string) => !direct && type !== role && (type === 'student' || type === 'teacher') && role !== 'parent';

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    // column-reverse: scrollTop is 0 at the bottom and goes negative upwards.
    if (el.scrollHeight - el.clientHeight + el.scrollTop < 240) room.loadOlder();
  };

  const subtitle = room.typing.length
    ? t('{n} yozmoqda…', { n: room.typing.slice(0, 2).join(', ') })
    : !room.live && room.loading
      ? t('ulanmoqda…')
      : direct
        ? peer
          ? lastSeenLabel(peer)
          : t(ROLE_LABEL[params.peerRole ?? ''] ?? '')
        : [students ? t('{n} o‘quvchi', { n: students }) : null, room.online ? t('{n} onlayn', { n: room.online }) : null].filter(Boolean).join(' · ');
  const subtitleLive = room.typing.length > 0 || (direct && peer?.isOnline);
  const pinned = room.info?.pinned ?? null;
  const groupUri = roomPhoto(room.info);
  const composing = editing ?? replyTo;
  const can = !!text.trim();

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden" style={{ background: '#DCE5FF' }}>
      <Wallpaper role={role} />

      {/* header */}
      <header className="app-glass app-glass-strong relative z-[2] shrink-0 rounded-none border-x-0 border-t-0 px-3 pb-2 pt-[max(8px,env(safe-area-inset-top))]" style={{ borderBottom: `1px solid ${C.line}` }}>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onBack} aria-label={t('Orqaga')} className={`app-tap h-9 w-9 shrink-0 items-center justify-center rounded-full ${backVisible ? 'flex' : 'hidden'} md:hidden`}>
            <Icon name="chevronLeft" size={24} color={accent.deep} />
          </button>
          <span className="hidden w-1 md:block" />
          <button
            type="button"
            onClick={() => !direct && setInfo(true)}
            disabled={direct}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px] py-[2px] pr-2 text-left transition-opacity enabled:hover:opacity-80"
            aria-label={direct ? title : t('{n}. Guruh ma’lumoti va a’zolar', { n: title })}>
            {direct ? (
              <span className="relative">
                <PersonAvatar name={title} uri={photoOf(params.peerType ?? 'teacher', peer?.userPhoto)} size={40} />
                {peer?.isOnline ? <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white" style={{ background: '#22C55E' }} /> : null}
              </span>
            ) : (
              <GroupAvatar id={params.groupId ?? roomId} name={title} size={40} uri={groupUri} />
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[17px] font-bold leading-[22px]" style={{ color: C.ink }}>{title}</span>
              <span className="truncate text-[13px]" style={{ color: subtitleLive ? accent.tint : C.ink3 }}>{subtitle || ' '}</span>
            </span>
          </button>
        </div>

        {pinned ? (
          <div className="app-fade -mx-3 -mb-2 mt-2 flex items-center py-[6px] pl-3" style={{ borderTop: `1px solid ${C.line}` }}>
            <button type="button" onClick={() => jumpTo(pinned.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-label={t('Mahkamlangan xabar: {q}', { q: quoteText(pinned) })}>
              <span className="h-[34px] w-[3px] shrink-0 rounded-[2px]" style={{ background: accent.tint }} />
              <span className="flex min-w-0 flex-col">
                <span className="text-[13px] font-bold" style={{ color: accent.tint }}>{t('Mahkamlangan xabar')}</span>
                <span className="truncate text-[14px]" style={{ color: C.ink2 }}>
                  {pinned.sender_name ? `${pinned.sender_name.split(' ')[0]}: ` : ''}
                  {quoteText(pinned)}
                </span>
              </span>
            </button>
            {room.info?.can_pin ? (
              <button type="button" onClick={() => room.pin(null).catch(() => say(t('Bo‘lmadi')))} aria-label={t('Mahkamlashni olish')} className="app-tap flex h-9 w-10 items-center justify-center">
                <Icon name="close" size={18} color={C.ink3} />
              </button>
            ) : (
              <Icon name="pushpin" size={17} color={C.ink3} style={{ marginRight: 12 }} />
            )}
          </div>
        ) : null}
      </header>

      {/* messages */}
      {room.loading ? (
        <div className="relative flex flex-1 items-center justify-center">
          <span className="h-7 w-7 animate-spin rounded-full border-[3px]" style={{ borderColor: accent.deep, borderTopColor: 'transparent' }} />
        </div>
      ) : room.error && !room.messages.length ? (
        <div className="relative flex flex-1 items-center justify-center p-6">
          <div className="flex max-w-[320px] flex-col items-center gap-3 rounded-[24px] bg-white/85 p-6 text-center">
            <Icon name="error" size={28} color={C.absent} />
            <p className="text-[15px]" style={{ color: C.ink2 }}>{room.error}</p>
            <button type="button" onClick={() => location.reload()} className="app-tap h-10 rounded-full px-5 text-[15px] font-bold text-white" style={{ background: accent.tint }}>
              {t('Qayta urinish')}
            </button>
          </div>
        </div>
      ) : (
        <div ref={listRef} onScroll={onScroll} className="relative flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-3 py-3 md:px-6">
          <div className="mx-auto flex w-full max-w-[860px] flex-col-reverse">
            {items.length ? (
              items.map((it) =>
                it.kind === 'day' ? (
                  <DayChip key={`d-${it.key}`} k={it.key} />
                ) : (
                  <Bubble
                    key={`m-${it.m.id}`}
                    item={it}
                    accent={accent}
                    me={me}
                    direct={direct}
                    flash={flash === String(it.m.id)}
                    onImage={setViewer}
                    onRetry={room.retry}
                    onMenu={(_, rect) => setMenu({ item: it, rect })}
                    onReply={startReply}
                    onReact={room.react}
                    onReactors={(m, emoji) => setPeople({ id: String(m.id), filter: emoji })}
                    onQuote={jumpTo}
                  />
                ),
              )
            ) : (
              <div className="mt-12 flex justify-center p-6">
                <div className="flex max-w-[320px] flex-col items-center gap-2 rounded-[24px] p-6 text-center" style={{ background: 'rgba(255,255,255,0.78)' }}>
                  {direct ? <PersonAvatar name={title} size={64} /> : <GroupAvatar id={params.groupId ?? roomId} name={title} size={64} uri={groupUri} />}
                  <p className="text-[17px] font-bold" style={{ color: C.ink }}>{t('Hali xabar yo‘q')}</p>
                  <p className="text-[14px]" style={{ color: C.ink3 }}>
                    {direct
                      ? role === 'student'
                        ? t('Savolingizni yozing: ustoz shu yerda javob beradi.')
                        : t('O‘quvchiga birinchi xabarni yozing.')
                      : t('Guruhga birinchi xabarni yozing: salom bering yoki savol bering.')}
                  </p>
                </div>
              </div>
            )}
            {room.loadingOlder ? (
              <div className="flex justify-center py-3">
                <span className="h-5 w-5 animate-spin rounded-full border-[3px]" style={{ borderColor: accent.deep, borderTopColor: 'transparent' }} />
              </div>
            ) : null}
          </div>
        </div>
      )}

      {toast ? (
        <div key={toast.id} className="chat-rise pointer-events-none absolute inset-x-0 bottom-[104px] z-[5] flex justify-center" role="status">
          <span className="rounded-full px-5 py-[10px] text-[14px] font-semibold text-white" style={{ background: 'rgba(14,21,48,0.86)' }}>{toast.text}</span>
        </div>
      ) : null}

      {/* composer */}
      <div className="relative z-[2] shrink-0 px-2 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]" style={{ background: 'rgba(255,255,255,0.94)', borderTop: `1px solid ${C.line}` }}>
        <div className="mx-auto flex w-full max-w-[860px] flex-col gap-2">
          {composing ? (
            <div key={editing ? 'edit' : 'reply'} className="chat-rise flex items-center gap-2 px-2">
              <Icon name={editing ? 'edit' : 'reply'} size={20} color={accent.tint} />
              <span className="h-[34px] w-[3px] shrink-0 rounded-[2px]" style={{ background: accent.tint }} />
              <button type="button" onClick={() => jumpTo(composing.id)} className="flex min-w-0 flex-1 flex-col text-left">
                <span className="truncate text-[14px] font-bold" style={{ color: accent.tint }}>
                  {editing ? t('Tahrirlash') : sameUser(composing.sender_id, composing.sender_type, me.id, me.type) ? t('O‘zingizga javob') : t('{n}ga javob', { n: composing.sender_name })}
                </span>
                <span className="truncate text-[14px]" style={{ color: C.ink2 }}>{quoteText(composing)}</span>
              </button>
              <button type="button" onClick={cancelCompose} aria-label={editing ? t('Tahrirni bekor qilish') : t('Javobni bekor qilish')} className="app-tap flex h-[30px] w-[30px] items-center justify-center">
                <Icon name="close" size={18} color={C.ink3} />
              </button>
            </div>
          ) : null}
          <div className="flex items-end gap-2">
            {editing ? (
              <span className="w-10" />
            ) : (
              <>
                <button type="button" onClick={() => fileRef.current?.click()} aria-label={t('Rasm yuborish')} className="app-tap flex h-11 w-10 shrink-0 items-center justify-center rounded-full">
                  <Icon name="attach" size={24} color={C.ink3} style={{ transform: 'rotate(45deg)' }} />
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    pickImage(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </>
            )}
            <div className="flex min-h-11 flex-1 items-center rounded-[22px]" style={{ background: C.bg }}>
              <textarea
                ref={inputRef}
                value={text}
                rows={1}
                maxLength={4000}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send();
                  } else if (e.key === 'Escape' && composing) {
                    e.preventDefault();
                    cancelCompose();
                  }
                }}
                onPaste={(e) => {
                  const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'));
                  if (f && !editing) {
                    e.preventDefault();
                    pickImage(f);
                  }
                }}
                placeholder={editing ? t('Yangi matn…') : t('Xabar yozing…')}
                aria-label={t('Xabar')}
                className="max-h-[130px] w-full resize-none bg-transparent px-4 py-[11px] text-[16px] leading-[21px] outline-none placeholder:text-[color:var(--ph)]"
                style={{ color: C.ink, caretColor: accent.tint, ['--ph' as string]: C.ink3 }}
              />
            </div>
            <button
              type="button"
              onClick={send}
              disabled={!can}
              aria-label={editing ? t('Saqlash') : t('Yuborish')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-150 active:scale-[0.92]"
              style={{ background: can ? accent.tint : 'rgba(14,21,48,0.08)' }}>
              <Icon name={editing ? 'check' : 'send'} size={20} color={can ? '#fff' : C.ink3} weight={700} />
            </button>
          </div>
        </div>
      </div>

      {menu ? (
        <MessageMenu
          key={String(menu.item.m.id)}
          target={menu}
          me={me}
          accent={accent}
          direct={direct}
          staff={staff}
          canPin={!!room.info?.can_pin}
          pinnedId={pinned ? String(pinned.id) : null}
          canDirect={canDirect(menu.item.m.sender_type)}
          onClose={() => setMenu(null)}
          onReact={(m, e) => {
            room.react(m, e);
            setMenu(null);
          }}
          onReply={startReply}
          onCopied={() => {
            setMenu(null);
            say(t('Nusxa olindi'));
          }}
          onEdit={startEdit}
          onPin={(m) => {
            setMenu(null);
            room
              .pin(m)
              .then(() => say(m ? t('Xabar mahkamlandi') : t('Mahkamlash olindi')))
              .catch(() => say(t('Bo‘lmadi')));
          }}
          onDelete={(m) => {
            setMenu(null);
            if (replyTo && String(replyTo.id) === String(m.id)) setReplyTo(null);
            room
              .remove(m)
              .then(() => say(t('Xabar o‘chirildi')))
              .catch(() => say(t('O‘chirib bo‘lmadi')));
          }}
          onPeople={(m) => {
            setMenu(null);
            setPeople({ id: String(m.id), filter: null });
          }}
          onHistory={(m) => {
            setMenu(null);
            setHistoryOf(m);
          }}
          onDirect={(m) => openDirect(m.sender_id, m.sender_type, m.sender_name)}
        />
      ) : null}

      {peopleMsg && people ? (
        <PeopleSheet
          key={`p-${people.id}-${people.filter}`}
          m={peopleMsg}
          me={me}
          accent={accent}
          canSeeReads={staff || sameUser(peopleMsg.sender_id, peopleMsg.sender_type, me.id, me.type)}
          filter={people.filter}
          onClose={() => setPeople(null)}
        />
      ) : null}
      {historyOf ? <HistorySheet key={`h-${historyOf.id}`} m={historyOf} accent={accent} onClose={() => setHistoryOf(null)} /> : null}

      {info && !direct ? (
        <GroupInfo
          roomId={roomId}
          groupId={params.groupId}
          fallbackTitle={title}
          me={me}
          role={role}
          accent={accent}
          members={room.members}
          onClose={() => setInfo(false)}
          onDirect={(m) => openDirect(m.userId, m.userType, m.userName)}
          onImage={setViewer}
        />
      ) : null}

      {viewer ? <Viewer uri={viewer} onClose={() => setViewer(null)} /> : null}
    </div>
  );
}

function DayChip({ k }: { k: string }) {
  const rel = k === todayKey() ? t('Bugun') : relativeDay(k);
  const label = rel === t('Bugun') || rel === t('Kecha') ? rel : dayLabel(k);
  return (
    <div className="my-3 flex justify-center">
      <span className="rounded-full px-3 py-[5px] text-[12px] font-bold text-white" style={{ background: 'rgba(20,30,70,0.32)' }}>{label}</span>
    </div>
  );
}

export function Viewer({ uri, onClose }: { uri: string; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <button type="button" onClick={onClose} aria-label={t('Yopish')} className="app-fade fixed inset-0 z-[100] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.92)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={uri} alt="" className="max-h-[86dvh] max-w-full object-contain" />
    </button>
  );
}
