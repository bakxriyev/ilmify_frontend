"use client"

import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/AuthContext"
import { api } from "@/lib/api"
import {
  DollarSign, Users, School, Wallet,
  ChevronLeft, ChevronRight, CheckCircle, XCircle,
  EyeOff, Lock
} from "lucide-react"
import { LoadingSpinner } from "@/components/ui/LoadingSpinner"

const MONTHS = ['Yanvar','Fevral','Mart','Aprel','May','Iyun','Iyul','Avgust','Sentabr','Oktabr','Noyabr','Dekabr']

export default function SalaryPage() {
  const { user, isTeacher } = useAuth()
  const [loading, setLoading] = useState(true)
  const [salaryData, setSalaryData] = useState<any>(null)
  const [salaryVisible, setSalaryVisible] = useState(true)
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth() + 1)
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear())

  useEffect(() => {
    const load = async () => {
      if (!user?.id || !isTeacher) return
      setLoading(true)
      try {
        const [vis, salary] = await Promise.all([
          api.getSalaryVisibility().catch(() => ({ salary_visible: true })),
          api.getTeacherMonthlySalary(Number(user.id), currentMonth, currentYear),
        ])
        setSalaryVisible(vis.salary_visible)
        setSalaryData(salary)
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [user?.id, isTeacher, currentMonth, currentYear])

  const prevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12)
      setCurrentYear(currentYear - 1)
    } else {
      setCurrentMonth(currentMonth - 1)
    }
  }

  const nextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1)
      setCurrentYear(currentYear + 1)
    } else {
      setCurrentMonth(currentMonth + 1)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <LoadingSpinner />
      </div>
    )
  }

  if (!isTeacher) {
    return (
      <div className="p-4 md:p-6">
        <Card className="border-0 shadow-lg">
          <CardContent className="p-12 text-center">
            <Lock className="h-16 w-16 mx-auto mb-4 text-gray-300" />
            <p className="text-gray-500 text-lg font-medium">Bu sahifa faqat o'qituvchilar uchun</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!salaryVisible) {
    return (
      <div className="p-4 md:p-6">
        <Card className="border-0 shadow-lg">
          <CardContent className="p-12 text-center">
            <EyeOff className="h-16 w-16 mx-auto mb-4 text-gray-300" />
            <p className="text-gray-500 text-lg font-medium">Oylik daromad ko'rinishi o'chirilgan</p>
            <p className="text-gray-400 text-sm mt-2">Administrator bilan bog'laning</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!salaryData) {
    return (
      <div className="p-4 md:p-6">
        <Card className="border-0 shadow-lg">
          <CardContent className="p-12 text-center">
            <DollarSign className="h-16 w-16 mx-auto mb-4 text-gray-300" />
            <p className="text-gray-500 text-lg font-medium">Ma'lumot topilmadi</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  const totalSalary = salaryData.salary || 0
  const totalStudents = salaryData.total_students || 0
  const paidStudents = salaryData.paid_students || 0
  const unpaidStudents = salaryData.unpaid_students || 0
  const totalGroups = salaryData.total_groups || 0
  const groups = salaryData.groups || []

  return (
    <div className="p-3 md:p-6 bg-gray-50 min-h-screen space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-gray-900">Oylik daromad</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {salaryData.teacher_name || "O'qituvchi"}
            <Badge className="ml-2 bg-blue-100 text-blue-700 border-0 text-[10px]">
              {salaryData.teacher_type || ''}
            </Badge>
          </p>
        </div>
        <div className="flex items-center gap-2 bg-white rounded-2xl shadow-sm border border-gray-200 p-1">
          <Button variant="ghost" size="icon" onClick={prevMonth} className="h-8 w-8 rounded-xl">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm font-bold text-gray-800 min-w-[100px] text-center">
            {MONTHS[currentMonth - 1]} {currentYear}
          </span>
          <Button variant="ghost" size="icon" onClick={nextMonth} className="h-8 w-8 rounded-xl">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-3 gap-3 md:gap-4">
        <Card className="bg-gradient-to-br from-blue-600 to-blue-800 text-white border-0 shadow-lg col-span-3 sm:col-span-1">
          <CardContent className="p-4 md:p-5 flex items-center gap-3 md:gap-4">
            <div className="w-10 h-10 md:w-12 md:h-12 bg-white/20 rounded-full flex items-center justify-center shrink-0">
              <Wallet className="h-5 w-5 md:h-6 md:w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-lg md:text-2xl font-bold truncate">{totalSalary.toLocaleString()} so'm</p>
              <p className="text-xs md:text-sm text-white/80">Hisoblangan summa</p>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-emerald-600 to-emerald-800 text-white border-0 shadow-lg col-span-3 sm:col-span-1">
          <CardContent className="p-4 md:p-5 flex items-center gap-3 md:gap-4">
            <div className="w-10 h-10 md:w-12 md:h-12 bg-white/20 rounded-full flex items-center justify-center shrink-0">
              <Users className="h-5 w-5 md:h-6 md:w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-lg md:text-2xl font-bold">{paidStudents}/{totalStudents}</p>
              <p className="text-xs md:text-sm text-white/80">To'lagan o'quvchilar</p>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-indigo-600 to-indigo-800 text-white border-0 shadow-lg col-span-3 sm:col-span-1">
          <CardContent className="p-4 md:p-5 flex items-center gap-3 md:gap-4">
            <div className="w-10 h-10 md:w-12 md:h-12 bg-white/20 rounded-full flex items-center justify-center shrink-0">
              <School className="h-5 w-5 md:h-6 md:w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-lg md:text-2xl font-bold">{totalGroups}</p>
              <p className="text-xs md:text-sm text-white/80">Guruhlar</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Groups Breakdown */}
      <section>
        <div className="flex items-center gap-2 mb-3 md:mb-4">
          <School className="h-5 w-5 text-blue-600" />
          <h2 className="text-base md:text-lg font-semibold text-gray-900">Guruhlar bo'yicha</h2>
        </div>

        {groups.length === 0 ? (
          <Card className="border-0 shadow-md">
            <CardContent className="p-8 md:p-12 text-center">
              <School className="h-12 w-12 md:h-16 md:w-16 mx-auto mb-3 md:mb-4 text-gray-300" />
              <p className="text-gray-500 text-base md:text-lg font-medium">Bu oy uchun ma'lumot yo'q</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3 md:space-y-4">
            {groups.map((group: any) => {
              const groupIncome = group.total || 0
              return (
                <Card key={group.group_id} className="border-0 shadow-md overflow-hidden">
                  <div className="h-1.5 bg-gradient-to-r from-blue-600 to-indigo-600" />
                  <CardContent className="p-4 md:p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 md:mb-4">
                      <div>
                        <h3 className="font-bold text-gray-900 text-sm md:text-base">{group.group_name}</h3>
                        <p className="text-xs text-gray-500">{group.total_students} o'quvchi</p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-sm md:text-base font-bold text-blue-700">{groupIncome.toLocaleString()} so'm</p>
                        <p className="text-[10px] text-gray-400">
                          {group.monthly_price.toLocaleString()} so'm/oy
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3 md:gap-4 text-xs mb-3 md:mb-4">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle className="h-4 w-4 text-emerald-500 shrink-0" />
                        <span className="text-gray-600">{group.paid_students} to'lagan</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                        <span className="text-gray-600">{group.unpaid_students} to'lamagan</span>
                      </div>
                    </div>

                    <div className="w-full bg-gray-100 rounded-full h-2 mb-3 md:mb-4">
                      <div
                        className="bg-gradient-to-r from-blue-500 to-indigo-500 h-2 rounded-full transition-all"
                        style={{ width: `${group.total_students > 0 ? (group.paid_students / group.total_students) * 100 : 0}%` }}
                      />
                    </div>

                    <details className="group">
                      <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-700 font-medium list-none flex items-center gap-1">
                        <span className="inline-block transition-transform group-open:rotate-90 text-[10px]">▶</span>
                        O'quvchilar ({group.students?.length || 0})
                      </summary>
                      <div className="mt-2 md:mt-3 space-y-1">
                        {(group.students || []).map((s: any) => (
                          <div key={s.id} className="flex items-center justify-between p-2 md:p-2.5 rounded-lg bg-gray-50 text-xs">
                            <span className="text-gray-700 font-medium truncate mr-2">
                              {s.first_name} {s.last_name}
                            </span>
                            <Badge className={`shrink-0 ${s.paid ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'} border-0 text-[9px] px-2 py-0.5`}>
                              {s.paid ? 'To\'lagan' : 'To\'lamagan'}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </details>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      {/* Summary */}
      <Card className="border-0 shadow-lg bg-gradient-to-r from-blue-600 to-indigo-700 text-white">
        <CardContent className="p-4 md:p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs md:text-sm text-white/80">Jami hisoblangan</p>
              <p className="text-xl md:text-3xl font-bold">{totalSalary.toLocaleString()} so'm</p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs md:text-sm text-white/80">To'lagan / To'lamagan</p>
              <p className="text-base md:text-lg font-semibold">
                {paidStudents} / {unpaidStudents} o'quvchi
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
