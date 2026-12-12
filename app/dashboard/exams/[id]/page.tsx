'use client';

import { use } from 'react';
import { ExamResultScreen } from '@/components/app/screens/Exams';

export default function ExamResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ExamResultScreen id={Number(id)} />;
}
