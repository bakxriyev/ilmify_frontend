'use client';
/* The Jurnal tab (Davomat / Uy ishlari): the mobile app's student/attendance.tsx and features/learn/Journal.tsx. */
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { coins, fileUrl as lmsFile, lms, useFeatures, type MarkCell, type MarkLesson, type Review } from '@/lib/lms';
import { app, historyLinks, monthMarks, tally, type MonthlyGrid, type Student } from '../api';
import { dayKey, dayLabel, fromKey, weekday } from '../format';
import { AttendanceGrid, HW_PASS, HwMark, JournalSwitch, type CellInfo, type GridLesson, type GridPerson, type HwValue, type JournalView } from '../Grid';
import { useT } from '../i18n';
import { Icon } from '../Icon';
import { Button, Empty, ErrorBox, Glass, Loading, MonthSwitcher, Num, Pill, Row, Screen, Segmented, Skeleton, useAccent, useLoad } from '../kit';
import { ChildPicker, Sheet, useChild } from '../learner';
import { GroupMocks, LearnerMocks } from './Exams';
import { C } from '../theme';

export type JView = 'att' | 'hw';
const pad = (n: number) => String(n).padStart(2, '0');
const monthOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const col = (v: number, pass: number) => (v >= 85 ? C.present : v >= pass ? C.warn : C.absent);
const attPct = (cells: MarkCell[]) => {
  const marked = cells.filter((c) => c.present !== null && c.present !== undefined);
  return marked.length ? Math.round((marked.filter((c) => c.present).length / marked.length) * 100) : null;
};

export function ViewSwitch({ value, onChange }: { value: JView; onChange: (v: JView) => void }) {
  const t = useT();
  return <Segmented value={value} onChange={onChange} items={[{ key: 'att', label: t('Davomat') }, { key: 'hw', label: t('Uy ishlari') }]} />;
}

/* --------------------------------------------------------- student/parent */

export function LearnerJournal() {
  const t = useT();
  const { role, user } = useAuth();
  const parent = role === 'parent';
  const f = useFeatures();
  const kids = useChild();
  const hw = !!f && f.homework_mode !== 'off';
  const sid = parent ? kids.child?.id : user?.id;
  const q = useLoad(() => (sid ? app.student(sid) : Promise.resolve(null)), [sid]);
  return (
    <Screen title={hw ? t('Jurnal') : t('Davomat')} subtitle={parent && kids.child ? kids.child.first_name : undefined}>
      {parent ? <ChildPicker kids={kids.kids} child={kids.child} pick={kids.pick} /> : null}
      {q.loading || (parent && kids.loading) ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : q.data ? (
        <AttendanceView student={q.data} />
      ) : parent ? (
        <Empty icon="family" title={t('Farzand biriktirilmagan')} />
      ) : null}
      {f?.cd_mock && sid ? <LearnerMocks studentId={parent ? Number(sid) : undefined} /> : null}
    </Screen>
  );
}

export interface BoardStat { n: number | string; label: string; color: string }

/**
 * The journal table everyone sees the same way: a summary card, the ✓ / % switch and one grid
 * (attendance ticks or homework percents, unit codes under the days). Only the teacher passes
 * onCell / onLesson, and those work in the ✓ (attendance) view only.
 */
export function JournalBoard({ hwOn, attStats, hwStats, grid, people, hw, hwAvg, units, meId, meLabel, leftDates, onCell, onLesson, lessonStatus }: {
  hwOn: boolean;
  attStats: BoardStat[];
  hwStats: BoardStat[];
  grid: MonthlyGrid | undefined;
  people: GridPerson[];
  hw?: Record<string, Record<string, HwValue>>;
  hwAvg?: Record<string, number | null | undefined>;
  units?: Record<string, string>;
  meId?: string | number;
  meLabel?: string | null;
  leftDates?: Record<string, string | null | undefined>;
  onCell?: (c: CellInfo) => void;
  onLesson?: (l: GridLesson) => void;
  lessonStatus?: Record<string, 'marked' | 'partial' | 'unmarked'>;
}) {
  const t = useT();
  const [view, setView] = useState<JournalView>('att');
  const v: JournalView = hwOn ? view : 'att';
  const stats = v === 'hw' ? hwStats : attStats;
  return (
    <>
      <Glass className="flex items-center py-4">
        {stats.map((x, i) => (
          <Fragment key={x.label}>
            {i ? <span className="w-px self-stretch" style={{ background: C.line }} /> : null}
            <TallyCell n={x.n} label={x.label} color={x.color} />
          </Fragment>
        ))}
      </Glass>
      {hwOn ? (
        <div className="flex items-center gap-3 px-1">
          <h3 className="flex-1 text-[17px] font-bold" style={{ color: C.ink }}>{v === 'hw' ? t('Uy ishi foizi') : t('Davomat')}</h3>
          <JournalSwitch value={view} onChange={setView} />
        </div>
      ) : null}
      <AttendanceGrid
        grid={grid}
        people={people}
        meId={meId}
        meLabel={meLabel}
        leftDates={leftDates}
        view={v}
        hw={hw}
        hwAvg={hwAvg}
        units={units}
        lessonStatus={v === 'att' ? lessonStatus : undefined}
        onCell={v === 'att' ? onCell : undefined}
        onLesson={v === 'att' ? onLesson : undefined}
      />
    </>
  );
}

/** Homework of a group's month as the board's maps (shared by the student and the teacher views). */
export function hwMaps(rows: { id: number | string; avg: number | null; cells: { lesson_id: number; hw?: number | null }[] }[], lessons: MarkLesson[], examLabel: string) {
  const hw: Record<string, Record<string, HwValue>> = {};
  const hwAvg: Record<string, number | null> = {};
  for (const r of rows) {
    const m: Record<string, HwValue> = {};
    for (const c of r.cells) m[String(c.lesson_id)] = c.hw;
    hw[String(r.id)] = m;
    hwAvg[String(r.id)] = r.avg;
  }
  const units: Record<string, string> = {};
  for (const l of lessons) {
    const code = l.day_type === 'exam' ? examLabel : l.day_type === 'revision' ? 'Rev' : l.unit?.code || '';
    if (code) units[String(l.id)] = code;
  }
  return { hw, hwAvg, units };
}

export function AttendanceView({ student }: { student: Student }) {
  const t = useT();
  const { role } = useAuth();
  const links = historyLinks(student);
  const startMonth = (l?: (typeof links)[number]) => {
    const n = l?.left_date ? fromKey(dayKey(l.left_date)) : new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  };
  const [gid, setGid] = useState(links[0] ? String(links[0].group_id) : '');
  const [month, setMonth] = useState(() => startMonth(links[0]));
  useEffect(() => {
    setGid(links[0] ? String(links[0].group_id) : '');
    setMonth(startMonth(links[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student.id]);
  const link = links.find((l) => String(l.group_id) === gid) ?? links[0];
  // Students see the whole group; a parent sees only their own child's row.
  const whole = role === 'student' && !link?.left_date;
  const f = useFeatures();
  // Davomat and uy ishi share one grid: the corner switch swaps ticks for homework percents.
  const hwOn = !!f && f.homework_mode !== 'off';
  const q = useLoad(async () => {
    if (!link) return undefined;
    const [grid, people, marks] = await Promise.all([
      app.monthly(link.group_id, month),
      whole ? app.groupStudents(link.group_id).catch(() => [] as Student[]) : Promise.resolve([] as Student[]),
      hwOn ? lms.studentMarks(monthOf(month), Number(student.id)).catch(() => []) : Promise.resolve([]),
    ]);
    const g = marks.find((m) => String(m.group.id) === String(link.group_id));
    const rows = (g?.rows ?? (g ? [{ student_id: Number(student.id), avg: g.avg, cells: g.cells }] : [])).map((r) => ({ id: r.student_id, avg: r.avg, cells: r.cells }));
    const { hw, hwAvg, units } = hwMaps(rows, g?.lessons ?? [], t('Imtihon'));
    return { grid, people: people.some((p) => String(p.id) === String(student.id)) ? people : [student, ...people], hw, hwAvg, units, mine: g?.avg ?? null, groupAvg: g?.group_avg ?? null };
  }, [link?.group_id, month.getTime(), whole, student.id, hwOn]);

  if (!links.length) return <Empty icon="calendar" title={t('Davomat yo‘q')} text={t('Guruhga qo‘shilgandan keyin davomat shu yerda ko‘rinadi.')} />;
  const marks = monthMarks(q.data?.grid, student.id, link?.joined_date, link?.left_date);
  const c = tally(marks);

  return (
    <>
      {links.length > 1 ? (
        <Segmented
          value={gid}
          onChange={(id) => {
            setGid(id);
            setMonth(startMonth(links.find((l) => String(l.group_id) === id)));
          }}
          items={links.map((l) => ({ key: String(l.group_id), label: l.group?.name ?? t('Guruh') }))}
        />
      ) : null}
      {link?.left_date ? (
        <Glass className="flex items-center gap-2 px-4 py-3">
          <Icon name="door" size={18} color={C.warn} />
          <p className="flex-1 text-[13px] font-medium" style={{ color: C.ink2 }}>{t('{g}: {d} kuni guruhdan chiqqan. Quyida eski davomat.', { g: link.group?.name ?? t('Guruh'), d: dayLabel(dayKey(link.left_date)) })}</p>
        </Glass>
      ) : null}
      <MonthSwitcher date={month} onChange={setMonth} />
      {q.loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton h={92} />
          <Skeleton h={300} />
        </div>
      ) : q.error && !q.data ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : (
        <>
          {marks.length ? (
            <JournalBoard
              hwOn={hwOn}
              attStats={[
                { n: c.present, label: t('Keldi'), color: C.present },
                { n: c.absent, label: t('Kelmadi'), color: C.absent },
                { n: c.percent === null ? '—' : `${c.percent}%`, label: t('Davomat'), color: C.ink },
              ]}
              hwStats={[
                { n: pctText(q.data?.mine), label: role === 'student' ? t('Sizning uy ishingiz') : t('Uy ishi'), color: pctColor(q.data?.mine) },
                { n: pctText(q.data?.groupAvg), label: t('Guruh o‘rtachasi'), color: pctColor(q.data?.groupAvg) },
              ]}
              grid={q.data?.grid}
              people={q.data?.people ?? [student]}
              meId={student.id}
              meLabel={role === 'student' ? 'Siz' : null}
              leftDates={link?.left_date ? { [String(student.id)]: link.left_date } : undefined}
              hw={q.data?.hw}
              hwAvg={q.data?.hwAvg}
              units={q.data?.units}
            />
          ) : (
            <Empty icon="calendar" title={t('Bu oyda dars yo‘q')} text={t('Boshqa oyni tanlab ko‘ring.')} />
          )}
        </>
      )}
    </>
  );
}

export const pctText = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Math.round(v)}%`);
export const pctColor = (v: number | null | undefined) => (v === null || v === undefined ? C.ink3 : v >= HW_PASS ? C.present : C.absent);

function TallyCell({ n, label, color }: { n: number | string; label: string; color: string }) {
  return (
    <span className="flex flex-1 flex-col items-center gap-0.5">
      <Num size={26} color={color}>{n}</Num>
      <span className="text-[13px] font-medium" style={{ color: C.ink3 }}>{label}</span>
    </span>
  );
}

/* ------------------------------------------------------------ marks grid */

function Head({ l }: { l: MarkLesson }) {
  const t = useT();
  return (
    <span className="flex w-12 flex-col items-center gap-0.5" style={{ opacity: l.future ? 0.4 : 1 }}>
      <span className="h-3.5 max-w-full truncate text-[10px] font-extrabold" style={{ color: '#2F7FD6' }}>{l.day_type === 'exam' ? t('Imtihon') : l.unit ? l.unit.code || l.unit.title.slice(0, 5) : ''}</span>
      <Num size={15}>{Number(l.date.slice(8))}</Num>
      <span className="text-[11px] font-semibold" style={{ color: C.ink3 }}>{weekday(l.date.slice(0, 10), true)}</span>
    </span>
  );
}

function Cell({ c, pass, view }: { c?: MarkCell; pass: number; view: JView }) {
  const t = useT();
  let inner: React.ReactNode = <span style={{ color: C.none }}>·</span>;
  let bg: string | undefined;
  if (view === 'att') {
    if (c?.present === false) {
      inner = <span className="text-[11px] font-extrabold" style={{ color: C.absent }}>{t('yo‘q')}</span>;
      bg = C.absentSoft;
    } else if (c?.present) {
      inner = <Icon name="check" size={17} color={C.present} weight={700} />;
      bg = C.presentSoft;
    }
  } else if (c?.hw === null || c?.hw === -1 || typeof c?.hw === 'number') inner = <HwMark v={c.hw} />;
  else if (c) inner = <span style={{ color: C.none }}>−</span>;
  return <span className="flex h-10 w-12 items-center justify-center rounded-xl" style={{ background: bg }}>{inner}</span>;
}

function Legend({ view }: { view: JView }) {
  const t = useT();
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-[13px] font-medium" style={{ color: C.ink3 }}>
      {view === 'att' ? (
        <>
          <span><b style={{ color: C.present }}>✓</b> {t('darsda bor')}</span>
          <span><b style={{ color: C.absent }}>{t('yo‘q')}</b> {t('darsda yo‘q')}</span>
        </>
      ) : (
        <>
          <span><b style={{ color: C.present }}>%</b> {t('natija')}</span>
          <span><b style={{ color: C.absent }}>✕</b> {t('vazifa yo‘q')}</span>
          <span><b style={{ color: '#2F7FD6' }}>?</b> {t('tekshirilmoqda')}</span>
        </>
      )}
    </p>
  );
}

export function StudentMarks({ studentId, view = 'hw' }: { studentId?: number; view?: JView }) {
  const t = useT();
  const f = useFeatures();
  const [d, setD] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const q = useLoad(() => lms.studentMarks(monthOf(d), studentId), [monthOf(d), studentId]);
  const pass = f?.unlock_percent ?? 80;
  return (
    <>
      <MonthSwitcher date={d} onChange={setD} />
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorBox message={q.error} onRetry={q.reload} /> : !q.data?.length ? (
        <Empty icon="table" title={t('Guruh topilmadi')} />
      ) : (
        <>
          {q.data.map((g) => {
            const days = g.lessons.filter((l) => l.day_type !== 'holiday');
            const big = view === 'att' ? attPct(g.cells) : g.avg;
            return (
              <Glass strong key={g.group.id} className="overflow-hidden">
                <div className="flex items-center gap-3 border-b px-4 py-3" style={{ borderColor: C.line }}>
                  <p className="min-w-0 flex-1 truncate text-[17px] font-semibold" style={{ color: C.ink }}>{g.group.name}</p>
                  <span className="text-right">
                    <Num size={20} color={big === null ? C.none : col(big, view === 'att' ? 75 : pass)}>{big === null ? '—' : `${big}%`}</Num>
                    <span className="block text-[11px] font-semibold" style={{ color: C.ink3 }}>{view === 'att' ? t('davomat') : t('guruh: {v}', { v: g.group_avg === null ? '—' : `${g.group_avg}%` })}</span>
                  </span>
                </div>
                {!days.length ? (
                  <p className="p-4 text-[15px]" style={{ color: C.ink2 }}>{t('Bu oyda dars yo‘q')}</p>
                ) : (
                  <div className="app-noscroll flex gap-1 overflow-x-auto p-2">
                    {days.map((l) => (
                      <span key={l.id} className="flex flex-col items-center gap-1.5">
                        <Head l={l} />
                        <Cell c={g.cells.find((c) => c.lesson_id === l.id)} pass={pass} view={view} />
                      </span>
                    ))}
                  </div>
                )}
              </Glass>
            );
          })}
          <Legend view={view} />
        </>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- teacher */

type TTab = 'grid' | 'reviews';

export function TeacherJournal() {
  const t = useT();
  const a = useAccent();
  const { user } = useAuth();
  const f = useFeatures();
  const groups = useLoad(async () => {
    const r = await app.teacherGroups(user!.id);
    const seen = new Set<number>();
    return [...(r.main_groups || []), ...(r.support_groups || [])].map((x) => ({ id: Number(x.id), name: x.name })).filter((g) => !seen.has(g.id) && seen.add(g.id));
  }, [user?.id]);
  const [pick, setPick] = useState<number | null>(null);
  const group = pick ?? groups.data?.[0]?.id ?? null;
  const [d, setD] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [tab, setTab] = useState<TTab>('grid');
  const [view, setView] = useState<JView>('att');
  const [grant, setGrant] = useState<{ id: number; name: string } | null>(null);
  const q = useLoad(() => (group ? lms.marks(group, monthOf(d)) : Promise.resolve(null)), [group, monthOf(d)]);
  const g = q.data;
  const days = g?.lessons.filter((l) => l.day_type !== 'holiday') || [];
  const pass = g?.unlock_percent ?? 80;
  const units = f?.homework_mode === 'units';

  return (
    <Screen back title={t('Jurnal')} subtitle={t('Guruh natijalari')} wide>
      {groups.data && groups.data.length > 1 ? (
        <div className="app-noscroll -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          {groups.data.map((x) => (
            <button key={x.id} type="button" onClick={() => setPick(x.id)} aria-pressed={group === x.id} className="app-tap app-glass app-glass-strong h-10 shrink-0 rounded-full px-4 text-[14px]" style={group === x.id ? { background: a.tint, color: '#fff', fontWeight: 700, borderColor: a.tint } : { color: C.ink2, fontWeight: 600 }}>
              {x.name}
            </button>
          ))}
        </div>
      ) : null}
      {units ? <Segmented<TTab> value={tab} onChange={setTab} items={[{ key: 'grid', label: t('Jurnal') }, { key: 'reviews', label: 'Writing / Speaking' }]} /> : null}
      {tab === 'reviews' ? (
        <Reviews group={group} />
      ) : (
        <>
          <MonthSwitcher date={d} onChange={setD} />
          <div className="flex items-center gap-3 px-1">
            <h3 className="flex-1 text-[17px] font-bold" style={{ color: C.ink }}>{view === 'hw' ? t('Uy ishi foizi') : t('Davomat')}</h3>
            <JournalSwitch value={view} onChange={setView} />
          </div>
          {groups.loading || q.loading ? <Loading /> : !groups.data?.length ? <Empty icon="groups" title={t('Sizda guruh yo‘q')} /> : q.error && !g ? <ErrorBox message={q.error} onRetry={q.reload} /> : !g?.rows.length ? (
            <Empty icon="people" title={t('Guruhda o‘quvchi yo‘q')} />
          ) : (
            <>
              <Glass strong className="overflow-hidden">
                <div className="flex">
                  <div className="w-[150px] shrink-0 border-r-2 bg-white/55 md:w-[200px]" style={{ borderColor: C.line }}>
                    <div className="flex h-16 items-end border-b-2 px-3 pb-2 text-[11px] font-semibold" style={{ borderColor: C.line, color: C.ink3 }}>{t('O‘QUVCHI')}</div>
                    {g.rows.map((r, i) => (
                      <button key={r.student.id} type="button" disabled={!f?.coins} onClick={() => setGrant({ id: r.student.id, name: `${r.student.first_name} ${r.student.last_name}` })} aria-label={f?.coins ? t('{n}ga coin berish', { n: r.student.first_name }) : undefined} className="flex h-12 w-full items-center gap-2 px-3 text-left" style={{ background: i % 2 ? 'rgba(14,21,48,0.025)' : undefined }}>
                        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold" style={{ color: C.ink }}>{r.student.first_name} {r.student.last_name?.[0] || ''}.</span>
                        {f?.coins ? <Icon name="coin" size={16} color={C.warn} /> : null}
                      </button>
                    ))}
                  </div>
                  <div className="app-noscroll min-w-0 flex-1 overflow-x-auto">
                    <div className="w-max">
                      <div className="flex h-16 items-end gap-1 border-b-2 px-1 pb-1" style={{ borderColor: C.line }}>
                        {days.map((l) => <Head key={l.id} l={l} />)}
                        <span className="w-12 pb-1 text-center text-[11px] font-semibold" style={{ color: C.ink3 }}>{t('O‘RT.')}</span>
                      </div>
                      {g.rows.map((r, i) => {
                        const v = view === 'att' ? attPct(r.cells) : r.avg;
                        return (
                          <div key={r.student.id} className="flex h-12 items-center gap-1 px-1" style={{ background: i % 2 ? 'rgba(14,21,48,0.025)' : undefined }}>
                            {days.map((l) => <Cell key={l.id} c={r.cells.find((c) => c.lesson_id === l.id)} pass={pass} view={view} />)}
                            <span className="w-12 text-center"><Num size={13} color={v === null ? C.none : (view === 'att' ? col(v, 75) : v >= HW_PASS ? C.present : C.absent)}>{v === null ? '—' : `${v}%`}</Num></span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </Glass>
              <Legend view={view} />
              {f?.cd_mock ? <GroupMocks rows={g.rows} /> : null}
            </>
          )}
        </>
      )}
      {grant ? <GrantSheet who={grant} onClose={() => setGrant(null)} /> : null}
    </Screen>
  );
}

function GrantSheet({ who, onClose }: { who: { id: number; name: string }; onClose: () => void }) {
  const t = useT();
  const [amount, setAmount] = useState(10);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Sheet title={t('Coin berish')} onClose={onClose}>
      <p className="-mt-2 text-[15px]" style={{ color: C.ink2 }}>{who.name}</p>
      <div className="grid grid-cols-4 gap-2">
        {[5, 10, 20, 50].map((v) => (
          <button key={v} type="button" onClick={() => setAmount(v)} className="app-tap h-12 rounded-[14px] text-[16px] font-extrabold tabular-nums" style={amount === v ? { background: '#F2B705', color: '#3D2E00' } : { background: C.noneSoft, color: C.ink }}>+{v}</button>
        ))}
      </div>
      <input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value) || 0)} aria-label={t('Miqdor (minus — olib qo‘yish)')} className="h-12 rounded-[14px] border px-4 text-[16px] tabular-nums outline-none focus:border-[var(--a-tint)]" style={{ borderColor: C.line, background: C.bg }} />
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('Sabab: darsdagi faollik')} aria-label={t('Sabab')} className="h-12 rounded-[14px] border px-4 text-[16px] outline-none focus:border-[var(--a-tint)]" style={{ borderColor: C.line, background: C.bg }} />
      {msg ? <p className="text-[13px] font-semibold" style={{ color: C.absent }}>{msg}</p> : null}
      <Button
        label={amount < 0 ? t('Olib qo‘yish') : t('Berish')}
        loading={busy}
        disabled={!amount}
        className="w-full"
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            await coins.grant(who.id, amount, reason.trim());
            onClose();
          } catch (e) {
            setMsg(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </Sheet>
  );
}

function Reviews({ group }: { group: number | null }) {
  const t = useT();
  const q = useLoad(() => lms.reviews(group || undefined), [group]);
  const [open, setOpen] = useState<Review | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const list = useMemo(() => (q.data ?? []).filter((r) => !done.includes(`${r.student.id}:${r.task.id}`)), [q.data, done]);
  if (q.loading) return <Loading />;
  if (q.error && !q.data) return <ErrorBox message={q.error} onRetry={q.reload} />;
  if (!list.length) return <Empty icon="checkCircle" title={t('Tekshiriladigan writing yoki speaking yo‘q')} />;
  return (
    <>
      <Glass className="px-4">
        {list.map((r, i) => (
          <Row
            key={`${r.student.id}:${r.task.id}`}
            last={i === list.length - 1}
            onClick={() => setOpen(r)}
            left={<Pill tone={r.task.type === 'writing' ? 'accent' : 'absent'} label={r.task.type === 'writing' ? 'Writing' : 'Speaking'} />}
            title={`${r.student.first_name} ${r.student.last_name}`}
            subtitle={`Unit ${r.unit.code} · ${r.exercise_title} · ${dayLabel(dayKey(r.submitted_at))}`}
            right={<Icon name="chevronRight" size={18} color={C.ink3} />}
          />
        ))}
      </Glass>
      {open ? <ReviewSheet r={open} onClose={() => setOpen(null)} onDone={() => setDone((d) => [...d, `${open.student.id}:${open.task.id}`])} /> : null}
    </>
  );
}

function ReviewSheet({ r, onClose, onDone }: { r: Review; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const a = useAccent();
  const [score, setScore] = useState(70);
  const [fb, setFb] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Sheet title={`${r.student.first_name} ${r.student.last_name}`} onClose={onClose}>
      <p className="-mt-2 text-[13px] font-medium" style={{ color: C.ink3 }}>Unit {r.unit.code} · {r.task.title || r.exercise_title}</p>
      <p className="whitespace-pre-wrap rounded-[18px] p-3.5 text-[15px]" style={{ background: C.bg, color: C.ink2 }}>{r.task.prompt}</p>
      {r.answer.text ? (
        <div>
          <p className="mb-1 text-[13px] font-medium" style={{ color: C.ink3 }}>{t('{n} so‘z', { n: r.answer.words ?? 0 })}{r.task.min_words ? ` · ${t('kamida {n}', { n: r.task.min_words })}` : ''}</p>
          <p className="whitespace-pre-wrap rounded-[18px] border p-3.5 text-[16px] leading-relaxed" style={{ borderColor: C.line, color: C.ink }}>{r.answer.text}</p>
        </div>
      ) : null}
      {r.answer.audio ? <audio src={lmsFile(r.answer.audio)} controls className="w-full" /> : null}
      <div className="flex items-baseline justify-between">
        <span className="text-[15px] font-semibold" style={{ color: C.ink2 }}>{t('Ball')}</span>
        <Num size={28} color={a.deep}>{score}%</Num>
      </div>
      <input type="range" min={0} max={100} step={5} value={score} onChange={(e) => setScore(Number(e.target.value))} aria-label={t('Ball')} className="w-full" style={{ accentColor: a.tint }} />
      <textarea value={fb} onChange={(e) => setFb(e.target.value)} rows={3} placeholder={t('Izoh: grammatika, lug‘at, tuzilish…')} aria-label={t('Izoh')} className="rounded-[14px] border p-3 text-[16px] outline-none focus:border-[var(--a-tint)]" style={{ borderColor: C.line, background: C.bg }} />
      {msg ? <p className="text-[13px] font-semibold" style={{ color: C.absent }}>{msg}</p> : null}
      <Button
        label={t('Baholash')}
        loading={busy}
        className="w-full"
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            await lms.review({ task_id: r.task.id, student_id: r.student.id, score, feedback: fb.trim() || undefined });
            onDone();
            onClose();
          } catch (e) {
            setMsg(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </Sheet>
  );
}
