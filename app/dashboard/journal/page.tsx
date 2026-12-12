'use client';
// The Jurnal tab: attendance and homework marks, as in the mobile app.
import { useAuth } from '@/contexts/AuthContext';
import { LearnerJournal, TeacherJournal } from '@/components/app/screens/Journal';

export default function JournalPage() {
  const { isTeacher } = useAuth();
  return isTeacher ? <TeacherJournal /> : <LearnerJournal />;
}
