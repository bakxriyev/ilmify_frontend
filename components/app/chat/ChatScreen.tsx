'use client';
/*
 * Chats on the web, the app's chat module one to one: the list (groups, then private chats) and the
 * room. Phones show one at a time, as the app does; wider screens show both side by side.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { fullName } from '../format';
import { useT } from '../i18n';
import { Icon } from '../Icon';
import { Empty, ErrorBox, Loading, Screen, useAccent } from '../kit';
import { C } from '../theme';
import { ChatRows } from './ChatList';
import { useInbox, type InboxItem } from './data';
import { ChatRoom, type RoomParams } from './Room';

const qs = (p: RoomParams) => {
  const u = new URLSearchParams({ room: String(p.id) });
  if (p.kind) u.set('kind', p.kind);
  if (p.name) u.set('name', p.name);
  if (p.groupId) u.set('g', p.groupId);
  if (p.peerId) u.set('peer', p.peerId);
  if (p.peerType) u.set('pt', p.peerType);
  if (p.peerRole) u.set('pr', p.peerRole);
  return `/dashboard/chat?${u.toString()}`;
};

export function ChatScreen() {
  const t = useT();
  const router = useRouter();
  const sp = useSearchParams();
  const { user, role } = useAuth();
  const accent = useAccent();
  const r = role ?? 'student';
  const me = useMemo(() => ({ id: String(user?.id ?? ''), type: r, name: fullName(user as { first_name?: string; last_name?: string } | null) }), [user, r]);
  const inbox = useInbox(!!user);
  const { reload } = inbox;

  const roomId = Number(sp.get('room')) || 0;
  const params: RoomParams | null = roomId
    ? {
        id: roomId,
        kind: (sp.get('kind') as RoomParams['kind']) ?? 'group',
        name: sp.get('name') ?? undefined,
        groupId: sp.get('g') ?? undefined,
        peerId: sp.get('peer') ?? undefined,
        peerType: sp.get('pt') ?? undefined,
        peerRole: sp.get('pr') ?? undefined,
      }
    : null;

  // Leaving or switching a room: its badge is gone.
  useEffect(() => {
    const tm = setTimeout(reload, 600);
    return () => clearTimeout(tm);
  }, [roomId, reload]);

  const open = useCallback(
    (x: InboxItem) =>
      router.push(
        qs({
          id: x.id,
          name: x.title,
          groupId: String(x.group_id),
          kind: x.kind,
          ...(x.peer ? { peerId: String(x.peer.id), peerType: x.peer.type, peerRole: x.peer.role } : {}),
        }),
      ),
    [router],
  );
  const back = useCallback(() => router.push('/dashboard/chat'), [router]);
  const openDirect = useCallback((p: RoomParams) => router.push(qs(p)), [router]);

  const groups = inbox.data?.groups ?? [];
  const directs = inbox.data?.directs ?? [];
  const selected = params ? `${params.kind ?? 'group'}-${params.id}` : null;
  const subtitle = r === 'teacher' ? t('Guruhlar va o‘quvchilar') : t('Guruh va ustozingiz');

  const body = inbox.loading ? (
    <Loading />
  ) : inbox.error && !inbox.data ? (
    <ErrorBox message={inbox.error} onRetry={reload} />
  ) : groups.length || directs.length ? (
    <ChatRows groups={groups} directs={directs} me={me} role={r} accent={accent} selected={selected} onOpen={open} />
  ) : (
    <Empty icon="chat" title={t('Chat yo‘q')} text={t('Guruhga qo‘shilganingizdan keyin guruh chati shu yerda paydo bo‘ladi.')} />
  );

  return (
    <div className="md:flex md:h-dvh md:gap-0 md:py-4 md:pr-4">
      {/* list: the whole screen on phones (until a room opens), a column beside the room on wider screens */}
      <section className={`${params ? 'hidden' : 'block'} md:flex md:w-[380px] md:shrink-0 md:flex-col md:overflow-hidden lg:w-[400px]`} aria-label={t('Chatlar')}>
        <div className="md:hidden">
          <Screen back="/dashboard" title={t('Chatlar')} subtitle={subtitle}>
            {body}
          </Screen>
        </div>
        <div className="hidden min-h-0 flex-1 flex-col md:flex">
          <header className="px-2 pb-3 pt-1">
            <h1 className="text-[28px] font-extrabold leading-9 tracking-[-0.6px]" style={{ color: C.ink }}>{t('Chatlar')}</h1>
            <p className="text-[14px]" style={{ color: C.ink3 }}>{subtitle}</p>
          </header>
          <div className="app-noscroll min-h-0 flex-1 overflow-y-auto px-1 pb-2">{body}</div>
        </div>
      </section>

      {/* room */}
      <section className={`${params ? 'flex' : 'hidden'} h-dvh flex-col md:ml-4 md:flex md:h-auto md:min-w-0 md:flex-1 md:overflow-hidden md:rounded-[28px] md:shadow-[0_10px_30px_-12px_rgba(26,35,80,0.28)]`}>
        {params && user ? (
          <ChatRoom key={params.id} params={params} me={me} role={r} accent={accent} onBack={back} onOpenDirect={openDirect} backVisible />
        ) : (
          <div className="app-glass flex flex-1 flex-col items-center justify-center gap-3 rounded-[28px] p-8 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-[22px]" style={{ background: accent.soft }}>
              <Icon name="chat" size={30} color={accent.tint} />
            </span>
            <p className="text-[18px] font-bold" style={{ color: C.ink }}>{t('Chatni tanlang')}</p>
            <p className="max-w-[320px] text-[15px]" style={{ color: C.ink2 }}>{t('Chap tomondagi ro‘yxatdan guruh yoki shaxsiy chatni oching.')}</p>
          </div>
        )}
      </section>
    </div>
  );
}
