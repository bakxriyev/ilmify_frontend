'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { BookA, Check, ChevronDown, ChevronLeft, ChevronRight, Film, Loader2, Lock, Play, RotateCw, Star, Target, X } from 'lucide-react';
import { errText, fileUrl, lms, SKILL_LABEL, youtubeEmbed, youtubeId, type UnitDetail, type WordItem } from '@/lib/lms';
import { cn } from '@/lib/utils';

/* Unit side panel: vocabulary, video lesson, exercises and film, like a lesson card deck. */

export function UnitDrawer({ unitId, studentId, canMark, onClose, onChanged }: { unitId: number; studentId?: number; canMark: boolean; onClose: () => void; onChanged?: () => void }) {
  const [u, setU] = useState<UnitDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<{ words: boolean; ex: boolean }>({ words: false, ex: true });
  const [play, setPlay] = useState<{ url: string; title: string } | null>(null);

  useEffect(() => {
    let live = true;
    lms
      .unit(unitId, studentId)
      .then((x) => live && (setU(x), setErr(null)))
      .catch((e) => live && setErr(errText(e)));
    return () => {
      live = false;
    };
  }, [unitId, studentId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !play && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, play]);

  const watch = () => {
    if (!u?.video_url) return;
    setPlay({ url: u.video_url, title: u.video_title || 'Video dars' });
    if (canMark && !u.video_watched) {
      setU({ ...u, video_watched: true });
      lms.watched(u.id).then(() => onChanged?.()).catch(() => {});
    }
  };

  const q = studentId ? `?student_id=${studentId}` : '';
  const exs = u?.exercises || [];
  const words = u?.words || [];
  const known = words.filter((w) => w.known).length;

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={u ? `Unit ${u.code}` : 'Unit'}>
      <button type="button" aria-label="Yopish" onClick={onClose} className="absolute inset-0 bg-gray-950/35 [animation:fade-in_200ms_ease-out]" />
      <aside className="absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-[-24px_0_60px_-30px_rgb(15_23_42/0.5)] [animation:drawer-in_340ms_cubic-bezier(0.32,0.72,0,1)] sm:w-[460px] sm:rounded-l-[28px]">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-gray-100 px-5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[18px] font-bold text-gray-900">{u ? `Unit ${u.code}` : 'Unit'}</p>
            {u && <p className="truncate text-[12.5px] text-gray-500">{u.title}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Yopish" className="grid size-10 place-items-center rounded-full bg-gray-100 text-gray-600 transition-colors hover:bg-gray-200"><X className="size-5" /></button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 pb-10 sm:p-5">
          {err ? (
            <p className="rounded-2xl bg-rose-50 p-4 text-[14px] text-rose-700">{err}</p>
          ) : !u ? (
            <div className="grid h-40 place-items-center"><Loader2 className="size-6 animate-spin text-gray-300" /></div>
          ) : u.locked ? (
            <div className="rounded-3xl bg-gray-50 p-6 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-full bg-white text-gray-500 shadow-sm"><Lock className="size-5" /></span>
              <p className="mt-3 font-semibold text-gray-900">Unit hali ochilmagan</p>
              <p className="mt-1 text-[14px] text-gray-500">{u.lock_reason}</p>
            </div>
          ) : (
            <>
              {/* Vocabulary */}
              <section className="overflow-hidden rounded-[24px] ring-1 ring-gray-900/5">
                <Hero
                  bg="linear-gradient(160deg,#6aa6f8 0%,#3a6fd8 45%,#1e3a7b 100%)"
                  icon={<Badge done={!!words.length && known === words.length} />}
                  title="Lug‘at"
                  sub={`${words.length} ta so‘z`}
                  pct={words.length ? Math.round((known / words.length) * 100) : 0}
                  open={open.words}
                  onClick={() => setOpen((o) => ({ ...o, words: !o.words }))}
                />
                {open.words && <div className="bg-gray-50 p-3 [animation:rise-in_240ms_ease-out]"><Words words={words} canMark={canMark} /></div>}
              </section>

              {/* Video lesson */}
              {u.video_url && <VideoCard url={u.video_url} title={u.video_title} watched={u.video_watched} onPlay={watch} />}

              {/* Exercises */}
              <section className="overflow-hidden rounded-[24px] ring-1 ring-gray-900/5">
                <Hero
                  bg="linear-gradient(160deg,#c084fc 0%,#9b5de5 40%,#5b2a86 100%)"
                  icon={<Badge done={u.pct !== null && u.pct >= 100} />}
                  title="Mashqlar"
                  sub={`${exs.length} ta mashq`}
                  pct={Math.round(u.pct ?? 0)}
                  open={open.ex}
                  onClick={() => setOpen((o) => ({ ...o, ex: !o.ex }))}
                />
                {open.ex && (
                  <div className="bg-gray-50 p-3 [animation:rise-in_240ms_ease-out]">
                    {exs.length === 0 ? (
                      <p className="py-6 text-center text-[14px] text-gray-500">Bu unitda mashq yo‘q</p>
                    ) : (
                      <ul className="grid grid-cols-2 gap-2.5">
                        {exs.map((e, i) => {
                          const p = Math.round(e.pct ?? 0);
                          return (
                            <li key={e.id}>
                              <Link href={`/dashboard/units/exercise/${e.id}${q}`} className="group flex h-full flex-col rounded-2xl bg-white p-3.5 ring-1 ring-gray-900/5 transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgb(15_23_42/0.45)] active:scale-[0.98]">
                                <span className="flex items-start justify-between gap-2">
                                  <span className="rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white">{SKILL_LABEL[e.skill]}</span>
                                  <Target className={cn('size-7 shrink-0', p >= 100 ? 'text-emerald-500' : 'text-rose-500')} strokeWidth={1.8} />
                                </span>
                                <span className="mt-2 line-clamp-2 text-[15px] font-semibold leading-tight text-gray-900">{e.title || `${i + 1}-mashq`}</span>
                                <span className="mt-0.5 text-[12.5px] text-gray-500">{e.tasks} ta topshiriq</span>
                                <span className="mt-auto flex items-center gap-2 pt-3">
                                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100"><span className={cn('block h-full rounded-full', p >= 100 ? 'bg-emerald-500' : 'bg-emerald-400')} style={{ width: `${p}%` }} /></span>
                                  <span className="text-[12px] font-semibold tabular-nums text-gray-700">{e.pct === null ? '—' : `${p}%`}</span>
                                </span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </section>

              {/* Film */}
              <FilmCard url={u.film_url} title={u.film_title} onPlay={() => u.film_url && setPlay({ url: u.film_url, title: u.film_title || 'Film' })} />
            </>
          )}
        </div>
      </aside>

      {play && <VideoModal url={play.url} title={play.title} onClose={() => setPlay(null)} />}
    </div>
  );
}

function Mountains({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 140" preserveAspectRatio="none" aria-hidden className={cn('pointer-events-none absolute inset-x-0 bottom-0 h-[70%] w-full', className)}>
      <path d="M0 140V92l48-30 40 22 58-58 46 40 30-18 62 48 40-30 76 44v30z" fill="#fff" opacity=".14" />
      <path d="M0 140v-26l70-34 52 30 64-44 58 36 50-26 106 48v16z" fill="#000" opacity=".16" />
      <path d="M146 26l-14 20 12-6 8 8 10-4z" fill="#fff" opacity=".55" />
    </svg>
  );
}

function Badge({ done }: { done: boolean }) {
  return (
    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white shadow-[0_6px_16px_-6px_rgb(0_0_0/0.35)]">
      <Star className={cn('size-7', done ? 'fill-amber-400 text-amber-400' : 'fill-gray-200 text-gray-300')} />
    </span>
  );
}

function Hero({ bg, icon, title, sub, pct, open, onClick }: { bg: string; icon: React.ReactNode; title: string; sub: string; pct: number; open: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={open} className="relative flex w-full items-center gap-4 overflow-hidden p-5 text-left text-white" style={{ background: bg }}>
      <Mountains />
      <span className="relative">{icon}</span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-[21px] font-bold leading-tight tracking-[-0.01em]">{title}</span>
        <span className="block text-[14px] font-medium text-white/85">{sub}</span>
        <span className="mt-2.5 flex items-center gap-2.5">
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/30"><span className="block h-full rounded-full bg-white transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} /></span>
          <span className="text-[13px] font-bold tabular-nums">{pct}%</span>
        </span>
      </span>
      <ChevronDown className={cn('relative size-5 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]', open && 'rotate-180')} />
    </button>
  );
}

function VideoCard({ url, title, watched, onPlay }: { url: string; title: string | null; watched: boolean; onPlay: () => void }) {
  const yt = youtubeId(url);
  return (
    <button type="button" onClick={onPlay} className="group relative block aspect-[16/8] w-full overflow-hidden rounded-[24px] bg-gray-950 text-left text-white ring-1 ring-gray-900/5">
      {yt && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" className="absolute inset-0 size-full object-cover opacity-45 transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.03] group-hover:opacity-55" />
      )}
      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
      {watched && <span className="absolute left-4 top-4 rounded-full bg-emerald-500 px-2.5 py-1 text-[12px] font-bold">Ko‘rildi</span>}
      <span className="absolute inset-x-4 bottom-4 flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white/20 backdrop-blur-md transition-transform duration-200 group-hover:scale-105 group-active:scale-95"><Play className="ml-0.5 size-5 fill-white" /></span>
        <span className="min-w-0">
          <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-white/70">Nazariya</span>
          <span className="block truncate text-[19px] font-bold leading-tight">{title || 'Video dars'}</span>
        </span>
      </span>
    </button>
  );
}

function FilmCard({ url, title, onPlay }: { url: string | null; title: string | null; onPlay: () => void }) {
  const locked = !url;
  return (
    <button
      type="button"
      onClick={onPlay}
      disabled={locked}
      className="group relative flex aspect-[16/7] w-full items-center gap-4 overflow-hidden rounded-[24px] p-5 text-left text-white ring-1 ring-gray-900/5 disabled:cursor-default"
      style={{ background: 'radial-gradient(120% 90% at 50% 0%, #6b7280 0%, #1f2937 45%, #030712 100%)' }}
    >
      <span aria-hidden className="absolute inset-x-[18%] top-[16%] h-[34%] rounded-md bg-white/15 blur-[2px]" />
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-[repeating-linear-gradient(90deg,rgb(0_0_0/0.45)_0_14px,transparent_14px_22px)] opacity-60 [mask-image:linear-gradient(to_top,black,transparent)]" />
      <span className="relative grid size-14 shrink-0 place-items-center rounded-full bg-white shadow-lg">
        {locked ? <Lock className="size-6 text-rose-500" /> : <Play className="ml-0.5 size-6 fill-gray-900 text-gray-900" />}
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-[21px] font-bold leading-tight">Film</span>
        <span className="block truncate text-[14px] font-medium text-white/85">{locked ? 'Tez orada!' : title || 'Ko‘rish'}</span>
      </span>
      {locked && <span className="absolute bottom-4 right-4 rounded-full bg-white px-2.5 py-1 text-[12px] font-bold text-rose-500">Qulflangan</span>}
      {!locked && <Film className="relative size-5 text-white/70" />}
    </button>
  );
}

/** Plays a YouTube link or an uploaded file inside the page. */
export function VideoModal({ url, title, onClose }: { url: string; title: string; onClose: () => void }) {
  const yt = youtubeEmbed(url, true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-black/90 [animation:fade-in_180ms_ease-out]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex h-14 shrink-0 items-center gap-3 px-4 text-white">
        <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">{title}</p>
        <button type="button" onClick={onClose} aria-label="Yopish" className="grid size-10 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20"><X className="size-5" /></button>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center p-3 sm:p-8" onClick={onClose}>
        <div className="aspect-video w-full max-w-5xl overflow-hidden rounded-2xl bg-black shadow-2xl [animation:rise-in_280ms_cubic-bezier(0.23,1,0.32,1)]" onClick={(e) => e.stopPropagation()}>
          {yt ? (
            <iframe src={yt} title={title} className="size-full" allow="autoplay; accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen />
          ) : (
            <video src={fileUrl(url)} controls autoPlay playsInline className="size-full" />
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- words */

export function Words({ words, canMark }: { words: WordItem[]; canMark: boolean }) {
  const [list, setList] = useState(words);
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  if (!list.length) return <p className="py-6 text-center text-[14px] text-gray-500">Bu unitda so‘z yo‘q</p>;
  const w = list[Math.min(i, list.length - 1)];
  const known = list.filter((x) => x.known).length;
  const go = (d: number) => {
    setFlip(false);
    setI((x) => (x + d + list.length) % list.length);
  };
  const mark = async (k: boolean) => {
    setList((l) => l.map((x) => (x.id === w.id ? { ...x, known: k } : x)));
    go(1);
    try {
      await lms.markWord(w.id, k);
    } catch (e) {
      toast.error(errText(e));
    }
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1 text-[13px] text-gray-500">
        <span className="tabular-nums">{i + 1} / {list.length}</span>
        <span className="tabular-nums">Yodlangan: <b className="text-gray-900">{known}</b></span>
      </div>
      <button type="button" onClick={() => setFlip((f) => !f)} aria-label="Kartani aylantirish" className="relative grid min-h-48 w-full place-items-center rounded-2xl bg-white p-5 text-center ring-1 ring-gray-900/5 transition-transform duration-150 active:scale-[0.99]">
        {w.known && <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11.5px] font-semibold text-emerald-700"><Check className="size-3" /> yodlangan</span>}
        {w.image && !flip && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fileUrl(w.image)} alt="" className="mb-2 h-20 rounded-xl object-contain" />
        )}
        {!flip ? (
          <div>
            <p className="text-[30px] font-bold tracking-[-0.02em] text-gray-900">{w.word}</p>
            {w.definition && <p className="mt-1.5 text-[14px] text-gray-500">{w.definition}</p>}
            <p className="mt-4 inline-flex items-center gap-1.5 text-[12px] text-gray-400"><RotateCw className="size-3.5" /> tarjimasini ko‘rish</p>
          </div>
        ) : (
          <div>
            <p className="text-[26px] font-bold tracking-[-0.02em] text-blue-700">{w.translation || '—'}</p>
            {w.example && <p className="mt-2 text-[14.5px] italic text-gray-600">«{w.example}»</p>}
          </div>
        )}
      </button>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Oldingi so‘z" onClick={() => go(-1)} className="grid size-11 shrink-0 place-items-center rounded-xl bg-white ring-1 ring-gray-900/10"><ChevronLeft className="size-5" /></button>
        {canMark ? (
          <>
            <button type="button" onClick={() => mark(false)} className="h-11 flex-1 rounded-xl bg-white text-[14px] font-semibold text-gray-700 ring-1 ring-gray-900/10">Takrorlayman</button>
            <button type="button" onClick={() => mark(true)} className="h-11 flex-1 rounded-xl bg-blue-600 text-[14px] font-semibold text-white">Bilaman</button>
          </>
        ) : (
          <div className="flex-1" />
        )}
        <button type="button" aria-label="Keyingi so‘z" onClick={() => go(1)} className="grid size-11 shrink-0 place-items-center rounded-xl bg-white ring-1 ring-gray-900/10"><ChevronRight className="size-5" /></button>
      </div>
      <ul className="max-h-56 space-y-1 overflow-y-auto">
        {list.map((x, j) => (
          <li key={x.id}>
            <button type="button" onClick={() => { setI(j); setFlip(false); }} className={cn('flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13.5px]', j === i ? 'bg-gray-900 text-white' : 'bg-white ring-1 ring-gray-900/5')}>
              <BookA className={cn('size-3.5 shrink-0', j === i ? 'text-white/60' : 'text-gray-400')} />
              <span className="min-w-0 flex-1 truncate font-semibold">{x.word}</span>
              <span className={cn('truncate', j === i ? 'text-white/70' : 'text-gray-500')}>{x.translation}</span>
              {x.known && <Check className="size-3.5 shrink-0 text-emerald-500" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
