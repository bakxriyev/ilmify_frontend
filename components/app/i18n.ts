'use client';
/**
 * Student interface language. An English-language center (features.english_ui, set by the
 * super admin) shows its students every menu and screen in English; everyone else sees Uzbek.
 * Strings are written in Uzbek and looked up in EN; a missing entry falls back to the Uzbek text.
 */
import { useSyncExternalStore } from 'react';
import { EN } from './i18n-en';

export type Lang = 'uz' | 'en';

let lang: Lang = 'uz';
const subs = new Set<() => void>();

export function setLang(l: Lang) {
  if (l === lang) return;
  lang = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  subs.forEach((f) => f());
}
export const getLang = () => lang;

/** "{n} ta dars" with { n: 3 } → "3 ta dars" (or the English entry, filled the same way). */
export function t(s: string, vars?: Record<string, string | number>): string {
  let out = lang === 'en' ? EN[s] ?? s : s;
  if (vars) for (const k in vars) out = out.split(`{${k}}`).join(String(vars[k]));
  return out;
}

/** Re-renders the caller when the language changes; returns t. */
export function useT() {
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => lang,
    () => 'uz' as Lang,
  );
  return t;
}
