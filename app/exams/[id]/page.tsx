import { redirect } from 'next/navigation';

/** Result notifications link to /exams/:id; the screen lives in the dashboard. */
export default async function ExamLink({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/dashboard/exams/${encodeURIComponent(id)}`);
}
