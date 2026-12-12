"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState, useEffect } from "react"
import { MobileBar, PARENT_PRIMARY, STUDENT_PRIMARY, TEACHER_PRIMARY } from "./MobileBar"
import { Home, BookOpen, Award, TrendingUp, Plus, User, LogOut, ShoppingBag, MessageSquare, Users, School, Heart, Building, Wallet, MapPin, DollarSign, Layers3, NotebookPen, Table2, Coins } from "lucide-react"
import { useFeatures } from "@/lib/lms"
import { Logo } from "@/components/ui/Logo"
import { useAuth } from "@/contexts/AuthContext"
import { Button } from "@/components/ui/button"

const baseMenuItems = [
  { icon: Home,       label: "Home",    href: "/dashboard" },
  { icon: MessageSquare, label: "Chat", href: "/dashboard/chat" },
  { icon: User,       label: "Profile", href: "/dashboard/profile" },
]

const studentItems = [
  { icon: Award,      label: "Marks",   href: "/dashboard/marks" },
  { icon: Wallet,     label: "Payments", href: "/dashboard/payments" },
  { icon: Plus,       label: "Extra",   href: "/dashboard/extra-lesson" },
  { icon: ShoppingBag, label: "Shop",  href: "/dashboard/shop" },
  { icon: TrendingUp, label: "Ranking", href: "/dashboard/ranking" },
]

const teacherItems = [
  { icon: School,     label: "Guruhlarim", href: "/dashboard" },
  { icon: Users,      label: "O'quvchilarim", href: "/dashboard/students" },
  { icon: Award,      label: "Baholar",   href: "/dashboard/marks" },
  { icon: MapPin,     label: "Davomat",   href: "/dashboard/attendance" },
  { icon: DollarSign, label: "Oylik daromad", href: "/dashboard/salary" },
]

const parentItems = [
  { icon: Heart,      label: "Farzandlarim", href: "/dashboard" },
  { icon: Award,      label: "Davomat",     href: "/dashboard/marks" },
  { icon: Wallet,     label: "Payments",    href: "/dashboard/payments" },
]

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.ilmify-edu.uz'

export function Sidebar() {
  const pathname = usePathname()
  const { user, logout, isStudent, isTeacher, isParent } = useAuth()
  const [centerInfo, setCenterInfo] = useState<{ name: string; logo: string | null } | null>(null)
  const [logoError, setLogoError] = useState(false)

  const getLogoUrl = (logo: string | null) => {
    if (!logo) return null
    if (logo.startsWith('http')) return logo
    if (logo.startsWith('/uploads')) return `${API_URL}${logo}`
    return `${API_URL}/uploads/centers/${logo}`
  }

  useEffect(() => {
    const loadCenter = async () => {
      try {
        const userRaw = localStorage.getItem('user')
        if (!userRaw) return
        const userData = JSON.parse(userRaw)

        let centerId: number | undefined
        if (userData.center_id) {
          centerId = Number(userData.center_id)
        } else if (userData.center?.id) {
          centerId = Number(userData.center.id)
        } else if (userData.group_students?.[0]?.group?.center_id) {
          centerId = Number(userData.group_students[0].group.center_id)
        }

        if (!centerId) return

        // Try API fetch
        const token = localStorage.getItem('token')
        const res = await fetch(`${API_URL}/education-centers/${centerId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (res.ok) {
          const c = await res.json()
          const info = { name: c.name, logo: c.logo }
          setCenterInfo(info)
          localStorage.setItem('center_info', JSON.stringify(info))
        } else {
          // Fallback to user center data
          const center = userData.center
          if (center) {
            const info = { name: center.name, logo: center.logo }
            setCenterInfo(info)
            localStorage.setItem('center_info', JSON.stringify(info))
          }
        }
      } catch {
        // Fallback to cached
        try {
          const cached = localStorage.getItem('center_info')
          if (cached) setCenterInfo(JSON.parse(cached))
        } catch {}
      }
    }
    loadCenter()
  }, [])

  const features = useFeatures()
  // Sections the super admin switches on per center.
  const learn: typeof baseMenuItems = []
  if (features?.homework_mode === 'units' && !isTeacher) learn.push({ icon: Layers3, label: "Darslar", href: "/dashboard/units" })
  if (features?.homework_mode === 'simple') learn.push({ icon: NotebookPen, label: "Uy vazifasi", href: "/dashboard/homework" })
  if (features && features.homework_mode !== 'off') learn.push({ icon: Table2, label: "Jurnal", href: "/dashboard/journal" })
  if (features?.coins && !isTeacher) learn.push({ icon: Coins, label: "Coin", href: "/dashboard/market" })
  // The journal shows attendance and marks together, so the old marks page is not listed next to it.
  const hasJournal = !!features && features.homework_mode !== 'off' 

  let menuItems = [...baseMenuItems]
  if (isStudent) menuItems = [baseMenuItems[0], ...learn, ...baseMenuItems.slice(1), ...studentItems.filter(i => !(features?.coins && i.href === '/dashboard/shop') && !(hasJournal && i.href === '/dashboard/marks'))]
  else if (isTeacher) menuItems = [...baseMenuItems.filter(i => i.href !== '/dashboard'), ...teacherItems, ...learn]
  else if (isParent) menuItems = [...baseMenuItems.filter(i => i.href !== '/dashboard'), ...parentItems.filter(i => !(hasJournal && i.href === '/dashboard/marks')), ...learn]

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex sticky top-0 h-screen w-72 shrink-0 bg-gray-800 text-white z-40 flex-col rounded-r-3xl shadow-xl">
        <div className="p-8">
          {centerInfo ? (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl overflow-hidden bg-gray-700 flex items-center justify-center shrink-0">
                {getLogoUrl(centerInfo.logo) && !logoError ? (
                  <img
                    src={getLogoUrl(centerInfo.logo)!}
                    className="w-full h-full object-cover"
                    alt={centerInfo.name}
                    onError={() => setLogoError(true)}
                  />
                ) : (
                  <Building className="w-5 h-5 text-blue-400" />
                )}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-white text-sm truncate">{centerInfo.name}</span>
                <span className="text-[10px] text-blue-300">O'quv markazi</span>
              </div>
            </div>
          ) : (
            <Logo size="md" />
          )}
        </div>

        <nav className="flex-1 mt-6 flex flex-col gap-1 px-4">
          {menuItems.map(({ icon: Icon, label, href }) => {
            const isActive = pathname === href || (href !== '/dashboard' && pathname?.startsWith(href + '/'))
            return (
              <Link
                key={href}
                href={href}
                className={`
                  flex items-center gap-4 px-6 py-3.5 rounded-2xl text-base font-medium
                  transition-all duration-200
                  ${isActive
                    ? "bg-gray-700 text-white border-r-4 border-yellow-400"
                    : "text-gray-400 hover:bg-gray-700 hover:text-white"
                  }
                `}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="p-6">
          <Button
            variant="ghost"
            className="w-full justify-start text-gray-400 hover:text-white hover:bg-gray-700 rounded-2xl py-3"
            onClick={logout}
          >
            <LogOut className="h-5 w-5 mr-3" />
            Log out
          </Button>
        </div>
      </aside>

      <MobileBar items={menuItems} pathname={pathname || ''} prefer={isTeacher ? TEACHER_PRIMARY : isParent ? PARENT_PRIMARY : STUDENT_PRIMARY} onLogout={logout} />
    </>
  )
}