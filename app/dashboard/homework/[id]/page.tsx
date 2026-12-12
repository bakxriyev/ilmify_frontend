'use client';

import { use } from 'react';
import { HomeworkDetailScreen } from '@/components/app/screens/Homework';

export default function HomeworkDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <HomeworkDetailScreen id={Number(id)} />;
}
