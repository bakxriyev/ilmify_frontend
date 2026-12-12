// app/dashboard/layout.tsx
"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { AppScope, Shell } from "@/components/app/Shell"
import { useAuth } from "@/contexts/AuthContext"
import { toast } from "sonner"
import { usePathname } from 'next/navigation';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, role, checkCurrentDevice, logout } = useAuth()
  const router = useRouter()
  const [isDeviceValid, setIsDeviceValid] = useState<boolean | null>(null)
  const pathname = usePathname();
  
  // Full-screen runners: no tab bar or sidebar.
  const isExercises = pathname?.startsWith('/dashboard/exercises') || pathname?.startsWith('/dashboard/units/exercise');
  const isStudent = role === 'student';

  useEffect(() => {
    if (isLoading) return

    if (!user) {
      router.push("/login")
      return
    }

    if (!isStudent) {
      setIsDeviceValid(true)
      return
    }

    checkCurrentDevice(user.id)
      .then((isValid) => {
        if (!isValid) {
          toast.error("Hisobingiz boshqa qurilmada faollashtirilgan. Qayta kiring.")
          logout()
          return
        }
        setIsDeviceValid(true)
      })
      .catch(() => {
        setIsDeviceValid(true)
      })
  }, [user, isLoading, isStudent])

  useEffect(() => {
    if (!user || !isDeviceValid || !isStudent) return

    const interval = setInterval(() => {
      checkCurrentDevice(user.id)
        .then((isValid) => {
          if (!isValid) {
            toast.error("Hisobingiz boshqa qurilmada faollashtirilgan.")
            logout()
          }
        })
        .catch(console.error)
    }, 30_000)

    return () => clearInterval(interval)
  }, [user, isDeviceValid, isStudent])

  if (isLoading || isDeviceValid === null) {
    return (
      <AppScope>
        <div className="flex min-h-dvh items-center justify-center">
          <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-[var(--a-tint)] border-t-transparent" />
        </div>
      </AppScope>
    )
  }

  if (!user || !isDeviceValid) return null

  return (
    <AppScope>
      <Shell bare={isExercises} noTabs={pathname?.startsWith('/dashboard/chat')}>{children}</Shell>
    </AppScope>
  )
}
