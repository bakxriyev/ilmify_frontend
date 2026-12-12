'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Check, Loader2, Mic, Plus, Square, X } from 'lucide-react';
import { errText, fileUrl, lms, type Content, type PlayTask } from '@/lib/lms';
import { cn } from '@/lib/utils';
import { t } from '@/components/app/i18n';

/*
 * The question screens of one task. The runner (Runner.tsx) owns the answers and the
 * check; these components only draw the questions and report what the student picked.
 */

export type Answers = Record<string, unknown>;
export type QStatus = 'ok' | 'bad' | null;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Is question k answered enough to be checked? */
export function isAnswered(task: PlayTask, answers: Answers, k: string) {
  const a = answers[k];
  if (a === undefined || a === null || a === '') return false;
  if (task.type === 'ordering') {
    const q = task.content.questions?.[Number(k)];
    return Array.isArray(a) && !!q && a.length === q.parts.length;
  }
  if (Array.isArray(a)) return a.length > 0;
  return String(a).trim() !== '';
}

export function TaskMedia({ c, hideImage }: { c: Content; hideImage?: boolean }) {
  const image = c.image && !hideImage;
  if (!c.passage && !c.audio && !image) return null;
  return (
    <div className="space-y-4 rounded-3xl bg-white p-4 ring-1 ring-gray-900/5 sm:p-6">
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={fileUrl(c.image)} alt="" className="mx-auto max-h-[340px] w-full rounded-2xl object-contain" />
      )}
      {c.audio && <audio src={fileUrl(c.audio)} controls preload="metadata" className="w-full" />}
      {c.passage && <div className="max-h-[46vh] overflow-y-auto whitespace-pre-wrap text-[15.5px] leading-relaxed text-gray-800">{c.passage}</div>}
    </div>
  );
}

export type BodyProps = { task: PlayTask; c: Content; answers: Answers; set: (k: string, v: unknown) => void; locked: (k: string) => boolean; status: (k: string) => QStatus; /** Number of the first question shown, when a task is split into one question per screen. */ n0?: number };

/* ------------------------------------------------------------------ steps */

/** Types whose questions stand alone: each one gets its own screen (a map shows again on each label). Texts with blanks stay whole. */
const SPLIT = new Set<PlayTask['type']>(['mcq_single', 'mcq_multi', 'tfng', 'short_answer', 'matching', 'ordering', 'image_label']);

/** One screen of an exercise: a whole task, or one question of it (`one` is that question's key). */
export type Step = { id: string; task: PlayTask; keys: string[]; one: string | null; ti: number };

export function stepsOf(tasks: PlayTask[]): Step[] {
  return tasks.flatMap((task, ti): Step[] =>
    SPLIT.has(task.type) && task.keys.length > 1
      ? task.keys.map((k) => ({ id: `${task.id}:${k}`, task, keys: [k], one: k, ti }))
      : [{ id: String(task.id), task, keys: task.keys, one: null, ti }],
  );
}

/** The answering surface for one step: a split step sees its single question as question "0". */
export function stepView(step: Step, answers: Answers, set: (k: string, v: unknown) => void, status: (k: string) => QStatus, locked: (k: string) => boolean) {
  const c = step.task.content;
  const k = step.one;
  if (k === null) return { c, answers, set, status, locked, n0: 0 };
  const i = Number(k);
  const t = step.task.type;
  const sliced = t === 'matching' ? { ...c, items: [c.items?.[i]] } : t === 'image_label' ? { ...c, labels: [c.labels?.[i]] } : { ...c, questions: [c.questions?.[i]] };
  // Other picks stay visible to matching, which greys out options already used.
  const others = Object.fromEntries(Object.entries(answers).filter(([x]) => x !== k).map(([x, v]) => [`o${x}`, v]));
  return { c: sliced, answers: { ...others, 0: answers[k] }, set: (_: string, v: unknown) => set(k, v), status: () => status(k), locked: () => locked(k), n0: i };
}

const tone = (s: QStatus) => (s === 'ok' ? 'bg-emerald-50 text-emerald-800 ring-emerald-500' : s === 'bad' ? 'bg-rose-50 text-rose-700 ring-rose-400' : '');

function Mark({ s }: { s: QStatus }) {
  if (!s) return null;
  return s === 'ok' ? <Check className="size-4 shrink-0 text-emerald-600" strokeWidth={2.8} /> : <X className="size-4 shrink-0 text-rose-500" strokeWidth={2.8} />;
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('rounded-3xl bg-white p-4 ring-1 ring-gray-900/5 sm:p-7', className)}>{children}</div>;
}

export function TaskBody(p: BodyProps) {
  switch (p.task.type) {
    case 'mcq_single':
    case 'mcq_multi':
      return <Mcq {...p} multi={p.task.type === 'mcq_multi'} />;
    case 'tfng':
      return <Tfng {...p} />;
    case 'gap_fill':
      return <Gaps {...p} />;
    case 'drag_words':
      return <DragWords {...p} />;
    case 'short_answer':
      return <Short {...p} />;
    case 'matching':
      return <Matching {...p} />;
    case 'ordering':
      return <Ordering {...p} />;
    case 'image_label':
      return <ImageLabel {...p} />;
    default:
      return null;
  }
}

/* ------------------------------------------------------------- choices */

function Option({ on, s, disabled, onClick, letter, children, square }: { on: boolean; s: QStatus; disabled: boolean; onClick: () => void; letter?: string; children: React.ReactNode; square?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-[15.5px] font-medium ring-1 transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.99] disabled:active:scale-100',
        on ? (s ? cn('ring-2', tone(s)) : 'bg-yellow-300 text-gray-900 ring-yellow-400') : 'bg-white text-gray-900 ring-gray-900/10 hover:ring-gray-900/25',
      )}
    >
      {letter && <span className={cn('grid size-7 shrink-0 place-items-center text-[12.5px] font-bold', square ? 'rounded-lg' : 'rounded-full', on && !s ? 'bg-white/70' : 'bg-gray-100 text-gray-600')}>{letter}</span>}
      <span className="flex-1">{children}</span>
      {on && <Mark s={s} />}
    </button>
  );
}

function Mcq({ c, answers, set, locked, status, multi }: BodyProps & { multi: boolean }) {
  const qs: Content[] = c.questions || [];
  return (
    <div className="space-y-4">
      {qs.map((q, i) => {
        const k = String(i);
        const s = status(k);
        const picked = multi ? ((answers[k] as number[]) || []) : answers[k];
        return (
          <Card key={k}>
            <p className="text-[17px] font-semibold leading-snug text-gray-900">
              {qs.length > 1 && <span className="mr-2 text-gray-400">{i + 1}.</span>}
              {q.text || (multi ? t('{n} ta javobni tanlang', { n: q.pick }) : t('To‘g‘ri javobni tanlang'))}
            </p>
            {multi && q.pick > 1 && q.text && <p className="mt-1 text-[13px] text-gray-500">{q.pick} ta javobni tanlang</p>}
            <ul className={cn('mt-4 grid gap-2', (q.options || []).every((o: string) => o.length < 32) && 'sm:grid-cols-2')}>
              {(q.options || []).map((o: string, j: number) => {
                const on = multi ? (picked as number[]).includes(j) : picked === j;
                return (
                  <li key={j}>
                    <Option on={on} s={s} disabled={locked(k)} letter={LETTERS[j]} square={multi} onClick={() => set(k, multi ? (on ? (picked as number[]).filter((x) => x !== j) : [...(picked as number[]), j]) : j)}>
                      {o}
                    </Option>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

function Tfng({ c, answers, set, locked, status, n0 = 0 }: BodyProps) {
  const yn = c.variant === 'ynng';
  const opts: [string, string][] = [['T', yn ? 'Yes' : 'True'], ['F', yn ? 'No' : 'False'], ['NG', 'Not given']];
  return (
    <Card>
      <ol className="space-y-6">
        {(c.questions || []).map((q: Content, i: number) => {
          const k = String(i);
          const s = status(k);
          return (
            <li key={k}>
              <p className="flex items-start gap-2 text-[16px] leading-snug text-gray-900"><span className="font-semibold text-gray-400">{n0 + i + 1}.</span><span className="flex-1">{q.text}</span><Mark s={s} /></p>
              <div className="mt-2.5 grid grid-cols-3 gap-2 sm:max-w-md">
                {opts.map(([v, l]) => {
                  const on = answers[k] === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      disabled={locked(k)}
                      onClick={() => set(k, v)}
                      aria-pressed={on}
                      className={cn('h-11 rounded-xl text-[14px] font-semibold ring-1 transition-[background-color,transform] duration-150 active:scale-[0.97]', on ? (s ? cn('ring-2', tone(s)) : 'bg-yellow-300 ring-yellow-400') : 'bg-white text-gray-600 ring-gray-900/10 hover:ring-gray-900/25')}
                    >
                      {l}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/* --------------------------------------------------------------- blanks */

/** Splits "text [[1]] more [[2]]" into parts and blank numbers. */
function parts(text: string) {
  return String(text || '').split(/\[\[(\d+)\]\]/).map((x, i) => (i % 2 ? { blank: x } : { text: x }));
}

function Gaps({ c, answers, set, locked, status }: BodyProps) {
  return (
    <Card>
      <p className="whitespace-pre-wrap text-[17px] leading-[2.35] text-gray-900">
        {parts(c.text).map((p, i) => {
          if ('text' in p) return <span key={i}>{p.text}</span>;
          const k = p.blank!;
          const s = status(k);
          return (
            <input
              key={i}
              value={String(answers[k] ?? '')}
              onChange={(e) => set(k, e.target.value)}
              disabled={locked(k)}
              aria-label={t('{n}-bo‘sh joy', { n: k })}
              size={Math.max(6, String(answers[k] ?? '').length + 1)}
              className={cn('mx-1 h-9 rounded-lg px-2 text-center align-middle text-[16px] font-medium outline-none ring-1 transition-[box-shadow,background-color] focus:bg-yellow-100 focus:ring-2 focus:ring-yellow-400', s ? cn('ring-2', tone(s)) : 'bg-gray-100 ring-gray-900/5')}
            />
          );
        })}
      </p>
      {c.word_limit > 0 && <p className="mt-3 text-[13px] text-gray-500">Har bir joyga ko‘pi bilan {c.word_limit} ta so‘z</p>}
    </Card>
  );
}

/** Word bank: the highlighted blank takes the next word you tap. Tap a filled blank to empty it. */
function DragWords({ c, answers, set, locked, status }: BodyProps) {
  const [active, setActive] = useState<string | null>(null);
  const chunks = parts(c.text);
  const blanks = chunks.filter((p) => 'blank' in p).map((p) => p.blank!);
  const open = blanks.filter((k) => !answers[k] && !locked(k));
  const cur = active && open.includes(active) ? active : open[0] ?? null;
  const bank: string[] = c.bank || [];
  const usedCount: Record<string, number> = {};
  for (const v of Object.values(answers)) if (v) usedCount[String(v)] = (usedCount[String(v)] || 0) + 1;
  const seen: Record<string, number> = {};

  const tapBlank = (k: string) => {
    if (locked(k)) return;
    if (answers[k]) set(k, '');
    setActive(k);
  };

  return (
    <>
      <Card>
        <p className="whitespace-pre-wrap text-[17px] leading-[2.4] text-gray-900">
          {chunks.map((p, i) => {
            if ('text' in p) return <span key={i}>{p.text}</span>;
            const k = p.blank!;
            const v = String(answers[k] || '');
            const s = status(k);
            return (
              <button
                key={i}
                type="button"
                onClick={() => tapBlank(k)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!locked(k)) set(k, e.dataTransfer.getData('text/plain'));
                }}
                aria-label={v ? `${t('{n}-joy', { n: k })}: ${v}` : t('{n}-joy, bo‘sh', { n: k })}
                className={cn(
                  'mx-1 inline-flex h-9 min-w-[84px] items-center justify-center gap-1.5 rounded-lg px-3 align-middle text-[16px] font-medium transition-[background-color,box-shadow] duration-150',
                  s ? cn('ring-2', tone(s)) : v ? 'bg-white ring-1 ring-gray-900/15' : k === cur ? 'bg-yellow-300 ring-2 ring-yellow-400' : 'bg-gray-100 ring-1 ring-gray-900/5',
                )}
              >
                {v || <Plus className="size-3.5 text-gray-500" strokeWidth={2.5} />}
              </button>
            );
          })}
        </p>
      </Card>
      {!blanks.every((k) => locked(k)) && <div className="sticky bottom-0 z-10 -mx-1 rounded-3xl bg-gray-50/90 px-1 pb-1 pt-2 backdrop-blur">
        <div className="flex flex-wrap justify-center gap-2 rounded-3xl bg-white p-3 ring-1 ring-gray-900/10" aria-label={t('So‘zlar')}>
          {bank.map((w, i) => {
            seen[w] = (seen[w] || 0) + 1;
            const gone = seen[w] <= (usedCount[w] || 0);
            return (
              <button
                key={`${w}-${i}`}
                type="button"
                draggable={!gone}
                onDragStart={(e) => e.dataTransfer.setData('text/plain', w)}
                disabled={gone || !cur}
                onClick={() => {
                  if (!cur) return;
                  set(cur, w);
                  setActive(null);
                }}
                className={cn(
                  'h-11 rounded-xl px-4 text-[15.5px] font-medium transition-[opacity,transform,box-shadow] duration-150 active:scale-95',
                  gone ? 'invisible' : 'bg-white text-gray-900 shadow-[0_1px_2px_rgb(15_23_42/0.08),0_4px_12px_-6px_rgb(15_23_42/0.2)] ring-1 ring-gray-900/10 hover:ring-gray-900/25 disabled:opacity-50',
                )}
              >
                {w}
              </button>
            );
          })}
        </div>
      </div>}
    </>
  );
}

function Short({ c, answers, set, locked, status, n0 = 0 }: BodyProps) {
  return (
    <Card>
      <ol className="space-y-5">
        {(c.questions || []).map((q: Content, i: number) => {
          const k = String(i);
          const s = status(k);
          return (
            <li key={k}>
              <p className="text-[16px] text-gray-900"><span className="mr-1.5 font-semibold text-gray-400">{n0 + i + 1}.</span>{q.text}</p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  value={String(answers[k] ?? '')}
                  onChange={(e) => set(k, e.target.value)}
                  disabled={locked(k)}
                  aria-label={t('{n}-savol javobi', { n: n0 + i + 1 })}
                  className={cn('h-12 w-full max-w-md rounded-xl px-4 text-[16px] outline-none ring-1 focus:ring-2 focus:ring-yellow-400', s ? cn('ring-2', tone(s)) : 'bg-gray-50 ring-gray-900/10')}
                />
                <Mark s={s} />
              </div>
            </li>
          );
        })}
      </ol>
      {c.word_limit > 0 && <p className="mt-3 text-[13px] text-gray-500">Ko‘pi bilan {c.word_limit} ta so‘z</p>}
    </Card>
  );
}

function Matching({ c, answers, set, locked, status, n0 = 0 }: BodyProps) {
  const opts: string[] = c.options || [];
  const used = new Set(Object.values(answers).filter((v) => v !== '' && v !== undefined).map(Number));
  return (
    <div className="space-y-4">
      <Card className="bg-gray-900 text-white ring-0">
        {c.options_title && <p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.06em] text-white/60">{c.options_title}</p>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {opts.map((o, j) => (
            <li key={j} className={cn('flex gap-3 text-[15px] transition-opacity', !c.reuse && used.has(j) && 'opacity-35')}>
              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-yellow-300 text-[12px] font-bold text-gray-900">{LETTERS[j]}</span>
              {o}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <ol className="space-y-3">
          {(c.items || []).map((it: Content, i: number) => {
            const k = String(i);
            const s = status(k);
            return (
              <li key={k} className="flex items-center gap-3">
                <span className="w-5 shrink-0 text-right text-[14px] font-semibold text-gray-400">{n0 + i + 1}</span>
                <span className="min-w-0 flex-1 text-[15.5px] text-gray-900">{it.text}</span>
                <select
                  value={answers[k] === undefined || answers[k] === '' ? '' : String(answers[k])}
                  onChange={(e) => set(k, e.target.value === '' ? '' : Number(e.target.value))}
                  disabled={locked(k)}
                  aria-label={t('{n}-band javobi', { n: n0 + i + 1 })}
                  className={cn('h-11 w-20 shrink-0 rounded-xl px-2 text-center text-[15px] font-bold ring-1', s ? cn('ring-2', tone(s)) : answers[k] !== undefined && answers[k] !== '' ? 'bg-yellow-300 ring-yellow-400' : 'bg-gray-50 ring-gray-900/10')}
                >
                  <option value="">—</option>
                  {opts.map((_, j) => <option key={j} value={j}>{LETTERS[j]}</option>)}
                </select>
              </li>
            );
          })}
        </ol>
      </Card>
    </div>
  );
}

/** Build the sentence: tap pieces in order; tap a placed piece to send it back. */
function Ordering({ c, answers, set, locked, status }: BodyProps) {
  const qs: Content[] = c.questions || [];
  return (
    <div className="space-y-4">
      {qs.map((q, i) => {
        const k = String(i);
        const s = status(k);
        const pieces: string[] = q.parts || [];
        const placed = ((answers[k] as string[]) || []).slice(0, pieces.length);
        const left: Record<string, number> = {};
        for (const w of placed) left[w] = (left[w] || 0) + 1;
        const seen: Record<string, number> = {};
        return (
          <div key={k} className="space-y-3">
            <Card className={cn(s === 'ok' && 'ring-2 ring-emerald-500', s === 'bad' && 'ring-2 ring-rose-400')}>
              {qs.length > 1 && <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-gray-400">{i + 1}-gap <Mark s={s} /></p>}
              <div className="flex flex-wrap gap-2">
                {pieces.map((_, j) => {
                  const w = placed[j];
                  return (
                    <button
                      key={j}
                      type="button"
                      disabled={!w || locked(k)}
                      onClick={() => set(k, placed.filter((__, x) => x !== j))}
                      className={cn(
                        'inline-flex h-11 min-w-[72px] items-center justify-center rounded-xl px-3 text-[15.5px] font-medium transition-[background-color,box-shadow] duration-150',
                        w ? (s ? tone(s) : 'bg-white ring-1 ring-gray-900/15') : j === placed.length && !locked(k) ? 'bg-yellow-300 ring-2 ring-yellow-400' : 'bg-gray-100',
                      )}
                    >
                      {w || ''}
                    </button>
                  );
                })}
              </div>
            </Card>
            {!locked(k) && (
              <div className="flex flex-wrap justify-center gap-2 rounded-3xl bg-white p-3 ring-1 ring-gray-900/10">
                {pieces.map((w, j) => {
                  seen[w] = (seen[w] || 0) + 1;
                  const gone = seen[w] <= (left[w] || 0);
                  return (
                    <button
                      key={`${w}-${j}`}
                      type="button"
                      disabled={gone}
                      onClick={() => set(k, [...placed, w])}
                      className={cn('min-h-11 rounded-xl px-4 py-2 text-[15px] font-medium leading-tight transition-transform duration-150 active:scale-95', gone ? 'invisible' : 'bg-white shadow-[0_1px_2px_rgb(15_23_42/0.08),0_4px_12px_-6px_rgb(15_23_42/0.2)] ring-1 ring-gray-900/10 hover:ring-gray-900/25')}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ImageLabel({ c, answers, set, locked, status }: BodyProps) {
  const opts: string[] = c.options || [];
  return (
    <div className="space-y-4">
      {c.image && (
        <Card>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileUrl(c.image)} alt="" className="mx-auto max-h-[440px] w-full rounded-2xl object-contain" />
        </Card>
      )}
      <Card>
        <ol className="grid gap-3 sm:grid-cols-2">
          {(c.labels || []).map((l: Content, i: number) => {
            const k = String(i);
            const s = status(k);
            const cls = cn('h-11 min-w-0 flex-1 rounded-xl px-3 text-[15px] outline-none ring-1 focus:ring-2 focus:ring-yellow-400', s ? cn('ring-2', tone(s)) : 'bg-gray-50 ring-gray-900/10');
            return (
              <li key={k} className="flex items-center gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gray-900 text-[13px] font-bold text-white">{l.text || i + 1}</span>
                {opts.length ? (
                  <select value={String(answers[k] ?? '')} onChange={(e) => set(k, e.target.value)} disabled={locked(k)} aria-label={`${l.text || i + 1} belgisi`} className={cls}>
                    <option value="">Tanlang</option>
                    {opts.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input value={String(answers[k] ?? '')} onChange={(e) => set(k, e.target.value)} disabled={locked(k)} aria-label={`${l.text || i + 1} belgisi`} className={cls} />
                )}
                <Mark s={s} />
              </li>
            );
          })}
        </ol>
      </Card>
    </div>
  );
}

/* --------------------------------------------------------------- manual */

function Graded({ s }: { s?: { score: number | null; feedback: string | null } }) {
  if (!s) return null;
  if (s.score === null) return <p className="rounded-2xl bg-amber-50 px-4 py-3 text-[14px] text-amber-800">{t('Yuborildi. Ustoz tekshirgach baho shu yerda chiqadi.')}</p>;
  return (
    <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-[14px] text-emerald-900">
      <b className="text-[20px] tabular-nums">{s.score}%</b> — {t('ustoz bahosi')}
      {s.feedback && <p className="mt-1 whitespace-pre-wrap">{s.feedback}</p>}
    </div>
  );
}

export function Writing({ task, readOnly, onSent }: { task: PlayTask; readOnly?: boolean; onSent?: () => void }) {
  const prev = task.state.text;
  const prevText = (prev?.answer as { text?: string } | undefined)?.text || '';
  const [text, setText] = useState(prevText);
  const [sent, setSent] = useState(prev ? { score: prev.score, feedback: prev.feedback } : undefined);
  const [busy, setBusy] = useState(false);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const min = task.content.min_words || 0;
  const graded = sent?.score !== null && sent?.score !== undefined;
  return (
    <Card className="space-y-4">
      <p className="whitespace-pre-wrap rounded-2xl bg-gray-50 p-4 text-[15.5px] leading-relaxed text-gray-900">{task.content.prompt}</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={readOnly || graded}
        rows={10}
        placeholder={t('Javobingizni shu yerga yozing…')}
        aria-label="Writing javobi"
        className="w-full resize-y rounded-2xl bg-white p-4 text-[16px] leading-relaxed outline-none ring-1 ring-gray-900/10 focus:ring-2 focus:ring-yellow-400"
      />
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn('text-[13.5px] tabular-nums', min && words < min ? 'text-amber-700' : 'text-gray-500')}>{t('{n} so‘z', { n: words })}{min ? ` · ${t('kamida {n}', { n: min })}` : ''}</span>
        {!readOnly && !graded && (
          <button
            type="button"
            disabled={!words || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await lms.submitWriting(task.id, text);
                setSent({ score: null, feedback: null });
                onSent?.();
                toast.success(t('Ustozga yuborildi'));
              } catch (e) {
                toast.error(errText(e));
              } finally {
                setBusy(false);
              }
            }}
            className="ml-auto inline-flex h-11 items-center gap-2 rounded-full bg-gray-900 px-5 text-[14.5px] font-semibold text-white disabled:opacity-40"
          >
            {busy && <Loader2 className="size-4 animate-spin" />} {sent ? t('Qayta yuborish') : t('Ustozga yuborish')}
          </button>
        )}
      </div>
      <Graded s={sent} />
    </Card>
  );
}

export function Speaking({ task, readOnly, onSent }: { task: PlayTask; readOnly?: boolean; onSent?: () => void }) {
  const prev = task.state.audio;
  const prevUrl = (prev?.answer as { audio?: string } | undefined)?.audio;
  const limit = task.content.seconds || 120;
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [secs, setSecs] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [sent, setSent] = useState(prev ? { score: prev.score, feedback: prev.feedback } : undefined);
  const [busy, setBusy] = useState(false);
  const started = useRef(0);
  const graded = sent?.score !== null && sent?.score !== undefined;

  useEffect(() => {
    if (!rec) return;
    const iv = setInterval(() => {
      const s = Math.floor((Date.now() - started.current) / 1000);
      setSecs(s);
      if (s >= limit) rec.stop();
    }, 250);
    return () => clearInterval(iv);
  }, [rec, limit]);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const type = (r.mimeType || 'audio/webm').split(';')[0];
        const b = new Blob(chunks, { type });
        setBlob(b);
        setUrl(URL.createObjectURL(b));
        setRec(null);
      };
      started.current = Date.now();
      setSecs(0);
      setBlob(null);
      r.start();
      setRec(r);
    } catch {
      toast.error(t('Mikrofonga ruxsat bering'));
    }
  };
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <Card className="space-y-4">
      <p className="whitespace-pre-wrap rounded-2xl bg-gray-50 p-4 text-[15.5px] leading-relaxed text-gray-900">{task.content.prompt}</p>
      {prevUrl && !blob && <audio src={fileUrl(prevUrl)} controls className="w-full" />}
      {!readOnly && !graded && (
        <div className="flex flex-col items-center gap-3 py-2">
          <button
            type="button"
            onClick={() => (rec ? rec.stop() : start())}
            aria-label={rec ? t('To‘xtatish') : t('Yozishni boshlash')}
            className={cn('relative grid size-20 place-items-center rounded-full text-white shadow-lg transition-transform duration-150 active:scale-95', rec ? 'animate-pulse bg-rose-600' : 'bg-gray-900')}
          >
            {rec ? <Square className="size-7 fill-current" /> : <Mic className="size-8" />}
          </button>
          <p className="text-[14px] font-semibold tabular-nums text-gray-700">{rec ? `${mmss(secs)} / ${mmss(limit)}` : blob ? `${t('Yozildi')} · ${mmss(secs)}` : t('{n} gacha gapiring', { n: mmss(limit) })}</p>
          {url && <audio src={url} controls className="w-full" />}
          {blob && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await lms.submitSpeaking(task.id, blob, secs);
                  setSent({ score: null, feedback: null });
                  onSent?.();
                  toast.success(t('Ustozga yuborildi'));
                } catch (e) {
                  toast.error(errText(e));
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-gray-900 px-5 text-[14.5px] font-semibold text-white disabled:opacity-40"
            >
              {busy && <Loader2 className="size-4 animate-spin" />} {t('Ustozga yuborish')}
            </button>
          )}
        </div>
      )}
      <Graded s={sent} />
    </Card>
  );
}
