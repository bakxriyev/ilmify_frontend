'use client';
/*
 * One message, as the app draws it (features/chat/Bubble.tsx): Telegram bubbles with the quote,
 * reactions and ticks. Double-click or swipe left replies; hold (touch), right-click or the hover
 * button opens the message menu; a reaction chip toggles yours, holding it lists who reacted.
 */
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { t } from '../i18n';
import { Icon } from '../Icon';
import { C, type Accent } from '../theme';
import { chatFileUrl, type ChatMessage } from './data';
import { groupReactions, hm, nameColor, PersonAvatar, photoOf, quoteText } from './look';

export type MsgItem = { kind: 'msg'; m: ChatMessage; mine: boolean; head: boolean; tail: boolean };
export type Rect = { x: number; y: number; w: number; h: number };

/** How far left a message must travel before letting go replies to it. */
const REPLY_AT = 56;
const HOLD_MS = 320;

const rectOf = (el: Element | null): Rect => {
  const r = el?.getBoundingClientRect();
  return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : { x: 0, y: 0, w: 0, h: 0 };
};

/**
 * After a touch long press opens something on top, the finger's release still fires a click, which
 * would land on whatever now sits under it (a menu row, the backdrop). Swallow that one click.
 */
function swallowReleaseClick() {
  const swallow = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
  };
  const done = () => setTimeout(() => document.removeEventListener('click', swallow, true), 400);
  document.addEventListener('click', swallow, { capture: true, once: true });
  document.addEventListener('pointerup', done, { capture: true, once: true });
  document.addEventListener('pointercancel', done, { capture: true, once: true });
}

/** Telegram's swipe-to-reply for touch: drag a message left, the arrow fills in, let go past the line. */
function SwipeReply({ enabled, onReply, color, children }: { enabled: boolean; onReply: () => void; color: string; children: ReactNode }) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; id: number; locked: 'x' | 'y' | null } | null>(null);
  const p = Math.min(1, Math.max(0, -x / REPLY_AT));
  return (
    <div
      className="relative"
      style={{ touchAction: 'pan-y' }}
      onPointerDown={(e) => {
        if (!enabled || e.pointerType !== 'touch') return;
        start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, locked: null };
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (!s.locked) {
          if (Math.abs(dy) > 14) s.locked = 'y';
          else if (dx < -12) {
            s.locked = 'x';
            setDragging(true);
          }
        }
        if (s.locked !== 'x') return;
        const raw = Math.min(0, dx);
        const next = raw < -REPLY_AT ? -REPLY_AT + (raw + REPLY_AT) * 0.35 : raw;
        if (next <= -REPLY_AT && x > -REPLY_AT) navigator.vibrate?.(8);
        setX(next);
      }}
      onPointerUp={() => {
        if (start.current?.locked === 'x' && x <= -REPLY_AT) onReply();
        start.current = null;
        setDragging(false);
        setX(0);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDragging(false);
        setX(0);
      }}>
      <span
        aria-hidden
        className="pointer-events-none absolute right-[10px] top-1/2 flex h-[30px] w-[30px] items-center justify-center rounded-full"
        style={{ background: color, marginTop: -15, opacity: p, transform: `scale(${0.5 + p * 0.5})` }}>
        <Icon name="reply" size={15} color="#fff" />
      </span>
      <div style={{ transform: `translateX(${x}px)`, transition: dragging ? 'none' : 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)' }}>{children}</div>
    </div>
  );
}

function Ticks({ m, color }: { m: ChatMessage; color: string }) {
  if (m.pending) return <Icon name="clock" size={12} color={color} />;
  if (m.failed) return null;
  const read = (m.read_count ?? 0) > 0;
  return (
    <span className="inline-flex" aria-label={read ? t('O‘qilgan') : t('Yuborilgan')}>
      <Icon name={read ? 'checkAll' : 'check'} size={14} color={color} weight={700} />
    </span>
  );
}

export function Bubble({
  item,
  accent,
  me,
  direct,
  flash,
  still,
  onImage,
  onRetry,
  onMenu,
  onReply,
  onReact,
  onReactors,
  onQuote,
}: {
  item: MsgItem;
  accent: Accent;
  me: { id: string; type: string };
  direct: boolean;
  flash?: boolean;
  /** A copy drawn above the menu's backdrop: no gestures, no entrance. */
  still?: boolean;
  onImage?: (uri: string) => void;
  onRetry?: (m: ChatMessage) => void;
  onMenu?: (m: ChatMessage, rect: Rect) => void;
  onReply?: (m: ChatMessage) => void;
  onReact?: (m: ChatMessage, emoji: string) => void;
  onReactors?: (m: ChatMessage, emoji: string) => void;
  onQuote?: (id: number | string) => void;
}) {
  const { m, mine, head, tail } = item;
  const lineRef = useRef<HTMLDivElement>(null);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const held = useRef(false);
  const deleted = !!m.deleted_at;
  const live = !still && !m.pending && !m.failed && !deleted;
  const teacher = m.sender_type === 'teacher';
  const photo = photoOf(m.sender_type, m.sender_photo);
  const isImage = m.message_type === 'image' && !!m.file_url;
  const reactions = groupReactions(m, me);
  const overImage = isImage && !m.text && !reactions.length;
  const metaColor = overImage ? '#fff' : mine ? 'rgba(255,255,255,0.85)' : C.ink3;
  const showName = !mine && head && !direct;
  const corner: CSSProperties = mine
    ? { borderBottomRightRadius: tail ? 6 : 18, borderTopRightRadius: head ? 18 : 6 }
    : { borderBottomLeftRadius: tail ? 6 : 18, borderTopLeftRadius: head ? 18 : 6 };

  const openMenu = () => {
    if (still || m.pending || m.failed || !onMenu) return;
    navigator.vibrate?.(10);
    onMenu(m, rectOf(lineRef.current));
  };
  const cancelHold = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  };

  const meta = (
    <span className="inline-flex items-center gap-[3px] whitespace-nowrap">
      {m.edited_at && !deleted ? <span className="text-[11px]" style={{ color: metaColor }}>{t('tahrirlangan')}</span> : null}
      <span className="text-[11px] tabular-nums" style={{ color: metaColor }}>{hm(m.created_at)}</span>
      {mine ? <Ticks m={m} color={metaColor} /> : null}
    </span>
  );

  const q = m.reply_to;
  const body = (
    <div
      ref={lineRef}
      id={still ? undefined : `m-${m.id}`}
      className={still ? 'flex items-end gap-[6px]' : `group/msg flex items-end gap-[6px] ${m.pending ? 'chat-rise' : 'app-fade'}`}
      style={{
        justifyContent: mine ? 'flex-end' : 'flex-start',
        marginTop: still ? 0 : head ? 8 : 2,
        borderRadius: 14,
        background: flash ? 'rgba(255,255,255,0.5)' : 'transparent',
        transition: 'background-color 0.5s ease-out',
      }}>
      {!mine && !direct ? <span className="w-8 shrink-0">{tail ? <PersonAvatar name={m.sender_name || '?'} uri={photo} size={32} /> : null}</span> : null}

      <div className={`relative flex min-w-0 max-w-[80%] flex-col ${mine ? 'items-end' : 'items-start'} md:max-w-[68%]`}>
        <div
          role={still ? undefined : 'group'}
          aria-label={still ? undefined : `${m.sender_name}: ${quoteText(m)}`}
          title={still ? undefined : t('Ikki marta bosing: javob berish. O‘ng tugma: amallar')}
          onDoubleClick={(e) => {
            if (!live || !onReply) return;
            e.preventDefault();
            window.getSelection()?.removeAllRanges();
            onReply(m);
          }}
          onContextMenu={(e) => {
            if (still || !onMenu) return;
            e.preventDefault();
            openMenu();
          }}
          onPointerDown={(e) => {
            if (still || e.pointerType !== 'touch') return;
            held.current = false;
            hold.current = {
              x: e.clientX,
              y: e.clientY,
              timer: setTimeout(() => {
                held.current = true;
                swallowReleaseClick();
                openMenu();
              }, HOLD_MS),
            };
          }}
          onPointerMove={(e) => {
            const h = hold.current;
            if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) cancelHold();
          }}
          onPointerUp={cancelHold}
          onPointerCancel={cancelHold}
          onClickCapture={(e) => {
            // The release after a long press must not also open the image or follow the quote.
            if (held.current) {
              e.stopPropagation();
              e.preventDefault();
              held.current = false;
            }
          }}
          className="chat-bubble relative max-w-full overflow-hidden select-text"
          style={{
            borderRadius: 18,
            padding: isImage ? 3 : '7px 12px',
            background: mine ? accent.tint : '#fff',
            boxShadow: mine ? 'none' : '0 1px 3px rgba(26,35,80,0.12)',
            opacity: m.failed || deleted ? 0.62 : 1,
            WebkitTouchCallout: 'none',
            ...corner,
          }}>
          {deleted ? (
            <div className="mb-[3px] flex items-center gap-1" style={isImage ? { margin: '6px 6px 3px' } : undefined}>
              <Icon name="trash" size={13} color={mine ? '#fff' : C.absent} />
              <span className="truncate text-[12px] font-bold" style={{ color: mine ? '#fff' : C.absent }}>
                {t('O‘chirildi')}
                {m.deleted_by_name ? ` · ${m.deleted_by_name}` : ''}
              </span>
            </div>
          ) : null}

          {showName ? (
            <div className="mb-[2px] flex items-center gap-[6px]" style={isImage ? { padding: '5px 9px 0' } : undefined}>
              <span className="truncate text-[13px] font-bold" style={{ color: nameColor(m.sender_name || '?') }}>{m.sender_name || t('Foydalanuvchi')}</span>
              {teacher ? (
                <span className="shrink-0 rounded-[6px] px-[6px] py-px text-[10px] font-extrabold" style={{ background: accent.soft, color: accent.deep }}>
                  {t('Ustoz')}
                </span>
              ) : null}
            </div>
          ) : null}

          {q ? (
            <button
              type="button"
              disabled={still}
              onClick={() => onQuote?.(q.id)}
              className="mb-1 mt-[2px] flex min-w-[140px] max-w-full items-center gap-[7px] overflow-hidden rounded-[8px] py-1 pr-[10px] text-left"
              style={{ background: mine ? 'rgba(255,255,255,0.18)' : accent.soft, ...(isImage ? { margin: '6px 6px 4px' } : null) }}
              aria-label={t('Javob: {n}. Xabarga o‘tish', { n: q.sender_name })}>
              <span className="w-[3px] self-stretch" style={{ background: mine ? '#fff' : nameColor(q.sender_name || '?') }} />
              {q.message_type === 'image' && q.file_url && !q.deleted ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={chatFileUrl(q.file_url)} alt="" className="h-8 w-8 shrink-0 rounded-[4px] object-cover" />
              ) : null}
              <span className="flex min-w-0 shrink flex-col">
                <span className="truncate text-[13px] font-bold" style={{ color: mine ? '#fff' : nameColor(q.sender_name || '?') }}>{q.sender_name}</span>
                <span className="truncate text-[13px]" style={{ color: mine ? 'rgba(255,255,255,0.9)' : C.ink2, fontStyle: q.deleted ? 'italic' : undefined }}>{quoteText(q)}</span>
              </span>
            </button>
          ) : null}

          {isImage ? (
            <button type="button" disabled={still} onClick={() => onImage?.(chatFileUrl(m.file_url))} className="relative block" aria-label={t('Rasmni ochish')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={chatFileUrl(m.file_url)} alt="" draggable={false} className="block h-[230px] w-[230px] max-w-full rounded-[15px] object-cover" style={{ background: 'rgba(14,21,48,0.06)' }} />
              {overImage ? <span className="absolute bottom-2 right-2 rounded-full px-[7px] py-[2px]" style={{ background: 'rgba(0,0,0,0.38)' }}>{meta}</span> : null}
            </button>
          ) : m.message_type === 'file' ? (
            <a
              href={chatFileUrl(m.file_url) || undefined}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => still && e.preventDefault()}
              className="flex min-w-[180px] items-center gap-2 py-[2px]">
              <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full" style={{ background: mine ? 'rgba(255,255,255,0.22)' : accent.soft }}>
                <Icon name="file" size={18} color={mine ? '#fff' : accent.deep} />
              </span>
              <span className="flex min-w-0 shrink flex-col">
                <span className="truncate text-[16px] font-semibold leading-[21px]" style={{ color: mine ? '#fff' : C.ink }}>{m.file_name ?? t('Fayl')}</span>
                {m.file_size ? <span className="text-[11px] tabular-nums" style={{ color: mine ? 'rgba(255,255,255,0.78)' : C.ink3 }}>{(Number(m.file_size) / 1024 / 1024).toFixed(1)} MB</span> : null}
              </span>
            </a>
          ) : null}

          {m.text ? (
            <div className="flex flex-wrap items-end justify-start gap-x-2" style={isImage ? { padding: '4px 9px' } : undefined}>
              <p className="min-w-0 whitespace-pre-wrap break-words text-[16px] leading-[21px]" style={{ color: mine ? '#fff' : C.ink, overflowWrap: 'anywhere' }}>
                {m.text}
              </p>
              {!reactions.length ? <span className="-mb-px ml-auto">{meta}</span> : null}
            </div>
          ) : null}

          {reactions.length ? (
            <div className="mt-[5px] flex flex-wrap items-center gap-[5px]" style={isImage ? { padding: '0 6px 4px' } : undefined}>
              {reactions.map((r) => (
                <ReactionChip key={r.emoji} r={r} mine={mine} accent={accent} disabled={!live} onPress={() => onReact?.(m, r.emoji)} onLong={() => onReactors?.(m, r.emoji)} />
              ))}
              <span className="-mb-px ml-auto">{meta}</span>
            </div>
          ) : !m.text && !isImage ? (
            <div className="flex justify-end">{meta}</div>
          ) : null}
        </div>

        {live && onMenu ? (
          <button
            type="button"
            onClick={openMenu}
            aria-label={t('Amallar')}
            className={`chat-hover absolute top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 opacity-0 shadow-[0_2px_8px_rgba(26,35,80,0.16)] transition-opacity duration-150 focus-visible:opacity-100 group-hover/msg:opacity-100 ${mine ? '-left-10' : '-right-10'}`}>
            <Icon name="mood" size={18} color={C.ink2} />
          </button>
        ) : null}

        {m.failed ? (
          <button type="button" onClick={() => onRetry?.(m)} className="mt-[3px] rounded-[6px] px-[6px] text-[12px] font-bold" style={{ color: C.absent, background: 'rgba(255,255,255,0.85)' }}>
            {t('Yuborilmadi · qayta urinish')}
          </button>
        ) : null}
      </div>
    </div>
  );

  if (still) return body;
  return (
    <SwipeReply enabled={live && !!onReply} onReply={() => onReply?.(m)} color={accent.tint}>
      {body}
    </SwipeReply>
  );
}

/** Click: add or take back your reaction. Hold or right-click: who reacted and when. */
function ReactionChip({
  r,
  mine,
  accent,
  disabled,
  onPress,
  onLong,
}: {
  r: { emoji: string; count: number; mine: boolean };
  mine: boolean;
  accent: Accent;
  disabled: boolean;
  onPress: () => void;
  onLong: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const long = useRef(false);
  const bg = mine ? (r.mine ? '#fff' : 'rgba(255,255,255,0.2)') : r.mine ? accent.tint : accent.soft;
  const fg = mine ? (r.mine ? accent.tint : '#fff') : r.mine ? '#fff' : accent.deep;
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => {
        e.stopPropagation();
        long.current = false;
        timer.current = setTimeout(() => {
          long.current = true;
          navigator.vibrate?.(10);
          if (e.pointerType === 'touch') swallowReleaseClick();
          onLong();
        }, HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        stop();
        onLong();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (long.current) {
          long.current = false;
          return;
        }
        onPress();
      }}
      className="app-tap flex h-[26px] items-center gap-[3px] rounded-[13px] px-2"
      style={{ background: bg }}
      aria-label={`${r.emoji} ${r.count}${r.mine ? `, ${t('sizniki')}` : ''}`}
      title={t('Bosib turing: kimlar bosganini ko‘rish')}>
      <span key={`${r.emoji}-${r.count}`} className="app-pop text-[14px] leading-none">{r.emoji}</span>
      <span className="text-[13px] font-bold tabular-nums" style={{ color: fg }}>{r.count}</span>
    </button>
  );
}
