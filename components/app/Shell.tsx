'use client';
/*
 * The web panel's frame, built like the mobile app: on phones a floating glass tab bar at the
 * bottom with the app's tabs; on wider screens the same tabs in a glass sidebar.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { call, useFeatures, type Features } from '@/lib/lms';
import { fileUrl } from './api';
import { setLang, useT } from './i18n';
import { Icon, type IconName } from './Icon';
import { AccentScope, Backdrop, useAccent } from './kit';
import { ACCENT, C, accentVars, type Role } from './theme';

export interface NavItem { href: string; label: string; icon: IconName }

/** The bottom-bar tabs, exactly the mobile app's, with the same rules for which ones show. */
export function tabsFor(role: Role, f: Features | null): NavItem[] {
  if (role === 'teacher') {
    return [
      { href: '/dashboard', label: 'Bugun', icon: 'home' },
      { href: '/dashboard/groups', label: 'Guruhlar', icon: 'groups' },
      { href: '/dashboard/salary', label: 'Oylik', icon: 'money' },
      { href: '/dashboard/profile', label: 'Profil', icon: 'person' },
    ];
  }
  const units = f?.homework_mode === 'units';
  const coins = !!f?.coins;
  const out: NavItem[] = [role === 'parent' ? { href: '/dashboard', label: 'Farzandim', icon: 'family' } : { href: '/dashboard', label: 'Asosiy', icon: 'home' }];
  if (units) out.push({ href: '/dashboard/units', label: 'Darslar', icon: 'layers' });
  if (coins) out.push({ href: '/dashboard/market', label: 'Coin', icon: 'coin' });
  out.push({ href: '/dashboard/journal', label: f && f.homework_mode !== 'off' ? 'Jurnal' : 'Davomat', icon: 'calendar' });
  if (!(units && coins)) out.push({ href: '/dashboard/payments', label: 'To‘lovlar', icon: 'wallet' });
  out.push({ href: '/dashboard/profile', label: 'Profil', icon: 'person' });
  return out;
}

/** Sections outside the tab bar: in the sidebar on wide screens, on the profile screen on phones. */
export function moreFor(role: Role, f: Features | null): NavItem[] {
  // Parents have no chats, in the app or here.
  const out: NavItem[] = role === 'parent' ? [] : [{ href: '/dashboard/chat', label: 'Chatlar', icon: 'chat' }];
  out.push({ href: '/dashboard/notifications', label: 'Bildirishnomalar', icon: 'bell' });
  const units = f?.homework_mode === 'units';
  const coins = !!f?.coins;
  if (role === 'teacher') {
    if (f && f.homework_mode !== 'off') out.push({ href: '/dashboard/journal', label: 'Jurnal', icon: 'table' });
    out.push({ href: '/dashboard/attendance', label: 'Kelib-ketish', icon: 'arrived' });
    out.push({ href: '/dashboard/students', label: 'O‘quvchilarim', icon: 'people' });
    if (f?.homework_mode !== 'units') out.push({ href: '/dashboard/marks', label: 'Baholar', icon: 'star' });
    return out;
  }
  if (units && coins) out.push({ href: '/dashboard/payments', label: 'To‘lovlar', icon: 'wallet' });
  if (f?.homework_mode === 'simple') out.push({ href: '/dashboard/homework', label: 'Uy vazifasi', icon: 'homework' });
  if (f?.cd_mock) out.push({ href: '/dashboard/exams', label: 'IELTS mock', icon: 'quiz' });
  if (role === 'student') {
    out.push({ href: '/dashboard/ranking', label: 'Reyting', icon: 'trophy' });
  }
  return out;
}

const isOn = (path: string, href: string) => (href === '/dashboard' ? path === '/dashboard' : path === href || path.startsWith(`${href}/`));

/** Sets the role's colours and, for an English-language center's students, English. */
export function AppScope({ children }: { children: ReactNode }) {
  const { role } = useAuth();
  const f = useFeatures();
  const r = (role ?? 'student') as Role;
  useEffect(() => {
    if (!role) return;
    const cached = typeof window !== 'undefined' ? localStorage.getItem('app_lang') : null;
    if (!f) {
      if (role === 'student' && cached === 'en') setLang('en');
      return;
    }
    const l = role === 'student' && f.english_ui ? 'en' : 'uz';
    setLang(l);
    localStorage.setItem('app_lang', l);
  }, [role, f]);
  return (
    <AccentScope accent={ACCENT[r]}>
      <div className="app-root min-h-dvh" style={accentVars(ACCENT[r])}>
        <Backdrop />
        {children}
      </div>
    </AccentScope>
  );
}

export function Shell({ children, bare, noTabs }: { children: ReactNode; bare?: boolean; noTabs?: boolean }) {
  const { role, user, logout } = useAuth();
  const f = useFeatures();
  const t = useT();
  const path = usePathname() || '';
  const r = (role ?? 'student') as Role;
  const ready = r === 'teacher' || !!f;
  const tabs = useMemo(() => tabsFor(r, f), [r, f]);
  const more = useMemo(() => moreFor(r, f), [r, f]);
  const center = useCenter(user);

  if (bare) return <>{children}</>;

  return (
    <div className="md:flex">
      <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col p-4 md:flex">
        <div className="app-glass app-glass-strong flex h-full flex-col overflow-hidden rounded-[30px]">
          <CenterMark center={center} />
          <nav className="app-noscroll flex flex-1 flex-col gap-1 overflow-y-auto px-3 pb-3" aria-label={t('Menyu')}>
            {ready ? tabs.map((i) => <SideLink key={i.href} item={i} on={isOn(path, i.href)} />) : null}
            {ready && more.length ? <p className="mt-4 px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.6px]" style={{ color: C.ink3 }}>{t('Boshqa')}</p> : null}
            {ready ? more.filter((m) => !tabs.some((x) => x.href === m.href)).map((i) => <SideLink key={i.href} item={i} on={isOn(path, i.href)} />) : null}
          </nav>
          <button type="button" onClick={logout} className="app-tap mx-3 mb-3 flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold" style={{ color: C.absent }}>
            <Icon name="logout" size={20} color={C.absent} />
            {t('Chiqish')}
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">{children}</main>

      {ready && !noTabs ? <TabBar tabs={tabs} path={path} /> : null}
    </div>
  );
}

function SideLink({ item, on }: { item: NavItem; on: boolean }) {
  const t = useT();
  const a = useAccent();
  return (
    <Link
      href={item.href}
      aria-current={on ? 'page' : undefined}
      className="app-tap flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] transition-colors hover:bg-black/[0.035]"
      style={on ? { background: a.soft, color: a.deep, fontWeight: 700 } : { color: C.ink2, fontWeight: 500 }}>
      <Icon name={item.icon} size={21} color={on ? a.tint : C.ink3} />
      <span className="truncate">{t(item.label)}</span>
    </Link>
  );
}

function TabBar({ tabs, path }: { tabs: NavItem[]; path: string }) {
  const t = useT();
  const a = useAccent();
  return (
    <nav aria-label={t('Menyu')} className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(14px,env(safe-area-inset-bottom))] md:hidden">
      <div className="app-glass app-glass-strong pointer-events-auto flex w-full max-w-[520px] rounded-[30px] p-1.5">
        {tabs.map((i) => {
          const on = isOn(path, i.href);
          return (
            <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 py-0.5 [-webkit-tap-highlight-color:transparent]">
              <span className="flex h-[30px] w-[52px] items-center justify-center rounded-[15px] transition-colors duration-200" style={{ background: on ? a.soft : 'transparent' }}>
                <Icon name={i.icon} size={22} color={on ? a.tint : C.ink3} />
              </span>
              <span className="max-w-full truncate text-[11px]" style={{ color: on ? a.deep : C.ink3, fontWeight: on ? 700 : 500 }}>{t(i.label)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

interface CenterInfo { name: string; logo: string | null }

function useCenter(user: any): CenterInfo | null {
  const [c, setC] = useState<CenterInfo | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return JSON.parse(localStorage.getItem('center_info') || 'null');
    } catch {
      return null;
    }
  });
  useEffect(() => {
    const id = user?.center_id ?? user?.center?.id ?? user?.group_students?.[0]?.group?.center_id;
    if (!id) return;
    call<{ name: string; logo: string | null }>(`/education-centers/${id}`)
      .then((x) => {
        const info = { name: x.name, logo: x.logo };
        setC(info);
        localStorage.setItem('center_info', JSON.stringify(info));
      })
      .catch(() => {});
  }, [user?.center_id, user?.center?.id, user?.group_students]);
  return c;
}

function CenterMark({ center }: { center: CenterInfo | null }) {
  const t = useT();
  const a = useAccent();
  const [bad, setBad] = useState(false);
  const logo = center?.logo ? fileUrl(center.logo, 'centers') : undefined;
  return (
    <div className="flex items-center gap-3 px-5 pb-5 pt-6">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px]" style={{ background: `linear-gradient(140deg, ${a.deep}, ${a.tint})` }}>
        {logo && !bad ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="h-full w-full bg-white object-contain" onError={() => setBad(true)} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/logo-mark.png" alt="" className="h-7 w-7 object-contain" onError={(e) => ((e.currentTarget.style.display = 'none'))} />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[16px] font-bold tracking-[-0.2px]" style={{ color: C.ink }}>{center?.name || 'Ilmify'}</span>
        <span className="block text-[12px] font-medium" style={{ color: C.ink3 }}>{t('O‘quv markazi')}</span>
      </span>
    </div>
  );
}
