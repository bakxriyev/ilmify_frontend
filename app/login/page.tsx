"use client"
/*
 * Sign-in, built like the mobile app's login screen: the role's colour sky with the Ilmify mark,
 * and a white sheet with the role switch (O‘quvchi / Ustoz / Ota-ona), phone, password and Kirish.
 */
import { Suspense, useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useAuth } from "@/contexts/AuthContext"
import { setLang, useT } from "@/components/app/i18n"
import { Icon } from "@/components/app/Icon"
import { AccentScope, Button, Segmented } from "@/components/app/kit"
import { ACCENT, C, accentVars, type Role } from "@/components/app/theme"

const ROLES: Role[] = ["student", "teacher", "parent"]
const ROLE_LABEL: Record<Role, string> = { student: "O‘quvchi", teacher: "Ustoz", parent: "Ota-ona" }
const TAGLINE: Record<Role, string> = {
  student: "Darslar, davomat va to‘lovlaring bir joyda",
  teacher: "Guruhlar, davomat va oylik bir joyda",
  parent: "Farzandingizning o‘qishi doim ko‘z oldingizda",
}

/** "901234567" → "90 123 45 67" */
const groupDigits = (d: string) => [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(" ")

function Login() {
  const t = useT()
  const params = useSearchParams()
  const router = useRouter()
  const { login, user } = useAuth()
  const first = params.get("role") as Role | null
  const [role, setRole] = useState<Role>(first && ROLES.includes(first) ? first : "student")
  const [digits, setDigits] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [focus, setFocus] = useState<"phone" | "pw" | null>(null)
  const pwRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const accent = ACCENT[role]

  useEffect(() => {
    if (user) router.replace("/dashboard")
  }, [user, router])

  // A student of an English-language center who signed in here before sees the sign-in in English too.
  useEffect(() => {
    setLang(role === "student" && localStorage.getItem("app_lang") === "en" ? "en" : "uz")
  }, [role])

  const fail = (msg: string) => {
    setError(msg)
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      formRef.current?.animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "translateX(-5px)" }, { transform: "translateX(0)" }], { duration: 240, easing: "ease-out" })
    }
  }

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (busy) return
    if (digits.length < 7) return fail(t("Telefon raqamni to‘liq kiriting"))
    if (!password) return fail(t("Parolni kiriting"))
    setBusy(true)
    setError(null)
    try {
      const ok = await login(`+998${digits}`, password.trim(), role)
      if (!ok) {
        fail(t("Telefon raqam yoki parol noto‘g‘ri"))
        setBusy(false)
        return
      }
      router.replace("/dashboard")
    } catch (err: any) {
      fail(err?.message ? t(err.message) : t("Kirib bo‘lmadi"))
      setBusy(false)
    }
  }

  return (
    <AccentScope accent={accent}>
      <div className="app-root relative flex min-h-dvh flex-col overflow-hidden md:items-center md:justify-center md:py-10" style={{ ...accentVars(accent), background: accent.deep }}>
        {/* The role's colour field; switching roles cross-fades it. */}
        <div aria-hidden className="pointer-events-none fixed inset-0">
          {ROLES.map((r) => (
            <div
              key={r}
              className="absolute inset-0 transition-opacity duration-[420ms] ease-out"
              style={{ opacity: r === role ? 1 : 0, background: `linear-gradient(150deg, ${ACCENT[r].deep} 0%, ${ACCENT[r].tint} 55%, ${ACCENT[r].glow} 100%)` }}
            />
          ))}
          <span className="absolute -right-[120px] -top-[110px] h-80 w-80 rounded-full bg-white opacity-[0.16]" />
          <span className="absolute -left-[90px] top-[210px] h-[190px] w-[190px] rounded-full bg-white opacity-10" />
          <span className="absolute right-[46px] top-[120px] h-[90px] w-[90px] rounded-full bg-white opacity-[0.12]" />
        </div>

        <div className="app-in relative flex min-h-[250px] flex-1 flex-col items-center justify-center gap-2 px-5 pb-9 pt-[max(40px,env(safe-area-inset-top))] text-center md:flex-none md:pb-8">
          <span className="mb-2 flex h-24 w-24 items-center justify-center rounded-[30px] border border-white/40 bg-white/15 shadow-[0_20px_44px_-16px_rgba(5,10,40,0.55)] backdrop-blur-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mark.png" alt="" className="h-[58px] w-[50px] object-contain" />
          </span>
          <h1 className="text-[42px] font-extrabold leading-[48px] tracking-[-1.4px] text-white">Ilmify</h1>
          <p className="max-w-[300px] text-[16px] leading-[22px] text-white/85">{t(TAGLINE[role])}</p>
        </div>

        <div className="relative w-full md:max-w-[460px]">
          <form
            ref={formRef}
            onSubmit={submit}
            noValidate
            className={`app-sheet flex flex-col gap-4 rounded-t-[34px] bg-white px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-7 shadow-[0_-18px_50px_-20px_rgba(5,10,40,0.45)] md:rounded-[34px] md:pb-7 md:shadow-[0_30px_80px_-30px_rgba(5,10,40,0.6)]`}>
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-bold leading-7 tracking-[-0.4px]" style={{ color: C.ink }}>{t("Xush kelibsiz")}</h2>
              <p className="text-[15px] leading-5" style={{ color: C.ink2 }}>{t("Hisobingizga kiring")}</p>
            </div>

            <Segmented<Role>
              value={role}
              onChange={(r) => {
                setRole(r)
                setError(null)
              }}
              items={ROLES.map((r) => ({ key: r, label: t(ROLE_LABEL[r]) }))}
            />

            <label className="flex flex-col gap-2">
              <span className="text-[14px] font-semibold" style={{ color: C.ink2 }}>{t("Telefon raqam")}</span>
              <span
                className="flex h-14 items-center gap-2 rounded-[18px] border-[1.5px] pl-4 pr-2 transition-colors"
                style={{ background: focus === "phone" ? "#fff" : C.bg, borderColor: focus === "phone" ? accent.tint : error && digits.length < 7 ? C.absent : "transparent" }}
                onFocus={() => setFocus("phone")}
                onBlur={() => setFocus(null)}>
                <span className="text-[17px] font-bold tabular-nums" style={{ color: C.ink }}>+998</span>
                <span className="h-[22px] w-px bg-[rgba(14,21,48,0.12)]" />
                <input
                  value={groupDigits(digits)}
                  onChange={(e) => {
                    setDigits(e.target.value.replace(/\D/g, "").replace(/^998(?=\d{9})/, "").slice(0, 9))
                    setError(null)
                  }}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), pwRef.current?.focus())}
                  placeholder="90 123 45 67"
                  inputMode="tel"
                  autoComplete="tel-national"
                  className="h-full min-w-0 flex-1 bg-transparent text-[17px] tabular-nums outline-none placeholder:text-[#69708C]"
                  style={{ color: C.ink, caretColor: accent.tint }}
                />
              </span>
            </label>

            <label className="flex flex-col gap-2">
              <span className="text-[14px] font-semibold" style={{ color: C.ink2 }}>{t("Parol")}</span>
              <span
                className="flex h-14 items-center gap-2 rounded-[18px] border-[1.5px] pl-4 pr-2 transition-colors"
                style={{ background: focus === "pw" ? "#fff" : C.bg, borderColor: focus === "pw" ? accent.tint : "transparent" }}
                onFocus={() => setFocus("pw")}
                onBlur={() => setFocus(null)}>
                <Icon name="lock" size={18} color={focus === "pw" ? accent.tint : C.ink3} />
                <input
                  ref={pwRef}
                  type={show ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setError(null)
                  }}
                  placeholder={t("Parolingiz")}
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-[#69708C]"
                  style={{ color: C.ink, caretColor: accent.tint }}
                />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? t("Parolni yashirish") : t("Parolni ko‘rsatish")} className="flex h-10 w-10 items-center justify-center">
                  <Icon name={show ? "eyeOff" : "eye"} size={20} color={C.ink3} />
                </button>
              </span>
            </label>

            {error ? (
              <p role="alert" className="app-in flex items-center gap-2 rounded-xl p-3 text-[14px] font-semibold" style={{ background: C.absentSoft, color: C.absent }}>
                <Icon name="error" size={17} color={C.absent} />
                <span className="flex-1">{error}</span>
              </p>
            ) : null}

            <Button type="submit" label={t("Kirish")} loading={busy} className="mt-1 w-full" />

            <p className="text-center text-[13px] font-medium leading-[18px]" style={{ color: C.ink3 }}>
              {t("Login va parolni o‘quv markazingiz beradi.")}
              <br />
              {t("Parolni unutsangiz, administratorga murojaat qiling.")}
            </p>
          </form>
        </div>
      </div>
    </AccentScope>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  )
}
