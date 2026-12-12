'use client'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { LessonAttendance } from '@/components/app/screens/Teacher'

function Lesson() {
  const p = useSearchParams()
  return <LessonAttendance id={p.get('id') ?? ''} groupId={p.get('group') ?? ''} date={p.get('date') ?? undefined} name={p.get('name') ?? undefined} />
}

export default function LessonPage() {
  return (
    <Suspense>
      <Lesson />
    </Suspense>
  )
}
