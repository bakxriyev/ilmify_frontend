'use client';
/* The teacher's screens: the mobile app's teacher/today, teacher/groups, group/[id], lesson/[id] and teacher/salary. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { call, lms, useFeatures } from '@/lib/lms';
import { app, fileUrl, type Group, type Lesson, type MonthlyGrid, type Student } from '../api';
import { dayKey, dayLabel, fromKey, fullName, greeting, money, monthTitle, prettyPhone, relativeDay, sum, timeRange, todayKey, weekday } from '../format';
import { CellSheet, HW_PASS, type CellInfo, type CellSaved } from '../Grid';
import { hwMaps, JournalBoard, pctColor, pctText } from './Journal';
import { useT } from '../i18n';
import { Icon, type IconName } from '../Icon';
import { Avatar, Button, Empty, ErrorBox, Glass, IconTile, Loading, MonthSwitcher, Num, Pill, Row, Screen, Section, Segmented, Stat, useAccent, useLoad } from '../kit';
import { DateTile, HeaderActions, LearnStrip, NewsStrip, StoriesRow } from '../learner';
import { C } from '../theme';

/* ------------------------------------------------------------------ data */

interface TGroup extends Group { role: 'main' | 'support'; studentIds: string[]; closed_at?: string | null; parity?: string | null }

export async function loadGroups(teacherId: string | number): Promise<TGroup[]> {
  const r = await app.teacherGroups(teacherId);
  const seen = new Set<string>();
  const out: TGroup[] = [];
  for (const [list, role] of [[r.main_groups, 'main'], [r.support_groups, 'support']] as const) {
    for (const g of list ?? []) {
      if (seen.has(String(g.id))) continue;
      seen.add(String(g.id));
      out.push({ ...(g as TGroup), role, studentIds: [] });
    }
  }
  const open = out.filter((g) => !g.closed_at);
  const rosters = await Promise.all(open.map((g) => app.groupStudents(g.id).catch(() => null)));
  return open.map((g, i) => (rosters[i] ? { ...g, student_count: rosters[i]!.length, studentIds: rosters[i]!.map((s) => String(s.id)) } : g));
}

const lessonStart = (l: Lesson) => (l.start_time ?? l.time ?? '').slice(0, 5);
const lessonsOn = (g: Group, k: string) => (g.lessons ?? []).filter((l) => dayKey(l.date) === k).sort((a, b) => lessonStart(a).localeCompare(lessonStart(b)));

function usualTime(g: Group) {
  const count = new Map<string, number>();
  for (const l of g.lessons ?? []) {
    const s = lessonStart(l);
    if (s) count.set(s, (count.get(s) ?? 0) + 1);
  }
  let best = '';
  let n = 0;
  for (const [s, c] of count) if (c > n) [best, n] = [s, c];
  return best;
}

function nextLessonDay(groups: Group[]) {
  const today = todayKey();
  let best: string | null = null;
  for (const g of groups) for (const l of g.lessons ?? []) {
    const k = dayKey(l.date);
    if (k > today && (!best || k < best)) best = k;
  }
  return best;
}

const STATUS = {
  marked: { label: 'Belgilangan', tone: 'present' as const, icon: 'checkCircle' as const },
  partial: { label: 'Qisman', tone: 'warn' as const, icon: 'pending' as const },
  unmarked: { label: 'Belgilanmagan', tone: 'none' as const, icon: 'pending' as const },
};

interface CheckRecord { check_in: string | null; check_out: string | null; date: string }
const clock = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function parityLabel(p?: string | null, t?: (s: string) => string) {
  const f = t ?? ((s: string) => s);
  if (p === 'odd') return f('Du · Chor · Ju');
  if (p === 'even') return f('Se · Pay · Sha');
  if (p === 'daily' || p === 'every') return f('Har kuni');
  return '';
}

const lessonHref = (lessonId: string, groupId: string, date: string, name?: string) =>
  `/dashboard/groups/lesson?id=${lessonId}&group=${groupId}&date=${date}${name ? `&name=${encodeURIComponent(name)}` : ''}`;

/* ----------------------------------------------------------------- today */

export function TeacherToday() {
  const t = useT();
  const a = useAccent();
  const { user } = useAuth();
  const q = useLoad(async () => {
    const [groups, status, records, news] = await Promise.all([
      loadGroups(user!.id),
      app.todayStatus().catch(() => ({}) as Record<string, string>),
      call<{ data: CheckRecord[] }>('/teacher-attendance/my-records?limit=1').then((r) => r.data ?? []).catch(() => [] as CheckRecord[]),
      app.news(),
    ]);
    // Status per lesson from the group's own marks against its current roster.
    const k = todayKey();
    const withLessons = groups.filter((g) => lessonsOn(g, k).length > 0);
    const grids = await Promise.all(withLessons.map((g) => app.monthly(g.id, new Date()).catch(() => null)));
    const lessonStatus: Record<string, string> = {};
    withLessons.forEach((g, i) => {
      const grid = grids[i];
      if (!grid || !g.studentIds.length) return;
      const marks = Array.isArray(grid.attendance) ? {} : grid.attendance;
      const joins = grid.student_join_dates ?? {};
      const roster = g.studentIds.filter((sid) => !joins[sid] || joins[sid].slice(0, 10) <= k);
      for (const l of lessonsOn(g, k)) {
        const m = marks[String(l.id)] ?? {};
        const done = roster.filter((sid) => m[sid]).length;
        lessonStatus[String(l.id)] = done === 0 ? 'unmarked' : done < roster.length ? 'partial' : 'marked';
      }
    });
    return { groups, status, lessonStatus, record: records.find((r) => r.date?.slice(0, 10) === k) ?? null, news };
  }, [user?.id]);

  const today = todayKey();
  const d = q.data;
  const lessons = d ? d.groups.flatMap((g) => lessonsOn(g, today).map((l) => ({ l, g }))).sort((x, y) => lessonStart(x.l).localeCompare(lessonStart(y.l))) : [];
  const students = d ? new Set(d.groups.flatMap((g) => g.studentIds)).size || d.groups.reduce((s, g) => s + (g.student_count ?? 0), 0) : 0;
  const nextDay = d ? nextLessonDay(d.groups) : null;
  const rec = d?.record;

  return (
    <Screen subtitle={`${greeting()},`} title={user?.first_name ?? ''} right={<HeaderActions />}>
      {q.loading ? (
        <Loading />
      ) : q.error && !d ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : d ? (
        <>
          <Link href="/dashboard/attendance" className="app-tap app-glass app-glass-strong flex items-center gap-3 rounded-[24px] p-4">
            <IconTile icon={rec ? 'arrived' : 'pin'} color={rec ? C.present : a.deep} bg={rec ? C.presentSoft : a.soft} size={44} />
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold" style={{ color: C.ink }}>{!rec ? t('Kelganingizni belgilang') : rec.check_out ? t('Bugungi ish tugadi') : t('Siz markazdasiz')}</span>
              <span className="block text-[13px] font-medium" style={{ color: C.ink3 }}>
                {!rec ? t('Markazga yetib kelgach, bir bosishda belgilanadi') : rec.check_out ? t('Keldingiz {a} · ketdingiz {b}', { a: clock(rec.check_in), b: clock(rec.check_out) }) : t('Kelgan vaqt: {a}', { a: clock(rec.check_in) })}
              </span>
            </span>
            <Icon name="chevronRight" size={18} color={C.ink3} />
          </Link>

          <div className="grid grid-cols-2 gap-3">
            <Stat icon="groups" label={t('Guruhlar')} value={d.groups.length} />
            <Stat icon="school" label={t('O‘quvchilar')} value={students} />
          </div>

          <Section title={t('Bugungi darslar')}>
            {lessons.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {lessons.map(({ l, g }) => {
                  const st = STATUS[(d.lessonStatus[String(l.id)] ?? d.status[String(g.id)]) as keyof typeof STATUS] ?? STATUS.unmarked;
                  return (
                    <Link key={l.id} href={lessonHref(String(l.id), String(g.id), today, g.name)} className="app-tap app-glass flex items-center gap-3 rounded-[24px] p-4" aria-label={t('{g}, davomat', { g: g.name })}>
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[20px] text-[18px] font-extrabold tabular-nums tracking-[-0.4px]" style={{ background: a.soft, color: a.deep }}>{lessonStart(l) || '—'}</span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="truncate text-[17px] font-semibold" style={{ color: C.ink }}>{g.name}</span>
                        <span className="truncate text-[13px] font-medium" style={{ color: C.ink3 }}>
                          {[timeRange(l.start_time ?? l.time, l.end_time), g.room?.name ? t('{r}-xona', { r: g.room.name }) : '', t('{n} o‘quvchi', { n: g.student_count ?? 0 })].filter(Boolean).join(' · ')}
                        </span>
                        <Pill tone={st.tone} icon={st.icon} label={t(st.label)} />
                      </span>
                      <Icon name="chevronRight" size={18} color={C.ink3} />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <Empty icon="calendar" title={t('Bugun dars yo‘q')} text={nextDay ? t('Keyingi dars: {d}', { d: relativeDay(nextDay).toLowerCase() }) : t('Jadvalda yaqin dars topilmadi')} />
            )}
          </Section>

          <StoriesRow />
          <LearnStrip />
          <NewsStrip items={d.news} />
        </>
      ) : null}
    </Screen>
  );
}

/* ---------------------------------------------------------------- groups */

export function TeacherGroups() {
  const t = useT();
  const a = useAccent();
  const { user } = useAuth();
  const q = useLoad(() => loadGroups(user!.id), [user?.id]);
  const groups = q.data ?? [];
  return (
    <Screen title={t('Guruhlar')} subtitle={groups.length ? t('{n} ta faol guruh', { n: groups.length }) : undefined}>
      {q.loading ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : groups.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {groups.map((g) => {
            const sched = [parityLabel(g.parity, t), usualTime(g)].filter(Boolean).join(' · ');
            const main = g.role === 'main';
            return (
              <Link key={g.id} href={`/dashboard/groups/${g.id}?name=${encodeURIComponent(g.name)}`} className="app-tap app-glass flex flex-col gap-3 rounded-[24px] p-4">
                <span className="flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-[17px] font-extrabold tracking-[-0.3px]" style={{ background: main ? a.tint : a.soft, color: main ? '#fff' : a.deep }}>
                    {g.name.trim().slice(0, 2).toUpperCase()}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="line-clamp-2 text-[17px] font-semibold leading-[22px]" style={{ color: C.ink }}>{g.name}</span>
                    <Pill tone={main ? 'accent' : 'none'} label={main ? t('Asosiy ustoz') : t('Yordamchi ustoz')} />
                  </span>
                  <Icon name="chevronRight" size={18} color={C.ink3} />
                </span>
                <span className="flex flex-wrap gap-x-4 gap-y-1.5">
                  <Meta icon="school" text={t('{n} o‘quvchi', { n: g.student_count ?? 0 })} />
                  {sched ? <Meta icon="clock" text={sched} /> : null}
                  {g.room?.name ? <Meta icon="door" text={t('{r}-xona', { r: g.room.name })} /> : null}
                  {g.monthly_price ? <Meta icon="money" text={`${money(g.monthly_price)} ${sum()}/${t('oy')}`} /> : null}
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <Empty icon="groups" title={t('Sizga guruh biriktirilmagan')} text={t('Administrator guruhga qo‘shgach, shu yerda ko‘rinadi.')} />
      )}
    </Screen>
  );
}

function Meta({ icon, text }: { icon: IconName; text: string }) {
  return (
    <span className="flex items-center gap-[5px] text-[13px] font-medium" style={{ color: C.ink3 }}>
      <Icon name={icon} size={15} color={C.ink3} />
      {text}
    </span>
  );
}

/* ---------------------------------------------------------- group detail */

interface PayRow { student: { id: string }; paid_amount: number; debt: number }
type Tab = 'table' | 'lessons' | 'students';

export function GroupDetail({ id, name }: { id: string; name?: string }) {
  const t = useT();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('table');
  const [cell, setCell] = useState<CellInfo | null>(null);
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [search, setSearch] = useState('');
  const [patch, setPatch] = useState<MonthlyGrid | null>(null);

  const grid = useLoad(() => app.monthly(id, month), [id, month.getTime()]);
  const people = useLoad(async () => {
    const [students, pays] = await Promise.all([
      app.groupStudents(id),
      call<PayRow[]>(`/payments/groups/${id}?month=${month.getMonth() + 1}&year=${month.getFullYear()}`).catch(() => [] as PayRow[]),
    ]);
    return { students, payBy: new Map(pays.map((p) => [String(p.student.id), p])) };
  }, [id, month.getTime()]);
  const f = useFeatures();
  const hwOn = !!f && f.homework_mode !== 'off';
  const ym = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
  // The same homework data the students see in their journal (percents, unit codes, averages).
  const hwq = useLoad(async () => {
    if (!hwOn) return null;
    const m = await lms.marks(Number(id), ym).catch(() => null);
    if (!m) return null;
    const maps = hwMaps(m.rows.map((r) => ({ id: r.student.id, avg: r.avg, cells: r.cells })), m.lessons, t('Imtihon'));
    const avgs = m.rows.map((r) => r.avg).filter((v): v is number => typeof v === 'number');
    return { ...maps, groupAvg: avgs.length ? avgs.reduce((x, y) => x + y, 0) / avgs.length : null, below: avgs.filter((v) => v < HW_PASS).length };
  }, [id, ym, hwOn]);
  const g = patch ?? grid.data;
  const roster = people.data?.students.length ?? 0;
  const today = todayKey();

  const lessons = useMemo(() => {
    if (!g) return [];
    const att = Array.isArray(g.attendance) ? {} : g.attendance;
    return g.lessons
      .map((l) => {
        const marks = Object.values(att[String(l.id)] ?? {});
        return { ...l, key: dayKey(l.date), present: marks.filter((m) => m.is_present).length, absent: marks.filter((m) => !m.is_present).length };
      })
      .sort((x, y) => x.key.localeCompare(y.key));
  }, [g]);

  const lessonStatus = useMemo(() => {
    const out: Record<string, 'marked' | 'partial' | 'unmarked'> = {};
    const ids = (people.data?.students ?? []).map((s) => String(s.id));
    const joins = g?.student_join_dates ?? {};
    for (const l of lessons) {
      const due = ids.filter((sid) => !joins[sid] || joins[sid].slice(0, 10) <= l.key);
      const att = g && !Array.isArray(g.attendance) ? g.attendance[String(l.id)] ?? {} : {};
      const done = due.filter((sid) => att[sid]).length;
      out[String(l.id)] = done === 0 ? 'unmarked' : done < due.length ? 'partial' : 'marked';
    }
    return out;
  }, [lessons, people.data, g]);

  /** The month's attendance over the whole group: the teacher's version of the student's summary card. */
  const attTotals = useMemo(() => {
    let present = 0;
    let absent = 0;
    const att = g && !Array.isArray(g.attendance) ? g.attendance : {};
    for (const l of lessons) for (const m of Object.values(att[String(l.id)] ?? {})) m.is_present ? present++ : absent++;
    return { present, absent, percent: present + absent ? Math.round((present / (present + absent)) * 100) : null };
  }, [g, lessons]);

  const applySaved = (v: CellSaved) => {
    if (!g) return;
    const att = Array.isArray(g.attendance) ? {} : g.attendance;
    setPatch({ ...g, attendance: { ...att, [v.lessonId]: { ...(att[v.lessonId] ?? {}), [v.studentId]: { is_present: v.is_present, reason: v.reason } } } });
  };

  const filtered = useMemo(() => {
    const list = people.data?.students ?? [];
    const s = search.trim().toLowerCase();
    return (s ? list.filter((p) => fullName(p).toLowerCase().includes(s) || p.phone_number?.includes(s)) : list).sort((x, y) => fullName(x).localeCompare(fullName(y)));
  }, [people.data, search]);
  const debtors = people.data ? [...people.data.payBy.values()].filter((p) => p.debt > 0).length : 0;
  const open = (l: { id: string; key: string }) => router.push(lessonHref(String(l.id), id, l.key, name));

  return (
    <Screen back="/dashboard/groups" title={name || t('Guruh')} subtitle={people.data ? `${t('{n} o‘quvchi', { n: roster })}${debtors ? ` · ${t('{n} ta qarzdor', { n: debtors })}` : ''}` : undefined} wide>
      <Segmented<Tab> value={tab} onChange={setTab} items={[{ key: 'table', label: t('Jadval') }, { key: 'lessons', label: t('Darslar') }, { key: 'students', label: t('O‘quvchilar') }]} />
      <MonthSwitcher date={month} onChange={(m) => { setPatch(null); setMonth(m); }} />
      {tab === 'table' ? (
        grid.loading || people.loading ? <Loading /> : grid.error && !g ? <ErrorBox message={grid.error} onRetry={grid.reload} /> : lessons.length ? (
          <JournalBoard
            hwOn={hwOn}
            attStats={[
              { n: attTotals.present, label: t('Keldi'), color: C.present },
              { n: attTotals.absent, label: t('Kelmadi'), color: C.absent },
              { n: attTotals.percent === null ? '—' : `${attTotals.percent}%`, label: t('Davomat'), color: C.ink },
            ]}
            hwStats={[
              { n: pctText(hwq.data?.groupAvg), label: t('Guruh o‘rtachasi'), color: pctColor(hwq.data?.groupAvg) },
              { n: hwq.data ? hwq.data.below : '—', label: t('{n}% dan past', { n: HW_PASS }), color: hwq.data?.below ? C.absent : C.ink3 },
            ]}
            grid={g}
            people={people.data?.students ?? []}
            hw={hwq.data?.hw}
            hwAvg={hwq.data?.hwAvg}
            units={hwq.data?.units}
            lessonStatus={lessonStatus}
            onCell={setCell}
            onLesson={open}
          />
        ) : <Empty icon="calendar" title={t('Bu oyda dars yo‘q')} />
      ) : tab === 'lessons' ? (
        grid.loading ? <Loading /> : lessons.length ? (
          <Glass className="px-4">
            {lessons.map((l, i) => {
              const future = l.key > today;
              const done = l.present + l.absent;
              return (
                <Row
                  key={l.id}
                  last={i === lessons.length - 1}
                  onClick={() => open({ id: String(l.id), key: l.key })}
                  left={<DateTile k={l.key} dim={future} />}
                  title={l.key === today ? `${t('Bugun')}, ${dayLabel(l.key)}` : dayLabel(l.key)}
                  subtitle={[timeRange(l.start_time, l.end_time), done ? t('{a} keldi · {b} kelmadi', { a: l.present, b: l.absent }) : ''].filter(Boolean).join(' · ')}
                  right={future ? <Pill tone="accent" label={t('Kutilmoqda')} /> : done === 0 ? <Pill tone={l.key === today ? 'warn' : 'none'} icon="pending" label={t('Belgilanmagan')} /> : roster && done < roster ? <Pill tone="warn" label={`${done}/${roster}`} /> : <Pill tone="present" icon="checkCircle" label={t('Tayyor')} />}
                />
              );
            })}
          </Glass>
        ) : <Empty icon="calendar" title={t('Bu oyda dars yo‘q')} />
      ) : people.loading ? <Loading /> : (
        <>
          <Glass strong radius={18} className="flex h-12 items-center gap-2 px-4">
            <Icon name="search" size={19} color={C.ink3} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Ism yoki telefon bo‘yicha qidirish')} aria-label={t('Qidirish')} className="h-full flex-1 bg-transparent text-[16px] outline-none" style={{ color: C.ink }} />
          </Glass>
          {filtered.length ? (
            <Glass className="px-4">
              {filtered.map((s, i) => <StudentRow key={s.id} s={s} pay={people.data?.payBy.get(String(s.id))} last={i === filtered.length - 1} />)}
            </Glass>
          ) : <Empty icon="search" title={search ? t('Hech kim topilmadi') : t('Guruhda o‘quvchi yo‘q')} />}
        </>
      )}
      <CellSheet cell={cell} onClose={() => setCell(null)} onSaved={applySaved} />
    </Screen>
  );
}

function StudentRow({ s, pay, last }: { s: Student; pay?: PayRow; last: boolean }) {
  const t = useT();
  const a = useAccent();
  const pill = !pay ? null : pay.debt <= 0 ? <Pill tone="present" label={t('To‘lagan')} /> : <Pill tone={pay.paid_amount > 0 ? 'warn' : 'absent'} label={t('Qarz {n}', { n: money(pay.debt) })} />;
  return (
    <Row
      last={last}
      left={<Avatar src={fileUrl(s.photo, 'students')} person={s} size={40} />}
      title={fullName(s)}
      subtitle={s.phone_number ? prettyPhone(s.phone_number) : undefined}
      below={pill}
      right={s.phone_number ? (
        <a href={`tel:${s.phone_number}`} aria-label={t('{n}ga qo‘ng‘iroq', { n: fullName(s) })} className="app-tap flex h-10 w-10 items-center justify-center rounded-full" style={{ background: a.soft }}>
          <Icon name="phone" size={17} color={a.deep} />
        </a>
      ) : undefined}
    />
  );
}

/* ------------------------------------------------------ lesson attendance */

interface Mk { present: boolean; reason: string; saved: boolean }

export function LessonAttendance({ id, groupId, date, name }: { id: string; groupId: string; date?: string; name?: string }) {
  const t = useT();
  const router = useRouter();
  const day = date || todayKey();
  const future = day > todayKey();
  const q = useLoad(async () => {
    const [students, grid, trials] = await Promise.all([app.groupStudents(groupId), app.monthly(groupId, fromKey(day)), call<Trial[]>(`/intake/group/${groupId}`).catch(() => [] as Trial[])]);
    const att = Array.isArray(grid.attendance) ? {} : grid.attendance;
    const existing = att[String(id)] ?? {};
    const joins = grid.student_join_dates ?? {};
    const lesson = grid.lessons.find((l) => String(l.id) === String(id));
    const roster = students.filter((s) => existing[String(s.id)] || !joins[String(s.id)] || joins[String(s.id)] <= day).sort((x, y) => fullName(x).localeCompare(fullName(y)));
    return { roster, existing, lesson, trials };
  }, [id, groupId, day]);
  const [decided, setDecided] = useState<Record<string, 'accepted' | 'rejected'>>({});
  const trialOf = useMemo(() => {
    const m: Record<string, Trial> = {};
    for (const tr of q.data?.trials ?? []) m[String(tr.student.id)] = tr;
    return m;
  }, [q.data]);
  const openTrials = Object.values(trialOf).filter((tr) => !decided[String(tr.student.id)]).length;
  const [edits, setEdits] = useState<Record<string, { present: boolean; reason: string }>>({});
  const [saved, setSaved] = useState<Record<string, { is_present: boolean; reason?: string }>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  // Trial students first: the teacher has to decide on them in this lesson.
  const list = useMemo(() => {
    const rows = (q.data?.roster ?? []).filter((s) => decided[String(s.id)] !== 'rejected');
    const isTrial = (s: Student) => !!trialOf[String(s.id)];
    return [...rows.filter(isTrial), ...rows.filter((s) => !isTrial(s))];
  }, [q.data, decided, trialOf]);
  const existing = useMemo(() => ({ ...(q.data?.existing ?? {}), ...saved }), [q.data, saved]);

  const marks = useMemo(() => {
    const out: Record<string, Mk> = {};
    for (const s of list) {
      const sid = String(s.id);
      const e = existing[sid];
      const ed = edits[sid];
      out[sid] = ed ? { ...ed, saved: false } : e ? { present: e.is_present, reason: e.reason ?? '', saved: true } : { present: true, reason: '', saved: false };
    }
    return out;
  }, [list, existing, edits]);
  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, unsaved: 0 };
    for (const m of Object.values(marks)) {
      if (m.present) c.present++;
      else c.absent++;
      if (!m.saved) c.unsaved++;
    }
    return c;
  }, [marks]);
  const already = Object.keys(existing).length > 0;
  const set = (sid: string, p: Partial<Mk>) => {
    setSavedAt(null);
    setEdits((e) => ({ ...e, [sid]: { present: p.present ?? marks[sid].present, reason: p.reason ?? marks[sid].reason } }));
  };
  const all = (present: boolean) => {
    setSavedAt(null);
    const n: Record<string, { present: boolean; reason: string }> = {};
    for (const [sid, m] of Object.entries(marks)) n[sid] = { present, reason: present ? '' : m.reason };
    setEdits(n);
  };
  const save = async () => {
    if (!list.length || saving) return;
    setSaving(true);
    setError(null);
    const payload = list.map((s) => {
      const m = marks[String(s.id)];
      const reason = !m.present && m.reason.trim() ? m.reason.trim() : undefined;
      return { student_id: Number(s.id), is_present: m.present, ...(reason ? { reason } : {}) };
    });
    try {
      await call('/attendances/lesson', { method: 'POST', json: { lesson_id: Number(id), attendance: payload } });
      const next: Record<string, { is_present: boolean; reason?: string }> = {};
      for (const p of payload) next[String(p.student_id)] = { is_present: p.is_present, reason: p.reason };
      setSaved((s) => ({ ...s, ...next }));
      setEdits({});
      setSavedAt(Date.now());
      setTimeout(() => router.back(), 900);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Saqlab bo‘lmadi'));
    } finally {
      setSaving(false);
    }
  };
  const subtitle = `${day === todayKey() ? `${t('Bugun')} · ` : ''}${weekday(day)}, ${dayLabel(day)}${q.data?.lesson?.start_time ? ` · ${q.data.lesson.start_time.slice(0, 5)}` : ''}`;

  return (
    <Screen back title={name || t('Davomat')} subtitle={subtitle}>
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorBox message={q.error} onRetry={q.reload} /> : (
        <>
          {future ? <Banner icon="clock" fg="var(--a-deep)" bg="var(--a-soft)" text={t('Bu dars hali bo‘lmagan. Davomatni dars kuni belgilaysiz.')} /> : null}
          {openTrials > 0 ? <Banner icon="pending" fg={C.warn} bg={C.warnSoft} text={t('{n} ta yangi o‘quvchi sinov darsida. Dars oxirida qabul qiling yoki sababini yozib rad eting.', { n: openTrials })} /> : null}
          {!future && list.length ? (
            <>
              {!already ? <Banner icon="pending" fg={C.warn} bg={C.warnSoft} text={t('Hamma “keldi” deb turibdi. Kelmaganlarni bosib belgilang va saqlang.')} /> : null}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => all(true)} className="app-tap flex h-11 items-center justify-center gap-1.5 rounded-full text-[14px] font-bold" style={{ background: C.presentSoft, color: C.present }}>
                  <Icon name="checkCircle" size={18} color={C.present} />{t('Hammasi keldi')}
                </button>
                <button type="button" onClick={() => all(false)} className="app-tap flex h-11 items-center justify-center gap-1.5 rounded-full text-[14px] font-bold" style={{ background: C.absentSoft, color: C.absent }}>
                  <Icon name="xCircle" size={18} color={C.absent} />{t('Hammasi kelmadi')}
                </button>
              </div>
            </>
          ) : null}
          {list.length ? (
            <div className="flex flex-col gap-2 pb-28">
              {list.map((s, i) => {
                const m = marks[String(s.id)];
                const present = m?.present ?? true;
                return (
                  <Glass key={s.id} radius={18} className="px-3 transition-colors" style={present ? undefined : { borderColor: '#F7B8C2' }}>
                    <button type="button" disabled={future} role="switch" aria-checked={present} onClick={() => set(String(s.id), { present: !present, reason: present ? m.reason : '' })} className="flex min-h-[60px] w-full items-center gap-3 text-left">
                      <span className="w-[22px] text-right text-[13px] font-bold tabular-nums" style={{ color: C.ink3 }}>{i + 1}</span>
                      <Avatar src={fileUrl(s.photo, 'students')} person={s} size={38} />
                      <span className="min-w-0 flex-1 truncate text-[17px] font-semibold" style={{ color: C.ink }}>{fullName(s)}</span>
                      <span className="flex h-9 min-w-[86px] items-center justify-center gap-1 rounded-full px-3 text-[14px] font-extrabold text-white transition-colors duration-200" style={{ background: present ? C.present : C.absent, opacity: future ? 0.35 : 1 }}>
                        <Icon name={present ? 'check' : 'close'} size={17} color="#fff" weight={700} />
                        {present ? t('Keldi') : t('Yo‘q')}
                      </span>
                    </button>
                    {trialOf[String(s.id)] ? (
                      <TrialDecision trial={trialOf[String(s.id)]} name={fullName(s)} done={decided[String(s.id)]} onDone={(st) => setDecided((d) => ({ ...d, [String(s.id)]: st }))} />
                    ) : null}
                    {!present && !future ? (
                      <input value={m.reason} onChange={(e) => set(String(s.id), { reason: e.target.value })} placeholder={t('Sababi (ixtiyoriy): kasal, safarda…')} aria-label={t('{n} kelmaganligi sababi', { n: fullName(s) })} className="app-in mb-3 ml-[34px] h-[42px] w-[calc(100%-34px)] rounded-xl border bg-white/90 px-3 text-[15px] outline-none focus:border-[var(--a-tint)]" style={{ borderColor: C.line, color: C.ink }} />
                    ) : null}
                  </Glass>
                );
              })}
            </div>
          ) : <Empty icon="groups" title={t('Guruhda o‘quvchi yo‘q')} />}
          {list.length && !future ? (
            <div className="fixed inset-x-3 bottom-[96px] z-30 mx-auto max-w-[560px] md:bottom-6 md:left-[280px]">
              <Glass strong radius={30} className="flex flex-col gap-2 p-3 pl-4">
                {error ? <p className="text-center text-[13px] font-semibold" style={{ color: C.absent }}>{error}</p> : null}
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <Num size={17}><span style={{ color: C.present }}>{t('{n} keldi', { n: counts.present })}</span><span style={{ color: C.ink3 }}> · </span><span style={{ color: C.absent }}>{t('{n} kelmadi', { n: counts.absent })}</span></Num>
                    <p className="text-[13px] font-medium" style={{ color: C.ink3 }}>{savedAt ? t('Saqlandi') : counts.unsaved ? t('{n} ta o‘zgarish saqlanmagan', { n: counts.unsaved }) : t('Hammasi saqlangan')}</p>
                  </div>
                  <Button label={savedAt ? t('Saqlandi') : t('Saqlash')} icon={savedAt ? 'check' : undefined} onClick={save} loading={saving} disabled={!!savedAt || counts.unsaved === 0} />
                </div>
              </Glass>
            </div>
          ) : null}
        </>
      )}
    </Screen>
  );
}

/** A trial lesson the admin booked: the group's teacher accepts the student or rejects with a reason. */
interface Trial { id: number; status: 'pending' | 'accepted' | 'rejected'; date: string; can_decide: boolean; student: { id: number } }

function TrialDecision({ trial, name, done, onDone }: { trial: Trial; name: string; done?: 'accepted' | 'rejected'; onDone: (s: 'accepted' | 'rejected') => void }) {
  const t = useT();
  const [mode, setMode] = useState<'idle' | 'reject'>('idle');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const act = async (kind: 'accept' | 'reject') => {
    if (busy) return;
    if (kind === 'reject' && note.trim().length < 3) {
      setErr(t('Rad etish sababini yozing'));
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await call(`/intake/${trial.id}/${kind}`, { method: 'POST', json: kind === 'reject' ? { note: note.trim() } : {} });
      onDone(kind === 'accept' ? 'accepted' : 'rejected');
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('Saqlab bo‘lmadi'));
    } finally {
      setBusy(false);
    }
  };
  if (done === 'accepted') {
    return (
      <div className="mb-3 ml-[34px] flex items-center gap-2 rounded-xl px-3 py-2 text-[14px] font-semibold" style={{ background: C.presentSoft, color: C.present }}>
        <Icon name="checkCircle" size={17} color={C.present} />{t('Qabul qilindi: jurnalga qo‘shildi')}
      </div>
    );
  }
  return (
    <div className="mb-3 ml-[34px] rounded-2xl p-3" style={{ background: C.warnSoft }}>
      <p className="flex items-center gap-1.5 text-[13px] font-bold uppercase tracking-wide" style={{ color: C.warn }}>
        <Icon name="pending" size={15} color={C.warn} />{t('Sinov darsi')}
      </p>
      {!trial.can_decide ? (
        <p className="mt-1 text-[14px]" style={{ color: C.ink2 }}>{t('Qarorni sinov darsi kuni ({d}) qilasiz.', { d: dayLabel(trial.date) })}</p>
      ) : mode === 'idle' ? (
        <>
          <p className="mt-1 text-[14px]" style={{ color: C.ink2 }}>{t('{n} guruhga qabul qilinsinmi?', { n: name })}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => act('accept')} className="app-tap flex h-10 items-center justify-center gap-1.5 rounded-full text-[14px] font-bold text-white" style={{ background: C.present }}>
              <Icon name="check" size={16} color="#fff" weight={700} />{t('Qabul qilish')}
            </button>
            <button type="button" disabled={busy} onClick={() => setMode('reject')} className="app-tap flex h-10 items-center justify-center gap-1.5 rounded-full text-[14px] font-bold" style={{ background: '#fff', color: C.absent }}>
              <Icon name="close" size={16} color={C.absent} weight={700} />{t('Rad etish')}
            </button>
          </div>
        </>
      ) : (
        <>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoFocus
            rows={2}
            placeholder={t('Sababi: masalan, darajasi past, boshlang‘ich guruh kerak')}
            aria-label={t('{n}ni rad etish sababi', { n: name })}
            className="app-in mt-2 w-full resize-none rounded-xl border bg-white px-3 py-2 text-[15px] outline-none focus:border-[var(--a-tint)]"
            style={{ borderColor: C.line, color: C.ink }}
          />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => { setMode('idle'); setErr(null); }} className="app-tap h-10 rounded-full text-[14px] font-bold" style={{ background: '#fff', color: C.ink2 }}>{t('Orqaga')}</button>
            <button type="button" disabled={busy} onClick={() => act('reject')} className="app-tap h-10 rounded-full text-[14px] font-bold text-white" style={{ background: C.absent }}>{busy ? '…' : t('Rad etish')}</button>
          </div>
        </>
      )}
      {err ? <p className="mt-2 text-[13px] font-semibold" style={{ color: C.absent }}>{err}</p> : null}
    </div>
  );
}

function Banner({ icon, fg, bg, text }: { icon: IconName; fg: string; bg: string; text: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl p-3" style={{ background: bg }}>
      <Icon name={icon} size={18} color={fg} />
      <p className="flex-1 text-[13px] font-semibold" style={{ color: fg }}>{text}</p>
    </div>
  );
}

/* ---------------------------------------------------------------- salary */

export function SalaryScreen() {
  const t = useT();
  const a = useAccent();
  const { user } = useAuth();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const q = useLoad(async () => {
    const visible = await app.salaryVisible();
    return visible ? { visible, salary: await app.salary(user!.id, month) } : { visible, salary: null };
  }, [user?.id, month.getTime()]);
  const s = q.data?.salary;
  const ratio = s && s.total_expected > 0 ? Math.min(1, s.total_payments / s.total_expected) : 0;
  return (
    <Screen title={t('Oylik')}>
      <MonthSwitcher date={month} onChange={setMonth} />
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorBox message={q.error} onRetry={q.reload} /> : q.data && !q.data.visible ? (
        <Empty icon="lock" title={t('Oylik ko‘rsatilmaydi')} text={t('O‘quv markazi oylik ma’lumotini ustozlarga ko‘rsatmaslikni tanlagan.')} />
      ) : s ? (
        <>
          <Glass strong className="flex flex-col gap-1.5 p-5">
            <p className="text-[13px] font-medium" style={{ color: C.ink3 }}>{t('{m} uchun hisoblangan', { m: monthTitle(month) })}</p>
            <Num size={42} color={a.deep} className="truncate">{money(s.salary)}<span className="text-[20px]"> {sum()}</span></Num>
            <p className="text-[15px]" style={{ color: C.ink2 }}>{t('Tushgan to‘lovlarning {p}% ulushi', { p: s.percentage })}</p>
            <div className="mt-3 flex flex-col gap-1.5">
              <div className="h-2.5 overflow-hidden rounded-full bg-[rgba(14,21,48,0.07)]">
                <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${Math.round(ratio * 100)}%`, background: a.tint }} />
              </div>
              <div className="flex justify-between gap-2 text-[13px] font-medium" style={{ color: C.ink3 }}>
                <span>{t('Tushdi: {n}', { n: money(s.total_payments) })}</span>
                <span>{t('Kutilmoqda: {n}', { n: money(s.total_expected) })}</span>
              </div>
            </div>
          </Glass>
          <div className="grid grid-cols-3 gap-2">
            {[{ n: s.paid_students, l: t('to‘lagan'), c: C.present }, { n: s.unpaid_students, l: t('to‘lamagan'), c: C.absent }, { n: s.total_students, l: t('jami'), c: C.ink }].map((x) => (
              <Glass key={x.l} className="flex flex-col items-center py-4">
                <Num size={26} color={x.c}>{x.n}</Num>
                <span className="text-[13px] font-medium" style={{ color: C.ink3 }}>{x.l}</span>
              </Glass>
            ))}
          </div>
          {s.groups?.length ? (
            <Section title={t('Guruhlar bo‘yicha')}>
              <Glass className="px-4">
                {s.groups.map((g, i) => (
                  <Row key={g.group_id} last={i === s.groups.length - 1} title={g.group_name} subtitle={t('{a}/{b} to‘lagan', { a: g.paid_students, b: g.total_students })} right={<span className="text-right"><Num size={16}>{money(g.total)}</Num><span className="block text-[11px] font-semibold" style={{ color: C.ink3 }}>/{money(g.expected)}</span></span>} />
                ))}
              </Glass>
            </Section>
          ) : null}
        </>
      ) : <Empty icon="money" title={t('Bu oy uchun ma’lumot yo‘q')} />}
    </Screen>
  );
}
