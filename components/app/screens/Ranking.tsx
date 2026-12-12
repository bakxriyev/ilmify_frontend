'use client';
/* Reyting: the mobile app's ranking.tsx. */
import { useAuth } from '@/contexts/AuthContext';
import { activeLinks, app, fileUrl, type Student } from '../api';
import { fullName, money } from '../format';
import { useT } from '../i18n';
import { Icon } from '../Icon';
import { Avatar, Empty, ErrorBox, Glass, Loading, Num, Row, Screen, Section, useAccent, useLoad } from '../kit';
import { C } from '../theme';

interface Ranked { id: string; scores: number; coins: number; student: Student }
const MEDAL = ['#F5B301', '#A7B1C2', '#D9894A'];

export function RankingScreen() {
  const t = useT();
  const a = useAccent();
  const { user } = useAuth();
  const id = String(user?.id ?? '');
  const q = useLoad(async () => {
    const [mine, board] = await Promise.all([app.coinBalance(id).catch(() => null), app.leaderboard()]);
    const people = await Promise.all(
      board.slice(0, 20).map((r) =>
        app
          .student(String(r.student_id))
          .then((student) => ({ id: String(r.student_id), scores: Number(r.scores) || 0, coins: Number(r.coins) || 0, student }))
          .catch(() => null),
      ),
    );
    return { mine, ranked: (people.filter(Boolean) as Ranked[]).sort((x, y) => y.scores - x.scores) };
  }, [id]);
  const myPlace = q.data ? q.data.ranked.findIndex((r) => r.id === id) : -1;
  const cells = [
    { icon: 'coin' as const, color: '#E0A100', value: money(q.data?.mine?.coins ?? 0), label: t('Tangalar') },
    { icon: 'trend' as const, color: a.tint, value: money(q.data?.mine?.scores ?? 0), label: t('Ball') },
    { icon: 'trophy' as const, color: C.present, value: myPlace >= 0 ? String(myPlace + 1) : '—', label: t('O‘rin') },
  ];
  return (
    <Screen back title={t('Reyting')}>
      {q.loading ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : q.data ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            {cells.map((c) => (
              <Glass key={c.label} className="flex flex-col items-center gap-0.5 py-4">
                <Icon name={c.icon} size={24} color={c.color} />
                <Num size={30}>{c.value}</Num>
                <span className="text-[13px] font-medium" style={{ color: C.ink3 }}>{c.label}</span>
              </Glass>
            ))}
          </div>
          <Section title={t('Eng faol o‘quvchilar')}>
            {q.data.ranked.length ? (
              <Glass className="px-4">
                {q.data.ranked.map((r, i) => {
                  const me = r.id === id;
                  return (
                    <Row
                      key={r.id}
                      last={i === q.data!.ranked.length - 1}
                      left={
                        <span className="flex items-center gap-2">
                          <span className="w-[22px] text-center text-[16px] font-extrabold tabular-nums" style={{ color: i < 3 ? MEDAL[i] : C.ink3 }}>{i + 1}</span>
                          <Avatar src={fileUrl(r.student.photo, 'students')} person={r.student} size={40} />
                        </span>
                      }
                      title={me ? `${fullName(r.student)} (${t('siz')})` : fullName(r.student)}
                      subtitle={activeLinks(r.student)[0]?.group?.name ?? undefined}
                      right={<Num size={17}>{money(r.scores)}</Num>}
                    />
                  );
                })}
              </Glass>
            ) : (
              <Empty icon="trophy" title={t('Reyting hali bo‘sh')} text={t('Vazifalarni bajarib ball to‘plang — ro‘yxatda birinchi bo‘lib chiqasiz.')} />
            )}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}
