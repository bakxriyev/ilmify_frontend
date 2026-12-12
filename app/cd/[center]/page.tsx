'use client'
// The locked exam computer. Chrome runs it in kiosk mode (see the admin panel for the launch line):
// the candidate types their phone number, waits until the administrator lets them in, and the exam
// starts on every computer at the same server moment.
import { use, useCallback, useEffect, useRef, useState } from 'react'
import { Exam } from '@/components/cd/exam'
import { type Answers, clock, KioskError, kiosk, media, now, type Paper, type Timeline } from '@/lib/cd'

type Stage = 'loading' | 'join' | 'waiting' | 'ready' | 'exam' | 'finished'

const digits = (v: string) => v.replace(/\D/g, '')
function formatPhone(d: string) {
  const s = d.slice(0, 9)
  const parts = [s.slice(0, 2), s.slice(2, 5), s.slice(5, 7), s.slice(7, 9)].filter(Boolean)
  return parts.join(' ')
}

/** A short tone through the headphones, so the candidate can check them before the exam. */
function testTone() {
  try {
    const Ctx = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext
    const ctx = new Ctx()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = 660
    g.gain.setValueAtTime(0.0001, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.05)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.1)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 1.15)
    setTimeout(() => ctx.close(), 1400)
  } catch {
    /* no audio device */
  }
}

export default function KioskPage({ params }: { params: Promise<{ center: string }> }) {
  const center = Number(use(params).center)
  const tokenKey = `cd-token-${center}`
  const [stage, setStage] = useState<Stage>('loading')
  const [info, setInfo] = useState<{ name: string; logo: string | null } | null>(null)
  const [phone, setPhone] = useState('')
  const [seat, setSeat] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [me, setMe] = useState<{ name: string; seat: number | null; title: string; paid: boolean } | null>(null)
  const [tl, setTl] = useState<Timeline | null>(null)
  const [exam, setExam] = useState<{ paper: Paper; answers: Answers; writing: Record<string, string> } | null>(null)
  const [tick, setTick] = useState(0)
  const [logoOk, setLogoOk] = useState(true)
  const phoneRef = useRef<HTMLInputElement>(null)

  const reset = useCallback((message = '') => {
    localStorage.removeItem(tokenKey)
    setToken(null)
    setExam(null)
    setTl(null)
    setMe(null)
    setPhone('')
    setError(message)
    setStage('join')
  }, [tokenKey])

  // Center name and logo; the saved token of this computer, if any.
  useEffect(() => {
    kiosk.info(center).then((i) => setInfo(i), () => setInfo({ name: 'Ilmify', logo: null }))
    setSeat(localStorage.getItem('cd-seat') || '')
    const saved = localStorage.getItem(tokenKey)
    if (saved) setToken(saved)
    else setStage('join')
  }, [center, tokenKey])

  // Poll the candidate's state until the exam starts.
  useEffect(() => {
    if (!token || stage === 'exam' || stage === 'finished') return
    let alive = true
    const poll = async () => {
      try {
        const s = await kiosk.state(token)
        if (!alive) return
        setMe({ name: s.name, seat: s.seat, title: s.title, paid: s.paid })
        setTl(s.timeline)
        if (s.stage === 'finished') setStage('finished')
        else if (s.stage === 'exam') {
          // The paper opens up to 90 s before the start, so every computer is loaded in time.
          if (s.timeline && s.timeline.start - now() <= 90_000) {
            const p = await kiosk.paper(token)
            if (!alive) return
            setExam({ paper: p.paper, answers: p.answers, writing: p.writing })
            setTl(p.timeline)
            setStage('exam')
          } else setStage('ready')
        } else setStage(s.stage)
      } catch (e) {
        if (!alive) return
        if (e instanceof KioskError && e.status === 401) reset('Kirish bekor qilindi. Raqamingizni qayta kiriting.')
        else if (e instanceof KioskError && e.status === 400 && /tugagan/.test(e.message)) setStage('finished')
      }
    }
    void poll()
    const id = setInterval(poll, 2000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [token, stage, reset])

  // The finished screen gives the computer back after two minutes.
  useEffect(() => {
    if (stage !== 'finished') return
    const id = setTimeout(() => reset(), 120_000)
    return () => clearTimeout(id)
  }, [stage, reset])

  useEffect(() => {
    if (stage !== 'ready' && stage !== 'waiting') return
    const id = setInterval(() => setTick((x) => x + 1), 500)
    return () => clearInterval(id)
  }, [stage])

  useEffect(() => {
    if (stage === 'join') phoneRef.current?.focus()
  }, [stage])

  // No context menu or shortcuts on the waiting screens either.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault()
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (['f5', 'f12'].includes(k) || ((e.ctrlKey || e.metaKey) && ['r', 'p', 'u', 's'].includes(k))) e.preventDefault()
    }
    document.addEventListener('contextmenu', stop)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('contextmenu', stop)
      document.removeEventListener('keydown', key)
    }
  }, [])

  const join = async (e: React.FormEvent) => {
    e.preventDefault()
    const d = digits(phone)
    if (d.length < 9) return setError('Telefon raqamini to‘liq kiriting: 9 ta raqam')
    setBusy(true)
    setError('')
    // The click is the user gesture that lets the page go full screen and play audio later.
    document.documentElement.requestFullscreen?.().catch(() => {})
    try {
      const r = await kiosk.join(center, d, seat)
      if (seat) localStorage.setItem('cd-seat', seat)
      localStorage.setItem(tokenKey, r.token)
      setToken(r.token)
      setStage('waiting')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik yuz berdi')
    } finally {
      setBusy(false)
    }
  }

  const onDone = useCallback(() => {
    localStorage.removeItem(tokenKey)
    setStage('finished')
  }, [tokenKey])

  if (stage === 'exam' && exam && tl && token) {
    return (
      <Exam
        token={token}
        paper={exam.paper}
        initialAnswers={exam.answers}
        initialWriting={exam.writing}
        timeline={tl}
        name={me?.name || ''}
        seat={me?.seat ?? null}
        onDone={onDone}
        onKicked={reset}
      />
    )
  }

  const brand = (
    <div className="cd-brand">
      {info?.logo && logoOk ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={media(info.logo)} alt="" className="cd-brand-logo" draggable={false} onError={() => setLogoOk(false)} />
      ) : (
        <span className="cd-mark cd-mark-lg" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-mark.png" alt="" draggable={false} />
        </span>
      )}
      <div>
        <p className="cd-brand-name">{info?.name || '\u00a0'}</p>
        <p className="cd-brand-sub">IELTS Academic · computer-delivered mock</p>
      </div>
    </div>
  )

  return (
    <div className="cd-root cd-gate">
      <div className="cd-gate-card" key={stage}>
        {brand}

        {(stage === 'loading' || ((stage === 'waiting' || stage === 'ready') && !me)) && <p className="cd-gate-text">Yuklanmoqda…</p>}

        {stage === 'join' && (
          <form onSubmit={join} className="cd-form" noValidate>
            <h1 className="cd-gate-title">Imtihonga kirish</h1>
            <p className="cd-gate-text">Mockka yozilgan telefon raqamingizni kiriting. Keyin administrator ruxsat berishini kuting.</p>
            <label className="cd-field">
              <span>Telefon raqami</span>
              <div className="cd-phone">
                <span className="cd-phone-cc">+998</span>
                <input
                  ref={phoneRef}
                  inputMode="numeric"
                  autoComplete="off"
                  value={formatPhone(digits(phone))}
                  onChange={(e) => {
                    setPhone(digits(e.target.value).slice(0, 9))
                    setError('')
                  }}
                  placeholder="90 123 45 67"
                  aria-invalid={!!error || undefined}
                />
              </div>
            </label>
            <label className="cd-field cd-field-small">
              <span>Kompyuter raqami</span>
              <input inputMode="numeric" value={seat} onChange={(e) => setSeat(digits(e.target.value).slice(0, 3))} placeholder="masalan, 12" />
            </label>
            {error && <p className="cd-error" role="alert">{error}</p>}
            <button type="submit" className="cd-primary" disabled={busy || digits(phone).length < 9}>
              {busy ? 'Tekshirilmoqda…' : 'Kirish'}
            </button>
          </form>
        )}

        {(stage === 'waiting' || stage === 'ready') && me && (
          <div className="cd-form">
            <p className="cd-gate-muted">Nomzod</p>
            <h1 className="cd-gate-title">{me.name}</h1>
            <p className="cd-gate-text">{me.title}{me.seat ? ` · Kompyuter ${me.seat}` : ''}</p>
            <div className={`cd-status ${stage === 'ready' ? 'is-ready' : ''}`} role="status" aria-live="polite">
              <span className="cd-pulse" aria-hidden />
              <div>
                <p className="cd-status-title">
                  {stage === 'waiting' ? 'Administrator ruxsatini kuting' : tl ? `Imtihon ${clock(tl.start - now())} dan keyin boshlanadi` : 'Ruxsat berildi'}
                </p>
                <p className="cd-status-sub">
                  {stage === 'waiting'
                    ? me.paid
                      ? 'Ruxsat berilishi bilan ekran o‘zi o‘zgaradi.'
                      : 'To‘lov kassada tasdiqlangach ruxsat beriladi.'
                    : 'Hamma bir vaqtda boshlaydi. Listening audiosi o‘zi ulanadi, hech narsa bosish shart emas.'}
                </p>
              </div>
            </div>
            <button type="button" className="cd-secondary" onClick={testTone}>
              Quloqchinni tekshirish
            </button>
            <p className="cd-gate-fine">Imtihon: Listening 30 daqiqa + 2 daqiqa tekshirish, Reading 60 daqiqa, Writing 60 daqiqa. Bo‘limlar orasida tanaffus yo‘q. Natija imtihon oxirida ko‘rsatilmaydi.</p>
            <span hidden>{tick}</span>
          </div>
        )}

        {stage === 'finished' && (
          <div className="cd-form">
            <h1 className="cd-gate-title">Imtihon yakunlandi</h1>
            <p className="cd-gate-text">Javoblaringiz saqlandi. Natija belgilangan kuni e’lon qilinadi: o‘quvchilarga Ilmify ilovasida, mehmonlarga SMS orqali. Quloqchinni yechib, joyingizdan turishingiz mumkin.</p>
          </div>
        )}
      </div>
    </div>
  )
}
