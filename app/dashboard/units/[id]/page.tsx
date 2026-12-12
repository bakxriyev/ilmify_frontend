'use client';

import { use } from 'react';
import { UnitScreen } from '@/components/app/screens/Learn';

export default function UnitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <UnitScreen id={Number(id)} />;
}
