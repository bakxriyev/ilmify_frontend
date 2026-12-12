'use client';
/*
 * Chat data, the mobile app's lib/chat.ts for the browser: one room per group shared by its
 * teachers and students, plus private rooms between a student and a teacher. Same REST routes,
 * same Socket.IO events, same optimistic sending, reactions, edits, deletes and pins.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_URL, call } from '@/lib/lms';
import { t } from '../i18n';

export const REACTIONS = ['👍', '❤️', '😂', '🔥', '👏', '😮', '😢', '🙏'] as const;

export interface Reaction { emoji: string; user_id: number | string; user_type: string; user_name: string; created_at?: string }

export interface Quote {
  id: number | string;
  sender_id: number | string;
  sender_type: string;
  sender_name: string;
  message_type: 'text' | 'image' | 'file';
  text: string | null;
  file_url: string | null;
  file_name: string | null;
  deleted?: boolean;
}

export interface ChatMessage {
  id: number | string;
  room_id: number | string;
  sender_id: number | string;
  sender_type: 'teacher' | 'student' | 'admin' | 'parent';
  sender_name: string;
  sender_photo?: string | null;
  message_type: 'text' | 'image' | 'file';
  text: string | null;
  file_url: string | null;
  file_name: string | null;
  file_size: number | string | null;
  created_at: string;
  reply_to_id?: number | string | null;
  reply_to?: Quote | null;
  reactions?: Reaction[];
  /** How many people have read it (shown on your own messages). */
  read_count?: number;
  edited_at?: string | null;
  /** Only the group's teachers ever receive these. */
  deleted_at?: string | null;
  deleted_by_name?: string | null;
  /** Client only: still on its way, or it did not get there. */
  pending?: boolean;
  failed?: boolean;
}

export interface Peer { id: number; type: 'teacher' | 'student'; name: string; photo: string | null; role: 'support_teacher' | 'main_teacher' | 'student' }

export interface InboxItem {
  id: number;
  kind: 'group' | 'direct';
  title: string;
  group_id: number;
  group_name: string;
  updated_at: string;
  last_message: ChatMessage | null;
  unread: number;
  peer?: Peer;
  photo?: string | null;
  center_logo?: string | null;
}

export interface RoomInfo {
  id: number;
  kind: 'group' | 'direct';
  group_id: number;
  title: string;
  photo: string | null;
  center_logo: string | null;
  pinned: Quote | null;
  member_count: number;
  /** The group's main or support teacher: moderates, sees deleted messages and edit history. */
  can_manage: boolean;
  can_pin: boolean;
}

export interface ChatMember {
  userId: number | string;
  userType: string;
  userName: string;
  userPhoto?: string | null;
  role?: 'main_teacher' | 'support_teacher' | 'student' | 'parent';
  isOnline?: boolean;
  lastSeen?: string | null;
}

export interface ReadReceipt { user_id: number; user_type: string; name: string; photo: string | null; read_at: string }

interface Page<T> { data: T[]; pagination: { total: number; page: number; limit: number; totalPages: number } }

export const chatApi = {
  inbox: () => call<{ groups: InboxItem[]; directs: InboxItem[] }>('/chat/inbox'),
  direct: (peerId?: number | string) => call<{ id: number; group_id: number }>('/chat/direct', { method: 'POST', json: peerId ? { peer_id: Number(peerId) } : {} }),
  members: (roomId: number) => call<ChatMember[]>(`/chat/rooms/${roomId}/members`),
  messages: (roomId: number, before?: number | string) =>
    call<Page<ChatMessage>>(`/chat/rooms/${roomId}/messages`, { query: { page: 1, limit: 40, before_message_id: before } }),
  send: (roomId: number, text: string, replyTo?: number) =>
    call<ChatMessage>(`/chat/rooms/${roomId}/messages`, { method: 'POST', json: { text, message_type: 'text', ...(replyTo ? { reply_to_id: replyTo } : {}) } }),
  upload: (roomId: number, form: FormData) => call<ChatMessage>(`/chat/rooms/${roomId}/upload`, { method: 'POST', body: form }),
  read: (roomId: number, lastId: number) => call(`/chat/rooms/${roomId}/read`, { method: 'POST', json: { last_message_id: lastId } }).catch(() => {}),
  react: (messageId: number | string, emoji: string) =>
    call<{ roomId: number; messageId: number; reactions: Reaction[] }>(`/chat/messages/${messageId}/react`, { method: 'POST', json: { emoji } }),
  reads: (messageId: number | string) => call<ReadReceipt[]>(`/chat/messages/${messageId}/reads`),
  edit: (messageId: number | string, text: string) => call<ChatMessage>(`/chat/messages/${messageId}`, { method: 'PATCH', json: { text } }),
  remove: (messageId: number | string) =>
    call<{ roomId: number; messageId: number; deleted_at: string; deleted_by_name: string }>(`/chat/messages/${messageId}`, { method: 'DELETE' }),
  history: (messageId: number | string) => call<{ text: string | null; at: string; current?: boolean }[]>(`/chat/messages/${messageId}/history`),
  info: (roomId: number) => call<RoomInfo>(`/chat/rooms/${roomId}/info`),
  pin: (roomId: number, messageId: number | string | null) =>
    call<{ roomId: number; pinned: Quote | null }>(`/chat/rooms/${roomId}/pin`, { method: 'POST', json: { message_id: messageId ? Number(messageId) : null } }),
  setPhoto: (roomId: number, form: FormData) => call<{ photo: string | null; center_logo: string | null }>(`/chat/rooms/${roomId}/photo`, { method: 'POST', body: form }),
  clearPhoto: (roomId: number) => call<{ photo: string | null; center_logo: string | null }>(`/chat/rooms/${roomId}/photo`, { method: 'DELETE' }),
  media: (roomId: number, type: 'image' | 'file') => call<ChatMessage[]>(`/chat/rooms/${roomId}/media`, { query: { type } }),
};

/** The group's picture: its own photo, else the education center's logo. */
export const roomPhoto = (r?: { photo?: string | null; center_logo?: string | null } | null) => chatFileUrl(r?.photo || r?.center_logo || null) || undefined;

export function chatFileUrl(path: string | null | undefined): string {
  if (!path) return '';
  if (/^(https?:|blob:|data:)/.test(path)) return path;
  return `${API_URL.replace(/\/$/, '')}/${path.replace(/^\/+/, '')}`;
}

/** Message ids come from a BIGINT column, so the server sends them as strings. */
export function msgId(id: number | string | null | undefined): number {
  if (typeof id === 'number') return id;
  return id && /^\d+$/.test(id) ? Number(id) : NaN;
}

export const sameUser = (aId: unknown, aType: unknown, bId: unknown, bType: unknown) => String(aId) === String(bId) && aType === bType;

/** "onlayn" / "5 daqiqa oldin onlayn edi" / "bugun 14:05 da onlayn edi" … */
export function lastSeenLabel(m: { isOnline?: boolean; lastSeen?: string | null }): string {
  if (m.isOnline) return t('onlayn');
  if (!m.lastSeen) return t('yaqinda kirmagan');
  const d = new Date(m.lastSeen);
  const now = new Date();
  const mins = Math.round((now.getTime() - d.getTime()) / 60000);
  if (mins < 1) return t('hozirgina onlayn edi');
  if (mins < 60) return t('{n} daqiqa oldin onlayn edi', { n: mins });
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return t('bugun {n} da onlayn edi', { n: hhmm });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return t('kecha {n} da onlayn edi', { n: hhmm });
  return t('{n} da onlayn edi', { n: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}` });
}

/* ---------------------------------------------------------- shared socket */

let shared: Socket | null = null;
let users = 0;

function acquire(): Socket {
  if (!shared) {
    shared = io(`${API_URL}/chat`, {
      // A function: reconnects pick up a refreshed token.
      auth: (cb) => cb({ token: (typeof window !== 'undefined' && localStorage.getItem('token')) || '' }),
      transports: ['websocket'],
      reconnectionDelay: 1500,
      reconnectionDelayMax: 8000,
    });
  }
  users++;
  return shared;
}

function release() {
  users = Math.max(0, users - 1);
  if (users === 0 && shared) {
    shared.disconnect();
    shared = null;
  }
}

/* ------------------------------------------------------------------ inbox */

/** The chat list and the badge: refetches when the server says something changed for this user. */
export function useInbox(enabled = true) {
  const [data, setData] = useState<{ groups: InboxItem[]; directs: InboxItem[] } | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await chatApi.inbox());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Chatlarni yuklab bo‘lmadi'));
    } finally {
      setLoading(false);
    }
  }, []);

  const soon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(load, 350);
  }, [load]);

  useEffect(() => {
    if (!enabled) return;
    timer.current = setTimeout(load, 0);
    const socket = acquire();
    socket.on('inbox_changed', soon);
    socket.on('connect', soon);
    const vis = () => document.visibilityState === 'visible' && soon();
    document.addEventListener('visibilitychange', vis);
    // Without a socket, a slow poll keeps the badges honest.
    const poll = setInterval(() => !socket.connected && load(), 20000);
    return () => {
      socket.off('inbox_changed', soon);
      socket.off('connect', soon);
      document.removeEventListener('visibilitychange', vis);
      clearInterval(poll);
      if (timer.current) clearTimeout(timer.current);
      release();
    };
  }, [enabled, load, soon]);

  const total = (data?.groups ?? []).concat(data?.directs ?? []).reduce((s, r) => s + (r.unread || 0), 0);
  return { data, loading, error, reload: load, total };
}

/* ------------------------------------------------------------------- room */

const byTime = (a: ChatMessage, b: ChatMessage) => {
  const ta = new Date(a.created_at).getTime();
  const tb = new Date(b.created_at).getTime();
  if (ta !== tb) return ta - tb;
  const ia = msgId(a.id);
  const ib = msgId(b.id);
  if (!Number.isNaN(ia) && !Number.isNaN(ib)) return ia - ib;
  return String(a.id).localeCompare(String(b.id));
};

function merge(list: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const map = new Map(list.map((m) => [String(m.id), m]));
  for (const m of incoming) map.set(String(m.id), { ...map.get(String(m.id)), ...m });
  return [...map.values()].sort(byTime);
}

function dropFirstPending(list: ChatMessage[], real: ChatMessage): ChatMessage[] {
  const i = list.findIndex((m) => m.pending && m.message_type === real.message_type && (m.text ?? '') === (real.text ?? ''));
  return i === -1 ? list : [...list.slice(0, i), ...list.slice(i + 1)];
}

export function useRoom(roomId: number, me: { id: string; type: string; name: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [older, setOlder] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [live, setLive] = useState(false);
  const [typers, setTypers] = useState<Record<string, { at: number; name: string }>>({});
  const [members, setMembers] = useState<ChatMember[]>([]);
  const [info, setInfo] = useState<RoomInfo | null>(null);
  // Socket handlers read this, not `info`, so they never act on a stale copy.
  const staffRef = useRef(false);
  const lastRead = useRef(0);
  const socketRef = useRef<Socket | null>(null);
  const isMe = useCallback((id: unknown, type: unknown) => sameUser(id, type, me.id, me.type), [me.id, me.type]);

  const markRead = useCallback(
    (list: ChatMessage[]) => {
      let last = 0;
      for (const m of list) {
        const n = msgId(m.id);
        if (!m.pending && !Number.isNaN(n) && n > last) last = n;
      }
      if (last > lastRead.current) {
        lastRead.current = last;
        chatApi.read(roomId, last);
      }
    },
    [roomId],
  );

  const fetchLatest = useCallback(async () => {
    const page = await chatApi.messages(roomId);
    setMessages((cur) => merge(cur, page.data ?? []));
    markRead(page.data ?? []);
  }, [roomId, markRead]);

  const loadMembers = useCallback(() => {
    chatApi.members(roomId).then(setMembers).catch(() => {});
    chatApi
      .info(roomId)
      .then((i) => {
        staffRef.current = !!i.can_manage;
        setInfo(i);
      })
      .catch(() => {});
  }, [roomId]);

  useEffect(() => {
    let alive = true;
    lastRead.current = 0;
    setLoading(true);
    setMessages([]);
    setInfo(null);
    setMembers([]);
    setError(null);
    chatApi
      .messages(roomId)
      .then((page) => {
        if (!alive) return;
        const list = (page.data ?? []).sort(byTime);
        setMessages(list);
        setOlder((page.pagination?.total ?? 0) > list.length);
        setLoading(false);
        markRead(list);
      })
      .catch((e) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : t('Xabarlarni yuklab bo‘lmadi'));
        setLoading(false);
      });
    loadMembers();
    return () => {
      alive = false;
    };
  }, [roomId, markRead, loadMembers]);

  // Live updates over Socket.IO; polling while the socket is down.
  useEffect(() => {
    const socket = acquire();
    socketRef.current = socket;
    let first = true;
    const join = () => {
      setLive(true);
      socket.emit('join_room', { roomId });
      if (!first) fetchLatest().catch(() => {});
      first = false;
    };
    const dropTyper = (who: string) =>
      setTypers((cur) => {
        if (!(who in cur)) return cur;
        const rest = { ...cur };
        delete rest[who];
        return rest;
      });
    const onMessage = (m: ChatMessage) => {
      if (Number(m.room_id) !== roomId) return;
      const mine = isMe(m.sender_id, m.sender_type);
      setMessages((cur) => {
        const known = cur.some((x) => String(x.id) === String(m.id));
        return merge(mine && !known ? dropFirstPending(cur, m) : cur, [m]);
      });
      if (!mine) markRead([m]);
      dropTyper(`${m.sender_type}-${m.sender_id}`);
    };
    const onTyping = (e: { roomId: number; userId: number; userType: string; userName: string; isTyping: boolean }) => {
      if (Number(e.roomId) !== roomId || isMe(e.userId, e.userType)) return;
      const who = `${e.userType}-${e.userId}`;
      if (e.isTyping) setTypers((cur) => ({ ...cur, [who]: { at: Date.now(), name: e.userName } }));
      else dropTyper(who);
    };
    const onRoomUsers = (e: { roomId: number; members: ChatMember[] }) => {
      if (Number(e.roomId) === roomId && e.members?.length) setMembers(e.members);
    };
    const presence = (on: boolean) => (e: { userId: number | string; userType: string; offlineAt?: string }) =>
      setMembers((cur) =>
        cur.map((m) => (sameUser(m.userId, m.userType, e.userId, e.userType) ? { ...m, isOnline: on, lastSeen: on ? null : e.offlineAt ?? new Date().toISOString() } : m)),
      );
    const onOnline = presence(true);
    const onOffline = presence(false);
    const onRead = (e: { roomId: number; userId: number | string; userType: string; lastMessageId: number }) => {
      if (Number(e.roomId) !== roomId || isMe(e.userId, e.userType)) return;
      setMessages((cur) => cur.map((m) => (isMe(m.sender_id, m.sender_type) && msgId(m.id) <= Number(e.lastMessageId) && !m.read_count ? { ...m, read_count: 1 } : m)));
    };
    const onReaction = (e: { roomId: number; messageId: number; reactions: Reaction[] }) => {
      if (Number(e.roomId) !== roomId) return;
      setMessages((cur) => cur.map((m) => (msgId(m.id) === Number(e.messageId) ? { ...m, reactions: e.reactions } : m)));
    };
    const onUpdated = (m: ChatMessage) => {
      if (Number(m.room_id) !== roomId) return;
      setMessages((cur) => cur.map((x) => (String(x.id) === String(m.id) ? { ...x, ...m } : x)));
    };
    const onDeleted = (e: { roomId: number; messageId: number; deleted_at: string; deleted_by_name: string }) => {
      if (Number(e.roomId) !== roomId) return;
      // Teachers keep it, marked; everyone else just stops seeing it.
      setMessages((list) =>
        staffRef.current
          ? list.map((x) => (msgId(x.id) === Number(e.messageId) ? { ...x, deleted_at: e.deleted_at, deleted_by_name: e.deleted_by_name } : x))
          : list.filter((x) => msgId(x.id) !== Number(e.messageId)),
      );
    };
    const onRoom = (e: { roomId: number; pinned?: Quote | null; photo?: string | null }) => {
      if (Number(e.roomId) !== roomId) return;
      setInfo((cur) => (cur ? { ...cur, ...('pinned' in e ? { pinned: e.pinned ?? null } : {}), ...('photo' in e ? { photo: e.photo ?? null } : {}) } : cur));
    };
    const down = () => setLive(false);

    if (socket.connected) join();
    socket.on('connect', join);
    socket.on('disconnect', down);
    socket.on('connect_error', down);
    socket.on('new_message', onMessage);
    socket.on('typing', onTyping);
    socket.on('room_users_online', onRoomUsers);
    socket.on('user_online', onOnline);
    socket.on('user_offline', onOffline);
    socket.on('message_read', onRead);
    socket.on('reaction_updated', onReaction);
    socket.on('message_updated', onUpdated);
    socket.on('message_deleted', onDeleted);
    socket.on('room_updated', onRoom);
    return () => {
      socket.emit('leave_room', { roomId });
      socket.off('connect', join);
      socket.off('disconnect', down);
      socket.off('connect_error', down);
      socket.off('new_message', onMessage);
      socket.off('typing', onTyping);
      socket.off('room_users_online', onRoomUsers);
      socket.off('user_online', onOnline);
      socket.off('user_offline', onOffline);
      socket.off('message_read', onRead);
      socket.off('reaction_updated', onReaction);
      socket.off('message_updated', onUpdated);
      socket.off('message_deleted', onDeleted);
      socket.off('room_updated', onRoom);
      socketRef.current = null;
      release();
    };
  }, [roomId, isMe, fetchLatest, markRead]);

  useEffect(() => {
    if (live) return;
    const iv = setInterval(() => fetchLatest().catch(() => {}), 6000);
    return () => clearInterval(iv);
  }, [live, fetchLatest]);

  // A typing flag fades on its own if the "stopped" event never comes.
  useEffect(() => {
    if (!Object.keys(typers).length) return;
    const tm = setTimeout(() => {
      const now = Date.now();
      setTypers((cur) => Object.fromEntries(Object.entries(cur).filter(([, v]) => now - v.at < 5000)));
    }, 5200);
    return () => clearTimeout(tm);
  }, [typers]);

  const typing = Object.entries(typers).map(([who, v]) => {
    if (v.name) return v.name.split(' ')[0];
    const known = [...messages].reverse().find((m) => `${m.sender_type}-${m.sender_id}` === who);
    if (known?.sender_name) return known.sender_name.split(' ')[0];
    return who.startsWith('teacher-') ? t('Ustoz') : t('Kimdir');
  });

  const loadOlder = useCallback(async () => {
    if (!older || loadingOlder) return;
    const first = messages.find((m) => !Number.isNaN(msgId(m.id)));
    if (!first) return;
    setLoadingOlder(true);
    try {
      const page = await chatApi.messages(roomId, first.id);
      const list = page.data ?? [];
      setMessages((cur) => merge(cur, list));
      if (list.length < 40) setOlder(false);
    } catch {
      // a scroll later tries again
    } finally {
      setLoadingOlder(false);
    }
  }, [older, loadingOlder, messages, roomId]);

  const quoteOf = (m?: ChatMessage | null): Quote | null =>
    m ? { id: m.id, sender_id: m.sender_id, sender_type: m.sender_type, sender_name: m.sender_name, message_type: m.message_type, text: m.text, file_url: m.file_url, file_name: m.file_name } : null;

  const optimistic = (patch: Partial<ChatMessage>): ChatMessage => ({
    id: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    room_id: roomId,
    sender_id: me.id,
    sender_type: me.type as ChatMessage['sender_type'],
    sender_name: me.name,
    message_type: 'text',
    text: null,
    file_url: null,
    file_name: null,
    file_size: null,
    created_at: new Date().toISOString(),
    reactions: [],
    read_count: 0,
    pending: true,
    ...patch,
  });

  const settle = (tmpId: string | number, real: ChatMessage | null) => {
    setMessages((cur) => {
      if (!real) return cur.map((m) => (m.id === tmpId ? { ...m, failed: true, pending: false } : m));
      return merge(cur.filter((m) => m.id !== tmpId), [real]);
    });
  };

  const sendText = useCallback(
    async (text: string, replyTo?: ChatMessage | null) => {
      const body = text.trim();
      if (!body) return;
      const replyId = replyTo && !Number.isNaN(msgId(replyTo.id)) ? msgId(replyTo.id) : undefined;
      const tmp = optimistic({ text: body, reply_to_id: replyId ?? null, reply_to: quoteOf(replyTo) });
      setMessages((cur) => [...cur, tmp]);
      const socket = socketRef.current;
      if (socket?.connected) {
        // The gateway answers with the saved message; its `new_message` echo is de-duplicated by id.
        const tm = setTimeout(() => settle(tmp.id, null), 12000);
        socket.emit('send_message', { roomId, text: body, message_type: 'text', reply_to_id: replyId }, (saved: ChatMessage) => {
          clearTimeout(tm);
          settle(tmp.id, saved?.id ? saved : null);
        });
        return;
      }
      try {
        settle(tmp.id, await chatApi.send(roomId, body, replyId));
      } catch {
        settle(tmp.id, null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roomId, me.id, me.type, me.name],
  );

  const sendImage = useCallback(
    async (file: File, caption?: string, replyTo?: ChatMessage | null) => {
      const replyId = replyTo && !Number.isNaN(msgId(replyTo.id)) ? msgId(replyTo.id) : undefined;
      const preview = URL.createObjectURL(file);
      const isImg = file.type.startsWith('image/');
      const tmp = optimistic({
        message_type: isImg ? 'image' : 'file',
        file_url: isImg ? preview : null,
        file_name: file.name,
        file_size: file.size,
        text: caption?.trim() || null,
        reply_to: quoteOf(replyTo),
      });
      setMessages((cur) => [...cur, tmp]);
      try {
        const form = new FormData();
        form.append('file', file, file.name);
        if (caption?.trim()) form.append('text', caption.trim());
        if (replyId) form.append('reply_to_id', String(replyId));
        settle(tmp.id, await chatApi.upload(roomId, form));
      } catch {
        settle(tmp.id, null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roomId, me.id, me.type, me.name],
  );

  const retry = useCallback(
    (m: ChatMessage) => {
      setMessages((cur) => cur.filter((x) => x.id !== m.id));
      if (m.message_type === 'text' && m.text) sendText(m.text, m.reply_to ? ({ ...m.reply_to } as unknown as ChatMessage) : null);
    },
    [sendText],
  );

  /** Telegram rules: one reaction per person; the same one again takes it back. Shown at once, then confirmed. */
  const react = useCallback(
    async (m: ChatMessage, emoji: string) => {
      if (Number.isNaN(msgId(m.id))) return;
      const toggle = (list: Reaction[] = []) => {
        const mine = list.find((r) => sameUser(r.user_id, r.user_type, me.id, me.type));
        const others = list.filter((r) => r !== mine);
        return mine?.emoji === emoji ? others : [...others, { emoji, user_id: me.id, user_type: me.type, user_name: me.name }];
      };
      setMessages((cur) => cur.map((x) => (x.id === m.id ? { ...x, reactions: toggle(x.reactions) } : x)));
      try {
        const res = await chatApi.react(m.id, emoji);
        setMessages((cur) => cur.map((x) => (x.id === m.id ? { ...x, reactions: res.reactions } : x)));
      } catch {
        setMessages((cur) => cur.map((x) => (x.id === m.id ? { ...x, reactions: m.reactions } : x)));
      }
    },
    [me.id, me.type, me.name],
  );

  const edit = useCallback(async (m: ChatMessage, text: string) => {
    const body = text.trim();
    if (!body || body === (m.text ?? '')) return;
    setMessages((cur) => cur.map((x) => (x.id === m.id ? { ...x, text: body, edited_at: new Date().toISOString() } : x)));
    try {
      const saved = await chatApi.edit(m.id, body);
      setMessages((cur) => cur.map((x) => (x.id === m.id ? { ...x, ...saved } : x)));
    } catch {
      setMessages((cur) => cur.map((x) => (x.id === m.id ? m : x)));
      throw new Error(t('O‘zgartirib bo‘lmadi'));
    }
  }, []);

  const remove = useCallback(
    async (m: ChatMessage) => {
      const res = await chatApi.remove(m.id);
      setMessages((cur) => (staffRef.current ? cur.map((x) => (x.id === m.id ? { ...x, deleted_at: res.deleted_at, deleted_by_name: res.deleted_by_name } : x)) : cur.filter((x) => x.id !== m.id)));
      if (info?.pinned && String(info.pinned.id) === String(m.id)) setInfo((cur) => (cur ? { ...cur, pinned: null } : cur));
    },
    [info],
  );

  const pin = useCallback(
    async (m: ChatMessage | null) => {
      const res = await chatApi.pin(roomId, m ? m.id : null);
      setInfo((cur) => (cur ? { ...cur, pinned: res.pinned } : cur));
    },
    [roomId],
  );

  const setTypingState = useCallback((on: boolean) => socketRef.current?.emit('typing', { roomId, isTyping: on }), [roomId]);

  return {
    messages,
    loading,
    error,
    older,
    loadingOlder,
    loadOlder,
    live,
    typing,
    online: members.filter((m) => m.isOnline).length,
    members,
    info,
    edit,
    remove,
    pin,
    sendText,
    sendImage,
    retry,
    react,
    setTypingState,
  };
}
