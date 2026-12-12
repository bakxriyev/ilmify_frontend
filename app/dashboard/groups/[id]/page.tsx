'use client'
import { use } from 'react'
import { useSearchParams } from 'next/navigation'
import { GroupDetail } from '@/components/app/screens/Teacher'

export default function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const name = useSearchParams().get('name') ?? undefined
  return <GroupDetail id={id} name={name} />
}
