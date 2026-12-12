'use client'
// Teachers sign in on the shared page, with the Ustoz role picked.
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function TeacherLoginPage() {
  const router = useRouter()
  useEffect(() => {
    router.replace('/login?role=teacher')
  }, [router])
  return null
}
