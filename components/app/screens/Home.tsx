'use client';
/* The home tab: the mobile app's student/home.tsx and parent/kids.tsx. */
import { useAuth } from '@/contexts/AuthContext';
import { app, loadOverview, type Student } from '../api';
import { greeting } from '../format';
import { useT } from '../i18n';
import { Empty, ErrorBox, Loading, Screen, useLoad } from '../kit';
import { ChildCard, ChildPicker, HeaderActions, LearnStrip, NewsStrip, OverviewBlocks, StoriesRow, useChild } from '../learner';

export function StudentHome() {
  useT();
  const { user } = useAuth();
  const q = useLoad(async () => {
    const [student, news] = await Promise.all([app.student(user!.id), app.news()]);
    return { student, overview: await loadOverview(student), news };
  }, [user?.id]);
  return (
    <Screen subtitle={`${greeting()},`} title={user?.first_name ?? ''} right={<HeaderActions />}>
      {q.loading ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : q.data ? (
        <>
          <StoriesRow />
          <LearnStrip />
          <OverviewBlocks student={q.data.student} data={q.data.overview} loading={false} error={null} onRetry={q.reload} />
          <NewsStrip items={q.data.news} />
        </>
      ) : null}
    </Screen>
  );
}

export function ParentHome() {
  const t = useT();
  const { user } = useAuth();
  const { kids, child, pick, loading, error, reload } = useChild();
  const q = useLoad(async () => (child ? { overview: await loadOverview(child as Student), news: await app.news() } : undefined), [child?.id]);
  return (
    <Screen subtitle={`${greeting()},`} title={user?.first_name ?? ''} right={<HeaderActions chat={false} />}>
      {loading && !kids.length ? (
        <Loading />
      ) : error && !kids.length ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !child ? (
        <Empty icon="family" title={t('Farzand biriktirilmagan')} text={t('O‘quv markazi administratori farzandingizni hisobingizga bog‘lagach, shu yerda ko‘rinadi.')} />
      ) : (
        <>
          <ChildPicker kids={kids} child={child} pick={pick} />
          <ChildCard child={child} />
          <OverviewBlocks student={child} data={q.data?.overview} loading={q.loading} error={q.error} onRetry={q.reload} />
          {q.data ? <StoriesRow /> : null}
          {q.data ? <LearnStrip /> : null}
          {q.data ? <NewsStrip items={q.data.news} /> : null}
        </>
      )}
    </Screen>
  );
}
