/* The endpoints the app's screens read, typed the way the mobile app types them (lib/api.ts there). */
import { API_URL, call } from '@/lib/lms';
import { dayKey, todayKey } from './format';
import type { Role } from './theme';

type ID = string | number;

export interface Room { id: string; name: string }
export interface Teacher { id: string; first_name: string; last_name: string; phone_number: string; photo: string | null; center?: { name: string } | null }
export interface Lesson { id: string; date: string; time?: string | null; start_time: string | null; end_time: string | null; room?: Room | null }
export interface Group {
  id: string;
  name: string;
  center_id?: number;
  monthly_price?: string | number | null;
  room?: Room | null;
  mainTeacher?: Teacher | null;
  supportTeacher?: Teacher | null;
  lessons?: Lesson[];
  student_count?: number;
}
export interface GroupStudentLink { id: string; group_id: string; student_id: string; joined_date: string | null; left_date: string | null; group?: Group }
export interface Student {
  id: string;
  first_name: string;
  last_name: string;
  phone_number: string;
  photo: string | null;
  center_id?: string | number;
  center?: { id: number; name: string; logo?: string | null } | null;
  group?: Group | null;
  group_students?: GroupStudentLink[];
}
export interface MonthlyGrid {
  lessons: { id: string; date: string; start_time: string | null; end_time: string | null }[];
  attendance: Record<string, Record<string, { is_present: boolean; reason?: string }>> | [];
  student_join_dates: Record<string, string>;
}
export interface Debt { month: number; year: number; group_id: number; group_name: string; amount: number; status: string; month_name: string }
export interface PaidPayment { id: string; month: number; year: number; group_name: string; amount: number; paid_at: string | null; payment_type: string | null; month_name: string }
export interface DebtsResponse { debts: Debt[]; paid_payments: PaidPayment[]; total_debt: number; paid_total: number }
export interface PayMethod { id: number; provider: string; kind: string; title: string }
export interface Proof { id: number; amount: number; status: 'pending' | 'approved' | 'rejected'; reject_reason: string | null; created_at: string }
export interface News { id: number; title: string; description?: string | null; media_url?: string | null; media_type?: 'image' | 'video' | null; news_date?: string | null; created_at?: string; createdAt?: string }
export interface Notice { id: number; title: string; description: string; image: string | null; is_read: boolean; createdAt: string }
export interface TeacherGroups { main_groups: Group[]; support_groups: Group[] }
export interface Salary {
  percentage: number;
  total_payments: number;
  total_expected: number;
  salary: number;
  total_students: number;
  paid_students: number;
  unpaid_students: number;
  groups: { group_id: number; group_name: string; total: number; expected: number; total_students: number; paid_students: number }[];
}

const ym = (d: Date) => ({ year: d.getFullYear(), month: d.getMonth() + 1 });

export interface CenterLocation { id: string; name: string; latitude: string; longitude: string; radius: number; address: string | null }
export interface CheckRecord { id: string; check_in: string | null; check_out: string | null; distance: string | null; status: string; date: string; selfie?: string | null }

export const app = {
  centerLocation: () => call<CenterLocation>('/teacher-attendance/my-center-location'),
  myRecords: (limit = 10) => call<{ data: CheckRecord[] }>(`/teacher-attendance/my-records?limit=${limit}`).then((r) => r.data ?? []),
  checkIn: (form: FormData) => call<CheckRecord>('/teacher-attendance/check-in', { method: 'POST', body: form }),
  checkOut: (latitude: number, longitude: number) => call<CheckRecord>('/teacher-attendance/check-out', { method: 'POST', json: { latitude, longitude } }),
  coinBalance: (studentId: ID) => call<{ coins: number; scores: number }>(`/student-coins/balance/${studentId}`),
  leaderboard: () => call<{ student_id?: string | number; coins?: number; scores?: number }[]>('/student-coins/leaderboard').catch(() => []),
  student: (id: ID) => call<Student>(`/students/${id}`),
  children: (parentId: ID) => call<Student[]>(`/parents/${parentId}/children`),
  lessons: (groupId: ID) => call<Lesson[]>(`/lessons/group/${groupId}`),
  monthly: (groupId: ID, d: Date) => {
    const { year, month } = ym(d);
    return call<MonthlyGrid>(`/attendances/group/${groupId}/monthly?year=${year}&month=${month}`);
  },
  groupStudents: (groupId: ID) => call<{ students: Student[] }>(`/groups/${groupId}/students`).then((r) => r.students ?? []),
  debts: (studentId: ID) => call<DebtsResponse>(`/payments/debts/${studentId}`),
  payMethods: (studentId: ID) => call<PayMethod[]>(`/online-payments/methods?student_id=${studentId}`),
  proofs: (studentId: ID) => call<Proof[]>(`/online-payments/proofs?student_id=${studentId}`),
  news: () => call<News[]>('/news').catch(() => [] as News[]),
  notices: (userId: ID, role: Role) => call<{ data: Notice[] }>(`/notifications/user/${userId}?role=${role}`).then((r) => r.data ?? []),
  readNotice: (id: number) => call(`/notifications/${id}/read`, { method: 'PATCH' }),
  readAllNotices: (userId: ID, role: Role) => call(`/notifications/read-all/${userId}?role=${role}`, { method: 'PATCH' }),
  teacherGroups: (teacherId: ID) => call<TeacherGroups>(`/teachers/${teacherId}/groups`),
  todayStatus: () => call<Record<string, string>>('/attendances/today-status'),
  salary: (teacherId: ID, d: Date) => {
    const { year, month } = ym(d);
    return call<Salary | null>(`/teacher-commissions/salaries?month=${month}&year=${year}&teacher_id=${teacherId}`);
  },
  salaryVisible: () => call<{ salary_visible: boolean }>('/education-centers/settings/salary-visibility').then((r) => r.salary_visible !== false).catch(() => true),
};

export function fileUrl(name: string | null | undefined, folder: string): string | undefined {
  if (!name) return undefined;
  if (/^https?:\/\//.test(name)) return name;
  if (name.startsWith('/')) return `${API_URL}${name}`;
  if (name.startsWith('uploads/')) return `${API_URL}/${name}`;
  return `${API_URL}/uploads/${folder}/${name}`;
}

/* --------------------------------------------------------- learner logic */

export function activeLinks(s: Student | null | undefined): GroupStudentLink[] {
  const all = s?.group_students ?? [];
  const links = all.filter((l) => !l.left_date && l.group);
  if (links.length) return links;
  if (s?.group && all.length === 0) return [{ id: `g${s.group.id}`, group_id: s.group.id, student_id: s.id, joined_date: null, left_date: null, group: s.group }];
  return [];
}

export function historyLinks(s: Student | null | undefined): GroupStudentLink[] {
  const current = activeLinks(s);
  const seen = new Set(current.map((l) => String(l.group_id)));
  const past = (s?.group_students ?? [])
    .filter((l) => l.left_date && l.group && !seen.has(String(l.group_id)))
    .sort((a, b) => String(b.left_date).localeCompare(String(a.left_date)));
  return [...current, ...past];
}

export interface UpcomingLesson extends Lesson { groupName: string; key: string }

export function upcoming(byGroup: { groupName: string; lessons: Lesson[] }[]): UpcomingLesson[] {
  const today = todayKey();
  const d = new Date();
  const now = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const out: UpcomingLesson[] = [];
  for (const g of byGroup) {
    for (const l of g.lessons) {
      const k = dayKey(l.date);
      if (k < today) continue;
      const end = (l.end_time ?? l.start_time ?? l.time ?? '23:59').slice(0, 5);
      if (k === today && end < now) continue;
      out.push({ ...l, groupName: g.groupName, key: k });
    }
  }
  return out.sort((a, b) => (a.key === b.key ? String(a.start_time ?? a.time).localeCompare(String(b.start_time ?? b.time)) : a.key.localeCompare(b.key)));
}

export type Mark = 'present' | 'absent' | 'unmarked' | 'upcoming';
export interface DayMark { lessonId: string; key: string; mark: Mark; reason?: string }

export function monthMarks(grid: MonthlyGrid | undefined, studentId: string, joined?: string | null, left?: string | null): DayMark[] {
  if (!grid?.lessons?.length) return [];
  const att = Array.isArray(grid.attendance) ? {} : grid.attendance;
  const join = grid.student_join_dates?.[String(studentId)] || dayKey(joined ?? '') || '';
  const leftKey = left ? dayKey(left) : '';
  const today = todayKey();
  const out: DayMark[] = [];
  for (const l of grid.lessons) {
    const k = dayKey(l.date);
    if (join && k < join) continue;
    const rec = att[String(l.id)]?.[String(studentId)];
    if (leftKey && k >= leftKey && !rec) continue;
    const mark: Mark = rec ? (rec.is_present ? 'present' : 'absent') : k > today ? 'upcoming' : 'unmarked';
    out.push({ lessonId: String(l.id), key: k, mark, reason: rec?.reason });
  }
  return out;
}

export function tally(marks: DayMark[]) {
  const c = { present: 0, absent: 0, unmarked: 0, upcoming: 0 };
  for (const m of marks) c[m.mark]++;
  const counted = c.present + c.absent;
  return { ...c, percent: counted ? Math.round((c.present / counted) * 100) : null };
}

export interface Overview {
  next: UpcomingLesson[];
  grids: { groupId: string; grid: MonthlyGrid; joined: string | null }[];
  debts: DebtsResponse | null;
}

export async function loadOverview(s: Student): Promise<Overview> {
  const links = activeLinks(s);
  const now = new Date();
  const [lessons, grids, debts] = await Promise.all([
    Promise.all(links.map((l) => app.lessons(l.group_id).then((ls) => ({ groupName: l.group?.name ?? '', lessons: ls })).catch(() => ({ groupName: l.group?.name ?? '', lessons: [] as Lesson[] })))),
    Promise.all(links.map((l) => app.monthly(l.group_id, now).then((grid) => ({ groupId: String(l.group_id), grid, joined: l.joined_date })).catch(() => null))),
    app.debts(s.id).catch(() => null),
  ]);
  return { next: upcoming(lessons), grids: grids.filter(Boolean) as Overview['grids'], debts };
}
