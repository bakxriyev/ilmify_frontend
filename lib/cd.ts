// CD IELTS exam computer ("kiosk"): API calls, the shared server clock and the paper's types.
export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.ilmify-edu.uz'

export const media = (path?: string | null) => (!path ? '' : /^https?:/.test(path) ? path : `${API_URL}/${path.replace(/^\/+/, '')}`)

export type Section = 'countdown' | 'listening' | 'reading' | 'writing' | 'finished'
export interface Timeline { start: number; lEnd: number; rEnd: number; wEnd: number }

export interface PaperGroup { id: number; type: string; instructions: string; from: number; count: number; content: any }
export interface PaperPart {
  skill: 'listening' | 'reading' | 'writing'
  part: number
  title: string
  instructions: string
  passage: string
  audio: string | null
  image: string | null
  min_words: number
  groups: PaperGroup[]
}
export interface Paper { title: string; totals: { listening: number; reading: number }; parts: PaperPart[] }
export type Answers = Record<string, string | number | number[]>

export class KioskError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

/* The server's clock: every response carries server_now; the smallest round trip wins. */
let offset = 0
let bestRtt = Infinity
export const now = () => Date.now() + offset
function syncClock(serverNow: any, sentAt: number) {
  const s = typeof serverNow === 'number' ? serverNow : Date.parse(serverNow)
  if (!Number.isFinite(s)) return
  const back = Date.now()
  const rtt = back - sentAt
  // A fresh sample is trusted when its round trip is close to the best one seen.
  if (rtt <= bestRtt * 1.5 + 30) {
    bestRtt = Math.min(bestRtt, rtt)
    offset = s + rtt / 2 - back
  }
}

async function call<T>(method: string, path: string, body?: any, token?: string): Promise<T> {
  const sent = Date.now()
  let res: Response
  try {
    res = await fetch(`${API_URL}/mock/kiosk${path}`, {
      method,
      cache: 'no-store',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { 'x-kiosk-token': token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new KioskError('Server bilan aloqa yo‘q. Internetni tekshiring.', 0)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const m = Array.isArray(data?.message) ? data.message[0] : data?.message
    throw new KioskError(m || 'Xatolik yuz berdi', res.status)
  }
  if (data?.server_now !== undefined) syncClock(data.server_now, sent)
  return data as T
}

export const kiosk = {
  info: (center: number) => call<{ id: number; name: string; logo: string | null; server_now: string }>('GET', `/${center}/info`),
  join: (center: number, phone: string, seat?: string) =>
    call<{ token: string; name: string; title: string; starts_at: string }>('POST', `/${center}/join`, { phone, seat: seat || undefined }),
  state: (token: string) =>
    call<{
      stage: 'waiting' | 'ready' | 'exam' | 'finished'
      name: string
      seat: number | null
      title: string
      starts_at: string
      paid: boolean
      server_now: number
      section: Section | null
      timeline: Timeline | null
    }>('GET', '/state', undefined, token),
  paper: (token: string) =>
    call<{ paper: Paper; answers: Answers; writing: Record<string, string>; timeline: Timeline; server_now: number }>('GET', '/paper', undefined, token),
  save: (token: string, body: { answers?: Answers; writing?: Record<string, string>; events?: number }) =>
    call<{ ok: boolean; finished?: boolean; server_now: number; section?: Section; timeline?: Timeline }>('PUT', '/answers', body, token),
}

export function sectionAt(tl: Timeline, t: number): Section {
  if (t < tl.start) return 'countdown'
  if (t < tl.lEnd) return 'listening'
  if (t < tl.rEnd) return 'reading'
  if (t < tl.wEnd) return 'writing'
  return 'finished'
}

export function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv']

/** Question numbers a group covers, and whether each is answered. */
export function groupNumbers(g: PaperGroup, pre: string, answers: Answers): Array<{ n: number; done: boolean }> {
  const out: Array<{ n: number; done: boolean }> = []
  if (g.type === 'mcq_multi') {
    const v = answers[`${pre}${g.from}`]
    const picked = Array.isArray(v) ? v.length : 0
    for (let i = 0; i < g.count; i++) out.push({ n: g.from + i, done: i < picked })
    return out
  }
  for (let i = 0; i < g.count; i++) {
    const v = answers[`${pre}${g.from + i}`]
    out.push({ n: g.from + i, done: v !== undefined && v !== null && String(v).trim() !== '' })
  }
  return out
}

export const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0)
