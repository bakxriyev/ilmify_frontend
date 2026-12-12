'use client';
/* To‘lovlar, Profil and Bildirishnomalar: the mobile app's PaymentsView, ProfileScreen and notifications.tsx. */
import { useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { useFeatures } from '@/lib/lms';
import { activeLinks, app, fileUrl, type Notice, type Student } from '../api';
import { ago, dayKey, dayLabel, fullName, money, monthName, monthShort, prettyPhone, sum } from '../format';
import { useT } from '../i18n';
import { Icon } from '../Icon';
import { Avatar, Button, Empty, ErrorBox, Glass, IconTile, Loading, MenuRow, Num, Pill, Row, Screen, Section, useAccent, useLoad } from '../kit';
import { ChildPicker, Sheet, useChild } from '../learner';
import { moreFor } from '../Shell';
import { C, type Role } from '../theme';

/* --------------------------------------------------------------- payments */

export function PaymentsScreen() {
  const t = useT();
  const { role, user } = useAuth();
  const parent = role === 'parent';
  const kids = useChild();
  const id = parent ? kids.child?.id : user?.id;
  return (
    <Screen title={t('To‘lovlar')} subtitle={parent && kids.child && kids.kids.length < 2 ? kids.child.first_name : undefined}>
      {parent && kids.loading && !kids.kids.length ? (
        <Loading />
      ) : parent && kids.error && !kids.kids.length ? (
        <ErrorBox message={kids.error} onRetry={kids.reload} />
      ) : id ? (
        <>
          {parent ? <ChildPicker kids={kids.kids} child={kids.child} pick={kids.pick} /> : null}
          <PaymentsView key={id} studentId={String(id)} />
        </>
      ) : (
        <Empty icon="family" title={t('Farzand biriktirilmagan')} />
      )}
    </Screen>
  );
}

function PaymentsView({ studentId }: { studentId: string }) {
  const t = useT();
  const q = useLoad(() => Promise.all([app.debts(studentId), app.proofs(studentId).catch(() => [])]), [studentId]);
  if (q.loading) return <Loading />;
  if (q.error && !q.data) return <ErrorBox message={q.error} onRetry={q.reload} />;
  const [d, proofs] = q.data ?? [];
  if (!d) return null;
  const open = (proofs ?? []).filter((p) => p.status !== 'approved').slice(0, 5);
  const debts = [...(d.debts ?? [])].sort((x, y) => x.year - y.year || x.month - y.month);
  const paid = [...(d.paid_payments ?? [])].sort((x, y) => y.year - x.year || y.month - x.month);
  const clear = (d.total_debt ?? 0) <= 0;
  return (
    <>
      <Glass className="flex flex-col items-center gap-1.5 p-5 text-center">
        <IconTile icon={clear ? 'checkCircle' : 'wallet'} color={clear ? C.present : C.absent} bg={clear ? C.presentSoft : C.absentSoft} size={52} />
        <p className="mt-1 text-[13px] font-medium" style={{ color: C.ink3 }}>{clear ? t('Qarzdorlik yo‘q') : t('Umumiy qarzdorlik')}</p>
        <Num size={clear ? 28 : 38} color={clear ? C.present : C.absent}>
          {clear ? t('Hammasi to‘langan') : money(d.total_debt)}
          {clear ? null : <span className="text-[18px]"> {sum()}</span>}
        </Num>
        {(d.paid_total ?? 0) > 0 ? <p className="text-[15px]" style={{ color: C.ink2 }}>{t('Jami to‘langan: {n}', { n: `${money(d.paid_total)} ${sum()}` })}</p> : null}
      </Glass>

      {open.length ? (
        <Section title={t('Yuborilgan skrinshotlar')}>
          <Glass className="px-4">
            {open.map((p, i) => (
              <Row
                key={p.id}
                last={i === open.length - 1}
                left={<IconTile icon={p.status === 'pending' ? 'pending' : 'xCircle'} color={p.status === 'pending' ? C.warn : C.absent} bg={p.status === 'pending' ? C.warnSoft : C.absentSoft} />}
                title={`${money(p.amount)} ${sum()}`}
                subtitle={p.status === 'pending' ? `${t('Administrator tekshirmoqda')} · ${dayLabel(dayKey(p.created_at))}` : t('Rad etildi: {r}', { r: p.reject_reason || t('sabab ko‘rsatilmagan') })}
                right={<Pill tone={p.status === 'pending' ? 'warn' : 'absent'} label={p.status === 'pending' ? t('Kutilmoqda') : t('Rad etildi')} />}
              />
            ))}
          </Glass>
        </Section>
      ) : null}

      {debts.length ? (
        <Section title={t('To‘lanishi kerak')}>
          <Glass className="px-4">
            {debts.map((x, i) => (
              <Row
                key={`${x.group_id}-${x.year}-${x.month}`}
                last={i === debts.length - 1}
                left={<MonthTile m={x.month} tone={x.status === 'partial' ? 'warn' : 'absent'} />}
                title={`${monthName(x.month)} ${x.year}`}
                subtitle={x.group_name}
                right={
                  <span className="flex flex-col items-end gap-1">
                    <Num size={16} color={C.absent}>{money(x.amount)}</Num>
                    <Pill tone={x.status === 'partial' ? 'warn' : 'absent'} label={x.status === 'partial' ? t('Qisman') : t('To‘lanmagan')} />
                  </span>
                }
              />
            ))}
          </Glass>
        </Section>
      ) : null}

      <Section title={t('To‘lovlar tarixi')}>
        {paid.length ? (
          <Glass className="px-4">
            {paid.map((p, i) => (
              <Row
                key={p.id}
                last={i === paid.length - 1}
                left={<MonthTile m={p.month} tone="present" />}
                title={`${monthName(p.month)} ${p.year}`}
                subtitle={[p.group_name, p.paid_at ? dayLabel(p.paid_at.slice(0, 10)) : '', payType(p.payment_type, t)].filter(Boolean).join(' · ')}
                right={<Num size={16} color={C.present}>{money(p.amount)}</Num>}
              />
            ))}
          </Glass>
        ) : (
          <Empty icon="money" title={t('Hali to‘lov yo‘q')} />
        )}
      </Section>
    </>
  );
}

function payType(v: string | null, t: (s: string) => string) {
  if (!v) return '';
  const m: Record<string, string> = { naqt: 'Naqd', naqd: 'Naqd', cash: 'Naqd', card: 'Karta', karta: 'Karta', click: 'Click', payme: 'Payme', uzum: 'Uzum Bank', paynet: 'Paynet', mixed: 'Aralash' };
  return t(m[v.toLowerCase()] ?? v);
}

function MonthTile({ m, tone }: { m: number; tone: 'present' | 'absent' | 'warn' }) {
  const c = tone === 'present' ? [C.present, C.presentSoft] : tone === 'warn' ? [C.warn, C.warnSoft] : [C.absent, C.absentSoft];
  return (
    <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] text-[13px] font-bold" style={{ background: c[1], color: c[0] }}>
      {monthShort(m)}
    </span>
  );
}

/* ---------------------------------------------------------------- profile */

const ROLE_LABEL: Record<Role, string> = { student: 'O‘quvchi', teacher: 'Ustoz', parent: 'Ota-ona' };

export function ProfileScreen() {
  const t = useT();
  const a = useAccent();
  const { user, role, logout } = useAuth();
  const f = useFeatures();
  const r = (role ?? 'student') as Role;
  const folder = r === 'teacher' ? 'teachers' : r === 'parent' ? 'parents' : 'students';
  const [photo, setPhoto] = useState<string | undefined>(fileUrl(user?.photo, folder));
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const me = useLoad(() => (r === 'student' && user?.id ? app.student(user.id) : Promise.resolve(null as Student | null)), [user?.id, r]);
  const kids = useChild();
  const center = (me.data?.center?.name ?? (user as any)?.center?.name) as string | undefined;
  const more = moreFor(r, f);

  /** Keeps the stored session user in step, so the new photo survives a reload. */
  const remember = (name: string | null) => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || 'null');
      if (u) localStorage.setItem('user', JSON.stringify({ ...u, photo: name }));
    } catch {}
  };

  const upload = async (file: File) => {
    if (!user?.id) return;
    if (!/^image\//.test(file.type) && !/\.(heic|heif)$/i.test(file.name)) {
      setMsg(t('Faqat rasm fayli (JPG, PNG, WEBP)'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMsg(t('Rasm 8 MB dan katta bo‘lmasin'));
      return;
    }
    setBusy(true);
    setMsg(null);
    const prev = photo;
    const local = URL.createObjectURL(file);
    setPhoto(local);
    try {
      if (r === 'student') {
        const res = await api.uploadMyPhoto(file);
        remember(res.photo);
        setPhoto(fileUrl(res.photo, 'students'));
        URL.revokeObjectURL(local);
      } else {
        const fd = new FormData();
        fd.append('photo', file, file.name);
        if (r === 'teacher') await api.updateTeacher(String(user.id), fd);
        else await api.updateParent(String(user.id), fd);
      }
      setMsg(t('Rasm yangilandi'));
    } catch (e) {
      setPhoto(prev);
      setMsg(e instanceof Error && e.message ? e.message : t('Rasmni saqlab bo‘lmadi'));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const removePhoto = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await api.removeMyPhoto();
      remember(null);
      setPhoto(undefined);
      setMsg(t('Rasm olib tashlandi'));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : t('Rasmni saqlab bo‘lmadi'));
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;
  const groups = me.data ? activeLinks(me.data).map((l) => l.group?.name).filter(Boolean).join(', ') : '';

  return (
    <Screen title={t('Profil')}>
      <Glass className="flex flex-col items-center gap-1 p-5 text-center">
        <button type="button" onClick={() => input.current?.click()} aria-label={t('Rasmni o‘zgartirish')} className="app-tap relative">
          <Avatar src={photo} person={user} size={84} ring />
          <span className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white" style={{ background: a.tint }}>
            {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon name="camera" size={16} color="#fff" />}
          </span>
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <p className="mt-2 text-[22px] font-bold leading-7 tracking-[-0.4px]" style={{ color: C.ink }}>{fullName(user)}</p>
        <p className="text-[15px]" style={{ color: C.ink2 }}>{t(ROLE_LABEL[r])}{center ? ` · ${center}` : ''}</p>
        {groups ? <p className="text-[13px] font-medium" style={{ color: C.ink3 }}>{groups}</p> : null}
        <p className="mt-0.5 flex items-center gap-1.5 text-[15px] tabular-nums" style={{ color: C.ink2 }}>
          <Icon name="phone" size={15} color={C.ink3} />
          {prettyPhone(user.phone_number)}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="app-tap h-9 rounded-full px-4 text-[14px] font-semibold" style={{ background: a.soft, color: a.deep }}>
            {photo ? t('Rasmni almashtirish') : t('Rasm qo‘yish')}
          </button>
          {r === 'student' && photo ? (
            <button type="button" disabled={busy} onClick={removePhoto} className="app-tap h-9 rounded-full px-4 text-[14px] font-semibold" style={{ background: C.absentSoft, color: C.absent }}>
              {t('Olib tashlash')}
            </button>
          ) : null}
        </div>
        {msg ? <p className="mt-1 text-[13px] font-semibold" style={{ color: a.deep }} aria-live="polite">{msg}</p> : null}
      </Glass>

      {r === 'parent' && kids.kids.length ? (
        <Section title={t('Farzandlarim')}>
          <Glass className="px-4">
            {kids.kids.map((k, i) => (
              <Row
                key={k.id}
                last={i === kids.kids.length - 1}
                href="/dashboard"
                onClick={() => kids.pick(String(k.id))}
                left={<Avatar src={fileUrl(k.photo, 'students')} person={k} size={40} />}
                title={fullName(k)}
                subtitle={activeLinks(k).map((l) => l.group?.name).filter(Boolean).join(', ') || undefined}
                right={<Icon name="chevronRight" size={18} color={C.ink3} />}
              />
            ))}
          </Glass>
        </Section>
      ) : null}

      {r === 'student' ? (
        <Section title={t('Yutuqlar')}>
          <Glass className="px-4">
            <MenuRow icon="trophy" title={t('Reyting')} subtitle={t('Tangalar, ball va o‘rningiz')} href="/dashboard/ranking" last />
          </Glass>
        </Section>
      ) : null}
      {r === 'teacher' ? (
        <Section title={t('Ish')}>
          <Glass className="px-4">
            <MenuRow icon="pin" title={t('Kelib-ketish')} subtitle={t('Markazga kelganingizni belgilash')} href="/dashboard/attendance" last />
          </Glass>
        </Section>
      ) : null}

      {/* On phones these sections are not in the tab bar; the sidebar shows them on wide screens. */}
      <Section title={t('Bo‘limlar')} className="md:hidden">
        <Glass className="px-4">
          {more.filter((m) => !(r === 'student' && m.href === '/dashboard/ranking')).map((m, i, l) => (
            <MenuRow key={m.href} icon={m.icon} title={t(m.label)} href={m.href} last={i === l.length - 1} />
          ))}
        </Glass>
      </Section>

      <Section title={t('Sozlamalar')}>
        <Glass className="px-4">
          <MenuRow icon="bell" title={t('Bildirishnomalar')} href="/dashboard/notifications" />
          <MenuRow icon="lock" title={t('Parolni o‘zgartirish')} onClick={() => setPw(true)} />
          <MenuRow icon="logout" title={t('Chiqish')} danger last onClick={() => window.confirm(`${t('Hisobdan chiqasizmi?')}\n\n${t('Qayta kirish uchun telefon raqam va parol kerak bo‘ladi.')}`) && logout()} />
        </Glass>
      </Section>
      <p className="text-center text-[11px] font-semibold tracking-[0.2px]" style={{ color: C.ink3 }}>Ilmify · 1.0.0</p>
      {pw ? <PasswordSheet role={r} id={String(user.id)} onClose={() => setPw(false)} /> : null}
    </Screen>
  );
}

function PasswordSheet({ role, id, onClose }: { role: Role; id: string; onClose: () => void }) {
  const t = useT();
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const save = async () => {
    if (p1.trim().length < 4) return setErr(t('Parol kamida 4 belgidan iborat bo‘lsin'));
    if (p1 !== p2) return setErr(t('Parollar bir xil emas'));
    setBusy(true);
    setErr(null);
    try {
      if (role === 'teacher') await api.changeTeacherPassword(id, { new: p1.trim() });
      else if (role === 'parent') await api.changeParentPassword(id, { new: p1.trim() });
      else await api.changePassword(id, { new: p1.trim() });
      setOk(true);
      setTimeout(onClose, 900);
    } catch {
      setErr(t('Parolni o‘zgartirib bo‘lmadi'));
    } finally {
      setBusy(false);
    }
  };
  const field = 'h-14 rounded-[18px] border-[1.5px] border-transparent px-4 text-[17px] outline-none focus:border-[var(--a-tint)] focus:bg-white';
  return (
    <Sheet title={t('Parolni o‘zgartirish')} onClose={onClose}>
      <label className="flex flex-col gap-2">
        <span className="text-[14px] font-semibold" style={{ color: C.ink2 }}>{t('Yangi parol')}</span>
        <input type="password" value={p1} onChange={(e) => (setP1(e.target.value), setErr(null))} autoComplete="new-password" className={field} style={{ background: C.bg, color: C.ink }} />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-[14px] font-semibold" style={{ color: C.ink2 }}>{t('Yangi parolni takrorlang')}</span>
        <input type="password" value={p2} onChange={(e) => (setP2(e.target.value), setErr(null))} onKeyDown={(e) => e.key === 'Enter' && save()} autoComplete="new-password" className={field} style={{ background: C.bg, color: C.ink }} />
      </label>
      {err ? <p className="rounded-xl p-3 text-[14px] font-semibold" style={{ background: C.absentSoft, color: C.absent }}>{err}</p> : null}
      <Button label={ok ? t('Saqlandi') : t('Saqlash')} icon={ok ? 'check' : undefined} onClick={save} loading={busy} disabled={ok} className="w-full" />
    </Sheet>
  );
}

/* ---------------------------------------------------------- notifications */

export function NotificationsScreen() {
  const t = useT();
  const a = useAccent();
  const { user, role } = useAuth();
  const q = useLoad(() => (user && role ? app.notices(user.id, role) : Promise.resolve([] as Notice[])), [user?.id, role]);
  const [list, setList] = useState<Notice[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const items = list ?? q.data ?? [];
  const unread = items.filter((n) => !n.is_read).length;
  const read = (n: Notice) => {
    setOpen((c) => (c === n.id ? null : n.id));
    if (n.is_read) return;
    setList(items.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
    app.readNotice(n.id).catch(() => {});
  };
  const readAll = () => {
    if (!user || !role) return;
    setList(items.map((x) => ({ ...x, is_read: true })));
    app.readAllNotices(user.id, role).catch(() => q.reload());
  };
  return (
    <Screen back title={t('Bildirishnomalar')} subtitle={unread ? t('{n} ta o‘qilmagan', { n: unread }) : undefined} right={unread ? <button type="button" onClick={readAll} className="app-tap h-10 rounded-full bg-white/20 px-4 text-[14px] font-bold text-white">{t('Hammasi o‘qildi')}</button> : undefined}>
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorBox message={q.error} onRetry={q.reload} /> : items.length ? (
        <div className="flex flex-col gap-3">
          {items.map((n) => {
            const img = fileUrl(n.image, 'notifications');
            const ex = open === n.id;
            return (
              <button key={n.id} type="button" onClick={() => read(n)} aria-expanded={ex} className={`app-tap app-glass ${n.is_read ? '' : 'app-glass-strong'} flex gap-3 rounded-[24px] p-4 text-left`}>
                <IconTile icon="bell" color={n.is_read ? C.ink3 : a.deep} bg={n.is_read ? C.noneSoft : a.soft} size={38} />
                <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <span className="flex items-center gap-2">
                    <span className={`flex-1 text-[17px] font-semibold ${ex ? '' : 'truncate'}`} style={{ color: C.ink }}>{n.title}</span>
                    {!n.is_read ? <span className="h-[9px] w-[9px] rounded-full" style={{ background: a.tint }} /> : null}
                  </span>
                  <span className={`text-[15px] leading-5 ${ex ? 'whitespace-pre-wrap' : 'line-clamp-2'}`} style={{ color: C.ink2 }}>{n.description}</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {ex && img ? <img src={img} alt="" className="mt-1.5 aspect-video w-full rounded-[14px] object-cover" /> : null}
                  <span className="text-[11px] font-semibold" style={{ color: C.ink3 }}>{ago(n.createdAt)}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <Empty icon="bell" title={t('Bildirishnoma yo‘q')} text={t('Markazdan xabar kelsa, shu yerda ko‘rasiz.')} />
      )}
    </Screen>
  );
}
