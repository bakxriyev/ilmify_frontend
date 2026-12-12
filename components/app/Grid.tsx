'use client';
/*
 * A group's month as a table (the mobile app's features/attendance/Grid.tsx):
 * students down the left (pinned), lesson days across, one coloured mark per cell.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { call } from '@/lib/lms';
import { fileUrl, type MonthlyGrid } from './api';
import { dayKey, dayLabel, todayKey, weekday } from './format';
import { useT } from './i18n';
import { Avatar, Button, Glass, useAccent } from './kit';
import { Sheet } from './learner';
import { C } from './theme';

export interface GridPerson { id: string | number; first_name?: string; last_name?: string; photo?: string | null }
export type CellState = 'present' | 'excused' | 'absent' | 'empty' | 'future' | 'none';
export interface GridLesson { id: string; key: string; start: string | null }
/** Homework result of one lesson: a percent, null = set but not done, -1 = handed in and waiting, undefined = nothing set. */
export type HwValue = number | null | undefined;
export type JournalView = 'att' | 'hw';
/** Below this the homework percent turns red. */
export const HW_PASS = 80;
export interface CellInfo { person: GridPerson; lesson: GridLesson; state: CellState; reason?: string }

/** Name column: wider than the day columns so the photo and name read clearly, still leaving days in view on a phone. */
const NAME_W = 'clamp(180px, 46vw, 228px)';
const COL_W = 46;
const PCT_W = 52;
const ROW_H = 60;
/** One mark's disc: attendance ticks and homework percents share it. */
const DOT = 34;
const HEAD_H = 62;

export function lessonsOf(grid: MonthlyGrid | undefined): GridLesson[] {
  return (grid?.lessons ?? [])
    .map((l) => ({ id: String(l.id), key: dayKey(l.date), start: l.start_time }))
    .sort((a, b) => (a.key === b.key ? String(a.start).localeCompare(String(b.start)) : a.key.localeCompare(b.key)));
}

export function cellState(grid: MonthlyGrid | undefined, lesson: GridLesson, personId: string, left?: string | null): { state: CellState; reason?: string } {
  const marks = !grid || Array.isArray(grid.attendance) ? {} : grid.attendance;
  const rec = marks[lesson.id]?.[personId];
  if (rec) return rec.is_present ? { state: 'present' } : rec.reason ? { state: 'excused', reason: rec.reason } : { state: 'absent' };
  const join = grid?.student_join_dates?.[personId] || '';
  if (join && lesson.key < join.slice(0, 10)) return { state: 'none' };
  if (left && lesson.key >= dayKey(left)) return { state: 'none' };
  return lesson.key > todayKey() ? { state: 'future' } : { state: 'empty' };
}

const LABEL: Record<CellState, string> = {
  present: 'Keldi',
  excused: 'Sababli kelmadi',
  absent: 'Kelmadi',
  empty: 'Belgilanmagan',
  future: 'Dars hali bo‘lmagan',
  none: 'Guruhda emas edi',
};

export function AttendanceGrid({ grid, people, meId, leftDates, onCell, onLesson, lessonStatus, meLabel = 'Siz', view = 'att', hw, hwAvg, units }: {
  grid: MonthlyGrid | undefined;
  people: GridPerson[];
  meId?: string | number;
  leftDates?: Record<string, string | null | undefined>;
  onCell?: (c: CellInfo) => void;
  onLesson?: (l: GridLesson) => void;
  lessonStatus?: Record<string, 'marked' | 'partial' | 'unmarked'>;
  meLabel?: string | null;
  /** 'hw' swaps each tick for that lesson's homework percent (same days, same rows). */
  view?: JournalView;
  /** person id → lesson id → homework result. */
  hw?: Record<string, Record<string, HwValue>>;
  /** person id → homework average of the month (the last column in 'hw'). */
  hwAvg?: Record<string, number | null | undefined>;
  /** lesson id → unit code ("4.1"), shown under the day. */
  units?: Record<string, string>;
}) {
  const hasUnits = !!units && Object.keys(units).length > 0;
  const headH = hasUnits ? HEAD_H + 16 : HEAD_H;
  const hwMode = view === 'hw';
  const t = useT();
  const a = useAccent();
  const lessons = useMemo(() => lessonsOf(grid), [grid]);
  const today = todayKey();
  const [picked, setPicked] = useState<CellInfo | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => {
    const me = meId === undefined ? null : String(meId);
    const sorted = [...people].sort((x, y) => {
      if (me && String(x.id) === me) return -1;
      if (me && String(y.id) === me) return 1;
      return `${x.first_name} ${x.last_name}`.localeCompare(`${y.first_name} ${y.last_name}`);
    });
    return sorted.map((p) => {
      const pid = String(p.id);
      const cells = lessons.map((l) => cellState(grid, l, pid, leftDates?.[pid]));
      const present = cells.filter((c) => c.state === 'present').length;
      const counted = cells.filter((c) => c.state === 'present' || c.state === 'absent' || c.state === 'excused').length;
      const avg = hwAvg?.[pid];
      return { p, pid, cells, pct: counted ? Math.round((present / counted) * 100) : null, hwPct: avg === null || avg === undefined ? null : Math.round(avg) };
    });
  }, [people, lessons, grid, meId, leftDates, hwAvg]);

  // Open on today's column (or the last lesson of a past month). Homework opens on the latest lesson
  // that has a result, so the percents are in view instead of the empty days ahead.
  const focus = useMemo(() => {
    if (hwMode && hw) {
      for (let j = lessons.length - 1; j >= 0; j--) {
        const id = lessons[j].id;
        if (Object.values(hw).some((m) => m?.[id] !== undefined)) return Math.max(0, j - 1);
      }
    }
    const i = lessons.findIndex((l) => l.key >= today);
    return i === -1 ? lessons.length - 1 : i;
  }, [lessons, today, hwMode, hw]);
  useEffect(() => {
    scroller.current?.scrollTo({ left: Math.max(0, (focus - 1) * COL_W), behavior: 'smooth' });
  }, [focus, lessons.length]);

  if (!lessons.length) return null;

  const tap = (info: CellInfo) => {
    if (onCell && info.state !== 'none' && info.state !== 'future') return onCell(info);
    setPicked((cur) => (cur && cur.person.id === info.person.id && cur.lesson.id === info.lesson.id ? null : info));
  };

  return (
    <div className="flex flex-col gap-3">
      <Glass strong className="overflow-hidden">
        <div className="flex">
          <div className="shrink-0 border-r-2 bg-white/55" style={{ width: NAME_W, borderColor: C.line }}>
            <div className="flex flex-col justify-center gap-1 border-b-2 pl-3" style={{ height: headH, borderColor: C.line }}>
              <span className="text-[11px] font-semibold tracking-[0.2px]" style={{ color: C.ink3 }}>{t('O‘QUVCHI')}</span>
              <span className="text-[13px] font-medium" style={{ color: C.ink }}>{t('{n} ta', { n: people.length })}</span>
            </div>
            {rows.map((r, i) => {
              const mine = meId !== undefined && r.pid === String(meId);
              return (
                <div key={r.pid} className="flex items-center gap-2 pl-1.5 pr-2" style={{ height: ROW_H, background: mine ? a.soft : i % 2 ? 'rgba(14,21,48,0.025)' : undefined }}>
                  <span className="w-[18px] shrink-0 text-right text-[11px] font-bold tabular-nums" style={{ color: C.ink3 }}>{i + 1}</span>
                  <Avatar src={fileUrl(r.p.photo, 'students')} person={r.p} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold leading-[19px]" style={{ color: mine ? a.deep : C.ink }}>{r.p.first_name}</span>
                    <span className="block truncate text-[12.5px] leading-4" style={{ color: C.ink3 }}>{mine && meLabel ? t(meLabel) : r.p.last_name}</span>
                  </span>
                </div>
              );
            })}
          </div>

          <div ref={scroller} className="app-noscroll min-w-0 flex-1 overflow-x-auto">
            <div className="w-max">
              <div className="flex" style={{ height: headH }}>
                {lessons.map((l) => {
                  const isToday = l.key === today;
                  const st = lessonStatus?.[l.id];
                  const head = (
                    <span className="flex h-full flex-col items-center justify-center gap-1 border-b-2" style={{ width: COL_W, borderColor: C.line }}>
                      <span className="flex w-[38px] flex-col items-center rounded-xl py-1" style={isToday ? { background: a.tint } : undefined}>
                        <span className="text-[16px] font-extrabold leading-[19px] tabular-nums" style={{ color: isToday ? '#fff' : l.key > today ? C.ink3 : C.ink }}>{Number(l.key.slice(8, 10))}</span>
                        <span className="text-[10px] font-semibold leading-3" style={{ color: isToday ? 'rgba(255,255,255,0.85)' : C.ink3 }}>{weekday(l.key, true)}</span>
                      </span>
                      {hasUnits ? <span className="max-w-[42px] truncate text-[10px] font-bold leading-3" style={{ color: C.ink2 }}>{units?.[l.id] || '\u00a0'}</span> : null}
                      {st ? <span className="h-[5px] w-[5px] rounded-full" style={{ background: st === 'marked' ? C.present : st === 'partial' ? C.warn : 'transparent' }} /> : null}
                    </span>
                  );
                  return onLesson && l.key <= today ? (
                    <button key={l.id} type="button" onClick={() => onLesson(l)} aria-label={t('{d}, davomat belgilash', { d: dayLabel(l.key) })} className="transition-opacity hover:opacity-75">
                      {head}
                    </button>
                  ) : (
                    <span key={l.id}>{head}</span>
                  );
                })}
                <span className="flex items-center justify-center border-b-2 text-[11px] font-semibold" style={{ width: PCT_W, color: C.ink3, borderColor: C.line }}>{hwMode ? t('Uy ishi') : '%'}</span>
              </div>
              {rows.map((r, i) => {
                const mine = meId !== undefined && r.pid === String(meId);
                return (
                  <div key={r.pid} className="flex" style={{ height: ROW_H, background: mine ? a.soft : i % 2 ? 'rgba(14,21,48,0.025)' : undefined }}>
                    {r.cells.map((c, j) => {
                      const lesson = lessons[j];
                      const on = !!picked && picked.person.id === r.p.id && picked.lesson.id === lesson.id;
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          disabled={c.state === 'none'}
                          onClick={() => tap({ person: r.p, lesson, state: c.state, reason: c.reason })}
                          aria-label={`${r.p.first_name} ${r.p.last_name ?? ''}, ${dayLabel(lesson.key)}: ${t(LABEL[c.state])}`}
                          className="flex items-center justify-center transition-transform active:scale-90"
                          style={{ width: COL_W, height: ROW_H, background: lesson.key === today ? `${a.tint}0D` : undefined }}>
                          {hwMode ? <HwMark v={c.state === 'none' ? undefined : hw?.[r.pid]?.[lesson.id]} future={c.state === 'future' || c.state === 'none'} /> : <Mark state={c.state} ring={on} editable={!!onCell} />}
                        </button>
                      );
                    })}
                    {hwMode ? (
                      <span className="flex items-center justify-center text-[13px] font-extrabold tabular-nums" style={{ width: PCT_W, color: r.hwPct === null ? C.ink3 : r.hwPct >= HW_PASS ? C.present : C.absent }}>
                        {r.hwPct === null ? '—' : r.hwPct}
                      </span>
                    ) : (
                      <span className="flex items-center justify-center text-[13px] font-extrabold tabular-nums" style={{ width: PCT_W, color: r.pct === null ? C.ink3 : r.pct >= 80 ? C.present : r.pct >= 50 ? C.warn : C.absent }}>
                        {r.pct === null ? '—' : r.pct}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Glass>

      {picked && !hwMode ? (
        <Glass radius={18} className="app-in flex items-center gap-3 px-4 py-3">
          <Mark state={picked.state} />
          <p className="flex-1 text-[13px] font-medium" style={{ color: C.ink }}>
            <b>{`${picked.person.first_name} ${picked.person.last_name ?? ''}`.trim()}</b>
            {` · ${dayLabel(picked.lesson.key)}: ${t(LABEL[picked.state])}`}
            {picked.reason ? ` — ${picked.reason}` : ''}
          </p>
        </Glass>
      ) : null}

      {hwMode ? (
        <div className="flex flex-wrap gap-4 px-1">
          <span className="flex items-center gap-1.5 text-[13px] font-medium" style={{ color: C.ink3 }}><HwMark v={90} size={22} />{t('{n}% va undan yuqori', { n: HW_PASS })}</span>
          <span className="flex items-center gap-1.5 text-[13px] font-medium" style={{ color: C.ink3 }}><HwMark v={50} size={22} />{t('{n}% dan past', { n: HW_PASS })}</span>
          <span className="flex items-center gap-1.5 text-[13px] font-medium" style={{ color: C.ink3 }}><HwMark v={-1} size={22} />{t('tekshirilmoqda')}</span>
        </div>
      ) : (
      <div className="flex flex-wrap gap-4 px-1">
        {(['present', 'excused', 'absent', 'empty'] as CellState[]).map((s) => (
          <span key={s} className="flex items-center gap-1.5 text-[13px] font-medium" style={{ color: C.ink3 }}>
            <Mark state={s} size={18} />
            {t(s === 'excused' ? 'Sababli' : LABEL[s])}
          </span>
        ))}
      </div>
      )}
    </div>
  );
}

/**
 * One homework result, drawn exactly like an attendance mark: the same solid disc, with the percent
 * in white where the tick would be. Green from 80, red below (0 when it was not done), blue "?" while it waits.
 */
export function HwMark({ v, future, size = DOT }: { v: HwValue; future?: boolean; size?: number }) {
  if (v === undefined) return future ? <span className="h-2 w-2 rounded-full" style={{ background: 'rgba(14,21,48,0.12)' }} /> : <span className="h-0.5 w-2 rounded" style={{ background: 'rgba(14,21,48,0.25)' }} />;
  const n = v === null ? 0 : Math.round(v);
  const label = v === -1 ? '?' : String(n);
  const bg = v === -1 ? '#2F7FD6' : n >= HW_PASS ? C.present : C.absent;
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-extrabold tabular-nums leading-none text-white"
      style={{ width: size, height: size, background: bg, fontSize: Math.round(size * (label.length > 2 ? 0.4 : 0.46)), letterSpacing: -0.4 }}>
      {label}
    </span>
  );
}

/** The ✓ / % switch in the journal's corner: ticks for attendance, numbers for homework. */
export function JournalSwitch({ value, onChange }: { value: JournalView; onChange: (v: JournalView) => void }) {
  const t = useT();
  const items: { key: JournalView; label: string; a11y: string }[] = [
    { key: 'hw', label: '%', a11y: t('Uy ishi foizi') },
    { key: 'att', label: '✓', a11y: t('Davomat') },
  ];
  return (
    <div role="tablist" className="flex gap-0.5 rounded-full p-[3px]" style={{ background: 'rgba(14,21,48,0.06)' }}>
      {items.map((it) => {
        const on = value === it.key;
        return (
          <button
            key={it.key}
            type="button"
            role="tab"
            aria-selected={on}
            aria-label={it.a11y}
            onClick={() => onChange(it.key)}
            className="flex h-[30px] w-[34px] items-center justify-center rounded-full text-[14px] font-extrabold transition-[background-color,color,transform] duration-150 active:scale-90"
            style={{ background: on ? (it.key === 'att' ? C.present : C.ink) : 'transparent', color: on ? '#fff' : C.ink3 }}>
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

const TONE = { present: C.present, excused: C.warn, absent: C.absent } as const;

export function Mark({ state, ring, editable, size = DOT }: { state: CellState; ring?: boolean; editable?: boolean; size?: number }) {
  const a = useAccent();
  const ringStyle: React.CSSProperties = ring ? { boxShadow: `0 0 0 2px #fff, 0 0 0 4px ${a.tint}` } : {};
  if (state === 'present' || state === 'excused' || state === 'absent') {
    return (
      <span className="flex items-center justify-center rounded-full" style={{ width: size, height: size, background: TONE[state], ...ringStyle }}>
        <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} fill="none" stroke="#fff" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
          {state === 'present' ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M7 7l10 10M17 7L7 17" />}
        </svg>
      </span>
    );
  }
  if (state === 'empty') {
    return (
      <span className="flex items-center justify-center rounded-full border-[1.5px] border-dashed bg-white/60" style={{ width: size, height: size, borderColor: editable ? a.tint : 'rgba(14,21,48,0.18)', ...ringStyle }}>
        {editable ? (
          <svg viewBox="0 0 10 10" width={10} height={10} stroke={a.tint} strokeWidth={2} strokeLinecap="round"><path d="M5 1v8M1 5h8" /></svg>
        ) : (
          <span className="h-0.5 w-2 rounded-full bg-[rgba(14,21,48,0.25)]" />
        )}
      </span>
    );
  }
  if (state === 'future') return <span className="h-2 w-2 rounded-full bg-[rgba(14,21,48,0.12)]" />;
  return null;
}

export interface CellSaved { lessonId: string; studentId: string; is_present: boolean; reason?: string }

/** Teacher: mark one student for one lesson. */
export function CellSheet({ cell, onClose, onSaved }: { cell: CellInfo | null; onClose: () => void; onSaved: (v: CellSaved) => void }) {
  const t = useT();
  const [state, setState] = useState<'present' | 'absent' | 'excused'>('present');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!cell) return;
    setState(cell.state === 'absent' || cell.state === 'excused' ? cell.state : 'present');
    setReason(cell.reason ?? '');
    setError(null);
  }, [cell]);
  if (!cell) return null;
  const save = async () => {
    setBusy(true);
    setError(null);
    const is_present = state === 'present';
    const text = state === 'excused' ? reason.trim() || t('Sababli') : undefined;
    try {
      await call('/attendances/lesson', { method: 'POST', json: { lesson_id: Number(cell.lesson.id), attendance: [{ student_id: Number(cell.person.id), is_present, ...(text ? { reason: text } : {}) }] } });
      onSaved({ lessonId: cell.lesson.id, studentId: String(cell.person.id), is_present, reason: text });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Saqlab bo‘lmadi'));
    } finally {
      setBusy(false);
    }
  };
  const opts = [
    { s: 'present' as const, label: t('Keldi'), bg: C.presentSoft, fg: C.present },
    { s: 'absent' as const, label: t('Kelmadi'), bg: C.absentSoft, fg: C.absent },
    { s: 'excused' as const, label: t('Sababli'), bg: C.warnSoft, fg: C.warn },
  ];
  return (
    <Sheet title={`${cell.person.first_name} ${cell.person.last_name ?? ''}`.trim()} onClose={onClose}>
      <p className="-mt-2 text-[15px]" style={{ color: C.ink2 }}>{`${weekday(cell.lesson.key)}, ${dayLabel(cell.lesson.key)}`}</p>
      <div className="grid grid-cols-3 gap-2">
        {opts.map((o) => (
          <button key={o.s} type="button" onClick={() => setState(o.s)} aria-pressed={state === o.s} className="app-tap flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-[18px] border-2 text-[14px] font-bold" style={{ background: o.bg, color: o.fg, borderColor: state === o.s ? o.fg : 'transparent' }}>
            <Mark state={o.s} size={24} />
            {o.label}
          </button>
        ))}
      </div>
      {state === 'excused' ? (
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('Sababi: kasal, safarda…')} className="h-12 rounded-[14px] border px-4 text-[16px] outline-none focus:border-[var(--a-tint)]" style={{ borderColor: C.line, background: C.bg }} />
      ) : null}
      {error ? <p className="text-[13px] font-semibold" style={{ color: C.absent }}>{error}</p> : null}
      <Button label={t('Saqlash')} onClick={save} loading={busy} className="w-full" />
    </Sheet>
  );
}
