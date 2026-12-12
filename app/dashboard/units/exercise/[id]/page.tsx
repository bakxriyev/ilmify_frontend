'use client';

import { use, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { errText, lms, SKILL_LABEL, type PlayExercise, type PlayTask } from '@/lib/lms';
import { isAnswered, Speaking, stepsOf, stepView, TaskBody, TaskMedia, Writing, type Answers, type QStatus, type Step } from '@/components/lms/TaskPlayer';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/components/app/i18n';
import { Icon } from '@/components/app/Icon';
import { ErrorBox, Loading, Num } from '@/components/app/kit';
import { C } from '@/components/app/theme';

type Outcome = 'ok' | 'bad' | 'sent';
type Run = { answers: Answers; results: Record<string, boolean> };

const HINT: Record<PlayTask['type'], string> = {
  mcq_single: 'To‘g‘ri javobni tanlang.',
  mcq_multi: 'To‘g‘ri javoblarni tanlang.',
  tfng: 'Gap matnga mos keladimi? True, False yoki Not given.',
  gap_fill: 'Bo‘sh joylarni to‘ldiring.',
  short_answer: 'Savollarga qisqa javob yozing.',
  drag_words: 'Berilgan so‘zlar bilan bo‘sh joylarni to‘ldiring.',
  matching: 'Har bir bandga mos variantni tanlang.',
  ordering: 'Bo‘laklarni to‘g‘ri tartibda joylashtiring.',
  image_label: 'Rasmdagi belgilarga nom bering.',
  writing: 'Matn yozing va ustozga yuboring.',
  speaking: 'Javobingizni ovoz bilan yuboring.',
};
/** Seed data sometimes stores the raw type key as the title. */
const titleOf = (t: PlayTask) => (t.title && t.title !== t.type ? t.title : '');

/** One exercise, one question per screen: answer, check, see the verdict, go on. The mobile app's runner, on the web. */
export default function ExerciseRunner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const sp = useSearchParams();
  const studentId = Number(sp.get('student_id')) || undefined;
  const t = useT();
  const [ex, setEx] = useState<PlayExercise | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const { isStudent } = useAuth();

  useEffect(() => {
    let live = true;
    setErr(null);
    lms
      .exercise(Number(id), studentId)
      .then((x) => live && setEx(x))
      .catch((e) => live && setErr(errText(e)));
    return () => {
      live = false;
    };
  }, [id, studentId, n]);

  const fallbackUnit = Number(sp.get('unit')) || undefined;
  if (!ex)
    return (
      <Frame>
        <TopBar title={t('Mashq')} unitId={fallbackUnit} />
        <div className="mx-auto w-full max-w-3xl p-4">{err ? <ErrorBox message={err} onRetry={() => setN((x) => x + 1)} /> : <Loading />}</div>
      </Frame>
    );
  return <Runner key={ex.id} e={ex} readOnly={!isStudent} />;
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-0 z-[70] flex flex-col" style={{ background: '#F4F5F9', color: C.ink }}>{children}</div>;
}

function useClose(unitId?: number) {
  const router = useRouter();
  return useCallback(() => router.push(unitId ? `/dashboard/units/${unitId}` : '/dashboard/units'), [router, unitId]);
}

function TopBar({ title, sub, idx, tasks, outcomes, unitId }: { title: string; sub?: string; idx?: number; tasks?: Step[]; outcomes?: Record<string, Outcome>; unitId?: number }) {
  const t = useT();
  const close = useClose(unitId);
  return (
    <header className="shrink-0 pt-[max(env(safe-area-inset-top),12px)]">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pb-2">
        <div className="flex items-center gap-3">
          <button type="button" onClick={close} aria-label={t('Yopish')} className="app-tap flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white">
            <Icon name="close" size={19} color={C.ink2} />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-[15.5px] font-semibold">{title}</p>
            {sub ? <p className="truncate text-[11.5px] font-semibold" style={{ color: C.ink3 }}>{sub}</p> : null}
          </div>
          <Num size={14} color={C.ink2} className="w-10 text-right">{tasks && idx !== undefined ? `${Math.min(idx + 1, tasks.length)}/${tasks.length}` : ''}</Num>
        </div>
        {tasks ? (
          <div className={tasks.length > 18 ? 'flex gap-0.5' : 'flex gap-1'} aria-hidden>
            {tasks.map((tk, i) => {
              const o = outcomes?.[tk.id];
              const bg = o === 'ok' ? C.present : o === 'bad' ? C.absent : o === 'sent' ? C.warn : i === idx ? C.ink : 'rgba(14,21,48,0.1)';
              return <span key={tk.id} className="h-1 flex-1 rounded-full transition-colors duration-300" style={{ background: bg }} />;
            })}
          </div>
        ) : null}
      </div>
    </header>
  );
}

function Runner({ e, readOnly }: { e: PlayExercise; readOnly: boolean }) {
  const t = useT();
  const close = useClose(e.unit.id);
  const tasks = useMemo(() => e.tasks || [], [e]);
  const [idx, setIdx] = useState(0);
  const [runs, setRuns] = useState<Record<number, Run>>({});
  const steps = useMemo(() => stepsOf(tasks), [tasks]);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [coins, setCoins] = useState(0);
  const [points, setPoints] = useState(0);
  const [coinsOn, setCoinsOn] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);

  const sub = `Unit ${e.unit.code} · ${SKILL_LABEL[e.skill]}`;
  const step: Step | undefined = steps[idx];
  const task: PlayTask | undefined = step?.task;
  const last = idx === steps.length - 1;

  // Saved answers for a read-only look; a student starts each run clean.
  const saved = (tk: PlayTask): Run =>
    readOnly
      ? {
          answers: Object.fromEntries(Object.entries(tk.state).filter(([, s]) => s.answer !== null && s.answer !== undefined).map(([k, s]) => [k, s.answer])),
          results: Object.fromEntries(Object.entries(tk.state).map(([k, s]) => [k, s.correct])),
        }
      : { answers: {}, results: {} };
  const run: Run = task ? runs[task.id] || saved(task) : { answers: {}, results: {} };
  const keys = step?.keys ?? [];
  const checked = !!step && keys.every((k) => k in run.results);
  const answeredN = task ? keys.filter((k) => isAnswered(task, run.answers, k)).length : 0;
  const ready = !!task && !task.manual && answeredN === keys.length;
  const outcome = step ? outcomes[step.id] : undefined;
  const rightN = keys.filter((k) => run.results[k]).length;

  const set = (k: string, v: unknown) => {
    if (!task || readOnly || checked) return;
    setRuns((r) => {
      const cur = r[task.id] || { answers: {}, results: {} };
      const results = { ...cur.results };
      delete results[k];
      return { ...r, [task.id]: { answers: { ...cur.answers, [k]: v }, results } };
    });
  };
  const status = (k: string): QStatus => (k in run.results ? (run.results[k] ? 'ok' : 'bad') : null);

  const check = useCallback(async () => {
    if (!task || !step || !ready || busy) return;
    setBusy(true);
    setFail(null);
    try {
      const body: Answers = {};
      for (const k of step.keys) body[k] = run.answers[k];
      const r = await lms.answer(task.id, body);
      const ok = step.keys.every((k) => r.results[k]);
      setRuns((x) => ({ ...x, [task.id]: { answers: run.answers, results: { ...run.results, ...r.results } } }));
      setOutcomes((o) => ({ ...o, [step.id]: ok ? 'ok' : 'bad' }));
      setPoints((p) => p + step.keys.filter((k) => r.results[k]).length);
      setCoins((c) => c + (r.coins_earned || 0));
      setCoinsOn(r.coins_enabled);
    } catch (err) {
      setFail(errText(err));
    } finally {
      setBusy(false);
    }
  }, [task, step, ready, busy, run.answers, run.results]);

  const next = useCallback(() => {
    if (last) {
      if (readOnly) close();
      else setDone(true);
    } else setIdx((i) => i + 1);
  }, [last, readOnly, close]);

  const retryTask = () => {
    if (!task || !step) return;
    setRuns((r) => {
      const cur = r[task.id] || { answers: {}, results: {} };
      const answers = { ...cur.answers };
      const results = { ...cur.results };
      for (const k of step.keys) {
        delete answers[k];
        delete results[k];
      }
      return { ...r, [task.id]: { answers, results } };
    });
    setOutcomes((o) => {
      const c = { ...o };
      delete c[step.id];
      return c;
    });
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Enter' || done || (ev.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (checked || task?.manual || readOnly) next();
      else check();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [checked, task, readOnly, done, next, check]);

  if (!tasks.length)
    return (
      <Frame>
        <TopBar title={e.title} sub={sub} unitId={e.unit.id} />
        <p className="mt-16 text-center text-[15px]" style={{ color: C.ink2 }}>{t('Bu mashqda hali topshiriq yo‘q')}</p>
      </Frame>
    );

  if (done)
    return (
      <Frame>
        <TopBar title={e.title} sub={sub} idx={steps.length - 1} tasks={steps} outcomes={outcomes} unitId={e.unit.id} />
        <Result
          tasks={tasks}
          steps={steps}
          outcomes={outcomes}
          coins={coins}
          coinsOn={coinsOn}
          points={points}
          onBack={close}
          onRetry={() => {
            setRuns({});
            setOutcomes({});
            setCoins(0);
            setPoints(0);
            setIdx(0);
            setDone(false);
          }}
        />
      </Frame>
    );

  if (!task || !step) return null;
  const verdict = !readOnly && checked && !task.manual;
  const tint = verdict ? (outcome === 'ok' ? C.presentSoft : C.absentSoft) : '#fff';
  const shared = e.passage || e.audio || e.image ? { passage: e.passage, audio: e.audio, image: e.image } : null;

  return (
    <Frame>
      <TopBar title={e.title} sub={sub} idx={idx} tasks={steps} outcomes={outcomes} unitId={e.unit.id} />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div key={step.id} className="app-in mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pb-10 pt-4">
          <div className="flex flex-col gap-1">
            <p className="text-[11.5px] font-bold uppercase tracking-[0.6px]" style={{ color: C.ink3 }}>{step.one !== null ? t('{n}-savol', { n: idx + 1 }) : t('{n}-topshiriq', { n: idx + 1 })} · {t(task.type_label)}</p>
            <h1 className="text-[19px] font-bold leading-[25px] tracking-[-0.3px]">{task.instructions || titleOf(task) || e.instructions || t(HINT[task.type])}</h1>
            {task.instructions && titleOf(task) ? <p className="text-[15px]" style={{ color: C.ink2 }}>{titleOf(task)}</p> : null}
          </div>
          {/* A split question goes first, the text under it: the student reads it once and keeps the question in view. */}
          {shared ? <TaskMedia c={step.one === null ? shared : { ...shared, passage: undefined }} /> : null}
          <TaskMedia c={task.content} hideImage={task.type === 'image_label'} />
          {task.manual ? (
            task.type === 'writing' ? (
              <Writing key={task.id} task={task} readOnly={readOnly} onSent={() => setOutcomes((o) => ({ ...o, [step.id]: 'sent' }))} />
            ) : (
              <Speaking key={task.id} task={task} readOnly={readOnly} onSent={() => setOutcomes((o) => ({ ...o, [step.id]: 'sent' }))} />
            )
          ) : (
            <TaskBody key={step.id} task={task} {...stepView(step, run.answers, set, status, () => readOnly || checked)} />
          )}
          {e.passage && step.one !== null ? (
            <section className="flex flex-col gap-1.5">
              <p className="text-[11.5px] font-bold uppercase tracking-[0.6px]" style={{ color: C.ink3 }}>{t('Matn')}</p>
              <TaskMedia c={{ passage: e.passage }} />
            </section>
          ) : null}
          {fail ? <p role="alert" className="rounded-2xl px-4 py-3 text-[14px] font-semibold" style={{ background: C.absentSoft, color: C.absent }}>{fail}</p> : null}
        </div>
      </main>

      <footer className="shrink-0 border-t transition-colors duration-200" style={{ background: tint, borderColor: 'rgba(14,21,48,0.08)' }}>
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
          {readOnly ? (
            <>
              <span className="line-clamp-2 flex-1 text-[13px] font-medium" style={{ color: C.ink3 }}>{t('Ko‘rish: o‘quvchining javoblari')}</span>
              {idx > 0 ? <FootBtn label={t('Oldingi')} kind="ghost" onClick={() => setIdx((i) => i - 1)} /> : null}
              <FootBtn label={last ? t('Yopish') : t('Keyingi')} arrow={!last} onClick={next} />
            </>
          ) : verdict ? (
            <>
              <span className="app-pop flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: outcome === 'ok' ? C.present : C.absent }}>
                <Icon name={outcome === 'ok' ? 'check' : 'close'} size={20} color="#fff" weight={700} />
              </span>
              <span className="app-in min-w-0 flex-1">
                <span className="block truncate text-[16px] font-extrabold tracking-[-0.3px]" style={{ color: outcome === 'ok' ? C.present : C.absent }}>{outcome === 'ok' ? t('To‘g‘ri javob!') : t('Noto‘g‘ri javob')}</span>
                {outcome !== 'ok' ? <span className="block text-[11.5px] font-semibold" style={{ color: C.absent }}>{t('{a} / {b} to‘g‘ri', { a: rightN, b: keys.length })}</span> : null}
              </span>
              {outcome !== 'ok' ? (
                <button type="button" onClick={retryTask} aria-label={t('Qayta urinish')} className="app-tap flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white">
                  <Icon name="refresh" size={20} color={C.absent} />
                </button>
              ) : null}
              <FootBtn label={last ? t('Natija') : t('Keyingi')} arrow color={outcome === 'ok' ? C.present : C.absent} onClick={next} />
            </>
          ) : task.manual ? (
            <>
              <span className="line-clamp-2 flex-1 text-[13px] font-medium" style={{ color: C.ink3 }}>{outcome === 'sent' ? t('Yuborildi, ustoz baholaydi') : t('Ustoz tekshiradi')}</span>
              <FootBtn label={last ? t('Natija') : t('Keyingi')} arrow onClick={next} />
            </>
          ) : (
            <>
              <span className="flex-1 text-[13px] font-medium tabular-nums" style={{ color: C.ink3 }}>{t('{a} / {b} ta javob', { a: answeredN, b: keys.length })}</span>
              <FootBtn label={t('Tekshirish')} disabled={!ready} busy={busy} onClick={check} />
            </>
          )}
        </div>
      </footer>
    </Frame>
  );
}

function FootBtn({ label, onClick, disabled, busy, arrow, color = C.ink, kind }: { label: string; onClick: () => void; disabled?: boolean; busy?: boolean; arrow?: boolean; color?: string; kind?: 'ghost' }) {
  const ghost = kind === 'ghost';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className="app-tap flex h-[50px] shrink-0 items-center justify-center gap-1 rounded-2xl px-4 text-[15.5px] font-bold disabled:cursor-not-allowed sm:min-w-[180px]"
      style={{ background: ghost ? 'rgba(14,21,48,0.06)' : disabled ? 'rgba(14,21,48,0.08)' : color, color: ghost ? C.ink : disabled ? C.ink3 : '#fff' }}>
      {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : null}
      {label}
      {arrow && !busy ? <Icon name="chevronRight" size={18} color={ghost ? C.ink : '#fff'} /> : null}
    </button>
  );
}

/* ------------------------------------------------------------------ result */

function Result({ tasks, steps, outcomes, coins, coinsOn, points, onBack, onRetry }: { tasks: PlayTask[]; steps: Step[]; outcomes: Record<string, Outcome>; coins: number; coinsOn: boolean; points: number; onBack: () => void; onRetry: () => void }) {
  const t = useT();
  // Counted per question; the list below shows each task, green only when all its questions were right.
  const graded = steps.filter((x) => !x.task.manual);
  const right = graded.filter((x) => outcomes[x.id] === 'ok').length;
  const taskOutcome = (x: PlayTask): Outcome | undefined => {
    const os = steps.filter((s) => s.task.id === x.id).map((s) => outcomes[s.id]);
    if (os.every((o) => o === 'ok')) return 'ok';
    if (os.some((o) => o === 'sent')) return 'sent';
    return os.some((o) => o === 'bad') ? 'bad' : undefined;
  };
  const pct = graded.length ? Math.round((right / graded.length) * 100) : 100;
  const medal = pct === 100 ? ['#FFE27A', '#F2B705', '#B87A00'] : pct >= 60 ? ['#F1F3F8', '#B9C0D0', '#7C8499'] : ['#F7C59A', '#D9823F', '#9A4F17'];
  const head = pct === 100 ? t('Ajoyib!') : pct >= 80 ? t('Zo‘r natija!') : pct >= 60 ? t('Yaxshi!') : t('Yana urinib ko‘ring');
  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid w-full max-w-5xl gap-4 p-4 pb-10 lg:grid-cols-2">
        <section className="app-in flex flex-col gap-4 rounded-[30px] bg-white p-6">
          <div className="flex justify-center">
            <span className="app-pop flex h-[104px] w-[104px] items-center justify-center rounded-full shadow-[0_16px_30px_-14px_rgba(120,80,0,0.55)]" style={{ background: `linear-gradient(160deg, ${medal[0]}, ${medal[1]} 55%, ${medal[2]})` }}>
              <Icon name="trophy" size={54} color="#fff" />
            </span>
          </div>
          <h2 className="text-center text-[26px] font-extrabold leading-8 tracking-[-0.6px]">{head}</h2>
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between">
              <Num size={15}>{pct}%</Num>
              <Num size={15} color={C.ink3}>{right} / {graded.length}</Num>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-[#EEF0F5]">
              <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${pct}%`, background: pct >= 60 ? C.present : C.absent }} />
            </div>
          </div>
          <div className="flex gap-2">
            {coinsOn ? (
              <div className="flex h-[60px] flex-1 items-center justify-center gap-1.5 rounded-[18px] bg-[#FFF4D1]">
                <Icon name="coin" size={24} color="#D98A00" />
                <Num size={18}>+{Number(coins.toFixed(2))}</Num>
                <span className="text-[13px] font-medium" style={{ color: C.ink3 }}>coin</span>
              </div>
            ) : null}
            <div className="flex h-[60px] flex-1 items-center justify-center gap-1.5 rounded-[18px] bg-[#F1F3F9]">
              <Icon name="star" size={24} color="#F2B705" />
              <Num size={18}>{points}</Num>
              <span className="text-[13px] font-medium" style={{ color: C.ink3 }}>{t('ball')}</span>
            </div>
          </div>
          <div className="mt-auto flex gap-2">
            <button type="button" onClick={onBack} className="app-tap flex h-[52px] flex-1 items-center justify-center rounded-2xl bg-[#F1F3F9] text-[15px] font-bold">{t('Unitga qaytish')}</button>
            <button type="button" onClick={onRetry} className="app-tap flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#FFD43B] text-[15px] font-bold">
              <Icon name="refresh" size={18} color={C.ink} />
              {t('Qayta ishlash')}
            </button>
          </div>
        </section>

        <section className="app-in flex flex-col gap-2 rounded-[30px] bg-white p-6" style={{ animationDelay: '120ms' }}>
          <h3 className="mb-1 text-[17px] font-semibold">{t('Natijangiz {a} / {b}', { a: right, b: graded.length })}</h3>
          {tasks.map((x, i) => {
            const o = taskOutcome(x);
            return (
              <div key={x.id} className="flex items-center gap-3 py-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#F1F3F9]"><Num size={13} color={C.ink2}>{i + 1}</Num></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{titleOf(x) || t('{n}-topshiriq', { n: i + 1 })}</span>
                  <span className="block truncate text-[11.5px] font-semibold" style={{ color: C.ink3 }}>{t(x.type_label)}</span>
                </span>
                {x.manual ? (
                  <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full" style={{ background: C.warnSoft }}><Icon name="clock" size={16} color={C.warn} /></span>
                ) : (
                  <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full" style={{ background: o === 'ok' ? C.present : C.absent }}>
                    <Icon name={o === 'ok' ? 'check' : 'close'} size={15} color="#fff" weight={700} />
                  </span>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}
