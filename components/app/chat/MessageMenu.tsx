'use client';
/*
 * Telegram's message menu, as in the app (features/chat/MessageMenu.tsx): the screen blurs, the held
 * message lifts in place, the reactions sit above it and the actions below. It slides up if it
 * would run off the screen.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { t } from '../i18n';
import { Icon, type IconName } from '../Icon';
import { C, type Accent } from '../theme';
import { Bubble, type MsgItem, type Rect } from './Bubble';
import { chatApi, msgId, REACTIONS, sameUser, type ChatMessage, type ReadReceipt } from './data';
import { PersonAvatar, photoOf } from './look';

export type MenuTarget = { item: MsgItem; rect: Rect };

const BAR_H = 50;
const ROW_H = 46;
const GAP = 8;
const EDGE = 10;
const MENU_W = 250;
const CONFIRM_H = 168;
const EMOJI = 40;

type Action = { icon: IconName; label: string; on: () => void; danger?: boolean };

export function MessageMenu({
  target,
  me,
  accent,
  direct,
  staff,
  canPin,
  pinnedId,
  canDirect,
  onClose,
  onReact,
  onReply,
  onCopied,
  onEdit,
  onPin,
  onDelete,
  onPeople,
  onHistory,
  onDirect,
}: {
  target: MenuTarget;
  me: { id: string; type: string };
  accent: Accent;
  direct: boolean;
  /** The group's main or support teacher (or the teacher in a private chat). */
  staff: boolean;
  canPin: boolean;
  pinnedId: string | null;
  canDirect: boolean;
  onClose: () => void;
  onReact: (m: ChatMessage, emoji: string) => void;
  onReply: (m: ChatMessage) => void;
  onCopied: () => void;
  onEdit: (m: ChatMessage) => void;
  onPin: (m: ChatMessage | null) => void;
  onDelete: (m: ChatMessage) => void;
  onPeople: (m: ChatMessage) => void;
  onHistory: (m: ChatMessage) => void;
  onDirect: (m: ChatMessage) => void;
}) {
  const { item, rect } = target;
  const { m, mine } = item;
  const [vp, setVp] = useState({ W: typeof window === 'undefined' ? 400 : window.innerWidth, H: typeof window === 'undefined' ? 800 : window.innerHeight });
  const [confirm, setConfirm] = useState(false);
  const armed = useRef(false);
  const [reads, setReads] = useState<ReadReceipt[] | null>(null);
  const deleted = !!m.deleted_at;
  const canSeeReads = (mine || staff) && !Number.isNaN(msgId(m.id));

  useEffect(() => {
    if (!canSeeReads) return;
    let alive = true;
    chatApi
      .reads(m.id)
      .then((r) => alive && setReads(r))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [m.id, canSeeReads]);

  // Escape closes; the page under the menu does not scroll; a resize closes it (the geometry is stale).
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const size = () => setVp({ W: window.innerWidth, H: window.innerHeight });
    document.addEventListener('keydown', key);
    window.addEventListener('resize', size);
    const o = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', key);
      window.removeEventListener('resize', size);
      document.body.style.overflow = o;
    };
  }, [onClose]);

  const { W, H } = vp;
  const myReaction = (m.reactions ?? []).find((r) => sameUser(r.user_id, r.user_type, me.id, me.type))?.emoji;
  const reactionCount = m.reactions?.length ?? 0;
  const pinned = pinnedId === String(m.id);

  const actions: Action[] = [];
  if (!deleted) actions.push({ icon: 'reply', label: t('Javob berish'), on: () => onReply(m) });
  if (m.text)
    actions.push({
      icon: 'copy',
      label: t('Nusxa olish'),
      on: () => {
        navigator.clipboard?.writeText(m.text ?? '').catch(() => {});
        onCopied();
      },
    });
  if (mine && !deleted && m.message_type === 'text') actions.push({ icon: 'edit', label: t('O‘zgartirish'), on: () => onEdit(m) });
  if (canPin && !deleted) actions.push({ icon: 'pushpin', label: pinned ? t('Mahkamlashni olish') : t('Mahkamlash'), on: () => onPin(pinned ? null : m) });
  if (staff && m.edited_at) actions.push({ icon: 'history', label: t('Tahrir tarixi'), on: () => onHistory(m) });
  if (!mine && canDirect && !deleted) actions.push({ icon: 'message', label: t('Shaxsiy yozish'), on: () => onDirect(m) });
  if ((mine || staff) && !deleted) actions.push({ icon: 'trash', label: t('O‘chirish'), danger: true, on: () => setConfirm(true) });

  const showPeople = canSeeReads || reactionCount > 0;
  const faces = [
    ...(m.reactions ?? []).map((r) => ({ key: `${r.user_type}-${r.user_id}`, name: r.user_name, photo: undefined as string | undefined })),
    ...(reads ?? []).map((r) => ({ key: `${r.user_type}-${r.user_id}`, name: r.name, photo: photoOf(r.user_type, r.photo) })),
  ].filter((x, i, all) => all.findIndex((y) => y.key === x.key) === i);

  // Geometry: the menu's own height is known from its fixed row heights.
  const menuH = confirm ? CONFIRM_H : actions.length * ROW_H + (showPeople ? ROW_H + GAP : 0) + 12;
  const barH = deleted ? 0 : BAR_H + GAP;
  const top0 = EDGE + barH;
  const bottom0 = H - EDGE - menuH - GAP;
  const cloneH = Math.max(60, Math.min(rect.h, bottom0 - top0));
  const top = Math.min(Math.max(rect.y, top0), Math.max(top0, bottom0 - cloneH));

  const bubbleLeft = rect.x + (mine || direct ? 0 : 38);
  const barW = Math.min(W - EDGE * 2, REACTIONS.length * EMOJI + 12);
  const menuW = Math.min(MENU_W, W - EDGE * 2);
  const anchorX = (w: number) => (mine ? Math.max(EDGE, Math.min(W - EDGE - w, rect.x + rect.w - w)) : Math.max(EDGE, Math.min(bubbleLeft, W - EDGE - w)));
  const origin = mine ? 'right' : 'left';

  const studentNote = direct ? t('Ustoz uni baribir ko‘ra oladi.') : t('Guruh ustozlari uni baribir ko‘ra oladi.');
  const staffNote = mine
    ? t('Boshqalardan o‘chadi; ustozlar «O‘chirildi» belgisi bilan ko‘radi.')
    : t('{n}ning xabari o‘quvchilardan o‘chadi; ustozlar uni ko‘rib turadi.', { n: m.sender_name.split(' ')[0] });

  const card: CSSProperties = { boxShadow: '0 10px 30px rgba(10,14,40,0.25)', background: '#fff' };

  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal aria-label={t('Xabar amallari')}>
      <button
        type="button"
        aria-label={t('Menyuni yopish')}
        // Only a press that starts on the backdrop closes it: the finger lifting after the long press
        // that opened the menu lands here too, and must not shut it again.
        onPointerDown={() => (armed.current = true)}
        onClick={() => armed.current && onClose()}
        onContextMenu={(e) => {
          e.preventDefault();
          if (armed.current) onClose();
        }}
        className="app-fade absolute inset-0"
        style={{ background: 'rgba(10,14,40,0.22)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}
      />

      {/* the lifted message */}
      <div
        className="chat-lift pointer-events-none absolute overflow-hidden"
        style={{ top, left: rect.x, width: rect.w, height: cloneH, ['--from' as string]: `${rect.y - top}px`, transformOrigin: origin }}>
        <Bubble item={item} accent={accent} me={me} direct={direct} still />
      </div>

      {!deleted ? (
        <div
          role="toolbar"
          aria-label={t('Reaksiya tanlash')}
          className="chat-zoom absolute flex items-center justify-between rounded-full px-[6px]"
          style={{ ...card, top: top - BAR_H - GAP, left: anchorX(barW), width: barW, height: BAR_H, transformOrigin: `${origin} bottom` }}>
          {REACTIONS.map((e, i) => (
            <button
              key={e}
              type="button"
              autoFocus={i === 0}
              onClick={() => onReact(m, e)}
              className="app-pop flex items-center justify-center rounded-full text-[25px] leading-none transition-transform duration-150 hover:scale-[1.2] active:scale-[1.25]"
              style={{ width: EMOJI - 2, height: EMOJI - 2, animationDelay: `${40 + i * 18}ms`, background: myReaction === e ? accent.soft : undefined }}
              aria-label={`${e} ${t('reaksiya')}${myReaction === e ? `, ${t('tanlangan')}` : ''}`}
              aria-pressed={myReaction === e}>
              {e}
            </button>
          ))}
        </div>
      ) : null}

      <div
        className="chat-zoom absolute overflow-hidden rounded-[16px] py-[6px]"
        style={{ ...card, top: top + cloneH + GAP, left: anchorX(menuW), width: menuW, transformOrigin: `${origin} top` }}>
        {confirm ? (
          <div className="flex flex-col justify-between gap-2 p-4" style={{ height: CONFIRM_H - 12 }}>
            <p className="text-[17px] font-bold" style={{ color: C.ink }}>{t('Xabarni o‘chirasizmi?')}</p>
            <p className="text-[14px] leading-[19px]" style={{ color: C.ink2 }}>{staff ? staffNote : studentNote}</p>
            <div className="flex gap-2">
              <button type="button" autoFocus onClick={() => setConfirm(false)} className="app-tap h-[42px] flex-1 rounded-[12px] text-[15px] font-bold" style={{ background: C.bg, color: C.ink }}>
                {t('Bekor')}
              </button>
              <button type="button" onClick={() => onDelete(m)} className="app-tap h-[42px] flex-1 rounded-[12px] text-[15px] font-bold text-white" style={{ background: C.absent }}>
                {t('O‘chirish')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {showPeople ? (
              <>
                <button type="button" onClick={() => onPeople(m)} className="flex w-full items-center gap-3 px-4 text-left hover:bg-[rgba(14,21,48,0.05)] active:bg-[rgba(14,21,48,0.08)]" style={{ height: ROW_H }} aria-label={t('Kimlar ko‘rgan va reaksiya bosgan')}>
                  <Icon name={canSeeReads ? 'checkAll' : 'heart'} size={19} color={C.ink} />
                  <span className="min-w-0 flex-1 truncate text-[16px] font-medium" style={{ color: C.ink }}>
                    {[reactionCount ? t('{n} reaksiya', { n: reactionCount }) : null, canSeeReads ? (reads ? t('{n} ko‘rgan', { n: reads.length }) : '…') : null].filter(Boolean).join(' · ')}
                  </span>
                  <span className="flex">
                    {faces.slice(0, 3).map((f, i) => (
                      <span key={f.key} className="rounded-full border-[1.5px] border-white" style={{ marginLeft: i ? -8 : 0 }}>
                        <PersonAvatar name={f.name || '?'} uri={f.photo} size={22} />
                      </span>
                    ))}
                  </span>
                </button>
                <div style={{ height: GAP, background: C.bg }} />
              </>
            ) : null}
            {actions.map((a) => (
              <button key={a.label} type="button" onClick={a.on} className="flex w-full items-center gap-3 px-4 text-left hover:bg-[rgba(14,21,48,0.05)] active:bg-[rgba(14,21,48,0.08)]" style={{ height: ROW_H }}>
                <Icon name={a.icon} size={19} color={a.danger ? C.absent : C.ink} />
                <span className="flex-1 text-[16px] font-medium" style={{ color: a.danger ? C.absent : C.ink }}>{a.label}</span>
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
