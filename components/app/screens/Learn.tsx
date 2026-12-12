'use client';
/* Darslar: the mobile app's learn/index.tsx (unit carousel) and learn/unit/[id].tsx (one unit). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { fileUrl as lmsFile, lms, SKILL_LABEL, THEME_BG, youtubeId, type UnitCard, type UnitDetail, type WordItem } from '@/lib/lms';
import { VideoModal } from '@/components/lms/UnitPanel';
import { dayMon } from '../format';
import { useT } from '../i18n';
import { Icon, type IconName } from '../Icon';
import { Empty, ErrorBox, Glass, Loading, Num, Screen, Stat, useLoad } from '../kit';
import { ChildPicker, useWho } from '../learner';
import { C } from '../theme';


function unitIcon(u: UnitCard): IconName {
  const s = `${u.title} ${u.subtitle}`.toLowerCase();
  if (/listen/.test(s)) return 'volume';
  if (/speak/.test(s)) return 'mic';
  if (/film|video|movie/.test(s)) return 'film';
  if (/writ/.test(s)) return 'edit';
  return 'book';
}

export function UnitsScreen() {
  const t = useT();
  const who = useWho();
  const q = useLoad(() => (who.ready ? lms.overview(who.studentId) : new Promise<never>(() => {})), [who.studentId, who.ready]);
  const d = q.data;
  const st = d?.stats;
  return (
    <Screen title={t('Darslar')} subtitle={who.parent ? who.kids.child?.first_name : t('Har dars kuni yangi unit ochiladi')} wide>
      {who.parent ? <ChildPicker kids={who.kids.kids} child={who.kids.child} pick={who.kids.pick} /> : null}
      {q.loading ? (
        <Loading />
      ) : q.error && !d ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : d && d.mode !== 'units' ? (
        <Empty icon="layers" title={t('Unitlar yoqilmagan')} text={t('O‘quv markazingiz bu bo‘limni yoqqanda shu yerda ko‘rinadi.')} />
      ) : d ? (
        <>
          {st ? (
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {d.coins_enabled ? <Stat label={t('Coin')} icon="coin" value={Math.floor(st.coins)} tone={C.warn} /> : null}
              <Stat label={t('Guruhda o‘rin')} icon="trophy" value={st.ranks?.group ? st.ranks.group.rank : '—'} suffix={st.ranks?.group ? ` / ${st.ranks.group.total}` : undefined} tone="#7C4DFF" />
              <Stat label={t('Markaz reytingi')} icon="star" value={st.ranks?.branch ? st.ranks.branch.rank : '—'} suffix={st.ranks?.branch ? ` / ${st.ranks.branch.total}` : undefined} tone="#E5384F" />
              <Stat label={t('Oylik o‘rtacha')} icon="trend" value={st.month_avg ?? '—'} suffix={st.month_avg !== null ? '%' : undefined} tone={C.present} />
            </div>
          ) : null}
          {st?.level ? (
            <div className="flex h-12 items-center gap-2 rounded-[18px] bg-white/80 px-4">
              <Icon name="school" size={18} color="#2F5BFF" />
              <span className="text-[13px] font-medium" style={{ color: C.ink2 }}>{t('Daraja')}</span>
              <span className="ml-auto truncate text-[15px] font-semibold" style={{ color: C.ink }}>{st.level}</span>
            </div>
          ) : null}
          {st?.skills?.length ? (
            <div className="app-noscroll -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-6 md:px-0">
              {st.skills.map((s) => (
                <div key={s.skill} className="flex w-32 shrink-0 flex-col gap-1.5 rounded-[18px] bg-white/80 p-3 md:w-auto">
                  <span className="flex justify-between gap-2">
                    <span className="truncate text-[13px] font-medium" style={{ color: C.ink2 }}>{SKILL_LABEL[s.skill]}</span>
                    <Num size={13}>{s.pct === null ? '—' : `${Math.round(s.pct)}%`}</Num>
                  </span>
                  <span className="h-[5px] overflow-hidden rounded-full" style={{ background: C.noneSoft }}>
                    <span className="block h-full rounded-full bg-[#F2B705]" style={{ width: `${s.pct ?? 0}%` }} />
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {!d.units.length ? <Empty icon="layers" title={t('Hali unit yo‘q')} text={t('Ustoz dars kunlariga unit biriktirganda shu yerda chiqadi.')} /> : <Carousel units={d.units} />}
        </>
      ) : null}
    </Screen>
  );
}

function Carousel({ units }: { units: UnitCard[] }) {
  const ref = useRef<HTMLDivElement>(null);
  let featured = units.findIndex((u) => u.state !== 'locked' && (u.pct ?? 0) < 100);
  if (featured < 0) featured = Math.max(0, units.filter((u) => u.state !== 'locked').length - 1);
  useEffect(() => {
    const el = ref.current;
    const card = el?.querySelector<HTMLElement>(`[data-i="${featured}"]`);
    if (el && card) el.scrollLeft = card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2;
  }, [featured, units.length]);
  return (
    <div ref={ref} className="app-noscroll -mx-4 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto px-[max(16px,calc(50%-130px))] py-2 md:-mx-8 md:px-8" aria-label="Unitlar">
      {units.map((u, i) => (
        <div key={u.id} data-i={i} className="app-in shrink-0 snap-center" style={{ animationDelay: `${Math.min(i, 5) * 50}ms` }}>
          <UnitTile u={u} featured={i === featured} />
        </div>
      ))}
    </div>
  );
}

function UnitTile({ u, featured }: { u: UnitCard; featured: boolean }) {
  const t = useT();
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const bg = THEME_BG[u.theme] || THEME_BG.blue;
  const locked = u.state === 'locked';
  const started = u.pct !== null && u.pct > 0;
  const w = 248;
  return (
    <button
      type="button"
      onClick={() => {
        if (locked) {
          setMsg(u.lock_reason || t('Oldingi unitni tugating'));
          setTimeout(() => setMsg(null), 2200);
          return;
        }
        router.push(`/dashboard/units/${u.id}`);
      }}
      aria-label={`Unit ${u.code}: ${u.title}${locked ? `, ${t('qulflangan')}` : `, ${u.pct ?? 0}%`}`}
      className="app-tap relative flex flex-col items-center overflow-hidden rounded-[28px] p-4 text-center text-white shadow-[0_18px_36px_-20px_rgba(14,21,48,0.55)]"
      style={{ width: w, height: featured ? w * 1.18 : w * 1.1, marginTop: featured ? 0 : w * 0.04, opacity: locked ? 0.75 : 1, background: `linear-gradient(135deg, ${bg}, ${bg}D9)` }}>
      <span aria-hidden className="absolute -right-10 -top-9 h-[120px] w-[120px] rounded-full bg-white opacity-10" />
      <span aria-hidden className="absolute -left-6 bottom-10 h-[70px] w-[70px] rounded-full bg-white opacity-10" />
      <span className="relative mt-1 text-[24px] font-extrabold tracking-[-0.5px]">Unit {u.code}</span>
      <span className="relative mt-1 line-clamp-2 min-h-[34px] text-[13px] font-semibold text-white/90">{u.subtitle || u.title}</span>
      <span className="relative mt-auto flex h-[72px] w-[72px] items-center justify-center rounded-full border border-white/35 bg-white/20">
        <Icon name={locked ? 'lock' : unitIcon(u)} size={32} color="#fff" />
      </span>
      {locked ? (
        <span className="relative mt-auto flex h-[38px] min-w-24 items-center justify-center gap-1.5 rounded-full bg-white/20 px-4 text-[15px] font-extrabold">
          <Icon name="lock" size={15} color="#fff" />
          {t('Qulflangan')}
        </span>
      ) : (
        <span className="relative mt-auto flex h-[38px] min-w-24 items-center justify-center rounded-full bg-[#FFD43B] px-4 text-[15px] font-extrabold" style={{ color: C.ink }}>
          {started ? `${Math.round(u.pct ?? 0)}%` : t('Boshlash')}
        </span>
      )}
      <span className="relative mt-2 text-[12.5px] font-bold text-white/85">{dayMon(u.date)}</span>
      {msg ? <span role="status" className="app-in absolute inset-x-3 bottom-3 rounded-2xl bg-[rgba(14,21,48,0.85)] p-2.5 text-[13px] font-semibold">{msg}</span> : null}
    </button>
  );
}

/* ------------------------------------------------------------- one unit */

export function UnitScreen({ id }: { id: number }) {
  const t = useT();
  const who = useWho();
  const q = useLoad(() => (who.ready ? lms.unit(id, who.studentId) : new Promise<never>(() => {})), [id, who.studentId, who.ready]);
  const [play, setPlay] = useState<{ url: string; title: string } | null>(null);
  const [wordsOpen, setWordsOpen] = useState(false);
  const [watched, setWatched] = useState(false);
  const u = q.data;
  const open = (url: string, title: string, video?: boolean) => {
    setPlay({ url, title });
    if (video && who.student && u && !u.video_watched && !watched) {
      setWatched(true);
      lms.watched(u.id).catch(() => {});
    }
  };
  return (
    <Screen back="/dashboard/units" title={u ? `Unit ${u.code}` : 'Unit'} subtitle={u?.title}>
      {q.loading ? (
        <Loading />
      ) : q.error && !u ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : u?.locked ? (
        <Empty icon="lock" title={t('Unit hali yopiq')} text={u.lock_reason || t('Oldingi unitni tugating.')} />
      ) : u ? (
        <>
          {u.words?.length ? (
            <div className="flex flex-col gap-3">
              <Hero from="#3D7BFF" to="#2350E0" icon="star" title={t('Lug‘at')} sub={t('{n} ta so‘z', { n: u.words.length })} pct={Math.round(((u.words_known || u.words.filter((w) => w.known).length) / u.words.length) * 100)} open={wordsOpen} onClick={() => setWordsOpen((o) => !o)} />
              {wordsOpen ? <Words words={u.words} readOnly={!who.student} /> : null}
            </div>
          ) : null}
          {u.video_url ? <Thumb url={u.video_url} kicker={t('Video dars')} title={u.video_title || t('Video dars')} seen={u.video_watched || watched} onClick={() => open(u.video_url!, u.video_title || t('Video dars'), true)} /> : null}
          <div className="flex flex-col gap-3">
            <Hero from="#9B5CFF" to="#6A3BE0" icon="layers" title={t('Mashqlar')} sub={t('{n} ta mashq', { n: u.exercises?.length || 0 })} pct={u.pct ?? 0} />
            <Exercises u={u} />
          </div>
          {u.film_url ? (
            <Thumb url={u.film_url} kicker={t('Film')} title={u.film_title || t('Film')} onClick={() => open(u.film_url!, u.film_title || t('Film'))} />
          ) : (
            <div className="flex items-center gap-3 rounded-[24px] bg-[#1E2440] p-4">
              <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-white/[0.12]"><Icon name="film" size={24} color="#fff" /></span>
              <span className="flex-1">
                <span className="block text-[17px] font-semibold text-white">{t('Film')}</span>
                <span className="block text-[13px] text-white/70">{t('Tez orada!')}</span>
              </span>
              <span className="flex h-7 items-center gap-1 rounded-full bg-white/[0.14] px-2.5 text-[12px] font-bold text-white"><Icon name="lock" size={13} color="#fff" />{t('Qulflangan')}</span>
            </div>
          )}
        </>
      ) : null}
      {play ? <VideoModal url={play.url} title={play.title} onClose={() => setPlay(null)} /> : null}
    </Screen>
  );
}

function Hero({ from, to, icon, title, sub, pct, open, onClick }: { from: string; to: string; icon: IconName; title: string; sub: string; pct: number; open?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <span aria-hidden className="absolute -bottom-[60px] -left-[30px] h-[120px] w-[200px] rounded-full bg-white opacity-[0.14]" />
      <span aria-hidden className="absolute -bottom-[60px] -right-10 h-[150px] w-[240px] rounded-full bg-white opacity-10" />
      <span className="relative flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white"><Icon name={icon} size={23} color="#F2B705" /></span>
        <span className="flex-1 text-left">
          <span className="block text-[19px] font-extrabold tracking-[-0.3px] text-white">{title}</span>
          <span className="block text-[13px] font-semibold text-white/80">{sub}</span>
        </span>
        {onClick ? <Icon name="chevronRight" size={20} color="#fff" style={{ transform: `rotate(${open ? -90 : 90}deg)`, transition: 'transform .2s' }} /> : null}
      </span>
      <span className="relative flex items-center gap-2">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.28]"><span className="block h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${Math.min(100, pct)}%` }} /></span>
        <Num size={13} color="#fff">{Math.round(pct)}%</Num>
      </span>
    </>
  );
  const cls = 'relative flex w-full flex-col gap-3 overflow-hidden rounded-[24px] p-4';
  const style = { background: `linear-gradient(135deg, ${from}, ${to})` };
  return onClick ? (
    <button type="button" onClick={onClick} aria-expanded={!!open} className={`app-tap ${cls}`} style={style}>{body}</button>
  ) : (
    <div className={cls} style={style}>{body}</div>
  );
}

function Thumb({ url, kicker, title, seen, onClick }: { url: string; kicker: string; title: string; seen?: boolean; onClick: () => void }) {
  const t = useT();
  const yt = youtubeId(url);
  return (
    <button type="button" onClick={onClick} aria-label={`${title}, ${t('ko‘rish')}`} className="app-tap relative flex aspect-video w-full flex-col justify-end overflow-hidden rounded-[24px] p-3 text-left md:max-h-[360px]" style={{ background: C.ink }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {yt ? <img src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 bg-gradient-to-b from-[#1E2440] to-[#0E1530]" />}
      <span className="absolute inset-0 bg-gradient-to-b from-transparent to-black/75" />
      {seen ? <span className="absolute left-3 top-3 flex h-6 items-center gap-1 rounded-full px-2 text-[11.5px] font-extrabold text-white" style={{ background: C.present }}><Icon name="check" size={13} color="#fff" weight={700} />{t('Ko‘rildi')}</span> : null}
      <span className="relative flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white"><Icon name="play" size={24} color={C.ink} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-extrabold uppercase tracking-[0.6px] text-white/75">{kicker}</span>
          <span className="line-clamp-2 text-[16px] font-bold text-white">{title}</span>
        </span>
      </span>
    </button>
  );
}

function Exercises({ u }: { u: UnitDetail }) {
  const t = useT();
  const list = u.exercises || [];
  if (!list.length) return <Empty icon="homework" title={t('Mashq hali qo‘shilmagan')} />;
  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
      {list.map((e) => {
        const pct = e.pct ?? 0;
        return (
          <Link key={e.id} href={`/dashboard/units/exercise/${e.id}?unit=${u.id}`} aria-label={`${e.title}, ${pct}%`} className="app-tap flex min-h-[132px] flex-col gap-1.5 rounded-[18px] bg-white p-3">
            <span className="flex items-center justify-between">
              <span className="rounded-md px-[7px] py-[3px] text-[10.5px] font-extrabold uppercase tracking-[0.4px]" style={{ color: '#2F5BFF', background: '#E6ECFF' }}>{SKILL_LABEL[e.skill]}</span>
              {pct === 100 ? <Icon name="checkCircle" size={19} color={C.present} /> : <Icon name="play" size={17} color="#7C4DFF" />}
            </span>
            <span className="line-clamp-2 text-[15px] font-bold leading-5" style={{ color: C.ink }}>{e.title}</span>
            <span className="text-[11px] font-semibold" style={{ color: C.ink3 }}>{e.tasks === 1 ? t('1 ta topshiriq') : t('{n} ta topshiriq', { n: e.tasks })}</span>
            <span className="mt-auto flex items-center gap-1.5">
              <span className="h-[5px] flex-1 overflow-hidden rounded-full" style={{ background: C.noneSoft }}><span className="block h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 60 ? C.present : C.warn }} /></span>
              <Num size={12}>{pct}%</Num>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function Words({ words, readOnly }: { words: WordItem[]; readOnly: boolean }) {
  const t = useT();
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const [known, setKnown] = useState<Record<number, boolean>>(() => Object.fromEntries(words.map((w) => [w.id, w.known])));
  const w = words[Math.min(i, words.length - 1)];
  const count = Object.values(known).filter(Boolean).length;
  const next = () => {
    setFlip(false);
    setI((x) => (x + 1) % words.length);
  };
  const mark = (v: boolean) => {
    setKnown((k) => ({ ...k, [w.id]: v }));
    lms.markWord(w.id, v).catch(() => {});
    next();
  };
  const img = w.image ? lmsFile(w.image) : '';
  return (
    <Glass strong className="app-in flex flex-col gap-3 p-3">
      <div className="flex justify-between text-[13px] font-medium" style={{ color: C.ink3 }}>
        <span>{i + 1} / {words.length}</span>
        <span style={{ color: C.present }}>{t('Bilaman: {n}', { n: count })}</span>
      </div>
      <button type="button" onClick={() => setFlip((f) => !f)} aria-label={flip ? w.translation : `${w.word}. ${t('Tarjimasini ko‘rish uchun bosing')}`} className="app-tap relative flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-[30px] p-5 text-center shadow-[0_18px_40px_-20px_rgba(14,21,48,0.45)] transition-colors duration-300" style={{ background: flip ? '#fff' : '#2F5BFF' }}>
        <span key={`${w.id}-${flip}`} className="app-in flex flex-col items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {img && !flip ? <img src={img} alt="" className="h-[110px] w-[110px] rounded-[24px] object-cover" /> : null}
          <span className="text-[32px] font-extrabold leading-[38px] tracking-[-0.6px]" style={{ color: flip ? C.ink : '#fff' }}>{flip ? w.translation : w.word}</span>
          {flip && w.definition ? <span className="text-[15px]" style={{ color: C.ink2 }}>{w.definition}</span> : null}
          {flip && w.example ? <span className="text-[15px] italic" style={{ color: C.ink2 }}>“{w.example}”</span> : null}
          {!flip ? <span className="text-[13px] text-white/75">{t('Bosing — tarjima')}</span> : null}
        </span>
        {known[w.id] ? <span className="absolute right-3 top-3 flex h-[22px] w-[22px] items-center justify-center rounded-full" style={{ background: C.present }}><Icon name="check" size={14} color="#fff" weight={700} /></span> : null}
      </button>
      {readOnly ? (
        <button type="button" onClick={next} className="app-tap h-[52px] rounded-[18px] text-[16px] font-bold" style={{ background: C.noneSoft, color: C.ink }}>{t('Keyingisi')}</button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => mark(false)} className="app-tap h-[52px] rounded-[18px] text-[16px] font-bold" style={{ background: C.warnSoft, color: C.warn }}>{t('Takrorlayman')}</button>
          <button type="button" onClick={() => mark(true)} className="app-tap h-[52px] rounded-[18px] text-[16px] font-bold" style={{ background: C.presentSoft, color: C.present }}>{t('Bilaman')}</button>
        </div>
      )}
    </Glass>
  );
}
