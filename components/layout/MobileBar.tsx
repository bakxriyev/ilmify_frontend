"use client"

import Link from "next/link"
import { useEffect, useState, type ComponentType } from "react"
import { LogOut, MoreHorizontal, X } from "lucide-react"
import { cn } from "@/lib/utils"

type Item = { icon: ComponentType<{ className?: string }>; label: string; href: string }

// Which sections sit on the bar itself, in this order; the rest go under "Yana".
export const STUDENT_PRIMARY = ["/dashboard", "/dashboard/units", "/dashboard/homework", "/dashboard/market", "/dashboard/journal", "/dashboard/marks", "/dashboard/payments"]
export const PARENT_PRIMARY = ["/dashboard", "/dashboard/units", "/dashboard/homework", "/dashboard/market", "/dashboard/journal", "/dashboard/marks", "/dashboard/payments"]
export const TEACHER_PRIMARY = ["/dashboard", "/dashboard/journal", "/dashboard/homework", "/dashboard/attendance", "/dashboard/students", "/dashboard/chat"]

const SLOTS = 5

const isOn = (pathname: string, href: string) => pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/"))

/** Phone tab bar: up to four main sections plus "Yana" for everything else. */
export function MobileBar({ items, pathname, prefer, onLogout }: { items: Item[]; pathname: string; prefer: string[]; onLogout: () => void }) {
  const [more, setMore] = useState(false)

  const ranked = [...items].sort((a, b) => rank(prefer, a.href) - rank(prefer, b.href))
  const fits = ranked.length <= SLOTS
  const primary = fits ? ranked : ranked.slice(0, SLOTS - 1)
  const rest = fits ? [] : ranked.slice(SLOTS - 1)
  const restActive = rest.some((i) => isOn(pathname, i.href))

  useEffect(() => {
    if (!more) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMore(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [more])

  return (
    <>
      <nav aria-label="Asosiy bo‘limlar" className="fixed inset-x-0 bottom-0 z-50 md:hidden">
        <div className="border-t border-gray-900/5 bg-white/90 pb-[max(env(safe-area-inset-bottom),8px)] shadow-[0_-12px_32px_-20px_rgb(15_23_42/0.35)] backdrop-blur-xl">
          <ul className="mx-auto flex max-w-md items-stretch justify-around px-2 pt-1.5">
            {primary.map((it) => (
              <li key={it.href} className="min-w-0 flex-1">
                <Tab item={it} on={isOn(pathname, it.href)} />
              </li>
            ))}
            {rest.length > 0 && (
              <li className="min-w-0 flex-1">
                <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" aria-expanded={more} className="group flex w-full flex-col items-center gap-0.5 py-1">
                  <Pill on={restActive}><MoreHorizontal className="size-5" /></Pill>
                  <span className={cn("max-w-full truncate text-[10.5px] font-semibold", restActive ? "text-gray-900" : "text-gray-400")}>Yana</span>
                </button>
              </li>
            )}
          </ul>
        </div>
      </nav>

      {more && (
        <div className="fixed inset-0 z-[60] md:hidden" role="dialog" aria-modal="true" aria-label="Boshqa bo‘limlar">
          <button type="button" aria-label="Yopish" onClick={() => setMore(false)} className="absolute inset-0 bg-gray-950/40 [animation:fade-in_180ms_ease-out]" />
          <div className="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-white px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-2 shadow-2xl [animation:sheet-up_320ms_cubic-bezier(0.32,0.72,0,1)]">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-gray-200" />
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-[17px] font-bold text-gray-900">Bo‘limlar</p>
              <button type="button" onClick={() => setMore(false)} aria-label="Yopish" className="grid size-9 place-items-center rounded-full bg-gray-100 text-gray-600"><X className="size-4" /></button>
            </div>
            <ul className="grid grid-cols-3 gap-2">
              {rest.map(({ icon: Icon, label, href }) => {
                const on = isOn(pathname, href)
                return (
                  <li key={href}>
                    <Link href={href} onClick={() => setMore(false)} className={cn("flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl text-[12.5px] font-semibold transition-transform duration-150 active:scale-[0.97]", on ? "bg-gray-900 text-white" : "bg-gray-50 text-gray-700")}>
                      <Icon className={cn("size-5", on ? "text-yellow-400" : "text-gray-500")} />
                      <span className="max-w-full truncate px-1">{label}</span>
                    </Link>
                  </li>
                )
              })}
              <li>
                <button type="button" onClick={onLogout} className="flex h-20 w-full flex-col items-center justify-center gap-1.5 rounded-2xl bg-rose-50 text-[12.5px] font-semibold text-rose-600 transition-transform duration-150 active:scale-[0.97]">
                  <LogOut className="size-5" /> Chiqish
                </button>
              </li>
            </ul>
          </div>
        </div>
      )}
    </>
  )
}

function rank(prefer: string[], href: string) {
  const i = prefer.indexOf(href)
  return i === -1 ? prefer.length : i
}

function Pill({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <span className={cn("grid h-8 w-14 place-items-center rounded-full transition-[background-color,color] duration-200", on ? "bg-gray-900 text-yellow-400" : "text-gray-400 group-active:bg-gray-100")}>{children}</span>
  )
}

function Tab({ item: { icon: Icon, label, href }, on }: { item: Item; on: boolean }) {
  return (
    <Link href={href} aria-current={on ? "page" : undefined} className="group flex flex-col items-center gap-0.5 py-1">
      <Pill on={on}><Icon className="size-5" /></Pill>
      <span className={cn("max-w-full truncate text-[10.5px] font-semibold", on ? "text-gray-900" : "text-gray-400")}>{label}</span>
    </Link>
  )
}
