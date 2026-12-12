/* Units, homework, coins and marks: the parts the super admin can switch on per center. */
import { useEffect, useState } from 'react';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.ilmify-edu.uz';

export const fileUrl = (p?: string | null) => (p ? (/^https?:/.test(p) ? p : `${API_URL.replace(/\/$/, '')}/${p.replace(/^\//, '')}`) : '');

function token() {
  return typeof window === 'undefined' ? null : localStorage.getItem('token');
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function call<T>(path: string, init: RequestInit & { json?: unknown; query?: Record<string, unknown> } = {}): Promise<T> {
  const q = init.query ? Object.entries(init.query).filter(([, v]) => v !== undefined && v !== null && v !== '') : [];
  const url = `${API_URL}${path}${q.length ? `?${q.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&')}` : ''}`;
  const headers: Record<string, string> = {};
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;
  let body = init.body;
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(init.json);
  }
  const res = await fetch(url, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) }, body });
  const text = await res.text();
  const data = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
  if (!res.ok) {
    const m = data && typeof data === 'object' ? (Array.isArray(data.message) ? data.message[0] : data.message) : null;
    throw new ApiError(m || 'Xatolik yuz berdi', res.status);
  }
  return data as T;
}

export const errText = (e: unknown, fallback = 'Xatolik yuz berdi') => (e instanceof Error && e.message ? e.message : fallback);

/* ------------------------------------------------------------- features */
export type HomeworkMode = 'off' | 'simple' | 'units';
export interface Features { coins: boolean; online_payments: boolean; cd_mock: boolean; english_ui?: boolean; homework_mode: HomeworkMode; unit_coins: number; unlock_percent: number }

let featCache: { at: number; v: Features } | null = null;
export async function getFeatures(): Promise<Features | null> {
  if (featCache && Date.now() - featCache.at < 60_000) return featCache.v;
  try {
    const v = await call<Features>('/features/me');
    featCache = { at: Date.now(), v };
    return v;
  } catch {
    return null;
  }
}
export function useFeatures() {
  const [f, setF] = useState<Features | null>(featCache?.v ?? null);
  useEffect(() => {
    let live = true;
    getFeatures().then((v) => live && setF(v));
    return () => {
      live = false;
    };
  }, []);
  return f;
}

/* ---------------------------------------------------------------- units */
export type Theme = 'green' | 'purple' | 'navy' | 'brown' | 'orange' | 'teal' | 'red' | 'blue';
export type Skill = 'reading' | 'listening' | 'writing' | 'speaking' | 'grammar' | 'vocabulary';
export type TaskType = 'mcq_single' | 'mcq_multi' | 'tfng' | 'gap_fill' | 'short_answer' | 'drag_words' | 'matching' | 'ordering' | 'image_label' | 'writing' | 'speaking';

export const THEME_BG: Record<Theme, string> = {
  green: '#1f9d6b', purple: '#7a4fd6', navy: '#22346b', brown: '#8a5a3c', orange: '#e07a1f', teal: '#138a8a', red: '#d6453d', blue: '#2f6fe0',
};
export const SKILL_LABEL: Record<Skill, string> = { reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking', grammar: 'Grammar', vocabulary: 'Vocabulary' };

export interface UnitCard {
  id: number; code: string; title: string; subtitle: string; theme: Theme; cover: string | null;
  video_url: string | null; video_title: string | null; film_url: string | null; film_title: string | null;
  date: string; day_type: string; pct: number | null; state: 'locked' | 'open' | 'done'; lock_reason: string | null;
  exercises: number; words: number; words_known: number; video_watched: boolean;
}
export interface Overview {
  mode: HomeworkMode;
  coins_enabled: boolean;
  unlock_percent?: number;
  stats?: { coins: number; ranks: { branch?: { rank: number; total: number }; group?: { rank: number; total: number } } | null; month_avg: number | null; level: string | null; skills: { skill: Skill; pct: number | null }[] };
  units: UnitCard[];
}
export interface WordItem { id: number; word: string; translation: string; definition: string; example: string; image: string | null; known: boolean }
export interface UnitDetail extends Omit<UnitCard, "exercises" | "words"> {
  locked: boolean;
  words?: WordItem[];
  exercises?: { id: number; title: string; skill: Skill; tasks: number; pct: number | null }[];
}
// Content shapes differ per type; the player reads them by type.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Content = Record<string, any>;
export interface QState { correct: boolean; answer: unknown; attempts: number; score: number | null; feedback: string | null }
export interface PlayTask { id: number; type: TaskType; type_label: string; title: string; instructions: string; content: Content; keys: string[]; manual: boolean; state: Record<string, QState>; pct: number }
export interface PlayExercise {
  id: number; unit_id: number; title: string; instructions: string; skill: Skill; passage: string; audio: string | null; image: string | null;
  unit: { id: number; code: string; title: string; theme: Theme };
  pct: number;
  tasks: PlayTask[];
}
export interface AnswerResult { results: Record<string, boolean>; correct: Record<string, boolean>; task_pct: number; exercise_pct: number; unit_pct: number | null; coins_earned: number; coins_enabled: boolean }

const sid = (studentId?: number) => (studentId ? { student_id: studentId } : undefined);

export const lms = {
  overview: (studentId?: number) => call<Overview>('/lms/student/overview', { query: sid(studentId) }),
  unit: (id: number, studentId?: number) => call<UnitDetail>(`/lms/student/units/${id}`, { query: sid(studentId) }),
  exercise: (id: number, studentId?: number) => call<PlayExercise>(`/lms/student/exercises/${id}`, { query: sid(studentId) }),
  answer: (taskId: number, answers: Record<string, unknown>) => call<AnswerResult>(`/lms/student/tasks/${taskId}/answer`, { method: 'POST', json: { answers } }),
  submitWriting: (taskId: number, text: string) => call<{ ok: boolean }>(`/lms/student/tasks/${taskId}/submit`, { method: 'POST', json: { text } }),
  submitSpeaking: (taskId: number, blob: Blob, seconds: number) => {
    const f = new FormData();
    f.append('file', blob, `speaking-${Date.now()}.webm`);
    f.append('seconds', String(seconds));
    return call<{ ok: boolean }>(`/lms/student/tasks/${taskId}/submit`, { method: 'POST', body: f });
  },
  markWord: (id: number, known: boolean) => call(`/lms/student/words/${id}`, { method: 'POST', json: { known } }),
  watched: (unitId: number) => call(`/lms/student/units/${unitId}/watched`, { method: 'POST' }),
  studentMarks: (month: string, studentId?: number) => call<StudentMarks[]>('/lms/student/marks', { query: { month, ...sid(studentId) } }),

  // teacher
  marks: (groupId: number, month: string) => call<MarksGrid>(`/lms/marks/groups/${groupId}`, { query: { month } }),
  reviews: (groupId?: number) => call<Review[]>('/lms/reviews', { query: groupId ? { group_id: groupId } : undefined }),
  review: (b: { task_id: number; student_id: number; score: number; feedback?: string }) => call('/lms/reviews', { method: 'POST', json: b }),
  schedule: (groupId: number, month: string) => call<{ lessons: LessonDay[]; homework_mode: HomeworkMode }>(`/lms/schedule/groups/${groupId}`, { query: { month } }),
};

export interface LessonDay { id: number; date: string; start_time: string | null; day_type: string; unit: { id: number; code: string; title: string } | null }
export interface MarkLesson { id: number; date: string; day_type: string; unit: { id: number; code: string; title: string } | null; future: boolean }
export interface MarkCell { lesson_id: number; present: boolean | null; hw?: number | null }
export interface MarksGrid {
  group: { id: number; name: string }; month: string; mode: HomeworkMode; unlock_percent: number;
  lessons: MarkLesson[];
  rows: { student: { id: number; first_name: string; last_name: string; photo: string | null }; cells: MarkCell[]; avg: number | null; mocks?: MockMark[] }[];
}
/** An IELTS mock taken in the journal's month; bands are null until results are released (staff see them earlier). */
export interface MockMark { booking_id: number; date: string; title: string; overall: number | null; listening: number | null; reading: number | null; writing: number | null; speaking: number | null; published: boolean }
export interface StudentMarks {
  group: { id: number; name: string }; month: string; mode: HomeworkMode; lessons: MarkLesson[]; cells: MarkCell[]; avg: number | null; group_avg: number | null;
  /** The whole group's homework results (every student sees everyone's percent). */
  rows?: { student_id: number; avg: number | null; cells: { lesson_id: number; hw?: number | null }[] }[];
}
export interface Review {
  student: { id: number; first_name: string; last_name: string; photo: string | null };
  group: { id: number; name: string };
  unit: { id: number; code: string; title: string };
  exercise_title: string;
  task: { id: number; type: 'writing' | 'speaking'; title: string; prompt: string; min_words: number };
  answer: { text?: string; words?: number; audio?: string; seconds?: number };
  submitted_at: string;
}

/* ---------------------------------------------------------------- coins */
export interface Product { id: number; name: string; category: string | null; description: string | null; image: string | null; price: number; stock: number; active: boolean }
export interface Order { id: number; product_id: number; product_name: string; price: number; status: 'pending' | 'delivered' | 'cancelled'; note: string | null; created_at: string; image?: string | null }
export interface CoinsMe {
  enabled: boolean; balance: number; earned: number; spent: number;
  ranks: { branch?: { rank: number; total: number }; group?: { rank: number; total: number } } | null;
  history: { id: number; delta: number; reason: string; type: string; created_at: string }[];
}
export interface Leader { rank: number; student_id: number; name: string; image: string | null; coins: number }

export const coins = {
  me: (studentId?: number) => call<CoinsMe>('/coins/me', { query: sid(studentId) }),
  market: (studentId?: number) => call<{ enabled: boolean; balance: number; categories: string[]; products: Product[] }>('/coins/market', { query: sid(studentId) }),
  buy: (productId: number, studentId?: number) => call<Order>('/coins/market/buy', { method: 'POST', json: { product_id: productId, ...sid(studentId) } }),
  orders: (studentId?: number) => call<Order[]>('/coins/orders', { query: sid(studentId) }),
  leaderboard: (scope: 'group' | 'branch', groupId?: number) => call<Leader[]>('/coins/leaderboard', { query: { scope, group_id: groupId } }),
  grant: (studentId: number, amount: number, reason: string) => call<{ balance: number }>('/coins/grant', { method: 'POST', json: { student_id: studentId, amount, reason } }),
};

/* ------------------------------------------------------------- homework */
export interface Attachment { name: string; url: string; type: string; size: number }
export interface Submission { id: number; assignment_id: number; student_id: number; text: string; attachments: Attachment[]; status: 'submitted' | 'reviewed' | 'returned'; grade: number | null; feedback: string | null; submitted_at: string }
export interface Assignment {
  id: number; group_id: number; lesson_id: number | null; title: string; body: string; attachments: Attachment[]; due_at: string | null; created_at: string;
  lesson_date?: string; group_name?: string; teacher?: string | null;
  stats?: { submitted: number; reviewed: number; students: number };
  my?: { id: number; status: Submission['status']; grade: number | null; submitted_at: string } | null;
  submission?: Submission | null;
  students?: { student: { id: number; first_name: string; last_name: string; photo: string | null }; submission: Submission | null }[];
}

export const homework = {
  mine: (studentId?: number) => call<{ mode: HomeworkMode; items: Assignment[] }>('/homework/student', { query: sid(studentId) }),
  detail: (id: number, studentId?: number) => call<Assignment>(`/homework/${id}`, { query: sid(studentId) }),
  submit: (id: number, text: string, files: File[]) => {
    const f = new FormData();
    f.append('text', text);
    for (const x of files) f.append('files', x);
    return call<Submission>(`/homework/${id}/submit`, { method: 'POST', body: f });
  },
  byGroup: (groupId: number) => call<Assignment[]>(`/homework/groups/${groupId}`),
  inbox: () => call<(Submission & { assignment_title: string; group_name: string; student: { id: number; first_name: string; last_name: string } })[]>('/homework/inbox'),
  create: (b: { lesson_id: number; title: string; body?: string; due_at?: string; files?: File[] }) => {
    const f = new FormData();
    f.append('lesson_id', String(b.lesson_id));
    f.append('title', b.title);
    if (b.body) f.append('body', b.body);
    if (b.due_at) f.append('due_at', b.due_at);
    for (const x of b.files || []) f.append('files', x);
    return call<Assignment>('/homework', { method: 'POST', body: f });
  },
  remove: (id: number, force = false) => call(`/homework/${id}`, { method: 'DELETE', query: force ? { force: 1 } : undefined }),
  review: (sid2: number, b: { status: 'reviewed' | 'returned'; grade?: number; feedback?: string }) => call<Submission>(`/homework/submissions/${sid2}/review`, { method: 'POST', json: b }),
};

/* ----------------------------------------------------------------- misc */
const pad = (n: number) => String(n).padStart(2, '0');
export const monthNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const shiftMonth = (m: string, by: number) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + by, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
export const monthTitle = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

export function youtubeId(url?: string | null) {
  if (!url) return null;
  const m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([\w-]{11})/.exec(url);
  return m ? m[1] : null;
}

/** YouTube link → embeddable URL (played inside the page); other links are played as files. */
export function youtubeEmbed(url?: string | null, autoplay = false) {
  const id = youtubeId(url);
  return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1${autoplay ? '&autoplay=1' : ''}` : null;
}
