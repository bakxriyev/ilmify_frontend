'use client';
/* What a student, or a parent about a child, sees: the mobile app's features/learner/views.tsx on the web. */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { call, useFeatures } from '@/lib/lms';
import { activeLinks, app, fileUrl, historyLinks, monthMarks, tally, type Group, type News, type Overview, type Student, type UpcomingLesson } from './api';
import { ago, dayKey, dayLabel, fullName, money, monthTitle, relativeDay, sum, timeRange, weekday } from './format';
import { t, useT } from './i18n';
import { Icon, type IconName } from './Icon';
import { Avatar, Empty, ErrorBox, Glass, IconButton, IconTile, Loading, Pill, Row, Section, Stat, useAccent } from './kit';
import { C } from './theme';
import { useInbox } from './chat/data';

/* ---------------------------------------------------------------- header */

export function useUnread() {
  const { user, role } = useAuth();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!user?.id || !role) return;
    let live = true;
    const load = () => app.notices(user.id, role).then((l) => live && setN(l.filter((x) => !x.is_read).length)).catch(() => {});
    load();
    const id = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [user?.id, role]);
  return n;
}

export function HeaderActions({ chat = true }: { chat?: boolean }) {
  const t = useT();
  const unread = useUnread();
  // Keeping the inbox open here also keeps the chat socket up, so the badge and "online" stay live (as in the app).
  const inbox = useInbox(chat);
  return (
    <div className="flex gap-2">
      {chat ? <IconButton icon="chat" label={inbox.total ? t('Chatlar, {n} ta yangi xabar', { n: inbox.total }) : t('Chatlar')} href="/dashboard/chat" badge={inbox.total} /> : null}
      <IconButton icon="bell" label={t('Bildirishnomalar')} href="/dashboard/notifications" badge={unread} />
    </div>
  );
}

/* --------------------------------------------------------------- overview */

export function OverviewBlocks({ student, data, loading, error, onRetry }: { student: Student; data?: Overview; loading: boolean; error: string | null; onRetry: () => void }) {
  const t = useT();
  if (loading) return <Loading />;
  if (error && !data) return <ErrorBox message={error} onRetry={onRetry} />;
  if (!data) return null;

  const links = activeLinks(student);
  if (!links.length) {
    const last = historyLinks(student)[0];
    return last?.left_date ? (
      <Empty icon="door" title={t('Hozir guruhda o‘qimaydi')} text={t('{g}: {d} kuni chiqqan. Eski davomat va to‘lovlar o‘z bo‘limlarida turibdi.', { g: last.group?.name ?? t('Guruh'), d: dayLabel(dayKey(last.left_date)) })} />
    ) : (
      <Empty icon="school" title={t('Hozircha guruh yo‘q')} text={t('Guruhga qo‘shilgandan keyin darslar jadvali shu yerda chiqadi.')} />
    );
  }

  const marks = data.grids.flatMap((g) => monthMarks(g.grid, student.id, g.joined));
  const c = tally(marks);
  const debt = data.debts?.total_debt ?? 0;
  const absences = marks.filter((m) => m.mark === 'absent').slice(-3).reverse();
  const group = links[0].group as Group;

  return (
    <>
      <LessonHero lesson={data.next[0]} later={data.next.slice(1, 3)} />

      <div className="grid grid-cols-2 gap-3">
        <Stat
          icon="checkCircle"
          label={t('Davomat')}
          hint={c.percent === null ? t('hali belgilanmagan') : t('{m}: {a}/{b} dars', { m: monthTitle(new Date()).split(' ')[0], a: c.present, b: c.present + c.absent })}
          value={c.percent === null ? '—' : c.percent}
          suffix={c.percent === null ? undefined : '%'}
          tone={c.percent === null ? C.ink3 : c.percent >= 80 ? C.present : c.percent >= 60 ? C.warn : C.absent}
        />
        <Link href="/dashboard/payments" className="app-tap block min-w-0" aria-label={t('To‘lovlar')}>
          <Stat
            className="h-full"
            icon="wallet"
            label={debt > 0 ? t('Qarzdorlik') : t('To‘lov')}
            value={debt > 0 ? money(debt) : t('To‘langan')}
            suffix={debt > 0 ? ` ${sum()}` : undefined}
            hint={debt > 0 ? t('{n} oy uchun', { n: data.debts?.debts.length ?? 0 }) : t('qarz yo‘q')}
            tone={debt > 0 ? C.absent : C.present}
          />
        </Link>
      </div>

      {absences.length ? (
        <Section title={t('Qoldirilgan darslar')}>
          <Glass className="px-4">
            {absences.map((a, i) => (
              <Row
                key={a.lessonId}
                last={i === absences.length - 1}
                left={<DateTile k={a.key} />}
                title={relativeDay(a.key)}
                subtitle={a.reason ? t('Sabab: {r}', { r: a.reason }) : t('Sababi ko‘rsatilmagan')}
                right={<Pill tone="absent" label={t('Kelmadi')} />}
              />
            ))}
          </Glass>
        </Section>
      ) : null}

      <TeachersCard group={group} />
    </>
  );
}

export function LessonHero({ lesson, later = [] }: { lesson?: UpcomingLesson; later?: UpcomingLesson[] }) {
  const t = useT();
  const a = useAccent();
  return (
    <div className="relative min-h-[168px] overflow-hidden rounded-[30px] p-5 text-white" style={{ background: `linear-gradient(125deg, #121838 0%, ${a.deep} 100%)`, boxShadow: '0 24px 48px -22px rgba(8,12,36,0.7)' }}>
      <span aria-hidden className="absolute -right-20 -top-[120px] h-[280px] w-[280px] rounded-full bg-white/[0.14]" />
      {lesson ? (
        <div className="relative flex flex-col gap-1.5">
          <div className="flex flex-wrap gap-2">
            <HeroChip icon="clock" label={relativeDay(lesson.key)} />
            {lesson.room?.name ? <HeroChip icon="door" label={t('{r}-xona', { r: lesson.room.name })} /> : null}
          </div>
          <p className="mt-2 text-[40px] font-extrabold leading-[46px] tracking-[-1px] tabular-nums">{timeRange(lesson.start_time ?? lesson.time, lesson.end_time) || '—'}</p>
          <p className="truncate text-[18px] font-bold tracking-[-0.2px]">{lesson.groupName}</p>
          {later.length ? (
            <div className="mt-3 flex flex-col gap-[3px] border-t border-white/35 pt-3">
              {later.map((l) => (
                <p key={l.id} className="truncate text-[14px] font-medium tabular-nums text-white/90">
                  {weekday(l.key, true)}, {dayLabel(l.key)} · {timeRange(l.start_time ?? l.time, l.end_time)}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="relative">
          <p className="text-[14px] font-semibold text-white/85">{t('Keyingi dars')}</p>
          <p className="mt-2 text-[18px] font-bold">{t('Jadvalda yangi dars yo‘q')}</p>
          <p className="text-[14px] font-medium text-white/90">{t('Dars qo‘shilishi bilan shu yerda ko‘rinadi.')}</p>
        </div>
      )}
    </div>
  );
}

function HeroChip({ icon, label }: { icon: IconName; label: string }) {
  return (
    <span className="inline-flex h-[26px] items-center gap-[5px] rounded-full bg-white/20 px-2.5 text-[13px] font-bold">
      <Icon name={icon} size={14} color="#fff" />
      {label}
    </span>
  );
}

export function TeachersCard({ group }: { group?: Group | null }) {
  const t = useT();
  const a = useAccent();
  const people = [
    group?.mainTeacher ? { p: group.mainTeacher, role: t('Asosiy ustoz') } : null,
    group?.supportTeacher ? { p: group.supportTeacher, role: t('Yordamchi ustoz') } : null,
  ].filter(Boolean) as { p: NonNullable<Group['mainTeacher']>; role: string }[];
  if (!people.length) return null;
  return (
    <Section title={t('Ustozlar')}>
      <Glass className="px-4">
        {people.map(({ p, role }, i) => (
          <Row
            key={p.id}
            last={i === people.length - 1}
            left={<Avatar src={fileUrl(p.photo, 'teachers')} person={p} />}
            title={fullName(p)}
            subtitle={`${role} · ${group?.name ?? ''}`}
            right={
              p.phone_number ? (
                <a href={`tel:${p.phone_number}`} aria-label={t('{n}ga qo‘ng‘iroq', { n: fullName(p) })} className="app-tap flex h-11 w-11 items-center justify-center rounded-full" style={{ background: a.soft }}>
                  <Icon name="phone" size={19} color={a.deep} />
                </a>
              ) : undefined
            }
          />
        ))}
      </Glass>
    </Section>
  );
}

export function DateTile({ k, dim }: { k: string; dim?: boolean }) {
  const a = useAccent();
  const fg = dim ? C.ink3 : a.deep;
  return (
    <span className="flex h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-[14px]" style={{ background: dim ? C.noneSoft : a.soft }}>
      <span className="text-[18px] font-extrabold leading-5 tabular-nums" style={{ color: fg }}>{Number(k.slice(8, 10))}</span>
      <span className="text-[11px] font-bold" style={{ color: fg }}>{weekday(k, true)}</span>
    </span>
  );
}

/* ------------------------------------------------------------ learn strip */

export function LearnStrip() {
  const t = useT();
  const f = useFeatures();
  const { role } = useAuth();
  if (!f) return null;
  const teacher = role === 'teacher';
  const tiles: { href: string; label: string; hint: string; icon: IconName; color: string; bg: string }[] = [];
  if (f.homework_mode === 'units' && !teacher) tiles.push({ href: '/dashboard/units', label: t('Darslar'), hint: t('Unitlar'), icon: 'layers', color: '#2F5BFF', bg: '#E6ECFF' });
  if (f.homework_mode === 'simple') tiles.push({ href: '/dashboard/homework', label: t('Uy vazifasi'), hint: teacher ? t('Berish, baholash') : t('Topshirish'), icon: 'homework', color: '#7C4DFF', bg: '#EFE8FF' });
  if (f.homework_mode !== 'off') tiles.push({ href: '/dashboard/journal', label: t('Jurnal'), hint: t('Baholar'), icon: 'table', color: '#0EA597', bg: '#DDF6F2' });
  if (f.coins && !teacher) tiles.push({ href: '/dashboard/market', label: t('Coin market'), hint: t('Sovg‘alar'), icon: 'bag', color: '#D98A00', bg: '#FFF1D6' });
  if (!tiles.length) return null;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map((x) => (
        <Link key={x.href} href={x.href} className="app-tap app-glass app-glass-strong flex min-w-0 items-center gap-3 rounded-[24px] p-3.5">
          <IconTile icon={x.icon} color={x.color} bg={x.bg} />
          <span className="min-w-0">
            <span className="block truncate text-[17px] font-semibold tracking-[-0.2px]" style={{ color: C.ink }}>{x.label}</span>
            <span className="block truncate text-[13px] font-medium" style={{ color: C.ink3 }}>{x.hint}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------- news */

export const newsDate = (n: News) => n.news_date || n.created_at || n.createdAt || '';
export const newsMedia = (n: News) => fileUrl(n.media_url, 'news');

export function NewsStrip({ items }: { items: News[] }) {
  const t = useT();
  const a = useAccent();
  const [open, setOpen] = useState<News | null>(null);
  if (!items?.length) return null;
  return (
    <Section title={t('Yangiliklar')}>
      <div className="app-noscroll -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 md:-mx-1 md:px-1">
        {items.slice(0, 8).map((n) => {
          const img = n.media_type === 'video' ? undefined : newsMedia(n);
          const when = newsDate(n);
          return (
            <button key={n.id} type="button" onClick={() => setOpen(n)} className="app-tap app-glass app-glass-strong flex h-[290px] w-[280px] shrink-0 snap-start flex-col overflow-hidden rounded-[24px] text-left">
              {img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img} alt="" className="h-[150px] w-full object-cover" />
              ) : (
                <span className="flex h-[150px] w-full items-center justify-center" style={{ background: a.soft }}>
                  <Icon name={n.media_type === 'video' ? 'play' : 'news'} size={30} color={a.tint} />
                </span>
              )}
              <span className="flex flex-col gap-1 p-4">
                <span className="line-clamp-2 text-[17px] font-semibold leading-[22px]" style={{ color: C.ink }}>{n.title}</span>
                {n.description ? <span className="line-clamp-2 text-[15px] leading-5" style={{ color: C.ink2 }}>{n.description}</span> : null}
                {when ? <span className="mt-0.5 text-[11px] font-semibold" style={{ color: C.ink3 }}>{ago(when)}</span> : null}
              </span>
            </button>
          );
        })}
      </div>
      {open ? <NewsSheet n={open} onClose={() => setOpen(null)} /> : null}
    </Section>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const t = useT();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    const o = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', k);
      document.body.style.overflow = o;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center md:items-center" role="dialog" aria-modal aria-label={title}>
      <button type="button" aria-label={t('Yopish')} onClick={onClose} className="app-fade absolute inset-0 bg-[rgba(8,12,36,0.42)]" />
      <div className="app-sheet relative flex max-h-[88dvh] w-full max-w-[560px] flex-col rounded-t-[30px] bg-white md:rounded-[30px]">
        <div className="flex items-start gap-3 px-5 pb-3 pt-5">
          <h2 className="line-clamp-2 flex-1 text-[22px] font-bold leading-7 tracking-[-0.4px]" style={{ color: C.ink }}>{title}</h2>
          <button type="button" onClick={onClose} aria-label={t('Yopish')} className="app-tap flex h-8 w-8 items-center justify-center rounded-full" style={{ background: C.noneSoft }}>
            <Icon name="close" size={17} color={C.ink2} />
          </button>
        </div>
        <div className="flex flex-col gap-3 overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

function NewsSheet({ n, onClose }: { n: News; onClose: () => void }) {
  const img = newsMedia(n);
  const when = newsDate(n);
  return (
    <Sheet title={n.title} onClose={onClose}>
      {img && n.media_type === 'video' ? (
        <video src={img} controls playsInline className="w-full rounded-[20px] bg-black" />
      ) : img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="w-full rounded-[20px] object-cover" />
      ) : null}
      {when ? <p className="text-[13px] font-medium" style={{ color: C.ink3 }}>{dayLabel(dayKey(when))}</p> : null}
      {n.description ? <p className="whitespace-pre-wrap text-[16px] leading-[22px]" style={{ color: C.ink }}>{n.description}</p> : null}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- stories */

interface Story { id: number; title: string; media_url: string; media_type: 'image' | 'video'; seen?: boolean; center_name?: string | null; center_logo?: string | null }

export function StoriesRow() {
  const t = useT();
  const a = useAccent();
  const [list, setList] = useState<Story[]>([]);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    call<Story[]>('/stories').then((s) => setList(Array.isArray(s) ? s : [])).catch(() => {});
  }, []);
  if (!list.length) return null;
  const open = (i: number) => {
    setAt(i);
    const s = list[i];
    if (!s.seen) {
      call(`/stories/${s.id}/view`, { method: 'POST' }).catch(() => {});
      setList((l) => l.map((x) => (x.id === s.id ? { ...x, seen: true } : x)));
    }
  };
  const cur = at === null ? null : list[at];
  return (
    <>
      <Glass strong radius={26} className="py-3">
        <div className="app-noscroll flex gap-2 overflow-x-auto px-3" role="list" aria-label={t('Storylar')}>
          {list.map((s, i) => {
            const thumb = s.media_type === 'video' ? fileUrl(s.center_logo, 'centers') : fileUrl(s.media_url, 'stories');
            return (
              <button key={s.id} type="button" role="listitem" onClick={() => open(i)} className="app-tap flex w-[74px] shrink-0 flex-col items-center gap-1.5">
                <span className="rounded-full p-[2.5px]" style={{ background: s.seen ? 'rgba(14,21,48,0.12)' : `linear-gradient(45deg, ${a.glow}, ${a.tint}, ${a.deep})` }}>
                  <span className="relative block h-[62px] w-[62px] overflow-hidden rounded-full border-[2.5px] border-white" style={{ background: a.soft }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" /> : null}
                    {s.media_type === 'video' ? (
                      <span className="absolute bottom-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/55">
                        <Icon name="play" size={13} color="#fff" />
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="w-full truncate text-center text-[12px]" style={{ color: s.seen ? C.ink3 : C.ink, fontWeight: s.seen ? 500 : 600 }}>{s.title || s.center_name || 'Story'}</span>
              </button>
            );
          })}
        </div>
      </Glass>
      {cur ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black" role="dialog" aria-modal aria-label={cur.title || 'Story'}>
          <div className="relative h-full w-full max-w-[460px]">
            {cur.media_type === 'video' ? (
              <video key={cur.id} src={fileUrl(cur.media_url, 'stories')} autoPlay playsInline controls className="h-full w-full object-contain" onEnded={() => (at! + 1 < list.length ? open(at! + 1) : setAt(null))} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={cur.id} src={fileUrl(cur.media_url, 'stories')} alt="" className="h-full w-full object-contain" />
            )}
            <div className="absolute inset-x-0 top-0 flex items-center gap-3 bg-gradient-to-b from-black/60 to-transparent p-4 pt-[max(16px,env(safe-area-inset-top))]">
              <span className="flex-1 truncate text-[16px] font-semibold text-white">{cur.title || cur.center_name}</span>
              <button type="button" onClick={() => setAt(null)} aria-label={t('Yopish')} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
                <Icon name="close" size={20} color="#fff" />
              </button>
            </div>
            {at! > 0 ? <button type="button" aria-label={t('Oldingi')} onClick={() => open(at! - 1)} className="absolute bottom-20 left-0 top-20 w-1/3" /> : null}
            {at! + 1 < list.length ? <button type="button" aria-label={t('Keyingi')} onClick={() => open(at! + 1)} className="absolute bottom-20 right-0 top-20 w-1/3" /> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

/* ----------------------------------------------------------------- parent */

const CHILD_KEY = 'lms_child';

/** A parent's children and the one they are looking at (kept between pages). */
export function useChild(on = true) {
  const { user } = useAuth();
  const [kids, setKids] = useState<Student[]>([]);
  const [id, setId] = useState<string | null>(() => (typeof window === 'undefined' ? null : localStorage.getItem(CHILD_KEY)));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!user?.id || !on) return;
    setLoading(true);
    app
      .children(user.id)
      .then(async (list) => {
        // The children list is thin; each child's record carries its groups and teachers.
        const full = await Promise.all(list.map((k) => app.student(k.id).catch(() => k)));
        setKids(full);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [user?.id, n, on]);
  const child = kids.find((k) => String(k.id) === id) ?? kids[0] ?? null;
  const pick = (k: string) => {
    setId(k);
    localStorage.setItem(CHILD_KEY, k);
  };
  return { kids, child, pick, loading, error, reload: () => setN((x) => x + 1) };
}

export function ChildPicker({ kids, child, pick }: { kids: Student[]; child: Student | null; pick: (id: string) => void }) {
  const a = useAccent();
  if (kids.length < 2) return null;
  return (
    <div className="app-noscroll -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
      {kids.map((k) => {
        const on = String(k.id) === String(child?.id);
        return (
          <button
            key={k.id}
            type="button"
            onClick={() => pick(String(k.id))}
            aria-pressed={on}
            className="app-tap app-glass app-glass-strong flex h-11 shrink-0 items-center gap-2 rounded-full pl-1.5 pr-4 text-[15px]"
            style={on ? { background: a.tint, color: '#fff', fontWeight: 700, borderColor: a.tint } : { color: C.ink2, fontWeight: 600 }}>
            <Avatar src={fileUrl(k.photo, 'students')} person={k} size={32} />
            {k.first_name}
          </button>
        );
      })}
    </div>
  );
}

export function ChildCard({ child }: { child: Student }) {
  const groups = activeLinks(child).map((l) => l.group?.name).filter(Boolean).join(', ');
  return (
    <Glass className="flex items-center gap-3 p-4">
      <Avatar src={fileUrl(child.photo, 'students')} person={child} size={52} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[22px] font-bold leading-7 tracking-[-0.4px]" style={{ color: C.ink }}>{fullName(child)}</p>
        <p className="line-clamp-2 text-[13px] font-medium" style={{ color: C.ink3 }}>{groups || ((child.group_students ?? []).length ? t('Hozir guruhda emas') : t('Guruhga hali qo‘shilmagan'))}</p>
      </div>
    </Glass>
  );
}

/** Whose learning data a screen shows: the student themself, or the parent's picked child. */
export function useWho() {
  const { role } = useAuth();
  const parent = role === 'parent';
  const kids = useChild(parent);
  return { parent, student: role === 'student', kids, studentId: parent ? (kids.child ? Number(kids.child.id) : undefined) : undefined, ready: !parent || !kids.loading };
}
