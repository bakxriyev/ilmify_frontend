'use client';
/* Uy vazifasi: the mobile app's learn/homework/index.tsx and [id].tsx. */
import { useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { errText, fileUrl, homework, lms, type Assignment, type Attachment, type Submission } from '@/lib/lms';
import { ddmm } from '../format';
import { useT } from '../i18n';
import { Icon } from '../Icon';
import { Avatar, Button, Chips, Empty, ErrorBox, Glass, IconButton, Loading, Num, Pill, Row, Screen, Section, useLoad } from '../kit';
import { ChildPicker, Sheet, useWho } from '../learner';
import { C } from '../theme';
import { loadGroups } from './Teacher';

const never = () => new Promise<never>(() => {});
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function HomeworkScreen() {
  const { role } = useAuth();
  return role === 'teacher' ? <TeacherList /> : <StudentList />;
}

function StatusPill({ a }: { a: Assignment }) {
  const t = useT();
  const m = a.my;
  if (!m) return <Pill tone="warn" label={t('Bajarilmagan')} />;
  if (m.status === 'reviewed') return <Pill tone="present" icon="star" label={m.grade !== null ? `${m.grade}%` : t('Baholandi')} />;
  if (m.status === 'returned') return <Pill tone="absent" label={t('Qaytarildi')} />;
  return <Pill tone="accent" label={t('Yuborildi')} />;
}

function StudentList() {
  const t = useT();
  const who = useWho();
  const q = useLoad(() => (who.ready ? homework.mine(who.studentId) : never()), [who.studentId, who.ready]);
  const items = q.data?.items || [];
  const todo = items.filter((a) => !a.my || a.my.status === 'returned');
  const done = items.filter((a) => a.my && a.my.status !== 'returned');
  const list = (arr: Assignment[]) => (
    <Glass strong className="p-2">
      {arr.map((a, i) => (
        <Row
          key={a.id}
          last={i === arr.length - 1}
          href={`/dashboard/homework/${a.id}`}
          title={a.title}
          subtitle={`${a.group_name ?? ''}${a.lesson_date ? ` · ${t('{d} darsi', { d: ddmm(a.lesson_date) })}` : ''}`}
          below={<StatusPill a={a} />}
          right={<Icon name="chevronRight" size={18} color={C.ink3} />}
        />
      ))}
    </Glass>
  );
  return (
    <Screen back title={t('Uy vazifasi')} subtitle={who.parent ? who.kids.child?.first_name : undefined}>
      {who.parent ? <ChildPicker kids={who.kids.kids} child={who.kids.child} pick={who.kids.pick} /> : null}
      {q.loading ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : !items.length ? (
        <Empty icon="homework" title={t('Uy vazifasi yo‘q')} text={t('Ustoz vazifa berganda shu yerda chiqadi.')} />
      ) : (
        <>
          {todo.length ? <Section title={`${t('Bajarish kerak')} · ${todo.length}`}>{list(todo)}</Section> : null}
          {done.length ? <Section title={t('Yuborilgan')}>{list(done)}</Section> : null}
        </>
      )}
    </Screen>
  );
}

function TeacherList() {
  const t = useT();
  const { user } = useAuth();
  const groups = useLoad(() => (user?.id ? loadGroups(user.id) : never()), [user?.id]);
  const [pick, setPick] = useState<string | null>(null);
  const group = pick ?? (groups.data?.[0] ? String(groups.data[0].id) : null);
  const q = useLoad(() => (group ? homework.byGroup(Number(group)) : Promise.resolve([] as Assignment[])), [group]);
  const inbox = useLoad(() => homework.inbox(), []);
  const [creating, setCreating] = useState(false);
  return (
    <Screen back title={t('Uy vazifalari')} right={group ? <IconButton icon="plus" label={t('Yangi vazifa')} onClick={() => setCreating(true)} /> : undefined}>
      {inbox.data?.length ? (
        <Section title={`${t('Tekshirish kerak')} · ${inbox.data.length}`}>
          <Glass strong className="p-2">
            {inbox.data.slice(0, 6).map((s, i, arr) => (
              <Row key={s.id} last={i === arr.length - 1} href={`/dashboard/homework/${s.assignment_id}`} title={`${s.student.first_name} ${s.student.last_name}`} subtitle={`${s.assignment_title} · ${s.group_name}`} right={<span className="text-[13px] font-medium" style={{ color: C.ink3 }}>{ddmm(s.submitted_at)}</span>} />
            ))}
          </Glass>
        </Section>
      ) : null}
      {groups.data && groups.data.length > 1 && group ? <Chips value={group} onChange={setPick} items={groups.data.map((g) => ({ key: String(g.id), label: g.name }))} /> : null}
      {groups.loading || q.loading ? (
        <Loading />
      ) : groups.error && !groups.data ? (
        <ErrorBox message={groups.error} onRetry={groups.reload} />
      ) : !groups.data?.length ? (
        <Empty icon="groups" title={t('Sizda guruh yo‘q')} />
      ) : q.error && !q.data ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : !q.data?.length ? (
        <Empty icon="homework" title={t('Hali vazifa berilmagan')} text={t('Yuqoridagi + tugmasi bilan dars kuniga vazifa bering.')} />
      ) : (
        <div className="flex flex-col gap-2">
          {q.data.map((a, i) => (
            <Glass key={a.id} strong className="app-in p-2" style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}>
              <Row
                last
                href={`/dashboard/homework/${a.id}`}
                title={a.title}
                subtitle={a.lesson_date ? t('{d} darsi', { d: ddmm(a.lesson_date) }) : ddmm(a.created_at)}
                below={a.stats ? <Pill tone={a.stats.submitted > a.stats.reviewed ? 'warn' : 'none'} label={t('{a}/{b} topshirdi · {c} baholandi', { a: a.stats.submitted, b: a.stats.students, c: a.stats.reviewed })} /> : undefined}
                right={<Icon name="chevronRight" size={18} color={C.ink3} />}
              />
            </Glass>
          ))}
        </div>
      )}
      {creating && group ? (
        <CreateSheet
          group={Number(group)}
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            q.reload();
          }}
        />
      ) : null}
    </Screen>
  );
}

const inputCls = 'w-full rounded-[14px] border-[1.5px] bg-white px-3 text-[16px] outline-none transition-colors focus:border-[var(--a-tint)]';

/** Up to six photos or files. */
function Files({ files, setFiles }: { files: File[]; setFiles: (f: File[]) => void }) {
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-2">
      {files.length ? (
        <div className="flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <span key={`${f.name}-${i}`} className="flex h-8 items-center gap-1 rounded-full px-2.5" style={{ background: C.noneSoft }}>
              <Icon name={f.type.startsWith('image/') ? 'photo' : 'file'} size={15} color={C.ink2} />
              <span className="max-w-[120px] truncate text-[13px] font-medium" style={{ color: C.ink2 }}>{f.name}</span>
              <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={t('Olib tashlash')} className="pl-1 text-[16px] font-extrabold" style={{ color: C.absent }}>×</button>
            </span>
          ))}
        </div>
      ) : null}
      {files.length < 6 ? (
        <>
          <input ref={ref} type="file" multiple accept="image/*,application/pdf,.doc,.docx" className="hidden" onChange={(e) => { setFiles([...files, ...Array.from(e.target.files || [])].slice(0, 6)); e.target.value = ''; }} />
          <Button label={t('Rasm yoki fayl')} icon="photo" kind="glass" onClick={() => ref.current?.click()} />
        </>
      ) : null}
    </div>
  );
}

function CreateSheet({ group, onClose, onDone }: { group: number; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [lesson, setLesson] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [{ today, since, months }] = useState(() => {
    const now = new Date();
    const mo = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { today: ymd(now), since: ymd(new Date(now.getTime() - 21 * 864e5)), months: [-1, 0, 1].map((n) => mo(new Date(now.getFullYear(), now.getMonth() + n, 1))) };
  });
  const lessons = useLoad(async () => {
    const all = await Promise.all(months.map((m) => lms.schedule(group, m).then((r) => r.lessons).catch(() => [])));
    return all.flat().filter((l) => l.day_type !== 'holiday');
  }, [group]);
  const near = (lessons.data || []).filter((l) => l.date >= since).slice(0, 14);
  const chosen = lesson ?? String(near.find((l) => l.date >= today)?.id ?? near[near.length - 1]?.id ?? '') ?? null;
  return (
    <Sheet title={t('Yangi uy vazifasi')} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <span className="text-[13px] font-medium" style={{ color: C.ink3 }}>{t('Qaysi dars uchun')}</span>
        {lessons.loading ? (
          <span className="text-[13px]" style={{ color: C.ink3 }}>{t('Yuklanmoqda…')}</span>
        ) : !near.length ? (
          <span className="text-[13px]" style={{ color: C.absent }}>{t('Dars jadvali topilmadi')}</span>
        ) : (
          <Chips value={chosen || ''} onChange={setLesson} items={near.map((l) => ({ key: String(l.id), label: `${ddmm(l.date)}${l.date === today ? ` · ${t('bugun')}` : ''}` }))} />
        )}
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Sarlavha: 5-mashq, 12-bet')} aria-label={t('Sarlavha')} className={`${inputCls} h-12`} style={{ borderColor: C.line, color: C.ink }} />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('Batafsil topshiriq (ixtiyoriy)')} aria-label={t('Topshiriq matni')} className={`${inputCls} min-h-[110px] py-3`} style={{ borderColor: C.line, color: C.ink }} />
        <Files files={files} setFiles={setFiles} />
        {err ? <p role="alert" className="rounded-2xl px-4 py-3 text-[14px] font-semibold" style={{ background: C.absentSoft, color: C.absent }}>{err}</p> : null}
        <Button
          label={t('Berish')}
          icon="send"
          loading={busy}
          disabled={!title.trim() || !chosen}
          onClick={async () => {
            if (!chosen) return;
            setBusy(true);
            setErr(null);
            try {
              await homework.create({ lesson_id: Number(chosen), title: title.trim(), body: body.trim() || undefined, files });
              onDone();
            } catch (e) {
              setErr(errText(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- detail */

export function HomeworkDetailScreen({ id }: { id: number }) {
  const t = useT();
  const { role } = useAuth();
  const who = useWho();
  const q = useLoad(() => (who.ready ? homework.detail(id, who.studentId) : never()), [id, who.studentId, who.ready]);
  const a = q.data;
  return (
    <Screen back="/dashboard/homework" title={a?.title || t('Uy vazifasi')} subtitle={a ? `${a.group_name ?? ''}${a.lesson_date ? ` · ${t('{d} darsi', { d: ddmm(a.lesson_date) })}` : ''}` : undefined}>
      {q.loading ? (
        <Loading />
      ) : q.error && !a ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : a ? (
        <>
          {a.body || a.attachments.length ? (
            <Glass strong className="flex flex-col gap-3 p-4">
              {a.body ? <p className="whitespace-pre-wrap text-[16px] leading-6" style={{ color: C.ink }}>{a.body}</p> : null}
              <Attachments list={a.attachments} />
              {a.teacher ? <span className="text-[13px] font-medium" style={{ color: C.ink3 }}>{t('Ustoz: {n}', { n: a.teacher })}</span> : null}
            </Glass>
          ) : null}
          {role === 'teacher' ? <TeacherView a={a} reload={q.reload} /> : <StudentView a={a} canSubmit={who.student} onSent={q.reload} />}
        </>
      ) : null}
    </Screen>
  );
}

function Attachments({ list }: { list: Attachment[] }) {
  if (!list?.length) return null;
  const imgs = list.filter((f) => f.type?.startsWith('image/'));
  const rest = list.filter((f) => !f.type?.startsWith('image/'));
  return (
    <div className="flex flex-col gap-2">
      {imgs.length ? (
        <div className="flex flex-wrap gap-1.5">
          {imgs.map((f) => (
            <a key={f.url} href={fileUrl(f.url)} target="_blank" rel="noreferrer" aria-label={f.name} className="app-tap">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fileUrl(f.url)} alt={f.name} className="h-[92px] w-[92px] rounded-[14px] object-cover" style={{ background: C.noneSoft }} />
            </a>
          ))}
        </div>
      ) : null}
      {rest.map((f) => (
        <a key={f.url} href={fileUrl(f.url)} target="_blank" rel="noreferrer" className="app-tap flex min-h-11 items-center gap-2 rounded-[14px] px-3" style={{ background: C.noneSoft }}>
          <Icon name="file" size={18} color={C.ink2} />
          <span className="flex-1 truncate text-[15px]" style={{ color: C.ink }}>{f.name}</span>
          <Icon name="chevronRight" size={16} color={C.ink3} />
        </a>
      ))}
    </div>
  );
}

function SubmissionCard({ s }: { s: Submission }) {
  const t = useT();
  return (
    <Glass strong className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-[17px] font-semibold" style={{ color: C.ink }}>{t('Sizning javobingiz')}</span>
        {s.status === 'reviewed' ? <Pill tone="present" icon="star" label={s.grade !== null ? `${s.grade}%` : t('Baholandi')} /> : s.status === 'returned' ? <Pill tone="absent" label={t('Qaytarildi')} /> : <Pill tone="accent" label={t('Tekshirilmoqda')} />}
      </div>
      {s.text ? <p className="whitespace-pre-wrap text-[16px]" style={{ color: C.ink }}>{s.text}</p> : null}
      <Attachments list={s.attachments} />
      {s.feedback ? (
        <div className="flex flex-col gap-0.5 rounded-[14px] p-3" style={{ background: s.status === 'returned' ? C.absentSoft : C.presentSoft }}>
          <span className="text-[13px] font-medium" style={{ color: C.ink2 }}>{t('Ustoz izohi')}</span>
          <span className="text-[16px]" style={{ color: C.ink }}>{s.feedback}</span>
        </div>
      ) : null}
      <span className="text-[13px] font-medium" style={{ color: C.ink3 }}>{t('Yuborilgan: {d}', { d: ddmm(s.submitted_at) })}</span>
    </Glass>
  );
}

function StudentView({ a, canSubmit, onSent }: { a: Assignment; canSubmit: boolean; onSent: () => void }) {
  const t = useT();
  const s = a.submission;
  const [text, setText] = useState(s?.status === 'returned' ? s.text : '');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const open = canSubmit && (!s || s.status === 'returned');
  return (
    <>
      {s ? <SubmissionCard s={s} /> : null}
      {open ? (
        <Section title={s ? t('Qayta yuborish') : t('Javob yuborish')}>
          <Glass strong className="flex flex-col gap-3 p-4">
            <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Javob matni (ixtiyoriy)')} aria-label={t('Javob matni')} className={`${inputCls} min-h-[110px] py-3`} style={{ borderColor: C.line, color: C.ink }} />
            <Files files={files} setFiles={setFiles} />
            {err ? <p role="alert" className="rounded-2xl px-4 py-3 text-[14px] font-semibold" style={{ background: C.absentSoft, color: C.absent }}>{err}</p> : null}
            <Button
              label={t('Yuborish')}
              icon="send"
              loading={busy}
              disabled={!text.trim() && !files.length}
              onClick={async () => {
                setBusy(true);
                setErr(null);
                try {
                  await homework.submit(a.id, text.trim(), files);
                  setFiles([]);
                  onSent();
                } catch (e) {
                  setErr(errText(e));
                } finally {
                  setBusy(false);
                }
              }}
            />
          </Glass>
        </Section>
      ) : null}
    </>
  );
}

type StudentRow = NonNullable<Assignment['students']>[number];

function TeacherView({ a, reload }: { a: Assignment; reload: () => void }) {
  const t = useT();
  const [open, setOpen] = useState<StudentRow | null>(null);
  const rows = a.students || [];
  const sent = rows.filter((r) => r.submission);
  const missing = rows.filter((r) => !r.submission);
  return (
    <>
      <Section title={`${t('Topshirdi')} · ${sent.length}/${rows.length}`}>
        <Glass strong className="p-2">
          {!sent.length ? <p className="p-3 text-[15px]" style={{ color: C.ink2 }}>{t('Hali hech kim topshirmadi')}</p> : null}
          {sent.map((r, i) => {
            const s = r.submission!;
            return (
              <Row
                key={r.student.id}
                last={i === sent.length - 1}
                onClick={() => setOpen(r)}
                left={<Avatar src={r.student.photo ? fileUrl(r.student.photo) : undefined} person={r.student} size={38} />}
                title={`${r.student.first_name} ${r.student.last_name}`}
                subtitle={ddmm(s.submitted_at)}
                right={s.status === 'reviewed' ? <Pill tone="present" label={s.grade !== null ? `${s.grade}%` : '✓'} /> : s.status === 'returned' ? <Pill tone="absent" label={t('Qaytarildi')} /> : <Pill tone="warn" label={t('Tekshiring')} />}
              />
            );
          })}
        </Glass>
      </Section>
      {missing.length ? (
        <Section title={`${t('Topshirmagan')} · ${missing.length}`}>
          <Glass strong className="p-2">
            {missing.map((r, i) => (
              <Row key={r.student.id} last={i === missing.length - 1} left={<Avatar src={r.student.photo ? fileUrl(r.student.photo) : undefined} person={r.student} size={38} />} title={`${r.student.first_name} ${r.student.last_name}`} />
            ))}
          </Glass>
        </Section>
      ) : null}
      {open?.submission ? (
        <ReviewSheet
          row={open}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            reload();
          }}
        />
      ) : null}
    </>
  );
}

function ReviewSheet({ row, onClose, onDone }: { row: StudentRow; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const s = row.submission!;
  const [grade, setGrade] = useState<number>(s.grade ?? 80);
  const [fb, setFb] = useState(s.feedback || '');
  const [busy, setBusy] = useState<'reviewed' | 'returned' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const send = async (status: 'reviewed' | 'returned') => {
    if (status === 'returned' && !fb.trim()) {
      setErr(t('Qaytarish uchun izoh yozing'));
      return;
    }
    setBusy(status);
    setErr(null);
    try {
      await homework.review(s.id, { status, grade: status === 'reviewed' ? grade : undefined, feedback: fb.trim() || undefined });
      onDone();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Sheet title={`${row.student.first_name} ${row.student.last_name}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {s.text ? <p className="whitespace-pre-wrap rounded-[14px] bg-[#F4F6FB] p-3 text-[16px]" style={{ color: C.ink }}>{s.text}</p> : null}
        <Attachments list={s.attachments} />
        <div className="flex items-center gap-3">
          <span className="flex-1 text-[13px] font-medium" style={{ color: C.ink3 }}>{t('Baho')}</span>
          <button type="button" onClick={() => setGrade((g) => Math.max(0, g - 5))} aria-label={t('5 kamaytirish')} className="app-tap flex h-10 w-10 items-center justify-center rounded-full text-[22px] font-bold" style={{ background: C.noneSoft, color: C.ink }}>−</button>
          <Num size={28} className="min-w-[74px] text-center">{grade}%</Num>
          <button type="button" onClick={() => setGrade((g) => Math.min(100, g + 5))} aria-label={t('5 oshirish')} className="app-tap flex h-10 w-10 items-center justify-center rounded-full text-[22px] font-bold" style={{ background: C.noneSoft, color: C.ink }}>+</button>
        </div>
        <div className="flex gap-1.5" role="radiogroup">
          {[100, 90, 80, 70, 60, 50].map((g) => (
            <button key={g} type="button" role="radio" aria-checked={grade === g} onClick={() => setGrade(g)} className="app-tap h-11 flex-1 rounded-[14px] border-[1.5px] text-[15px] font-extrabold tabular-nums" style={{ background: grade === g ? C.ink : '#fff', borderColor: grade === g ? C.ink : C.line, color: grade === g ? '#fff' : C.ink }}>
              {g}
            </button>
          ))}
        </div>
        <textarea value={fb} onChange={(e) => setFb(e.target.value)} placeholder={t('Izoh')} aria-label={t('Izoh')} className={`${inputCls} min-h-[110px] py-3`} style={{ borderColor: C.line, color: C.ink }} />
        {err ? <p role="alert" className="rounded-2xl px-4 py-3 text-[14px] font-semibold" style={{ background: C.absentSoft, color: C.absent }}>{err}</p> : null}
        <div className="grid grid-cols-2 gap-2">
          <Button label={t('Qaytarish')} kind="danger" loading={busy === 'returned'} disabled={!!busy} onClick={() => send('returned')} />
          <Button label={t('Baholash')} icon="check" loading={busy === 'reviewed'} disabled={!!busy} onClick={() => send('reviewed')} />
        </div>
      </div>
    </Sheet>
  );
}
