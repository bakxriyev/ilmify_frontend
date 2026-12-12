'use client'
// app/dashboard/page.tsx: the home tab, as in the mobile app.
import { useAuth } from '@/contexts/AuthContext'
import { ParentHome, StudentHome } from '@/components/app/screens/Home'
import { TeacherToday } from '@/components/app/screens/Teacher'

export default function DashboardPage() {
  const { role } = useAuth()
  if (role === 'teacher') return <TeacherToday />
  if (role === 'parent') return <ParentHome />
  return <StudentHome />
}
