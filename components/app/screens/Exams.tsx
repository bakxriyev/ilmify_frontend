'use client';
/*
 * IELTS CD mock for students and parents: book an exam day, pick a speaking time, read the result
 * with every answer against the key, the writing script and the examiners' notes.
 */
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { band, mock, tk, when, type ExamDetail, type MyExam, type Option, type OpenSession, type QGroup, type Question, type Skill, type Slot } from '@/lib/mock';
import { errText, fileUrl, type MockMark } from '@/lib/lms';
import { useT } from '../i18n';
import { Icon } from '../Icon';
import { Button, Chips, Empty, ErrorBox, Glass, Loading, Num, Pill, Screen, Section, Segmented, Skeleton, useAccent, useLoad } from '../kit';
import { ChildPicker, Sheet, useChild } from '../learner';
import { C } from '../theme';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/** Band colour: 7+ green, 5.5+ the role accent, lower amber. */
function useBandTone() {
  const a = useAccent();
  return (v: number | null | undefined) =>
    v === null || v === undefined ? { fg: C.none, bg: C.noneSoft } : v >= 7 ? { fg: C.present, bg: C.presentSoft } : v >= 5.5 ? { fg: a.deep, bg: a.soft } : { fg: C.warn, bg: C.warnSoft };
}

function BandBox({ v, size = 'sm' }: { v: number | null | undefined; size?: 'sm' | 'lg' }) {
  const tone = useBandTone()(v);
  const lg = size === 'lg';
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-[12px] font-extrabold tabular-nums" style={{ color: tone.fg, background: tone.bg, minWidth: lg ? 64 : 40, height: lg ? 56 : 30, padding: '0 8px', fontSize: lg ? 26 : 15 }}>
      {band(v)}
    </span>
  );
}

function SkillBands({ r }: { r: MyExam['result'] }) {
  const items: [string, number | null | undefined][] = [['L', r?.listening], ['R', r?.reading], ['W', r?.writing], ['S', r?.speaking]];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {items.map(([k, v]) => (
        <span key={k} className="inline-flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: C.ink3 }}>
          {k}
          <BandBox v={v} />
        </span>
      ))}
    </div>
  );
}

export function ExamsScreen() {
  const t = useT();
  const { role } = useAuth();
  const parent = role === 'parent';
  const kids = useChild(parent);
  const sid = parent ? (kids.child ? Number(kids.child.id) : undefined) : undefined;
  const ready = !parent || !!sid;
  const q = useLoad(async () => {
    if (!ready) return null;
    const [my, open] = await Promise.all([mock.my(sid), mock.open(sid)]);
    return { my, open };
  }, [sid, ready]);
  const [slotFor, setSlotFor] = useState<MyExam | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      q.reload();
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  };

  const my = q.data?.my ?? [];
  const upcoming = my.filter((x) => x.status === 'scheduled' || x.status === 'live').reverse();
  const done = my.filter((x) => x.status === 'finished');
  const open = (q.data?.open ?? []).filter((s) => !s.my_booking_id);

  return (
    <Screen title={t('IELTS mock')} subtitle={parent && kids.child ? kids.child.first_name : t('CD imtihon')}>
      {parent ? <ChildPicker kids={kids.kids} child={kids.child} pick={kids.pick} /> : null}
      {msg ? (
        <Glass className="flex items-center gap-2 px-4 py-3" style={{ background: msg.ok ? C.presentSoft : C.absentSoft }}>
          <Icon name={msg.ok ? 'check' : 'error'} size={20} color={msg.ok ? C.present : C.absent} />
          <p className="text-[15px] font-semibold" style={{ color: msg.ok ? C.present : C.absent }}>{msg.text}</p>
        </Glass>
      ) : null}
      {q.loading || (parent && kids.loading) ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : parent && !sid ? (
        <Empty icon="family" title={t('Farzand biriktirilmagan')} />
      ) : (
        <>
          <Summary done={done} next={upcoming[0]?.starts_at ?? open[0]?.starts_at} />
          {done.length ? (
            <Section title={t('Natijalar')}>
              <div className="flex flex-col gap-2.5">
                {done.map((x) => <ResultCard key={x.booking_id} x={x} />)}
              </div>
            </Section>
          ) : null}

          {upcoming.length ? (
            <Section title={t('Yozilganlarim')}>
              <div className="flex flex-col gap-2.5">
                {upcoming.map((x) => (
                  <Glass key={x.booking_id} className="flex flex-col gap-3 p-4">
                    <div className="flex items-start gap-3">
                      <DayTile iso={x.starts_at} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[17px] font-semibold leading-[22px]" style={{ color: C.ink }}>{x.title}</p>
                        <p className="text-[13px] font-medium" style={{ color: C.ink3 }}>{tk(x.starts_at).week}, {tk(x.starts_at).time} · Listening, Reading, Writing</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {x.status === 'live' ? <Pill tone="absent" icon="play" label={t('Ketmoqda')} /> : null}
                          {x.price > 0 ? <Pill tone={x.paid ? 'present' : 'warn'} icon={x.paid ? 'check' : 'wallet'} label={x.paid ? t('To‘langan') : t('Kassada to‘lanadi')} /> : null}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-[16px] px-3 py-2.5" style={{ background: 'rgba(255,255,255,0.7)' }}>
                      <Icon name="mic" size={20} color={x.speaking ? C.present : C.ink3} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold" style={{ color: C.ink }}>{x.speaking ? `Speaking: ${when(x.speaking.at)}` : t('Speaking vaqti tanlanmagan')}</p>
                        {x.speaking?.room ? <p className="text-[13px]" style={{ color: C.ink3 }}>{x.speaking.room}</p> : null}
                      </div>
                      <Button kind="glass" label={x.speaking ? t('O‘zgartirish') : t('Tanlash')} onClick={() => setSlotFor(x)} />
                    </div>
                    {x.status === 'scheduled' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 flex-1 text-[13px] leading-[18px]" style={{ color: C.ink3 }}>{t('Imtihon kuni markazga keling: kompyuterda telefon raqamingizni kiritasiz.')}</p>
                        <Button
                          kind="quiet"
                          label={t('Bekor qilish')}
                          loading={busy === `c${x.booking_id}`}
                          onClick={() => confirm(t('Yozilish bekor qilinsinmi?')) && act(`c${x.booking_id}`, () => mock.cancel(x.booking_id), t('Bekor qilindi'))}
                        />
                      </div>
                    ) : null}
                  </Glass>
                ))}
              </div>
            </Section>
          ) : null}

          <Section title={t('Yozilish')}>
            {open.length ? (
              <div className="flex flex-col gap-2.5">
                {open.map((s) => <OpenCard key={s.id} s={s} busy={busy === `b${s.id}`} onBook={() => act(`b${s.id}`, () => mock.book(s.id, sid), t('Yozildingiz'))} />)}
              </div>
            ) : (
              <Empty icon="calendar" title={t('Hozircha ochiq mock yo‘q')} text={t('Markaz yangi mock kunini ochganda shu yerda ko‘rinadi.')} />
            )}
          </Section>
        </>
      )}
      {slotFor ? <SlotSheet exam={slotFor} studentId={sid} onClose={() => setSlotFor(null)} onDone={(text) => { setSlotFor(null); setMsg({ ok: true, text }); q.reload(); }} /> : null}
    </Screen>
  );
}

function Summary({ done, next }: { done: MyExam[]; next?: string }) {
  const t = useT();
  const a = useAccent();
  const tone = useBandTone();
  const bands = done.map((x) => (x.published ? x.result?.overall : null)).filter((v): v is number => v !== null && v !== undefined);
  const best = bands.length ? Math.max(...bands) : null;
  const n = next ? tk(next) : null;
  const cells: [string, string, string][] = [
    [String(done.filter((x) => x.submitted !== false).length), t('Topshirilgan'), a.deep],
    [band(best), t('Eng yuqori band'), tone(best).fg],
    [n ? `${n.day.split('-')[0]} ${n.day.split('-')[1].slice(0, 3)}` : '—', t('Keyingi mock'), a.deep],
  ];
  return (
    <Glass strong className="grid grid-cols-3 py-3">
      {cells.map(([v, l, c], i) => (
        <div key={l} className="flex min-w-0 flex-col items-center gap-0.5 px-1 text-center" style={i ? { borderLeft: `1px solid ${C.line}` } : undefined}>
          <Num size={24} color={c} className="truncate">{v}</Num>
          <span className="line-clamp-2 text-[11px] font-semibold leading-[14px] tracking-[0.2px]" style={{ color: C.ink3 }}>{l}</span>
        </div>
      ))}
    </Glass>
  );
}

function DayTile({ iso }: { iso: string }) {
  const a = useAccent();
  const d = tk(iso);
  const [n, m] = d.day.split('-');
  return (
    <span className="flex h-[52px] w-[52px] shrink-0 flex-col items-center justify-center rounded-[16px]" style={{ background: a.soft, color: a.deep }}>
      <Num size={20} color={a.deep}>{n}</Num>
      <span className="text-[11px] font-bold uppercase">{m.slice(0, 3)}</span>
    </span>
  );
}

function ResultCard({ x }: { x: MyExam }) {
  const t = useT();
  const body = (
    <Glass className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-semibold leading-[22px]" style={{ color: C.ink }}>{x.title}</p>
          <p className="text-[13px] font-medium" style={{ color: C.ink3 }}>{when(x.starts_at)}</p>
        </div>
        {x.published && x.result ? (
          <div className="flex flex-col items-center gap-1">
            <BandBox v={x.result.overall} size="lg" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.4px]" style={{ color: C.ink3 }}>Overall</span>
          </div>
        ) : null}
        {x.published ? <Icon name="chevronRight" size={20} color={C.ink3} /> : null}
      </div>
      {x.published && x.result ? (
        <SkillBands r={x.result} />
      ) : x.submitted === false ? (
        <Pill tone="none" icon="close" label={t('Imtihonga kelmagan')} />
      ) : (
        <p className="flex items-center gap-1.5 text-[14px] font-medium" style={{ color: C.ink2 }}>
          <Icon name="pending" size={18} color={C.warn} />
          {x.results_at ? `${t('Natija e’lon qilinadi')}: ${when(x.results_at)}` : t('Ishlar tekshirilmoqda')}
        </p>
      )}
    </Glass>
  );
  return x.published ? <Link href={`/dashboard/exams/${x.booking_id}`} className="block transition-transform active:scale-[0.99]">{body}</Link> : body;
}

function OpenCard({ s, busy, onBook }: { s: OpenSession; busy: boolean; onBook: () => void }) {
  const t = useT();
  const full = s.left <= 0;
  return (
    <Glass className="flex items-center gap-3 p-4">
      <DayTile iso={s.starts_at} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px] font-semibold leading-[22px]" style={{ color: C.ink }}>{s.title}</p>
        <p className="text-[13px] font-medium tabular-nums" style={{ color: C.ink3 }}>
          {tk(s.starts_at).week}, {tk(s.starts_at).time} · {full ? t('joy qolmagan') : `${s.left} ${t('ta joy')}`} · {s.price ? `${s.price.toLocaleString('ru-RU').replace(/,/g, ' ')} so‘m` : t('bepul')}
        </p>
      </div>
      <Button label={t('Yozilish')} disabled={full} loading={busy} onClick={onBook} />
    </Glass>
  );
}

function SlotSheet({ exam, studentId, onClose, onDone }: { exam: MyExam; studentId?: number; onClose: () => void; onDone: (text: string) => void }) {
  const t = useT();
  const a = useAccent();
  const q = useLoad(() => mock.slots(studentId), [studentId]);
  const [busy, setBusy] = useState<number | 'x' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const days = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of q.data ?? []) {
      const k = tk(s.starts_at).key;
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()];
  }, [q.data]);
  const pick = async (slot: Slot) => {
    setBusy(slot.id);
    setErr(null);
    try {
      await mock.bookSpeaking(slot.id, exam.booking_id);
      onDone(`Speaking: ${when(slot.starts_at)}`);
    } catch (e) {
      setErr(errText(e));
      q.reload();
    } finally {
      setBusy(null);
    }
  };
  return (
    <Sheet title={t('Speaking vaqti')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {err ? <p className="text-[14px] font-semibold" style={{ color: C.absent }}>{err}</p> : null}
        {q.loading ? (
          <Skeleton h={120} />
        ) : days.length === 0 ? (
          <p className="py-6 text-center text-[15px]" style={{ color: C.ink2 }}>{t('Bo‘sh speaking vaqti yo‘q. Markaz yangi vaqt qo‘shganda shu yerda chiqadi.')}</p>
        ) : (
          days.map(([k, list]) => (
            <div key={k} className="flex flex-col gap-2">
              <p className="text-[15px] font-bold first-letter:uppercase" style={{ color: C.ink }}>{tk(list[0].starts_at).week}, {tk(list[0].starts_at).day}</p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2">
                {list.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={busy !== null}
                    onClick={() => pick(s)}
                    className="app-tap flex h-12 flex-col items-center justify-center rounded-[14px] text-[15px] font-bold tabular-nums disabled:opacity-50"
                    style={{ background: a.soft, color: a.deep }}>
                    {busy === s.id ? '…' : tk(s.starts_at).time}
                    {s.room ? <span className="text-[10.5px] font-semibold opacity-70">{s.room}</span> : null}
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
        {exam.speaking ? (
          <Button
            kind="danger"
            label={t('Speaking vaqtini bekor qilish')}
            loading={busy === 'x'}
            onClick={async () => {
              setBusy('x');
              try {
                await mock.cancelSpeaking(exam.speaking!.id);
                onDone(t('Speaking vaqti bekor qilindi'));
              } catch (e) {
                setErr(errText(e));
              } finally {
                setBusy(null);
              }
            }}
          />
        ) : null}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ result */

type Tab = Skill | 'speaking';

export function ExamResultScreen({ id }: { id: number }) {
  const t = useT();
  const q = useLoad(() => mock.exam(id), [id]);
  return (
    <Screen title={t('Natija')} subtitle={q.data ? `${q.data.title} · ${when(q.data.starts_at)}` : undefined} back>
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorBox message={q.error} onRetry={q.reload} /> : q.data ? <Result x={q.data} /> : null}
    </Screen>
  );
}

function Result({ x }: { x: ExamDetail }) {
  const t = useT();
  const a = useAccent();
  const [tab, setTab] = useState<Tab>('listening');
  const [only, setOnly] = useState<'all' | 'wrong'>('wrong');
  const r = x.result;
  const correct = (s: Skill) => x.questions.filter((q) => q.skill === s && q.ok).length;
  const qs = x.questions.filter((q) => q.skill === tab && (only === 'all' || !q.ok));
  const total = (s: Skill) => x.questions.filter((q) => q.skill === s).length;

  return (
    <>
      <Glass strong className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="whitespace-nowrap text-[13px] font-semibold uppercase tracking-[0.5px]" style={{ color: C.ink3 }}>Overall band</p>
          <Num size={52} color={a.deep}>{band(r.overall)}</Num>
          <p className="truncate text-[14px] font-medium" style={{ color: C.ink2 }}>{x.name}</p>
        </div>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-2">
          {([['Listening', r.listening, r.listening_raw], ['Reading', r.reading, r.reading_raw], ['Writing', r.writing, null], ['Speaking', r.speaking, null]] as const).map(([k, v, raw]) => (
            <div key={k} className="flex min-w-0 flex-col items-center gap-1 rounded-[16px] px-1 py-2 sm:min-w-[96px] sm:px-2" style={{ background: 'rgba(255,255,255,0.75)' }}>
              <BandBox v={v} />
              <span className="max-w-full truncate text-[11.5px] font-semibold" style={{ color: C.ink3 }}>{k}</span>
              <span className="text-[11px] font-medium tabular-nums" style={{ color: C.ink3 }}>{raw !== null && raw !== undefined ? `${raw}/40` : '\u00a0'}</span>
            </div>
          ))}
        </div>
      </Glass>

      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { key: 'listening', label: 'Listening' },
          { key: 'reading', label: 'Reading' },
          { key: 'writing', label: 'Writing' },
          { key: 'speaking', label: 'Speaking' },
        ]}
      />

      {tab === 'listening' || tab === 'reading' ? (
        <>
          <div className="flex items-center gap-3">
            <Chips value={only} onChange={setOnly} items={[{ key: 'wrong', label: `${t('Xatolar')} · ${total(tab) - correct(tab)}` }, { key: 'all', label: `${t('Hammasi')} · ${total(tab)}` }]} />
          </div>
          {qs.length === 0 ? (
            <Empty icon="checkAll" title={only === 'wrong' ? t('Xato yo‘q') : t('Savollar yo‘q')} text={only === 'wrong' ? t('Bu bo‘limdagi hamma javob to‘g‘ri.') : undefined} />
          ) : (
            <Review x={x} skill={tab} qs={qs} />
          )}
        </>
      ) : null}

      {tab === 'writing'
        ? x.writing.map((w) => (
            <Section key={w.task} title={`Task ${w.task}`} action={w.score ? <BandBox v={w.score.band} /> : undefined}>
              <Glass className="flex flex-col gap-3 p-4">
                <details>
                  <summary className="cursor-pointer text-[14px] font-semibold" style={{ color: C.ink2 }}>{t('Topshiriq')}</summary>
                  <p className="mt-2 whitespace-pre-wrap text-[15px] leading-[22px]" style={{ color: C.ink }}>{w.prompt}</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {w.image ? <img src={fileUrl(w.image)} alt="" className="mt-2 max-h-72 rounded-[12px] bg-white object-contain" /> : null}
                </details>
                <p className="text-[13px] font-semibold tabular-nums" style={{ color: w.words < w.min_words ? C.warn : C.ink3 }}>
                  {w.words} {t('so‘z')}{w.words < w.min_words ? ` · ${t('kamida')} ${w.min_words}` : ''}
                </p>
                <p className="whitespace-pre-wrap rounded-[16px] bg-white/80 p-4 font-serif text-[17px] leading-[28px]" style={{ color: C.ink }}>{w.answer || <span className="italic" style={{ color: C.none }}>{t('Yozilmagan')}</span>}</p>
                {w.score ? (
                  <>
                    <Criteria items={[[w.task === 1 ? 'Task Achievement' : 'Task Response', w.score.ta], ['Coherence & Cohesion', w.score.cc], ['Lexical Resource', w.score.lr], ['Grammar', w.score.gra]]} />
                    {w.score.feedback ? <Feedback text={w.score.feedback} /> : null}
                  </>
                ) : null}
              </Glass>
            </Section>
          ))
        : null}

      {tab === 'speaking' ? (
        x.speaking?.score ? (
          <Glass className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <p className="text-[15px] font-medium" style={{ color: C.ink2 }}>{when(x.speaking.at)}</p>
              <BandBox v={x.speaking.score.band} />
            </div>
            <Criteria items={[['Fluency & Coherence', x.speaking.score.fc], ['Lexical Resource', x.speaking.score.lr], ['Grammar', x.speaking.score.gra], ['Pronunciation', x.speaking.score.p]]} />
            {x.speaking.score.feedback ? <Feedback text={x.speaking.score.feedback} /> : null}
          </Glass>
        ) : (
          <Empty icon="mic" title={t('Speaking natijasi yo‘q')} />
        )
      ) : null}
    </>
  );
}

/* ------------------------------------------------------- question review */

const optText = (opts: Option[] | undefined, key: string) => {
  const txt = opts?.find((o) => o.key === key)?.text;
  return txt && txt.trim().toUpperCase() !== key.toUpperCase() ? txt : undefined;
};
/** Options worth listing: a map's bare letters (A = "A") say nothing. */
const meaningful = (opts: Option[]) => opts.some((o) => o.text.trim().toUpperCase() !== o.key.toUpperCase());
const withText = (opts: Option[] | undefined, key: string) => {
  const txt = optText(opts, key);
  return txt ? `${key} — ${txt}` : key;
};

/** The questions of one skill, grouped as on the paper, each with its text, options and both answers. */
function Review({ x, skill, qs }: { x: ExamDetail; skill: Skill; qs: Question[] }) {
  const t = useT();
  const parts = x.parts.filter((p) => p.skill === skill);
  const byPart = parts.map((p) => ({ p, groups: x.groups.map((g, gi) => ({ g, items: qs.filter((q) => q.g === gi) })).filter(({ g, items }) => g.part === p.part && items.length) })).filter((b) => b.groups.length);
  return (
    <>
      {byPart.map(({ p, groups }) => (
        <section key={p.part} className="flex flex-col gap-2.5">
          <div className="flex items-baseline gap-2 px-0.5">
            <h3 className="text-[20px] font-bold tracking-[-0.3px]" style={{ color: C.ink }}>{skill === 'reading' ? `Passage ${p.part}` : `Part ${p.part}`}</h3>
            {p.title && !/^(part|passage|section)\s*\d+$/i.test(p.title.trim()) ? <span className="min-w-0 truncate text-[14px] font-medium" style={{ color: C.ink3 }}>{p.title}</span> : null}
          </div>
          {p.audio ? <audio controls preload="none" src={fileUrl(p.audio)} className="h-10 w-full" aria-label={`Part ${p.part} audio`} /> : null}
          {p.passage ? (
            <Glass className="px-4 py-3">
              <details>
                <summary className="cursor-pointer text-[15px] font-semibold" style={{ color: C.ink2 }}>{t('Matnni ko‘rish')}</summary>
                <div className="mt-3 max-h-[60vh] overflow-y-auto whitespace-pre-wrap pr-1 font-serif text-[16px] leading-[26px]" style={{ color: C.ink }}>{p.passage}</div>
              </details>
            </Glass>
          ) : null}
          {groups.map(({ g, items }) => <GroupReview key={`${g.from}`} g={g} items={items} />)}
        </section>
      ))}
    </>
  );
}

function GroupReview({ g, items }: { g: QGroup; items: Question[] }) {
  const t = useT();
  const a = useAccent();
  const multi = g.type === 'mcq_multi';
  const showShared = g.options.length > 0 && !multi && meaningful(g.options);
  return (
    <Glass className="flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-1">
        <p className="text-[13px] font-bold uppercase tracking-[0.5px]" style={{ color: a.deep }}>
          {t('Savollar')} {g.from === g.to ? g.from : `${g.from}–${g.to}`}
        </p>
        {g.instructions ? <p className="whitespace-pre-wrap text-[14px] leading-[20px]" style={{ color: C.ink2 }}>{g.instructions}</p> : null}
        {g.word_limit && !g.instructions.toLowerCase().includes(g.word_limit.toLowerCase()) ? <p className="text-[13px] font-semibold" style={{ color: C.ink3 }}>{g.word_limit}</p> : null}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {g.image ? <img src={fileUrl(g.image)} alt="" className="max-h-80 w-full rounded-[14px] bg-white object-contain" /> : null}
      {showShared ? (
        <div className="grid gap-x-4 gap-y-1 rounded-[14px] bg-white/70 px-3 py-2.5 sm:grid-cols-2">
          {g.options.map((o) => (
            <p key={o.key} className="text-[14px] leading-[20px]" style={{ color: C.ink }}>
              <span className="mr-1.5 font-bold" style={{ color: a.deep }}>{o.key}</span>
              {o.text}
            </p>
          ))}
        </div>
      ) : null}
      {multi ? <MultiReview g={g} items={items} /> : (
        <ol className="flex flex-col">
          {items.map((q, i) => <QuestionRow key={q.n} q={q} opts={q.options ?? g.options} last={i === items.length - 1} />)}
        </ol>
      )}
    </Glass>
  );
}

function NumBadge({ n, ok }: { n: number | string; ok: boolean }) {
  return (
    <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 text-[13px] font-extrabold tabular-nums" style={{ background: ok ? C.presentSoft : C.absentSoft, color: ok ? C.present : C.absent }}>
      {n}
    </span>
  );
}

function QuestionRow({ q, opts, last }: { q: Question; opts?: Option[]; last: boolean }) {
  const t = useT();
  const choice = !!q.options?.length;
  return (
    <li className="flex gap-3 py-3" style={last ? undefined : { borderBottom: `1px solid ${C.line}` }}>
      <NumBadge n={q.n} ok={q.ok} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {q.text ? <p className="break-words text-[16px] leading-[23px]" style={{ color: C.ink }}>{q.text}</p> : null}
        {choice ? (
          <div className="flex flex-col gap-1">
            {q.options!.map((o) => {
              const right = o.key === q.correct;
              const mine = o.key === q.given;
              const bg = right ? C.presentSoft : mine ? C.absentSoft : 'transparent';
              const fg = right ? C.present : mine ? C.absent : C.ink2;
              return (
                <div key={o.key} className="flex items-start gap-2 rounded-[10px] px-2.5 py-1.5 text-[15px] leading-[21px]" style={{ background: bg, color: fg }}>
                  <span className="font-bold">{o.key}</span>
                  <span className={cx('min-w-0 flex-1', mine && !right && 'line-through')}>{o.text}</span>
                  {right ? <Icon name="check" size={17} color={C.present} /> : mine ? <Icon name="close" size={17} color={C.absent} /> : null}
                </div>
              );
            })}
            {!q.given ? <p className="text-[13px] italic" style={{ color: C.none }}>{t('javob berilmagan')}</p> : null}
          </div>
        ) : (
          <Answers q={q} opts={opts} />
        )}
      </div>
    </li>
  );
}

function Answers({ q, opts }: { q: Question; opts?: Option[] }) {
  const t = useT();
  const { role } = useAuth();
  return (
    <div className="flex flex-col gap-1 text-[15px] leading-[21px]">
      <p className="flex flex-wrap gap-x-1.5">
        <span className="font-medium" style={{ color: C.ink3 }}>{role === 'teacher' ? t('O‘quvchi javobi') : t('Sizning javobingiz')}:</span>
        {q.given ? (
          <span className={cx('break-words font-semibold', !q.ok && 'line-through')} style={{ color: q.ok ? C.present : C.absent }}>{withText(opts, q.given)}</span>
        ) : (
          <span className="italic" style={{ color: C.none }}>{t('javob berilmagan')}</span>
        )}
      </p>
      {q.ok ? null : (
        <p className="flex flex-wrap gap-x-1.5">
          <span className="font-medium" style={{ color: C.ink3 }}>{t('To‘g‘ri javob')}:</span>
          <span className="break-words font-bold" style={{ color: C.present }}>{withText(opts, q.correct)}</span>
        </p>
      )}
    </div>
  );
}

/** "Choose TWO letters": one stem, one option list, the right letters and the chosen ones marked. */
function MultiReview({ g, items }: { g: QGroup; items: Question[] }) {
  const t = useT();
  const right = (items[0]?.correct || '').split(/,\s*/).filter(Boolean);
  const mine = (items[0]?.given || '').split(/,\s*/).filter(Boolean);
  const okN = items.filter((q) => q.ok).length;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-3">
        <NumBadge n={g.from === g.to ? g.from : `${g.from}–${g.to}`} ok={okN === items.length} />
        <p className="min-w-0 flex-1 break-words text-[16px] leading-[23px]" style={{ color: C.ink }}>{items[0]?.text}</p>
      </div>
      <div className="flex flex-col gap-1">
        {g.options.map((o) => {
          const r = right.includes(o.key);
          const m = mine.includes(o.key);
          return (
            <div key={o.key} className="flex items-start gap-2 rounded-[10px] px-2.5 py-1.5 text-[15px] leading-[21px]" style={{ background: r ? C.presentSoft : m ? C.absentSoft : 'transparent', color: r ? C.present : m ? C.absent : C.ink2 }}>
              <span className="font-bold">{o.key}</span>
              <span className={cx('min-w-0 flex-1', m && !r && 'line-through')}>{o.text}</span>
              {r ? <Icon name="check" size={17} color={C.present} /> : m ? <Icon name="close" size={17} color={C.absent} /> : null}
            </div>
          );
        })}
      </div>
      <p className="text-[13px] font-semibold" style={{ color: C.ink3 }}>{okN}/{items.length} {t('to‘g‘ri')}{mine.length ? '' : ` · ${t('javob berilmagan')}`}</p>
    </div>
  );
}

function Criteria({ items }: { items: [string, number][] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map(([k, v]) => (
        <div key={k} className="flex items-center justify-between gap-2 rounded-[14px] bg-white/75 px-3 py-2">
          <span className="text-[13px] font-semibold leading-[17px]" style={{ color: C.ink2 }}>{k}</span>
          <Num size={17}>{Number(v).toFixed(1)}</Num>
        </div>
      ))}
    </div>
  );
}

function Feedback({ text }: { text: string }) {
  const t = useT();
  const a = useAccent();
  return (
    <div className="rounded-[16px] p-3.5" style={{ background: a.soft }}>
      <p className="mb-1 text-[12px] font-bold uppercase tracking-[0.5px]" style={{ color: a.deep }}>{t('Ustoz izohi')}</p>
      <p className="whitespace-pre-wrap text-[15px] leading-[22px]" style={{ color: C.ink }}>{text}</p>
    </div>
  );
}

/* ----------------------------------------------------------- in journals */

/** A student's or parent's own mocks, for the journal screen. */
export function LearnerMocks({ studentId }: { studentId?: number }) {
  const t = useT();
  const q = useLoad(() => mock.my(studentId), [studentId]);
  const done = (q.data ?? []).filter((x) => x.status === 'finished' && x.submitted !== false);
  if (!done.length) return null;
  return (
    <Section title={t('IELTS mock')}>
      <div className="flex flex-col gap-2.5">
        {done.slice(0, 6).map((x) => <ResultCard key={x.booking_id} x={x} />)}
      </div>
    </Section>
  );
}

const MIN_BANDS = ['all', '5.5', '6', '6.5', '7'] as const;
type MinBand = (typeof MIN_BANDS)[number];

/** A teacher's group mocks for the month, filterable by overall band. */
export function GroupMocks({ rows }: { rows: { student: { id: number; first_name: string; last_name: string }; mocks?: MockMark[] }[] }) {
  const t = useT();
  const [min, setMin] = useState<MinBand>('all');
  const all = rows.flatMap((r) => (r.mocks ?? []).map((m) => ({ r, m })));
  if (!all.length) return null;
  const list = all
    .filter(({ m }) => min === 'all' || (m.overall !== null && m.overall >= Number(min)))
    .sort((x, y) => (y.m.overall ?? -1) - (x.m.overall ?? -1));
  return (
    <Section title={t('IELTS mock')}>
      <Chips<MinBand> value={min} onChange={setMin} items={MIN_BANDS.map((k) => ({ key: k, label: k === 'all' ? `${t('Hammasi')} · ${all.length}` : `${k}+` }))} />
      {list.length === 0 ? (
        <Empty icon="quiz" title={t('Bu bandga yetganlar yo‘q')} />
      ) : (
        <Glass className="px-4 py-1">
          {list.map(({ r, m }, i) => (
            <Link key={m.booking_id} href={`/dashboard/exams/${m.booking_id}`} className="flex flex-col gap-2 py-3 transition-opacity active:opacity-60" style={i < list.length - 1 ? { borderBottom: `1px solid ${C.line}` } : undefined}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold leading-[21px]" style={{ color: C.ink }}>{r.student.first_name} {r.student.last_name}</p>
                  <p className="truncate text-[13px] font-medium" style={{ color: C.ink3 }}>
                    {tk(`${m.date}T00:00:00+05:00`).day} · {m.title}
                    {m.published ? '' : ` · ${t('e’lon qilinmagan')}`}
                  </p>
                </div>
                <BandBox v={m.overall} size="lg" />
              </div>
              <SkillBands r={{ listening: m.listening, reading: m.reading, writing: m.writing, speaking: m.speaking } as MyExam['result']} />
            </Link>
          ))}
        </Glass>
      )}
    </Section>
  );
}
