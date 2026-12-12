'use client'
// The running CD IELTS exam: one server clock for every computer, listening audio that follows that
// clock (no play button), reading with a highlighter, writing with a word count, and autosave.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type Answers, clock, groupNumbers, KioskError, kiosk, media, now, type Paper, type PaperPart, type Section, sectionAt, type Timeline, wordCount } from '@/lib/cd'
import { QuestionGroup } from './questions'

const SECTION_LABEL: Record<string, string> = { listening: 'Listening', reading: 'Reading', writing: 'Writing' }
const PRE: Record<string, string> = { listening: 'L', reading: 'R' }

interface Props {
  token: string
  paper: Paper
  initialAnswers: Answers
  initialWriting: Record<string, string>
  timeline: Timeline
  name: string
  seat: number | null
  onDone: () => void
  onKicked: (message: string) => void
}

/* ------------------------------------------------------------------ icons (one stroke family) */
const I = {
  volume: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  ),
  text: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 18 9 6l5 12M5.8 14h6.4M15 18l3-7 3 7M15.9 16h4.2" />
    </svg>
  ),
  cloud: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4 4 0 0 1-.5 8.5H7Z" />
      <path d="m9.5 13.5 2 2 3.5-3.5" />
    </svg>
  ),
  alert: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 9v4M12 17h.01" />
      <path d="M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    </svg>
  ),
  headphones: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
      <path d="M21 19a2 2 0 0 1-2 2h-1v-6h3v4ZM3 19a2 2 0 0 0 2 2h1v-6H3v4Z" />
    </svg>
  ),
}

/* ------------------------------------------------------------------ reading passage with highlighter */
const Passage = memo(function Passage({ title, text }: { title: string; text: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const range = useRef<Range | null>(null)

  const onUp = () => {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed || !ref.current) return setTip(null)
    const r = sel.getRangeAt(0)
    const p = (r.commonAncestorContainer as HTMLElement).nodeType === 1 ? (r.commonAncestorContainer as HTMLElement) : r.commonAncestorContainer.parentElement
    if (!p || !ref.current.contains(p) || !p.closest('p')) return setTip(null)
    range.current = r.cloneRange()
    const rect = r.getBoundingClientRect()
    const box = ref.current.getBoundingClientRect()
    setTip({ x: rect.left + rect.width / 2 - box.left, y: rect.top - box.top + ref.current.scrollTop })
  }
  const mark = () => {
    const r = range.current
    if (r) {
      try {
        const m = document.createElement('mark')
        m.className = 'cd-hl'
        m.appendChild(r.extractContents())
        r.insertNode(m)
      } catch {
        /* a selection the browser cannot wrap is left alone */
      }
    }
    window.getSelection()?.removeAllRanges()
    setTip(null)
  }
  const unmark = (e: React.MouseEvent) => {
    const m = (e.target as HTMLElement).closest('mark.cd-hl')
    if (!m || !window.getSelection()?.isCollapsed) return
    const parent = m.parentNode!
    while (m.firstChild) parent.insertBefore(m.firstChild, m)
    parent.removeChild(m)
    parent.normalize()
  }

  const paras = useMemo(() => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean), [text])
  return (
    <div ref={ref} className="cd-pane cd-paper relative" onMouseUp={onUp} onClick={unmark}>
      <article className="cd-passage">
        <h2>{title}</h2>
        {paras.map((p, i) => {
          const m = /^([A-H])\s{2,}([\s\S]*)$/.exec(p)
          return m ? (
            <p key={i}><b className="cd-para">{m[1]}</b>{m[2]}</p>
          ) : (
            <p key={i}>{p}</p>
          )
        })}
      </article>
      {tip && (
        <button type="button" className="cd-hl-tip" style={{ left: tip.x, top: tip.y }} onMouseDown={(e) => e.preventDefault()} onClick={mark}>
          Belgilash
        </button>
      )}
    </div>
  )
})

/* ------------------------------------------------------------------ listening audio on the server clock */
function useListeningAudio(parts: PaperPart[], tl: Timeline, active: boolean, volume: number) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [durations, setDurations] = useState<number[]>([])
  const [playing, setPlaying] = useState<number | null>(null)
  const [blocked, setBlocked] = useState(false)
  const [over, setOver] = useState(false)
  const urls = useMemo(() => parts.map((p) => media(p.audio)), [parts])

  // Learn every part's length up front (during the countdown), so any moment maps to a part and offset.
  useEffect(() => {
    let alive = true
    const found: number[] = []
    const probes = urls.map((u, i) => {
      const a = new Audio()
      a.preload = 'auto'
      a.src = u
      a.onloadedmetadata = () => {
        found[i] = a.duration
        if (alive && found.filter((d) => Number.isFinite(d)).length === urls.length) setDurations([...found])
      }
      return a
    })
    return () => {
      alive = false
      probes.forEach((a) => (a.src = ''))
    }
  }, [urls])

  const sync = useCallback(() => {
    if (!active || durations.length !== urls.length) return
    const el = (audio.current ||= new Audio())
    el.volume = volume
    const t = (now() - tl.start) / 1000
    let acc = 0
    let idx = -1
    let off = 0
    for (let i = 0; i < durations.length; i++) {
      if (t < acc + durations[i]) {
        idx = i
        off = t - acc
        break
      }
      acc += durations[i]
    }
    if (idx < 0) {
      if (!el.paused) el.pause()
      setPlaying(null)
      setOver(true)
      return
    }
    setOver(false)
    setPlaying(idx)
    if (el.dataset.part !== String(idx)) {
      el.dataset.part = String(idx)
      el.src = urls[idx]
      el.currentTime = off
    } else if (Math.abs(el.currentTime - off) > 1.5) {
      el.currentTime = off
    }
    if (el.paused) {
      el.play().then(
        () => setBlocked(false),
        () => setBlocked(true),
      )
    }
  }, [active, durations, urls, tl.start, volume])

  useEffect(() => {
    if (!active) {
      audio.current?.pause()
      return
    }
    sync()
    const id = setInterval(sync, 700)
    return () => clearInterval(id)
  }, [active, sync])

  useEffect(() => {
    if (audio.current) audio.current.volume = volume
  }, [volume])

  useEffect(() => () => {
    if (audio.current) {
      audio.current.pause()
      audio.current.src = ''
    }
  }, [])

  return { playing, blocked, over, ready: durations.length === urls.length, unblock: sync }
}

/* ------------------------------------------------------------------ the exam */
export function Exam({ token, paper, initialAnswers, initialWriting, timeline, name, seat, onDone, onKicked }: Props) {
  // The administrator can end the exam early; every save brings the current timeline back.
  const [tl, setTl] = useState<Timeline>(timeline)
  const [t, setT] = useState(now())
  const section = sectionAt(tl, t) as Section
  const [answers, setAnswers] = useState<Answers>(initialAnswers || {})
  const [writing, setWriting] = useState<Record<string, string>>(initialWriting || {})
  const [partBy, setPartBy] = useState<Record<string, number>>({ listening: 1, reading: 1, writing: 1 })
  const [size, setSize] = useState(1)
  const [volume, setVolume] = useState(0.85)
  const [saved, setSaved] = useState<{ ok: boolean; at: number } | null>(null)
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null)

  const pendA = useRef<Answers>({})
  const pendW = useRef<Record<string, string>>({})
  const events = useRef(0)
  const saving = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastSection = useRef(section)
  const ended = useRef(false)
  const backupKey = `cd-backup-${token.slice(0, 12)}`

  const parts = useMemo(() => ({
    listening: paper.parts.filter((p) => p.skill === 'listening'),
    reading: paper.parts.filter((p) => p.skill === 'reading'),
    writing: paper.parts.filter((p) => p.skill === 'writing'),
  }), [paper])

  const audio = useListeningAudio(parts.listening, tl, section === 'listening', volume)

  /* ---------------- autosave */
  const flush = useCallback(async () => {
    if (saving.current) return
    const a = pendA.current
    const w = pendW.current
    const e = events.current
    pendA.current = {}
    pendW.current = {}
    events.current = 0
    saving.current = true
    try {
      const r = await kiosk.save(token, { answers: a, writing: w, events: e })
      setSaved({ ok: true, at: Date.now() })
      if (r.timeline) setTl((cur) => (cur.lEnd === r.timeline!.lEnd && cur.rEnd === r.timeline!.rEnd && cur.wEnd === r.timeline!.wEnd ? cur : r.timeline!))
      if (r.finished && !ended.current) {
        ended.current = true
        onDone()
      }
    } catch (err) {
      // Put the unsent changes back (newer edits win) and try again shortly.
      pendA.current = { ...a, ...pendA.current }
      pendW.current = { ...w, ...pendW.current }
      events.current += e
      setSaved({ ok: false, at: Date.now() })
      if (err instanceof KioskError && err.status === 401) {
        if (sectionAt(tl, now()) === 'finished') {
          if (!ended.current) {
            ended.current = true
            onDone()
          }
        } else onKicked('Administrator kirishni bekor qildi. Raqamingizni qayta kiriting.')
        return
      }
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), 4000)
    } finally {
      saving.current = false
    }
  }, [token, tl, onDone, onKicked])

  const schedule = useCallback((ms: number) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), ms)
  }, [flush])

  const setAnswer = useCallback((key: string, value: string | number | number[]) => {
    setAnswers((prev) => ({ ...prev, [key]: value }))
    pendA.current[key] = value
    schedule(1200)
  }, [schedule])

  const setTask = (task: string, value: string) => {
    setWriting((prev) => ({ ...prev, [task]: value }))
    pendW.current[task] = value
    schedule(2500)
  }

  // A local copy survives a crash of the computer between saves.
  useEffect(() => {
    try {
      localStorage.setItem(backupKey, JSON.stringify({ answers, writing, at: Date.now() }))
    } catch {
      /* storage full or blocked */
    }
  }, [answers, writing, backupKey])

  // Heartbeat: keeps the clock in step and sends anything left over.
  useEffect(() => {
    const id = setInterval(() => void flush(), 15000)
    return () => clearInterval(id)
  }, [flush])

  /* ---------------- the clock */
  useEffect(() => {
    const id = setInterval(() => setT(now()), 250)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (lastSection.current === section) return
    const prev = lastSection.current
    lastSection.current = section
    void flush()
    if (section === 'finished') {
      // Last words typed in the final seconds still go out within the grace period.
      setTimeout(() => {
        void flush().then(() => {
          if (!ended.current) {
            ended.current = true
            onDone()
          }
        })
      }, 600)
      return
    }
    if (prev !== 'countdown') {
      const mins = Math.round(((section === 'reading' ? tl.rEnd - tl.lEnd : tl.wEnd - tl.rEnd)) / 60000)
      setBanner({ title: `${SECTION_LABEL[prev]} yakunlandi`, sub: `${SECTION_LABEL[section]} boshlandi · ${mins} daqiqa` })
      const id = setTimeout(() => setBanner(null), 4200)
      return () => clearTimeout(id)
    }
  }, [section, flush, onDone, tl])

  // Follow the audio: when a new listening part starts, show it.
  useEffect(() => {
    if (audio.playing !== null) setPartBy((p) => ({ ...p, listening: audio.playing! + 1 }))
  }, [audio.playing])

  /* ---------------- lock-down: no menus, shortcuts, leaving, or pasting from outside */
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault()
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      const mod = e.ctrlKey || e.metaKey
      const inWriting = (e.target as HTMLElement)?.dataset?.writing === '1'
      const blocked =
        ['f1', 'f3', 'f5', 'f6', 'f7', 'f11', 'f12', 'browserback', 'browserforward'].includes(k) ||
        (mod && ['r', 'p', 's', 'f', 'g', 'u', 'o', 'n', 't', 'w', 'h', 'j', 'l', 'd', 'k', '+', '-', '=', '0'].includes(k)) ||
        (mod && e.shiftKey) ||
        (e.altKey && ['arrowleft', 'arrowright', 'home', 'f4'].includes(k)) ||
        (mod && ['c', 'x', 'v'].includes(k) && !inWriting)
      if (blocked) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    const clip = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement)?.dataset?.writing !== '1') e.preventDefault()
    }
    const away = () => {
      if (document.visibilityState === 'hidden') {
        events.current += 1
        schedule(500)
      }
    }
    const blur = () => {
      events.current += 1
      schedule(1500)
    }
    const leave = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    document.addEventListener('contextmenu', stop)
    document.addEventListener('dragstart', stop)
    document.addEventListener('drop', stop)
    document.addEventListener('keydown', key, true)
    document.addEventListener('copy', clip)
    document.addEventListener('cut', clip)
    document.addEventListener('paste', clip)
    document.addEventListener('visibilitychange', away)
    window.addEventListener('blur', blur)
    window.addEventListener('beforeunload', leave)
    return () => {
      document.removeEventListener('contextmenu', stop)
      document.removeEventListener('dragstart', stop)
      document.removeEventListener('drop', stop)
      document.removeEventListener('keydown', key, true)
      document.removeEventListener('copy', clip)
      document.removeEventListener('cut', clip)
      document.removeEventListener('paste', clip)
      document.removeEventListener('visibilitychange', away)
      window.removeEventListener('blur', blur)
      window.removeEventListener('beforeunload', leave)
    }
  }, [schedule])

  /* ---------------- navigation */
  const skill = section === 'listening' || section === 'reading' || section === 'writing' ? section : 'listening'
  const list = parts[skill]
  const current = list.find((p) => p.part === partBy[skill]) || list[0]
  const pre = PRE[skill]
  const scroller = useRef<HTMLDivElement>(null)

  const goTo = (part: number, n?: number) => {
    setPartBy((p) => ({ ...p, [skill]: part }))
    requestAnimationFrame(() => {
      if (n === undefined) {
        scroller.current?.scrollTo({ top: 0 })
        return
      }
      const el = document.getElementById(`q-${pre}${n}`)
      if (!el) return
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      const focusable = el.matches('input,select,textarea') ? el : el.querySelector<HTMLElement>('input,select,textarea')
      ;(focusable || el).focus({ preventScroll: true })
    })
  }

  const end = section === 'listening' ? tl.lEnd : section === 'reading' ? tl.rEnd : section === 'writing' ? tl.wEnd : tl.start
  const left = end - t
  const urgent = left <= 5 * 60_000
  const warn = left <= 10 * 60_000

  if (section === 'countdown') {
    return (
      <div className="cd-root cd-center">
        <div className="cd-count">
          <p className="cd-count-label">Imtihon boshlanmoqda</p>
          <p className="cd-count-time tabular-nums">{clock(tl.start - t)}</p>
          <p className="cd-count-sub">
            {I.headphones} Quloqchinni taqing. Listening audiosi o‘zi boshlanadi.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="cd-root cd-exam" data-size={size}>
      <header className="cd-top">
        <div className="flex items-center gap-3 min-w-0">
          <span className="cd-mark" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mark.png" alt="" draggable={false} />
          </span>
          <div className="min-w-0">
            <p className="cd-top-name truncate">{name}</p>
            <p className="cd-top-meta">{seat ? `Kompyuter ${seat} · ` : ''}{paper.title}</p>
          </div>
        </div>
        <div className="cd-top-center">
          <span className="cd-skill">{SECTION_LABEL[skill]}</span>
          <span className={`cd-timer tabular-nums ${urgent ? 'is-urgent' : warn ? 'is-warn' : ''}`} role="timer" aria-live="off">
            {clock(left)}
          </span>
          <span className="cd-left">qoldi</span>
        </div>
        <div className="flex items-center justify-end gap-2">
          <span className={`cd-saved ${saved && !saved.ok ? 'is-bad' : ''}`} title={saved?.ok ? 'Javoblar serverga saqlandi' : 'Saqlanmadi, qayta urinilmoqda'}>
            {saved && !saved.ok ? I.alert : I.cloud}
            <span className="hidden sm:inline">{!saved ? 'Avto saqlash' : saved.ok ? 'Saqlandi' : 'Qayta urinilmoqda'}</span>
          </span>
          {skill === 'listening' && (
            <label className="cd-tool" title="Ovoz balandligi">
              {I.volume}
              <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Ovoz balandligi" />
            </label>
          )}
          <button type="button" className="cd-tool" onClick={() => setSize((s) => (s + 1) % 3)} title="Matn o‘lchami" aria-label="Matn o‘lchamini o‘zgartirish">
            {I.text}
            <span className="tabular-nums text-xs">{['A', 'A+', 'A++'][size]}</span>
          </button>
        </div>
      </header>

      {skill === 'listening' && (
        <div className={`cd-strip ${audio.blocked ? 'is-alert' : ''}`}>
          {audio.blocked ? (
            <button type="button" className="cd-strip-btn" onClick={audio.unblock}>
              {I.headphones} Brauzer audioni to‘xtatdi. Davom ettirish uchun bosing
            </button>
          ) : audio.over ? (
            <span>Audio tugadi. Qolgan vaqtda javoblaringizni tekshiring.</span>
          ) : audio.playing !== null ? (
            <span className="flex items-center gap-2"><span className="cd-eq" aria-hidden><i /><i /><i /></span>Part {audio.playing + 1} eshittirilmoqda</span>
          ) : (
            <span>Audio yuklanmoqda…</span>
          )}
        </div>
      )}

      <main className="cd-main" key={skill}>
        {skill === 'listening' && current && (
          <div ref={scroller} className="cd-pane cd-single">
            <div className="cd-col">
              <h2 className="cd-part-title">Part {current.part}</h2>
              {current.instructions && <p className="cd-instr">{current.instructions}</p>}
              {current.groups.map((g) => <QuestionGroup key={g.id} g={g} pre={pre} answers={answers} set={setAnswer} />)}
            </div>
          </div>
        )}

        {skill === 'reading' && (
          <div className="cd-split">
            <div className="cd-split-left">
              {parts.reading.map((p) => (
                <div key={p.part} className="h-full" hidden={p.part !== current?.part}>
                  <Passage title={p.title || `Reading Passage ${p.part}`} text={p.passage} />
                </div>
              ))}
            </div>
            {current && (
              <div ref={scroller} className="cd-pane cd-split-right">
                <div className="cd-col">
                  <h2 className="cd-part-title">Passage {current.part}</h2>
                  {current.instructions && <p className="cd-instr">{current.instructions}</p>}
                  {current.groups.map((g) => <QuestionGroup key={g.id} g={g} pre={pre} answers={answers} set={setAnswer} />)}
                </div>
              </div>
            )}
          </div>
        )}

        {skill === 'writing' && current && (
          <div className="cd-split">
            <div className="cd-pane cd-paper cd-split-left">
              <article className="cd-passage">
                <h2>Writing Task {current.part}</h2>
                <p className="cd-instr">You should spend about {current.part === 1 ? 20 : 40} minutes on this task.</p>
                {current.instructions.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}
                {current.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={media(current.image)} alt="Task uchun grafik" className="cd-figure" draggable={false} />
                )}
              </article>
            </div>
            <div className="cd-split-right cd-write">
              <textarea
                key={current.part}
                data-writing="1"
                className="cd-textarea"
                value={writing[String(current.part)] || ''}
                onChange={(e) => setTask(String(current.part), e.target.value)}
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="off"
                autoComplete="off"
                aria-label={`Writing Task ${current.part} javobi`}
                placeholder="Javobingizni shu yerga yozing…"
              />
              <p className={`cd-words tabular-nums ${wordCount(writing[String(current.part)] || '') < current.min_words ? '' : 'is-ok'}`}>
                {wordCount(writing[String(current.part)] || '')} so‘z <span>· kamida {current.min_words}</span>
              </p>
            </div>
          </div>
        )}
      </main>

      <nav className="cd-nav" aria-label="Savollar">
        {list.map((p) => {
          const on = p.part === current?.part
          if (skill === 'writing') {
            const words = wordCount(writing[String(p.part)] || '')
            return (
              <button key={p.part} type="button" className={`cd-nav-part ${on ? 'is-on' : ''}`} onClick={() => goTo(p.part)}>
                <span className="cd-nav-label">Task {p.part}</span>
                <span className="cd-nav-count tabular-nums">{words} so‘z</span>
              </button>
            )
          }
          const nums = p.groups.flatMap((g) => groupNumbers(g, pre, answers))
          const done = nums.filter((x) => x.done).length
          return (
            <div key={p.part} className={`cd-nav-part ${on ? 'is-on' : ''}`}>
              <button type="button" className="cd-nav-label" onClick={() => goTo(p.part)}>
                {skill === 'reading' ? 'Passage' : 'Part'} {p.part}
                <span className="cd-nav-count tabular-nums">{done}/{nums.length}</span>
              </button>
              {on && (
                <div className="cd-nav-nums">
                  {nums.map((x) => (
                    <button key={x.n} type="button" className={`cd-nav-num tabular-nums ${x.done ? 'is-done' : ''}`} onClick={() => goTo(p.part, x.n)} aria-label={`Savol ${x.n}${x.done ? ', javob berilgan' : ''}`}>
                      {x.n}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      {banner && (
        <div className="cd-banner" role="status">
          <p className="cd-banner-title">{banner.title}</p>
          <p className="cd-banner-sub">{banner.sub}</p>
        </div>
      )}
    </div>
  )
}
