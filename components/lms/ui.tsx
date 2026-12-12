'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { monthTitle, shiftMonth } from '@/lib/lms';
import { cn } from '@/lib/utils';

export function PageTitle({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.025em] text-gray-900">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-[14px] text-gray-500">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

export function Empty({ icon, title, sub, children }: { icon?: ReactNode; title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="rounded-3xl bg-white px-6 py-14 text-center ring-1 ring-gray-900/5">
      {icon && <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-gray-100 text-gray-500">{icon}</div>}
      <p className="font-semibold text-gray-900">{title}</p>
      {sub && <p className="mx-auto mt-1 max-w-sm text-[14px] text-gray-500">{sub}</p>}
      {children}
    </div>
  );
}

export function Skel({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-3xl bg-gray-200/70', className)} />;
}

export function MonthSwitch({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="flex h-10 items-center rounded-2xl bg-white p-0.5 ring-1 ring-gray-900/10">
      <button type="button" aria-label="Oldingi oy" onClick={() => onChange(shiftMonth(month, -1))} className="grid size-9 place-items-center rounded-xl hover:bg-gray-100"><ChevronLeft className="size-4" /></button>
      <span className="w-[128px] text-center text-[14px] font-semibold">{monthTitle(month)}</span>
      <button type="button" aria-label="Keyingi oy" onClick={() => onChange(shiftMonth(month, 1))} className="grid size-9 place-items-center rounded-xl hover:bg-gray-100"><ChevronRight className="size-4" /></button>
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, ReactNode][] }) {
  return (
    <div role="tablist" className="flex gap-0.5 overflow-x-auto rounded-2xl bg-white p-1 ring-1 ring-gray-900/10">
      {items.map(([v, l]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={cn('flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[13.5px] font-semibold transition-colors', value === v ? 'bg-gray-900 text-white' : 'text-gray-500 hover:text-gray-900')}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

type Child = { id: number; name: string };
let childCache: Child[] | null = null;
const CHILD_KEY = 'lms_child';

/**
 * Whose data a page shows: the student themself, or (for a parent) the chosen child.
 * Returns studentId undefined for a student, so the server uses the signed-in student.
 */
export function useLearner() {
  const { user, isParent, isStudent } = useAuth();
  const [kids, setKids] = useState<Child[] | null>(childCache);
  const [picked, setPicked] = useState<number>(() => (typeof window === 'undefined' ? 0 : Number(localStorage.getItem(CHILD_KEY)) || 0));

  useEffect(() => {
    if (!isParent || !user?.id || childCache) return;
    let live = true;
    api
      .getParentChildren(Number(user.id))
      .then((list) => {
        childCache = (list || []).map((s) => ({ id: Number(s.id), name: `${s.first_name} ${s.last_name}`.trim() }));
        if (live) setKids(childCache);
      })
      .catch(() => live && setKids([]));
    return () => {
      live = false;
    };
  }, [isParent, user?.id]);

  const child = isParent ? kids?.find((k) => k.id === picked) || kids?.[0] : undefined;
  return {
    isParent,
    isStudent,
    ready: !isParent || kids !== null,
    studentId: isParent ? child?.id : undefined,
    kids: kids || [],
    child,
    pick: (id: number) => {
      localStorage.setItem(CHILD_KEY, String(id));
      setPicked(id);
    },
  };
}

export function ChildPicker({ learner }: { learner: ReturnType<typeof useLearner> }) {
  if (!learner.isParent || learner.kids.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {learner.kids.map((k) => (
        <button
          key={k.id}
          type="button"
          onClick={() => learner.pick(k.id)}
          className={cn('h-9 rounded-full px-4 text-[13.5px] font-semibold transition-colors', learner.child?.id === k.id ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-900/10')}
        >
          {k.name}
        </button>
      ))}
    </div>
  );
}

export const ddmm = (d?: string | null) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) : '—');
